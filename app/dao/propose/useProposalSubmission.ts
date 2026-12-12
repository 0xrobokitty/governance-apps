import { useEffect, useReducer, useRef } from "react";
import type { Hex } from "viem";
import type { DaoAuthoringServices, DaoAuthoringRecovery } from "@/lib/clients/dao/authoring-services";
import type { DaoAuthoringReview, DaoPublishedContent, DaoProposalSubmissionResult } from "@/lib/clients/dao/authoring-types";
import type { DaoDecodedProposeIdentity, DaoMockTransactionOutcome, DaoProposerState } from "@/lib/clients/dao/types";
import { daoProposeCopy } from "./messages";
import {
  completeMockDaoProposalIndex, confirmMockDaoProposalReceipt, publishMockDaoProposalContent,
  registerMockDaoProposalAwaitingIndex, submitMockDaoProposal,
} from "./mock-services";
import {
  canEdit, getWalletTransactionHash, initialSubmission, reduceSubmission, type WalletState,
} from "./proposal-submission";

type Options = {
  services?: DaoAuthoringServices;
  recovery?: DaoAuthoringRecovery | null;
  proposer: DaoProposerState;
  now: number;
  serviceLatencyMs: number;
  transactionOutcome: DaoMockTransactionOutcome;
};

export function useProposalSubmission({
  services, recovery, proposer, now, serviceLatencyMs, transactionOutcome,
}: Options) {
  const [state, dispatch] = useReducer(reduceSubmission, recovery, initialSubmission);
  const { review, publication, wallet } = state;
  // Protect the interval before React commits the pending state, including
  // manual Safe recovery and retry requests for the same submission.
  const publishing = useRef(false);
  const walletBusy = useRef(false);
  const resumed = useRef(false);
  const setWallet = (wallet: WalletState) => dispatch({ type: "wallet", wallet });

  const startReview = (review: DaoAuthoringReview | null) => {
    if (publishing.current || !canEdit(publication)) return false;
    const storageWarning = services?.retainReview?.(review) === false;
    dispatch({ type: "review", review, storageWarning });
    return true;
  };

  const publish = async () => {
    if (!review || publishing.current || !canEdit(publication) || !proposer.canPropose) return;
    dispatch({ type: "publish" });
    if (!state.confirmed) return;
    publishing.current = true;
    try {
      const result = await (services?.publish ?? publishMockDaoProposalContent)(review, now, serviceLatencyMs);
      if (result.state === "published") {
        dispatch({ type: "published", publication: result.publication });
        return;
      }
      dispatch({ type: "publicationFailed", message: result.error.message });
    } catch {
      dispatch({ type: "publicationFailed", message: daoProposeCopy.publication.failedTitle });
    }
    publishing.current = false;
  };

  const runWallet = async (operation: () => Promise<void>) => {
    if (walletBusy.current || publication.state !== "published") return;
    walletBusy.current = true;
    try {
      await operation();
    } finally {
      walletBusy.current = false;
    }
  };

  const confirmAndIndex = async (hash: Hex, walletSubmission = wallet.walletSubmission ?? recovery?.walletSubmission) => {
    if (!review || publication.state !== "published") return;
    setWallet({ state: "receipt_pending", transactionHash: hash, walletSubmission });
    try {
      const receipt = await (services?.confirm ?? confirmMockDaoProposalReceipt)(
        review,
        publication.publication,
        hash,
        proposer.expectedVotingEpoch,
        serviceLatencyMs
      );
      if (receipt.decoded.state === "invalid") {
        setWallet({
          state: "receipt_failed",
          transactionHash: hash,
          walletSubmission,
          code: receipt.decoded.error.code,
          message: receipt.decoded.error.message,
        });
        return;
      }

      const identity = receipt.decoded.identity;
      const acceptedHash = receipt.receipt.transactionHash;
      await indexProposal(
        review,
        publication.publication,
        acceptedHash,
        identity
      );
    } catch (error) {
      const code = error instanceof Error && "code" in error ? error.code : null;
      const message = error instanceof Error ? error.message : daoProposeCopy.proposal.recoveryFailed;
      const transactionHash = error instanceof Error && "transactionHash" in error && error.transactionHash
        ? error.transactionHash as Hex : hash;
      if (code === "DAO_RECONCILIATION_REQUIRED") {
        setWallet({
          state: "reconciliation_required", transactionHash, message,
          walletSubmission: walletSubmission ? { ...walletSubmission, reconciliationVerified: true } : undefined,
        });
      } else if (code === "DAO_TRANSACTION_PENDING") {
        setWallet({ state: "awaiting_execution", transactionHash: hash, message, walletSubmission });
      } else if (code === "DAO_TRANSACTION_REVERTED" || code === "DAO_TRANSACTION_REPLACED" ||
                 code === "DAO_SAFE_NONCE_CONSUMED") {
        setWallet({
          state: "failed", message, walletSubmission, failedTransactionHash: transactionHash,
          code: code === "DAO_SAFE_NONCE_CONSUMED" ? "PROPOSAL_CONSUMED" :
            code === "DAO_TRANSACTION_REPLACED" ? "PROPOSAL_REPLACED" : "PROPOSAL_REVERTED",
        });
      } else {
        setWallet({ state: "receipt_failed", transactionHash: hash, code: "RECEIPT_UNAVAILABLE", message, walletSubmission });
      }
    }
  };

  const indexProposal = async (
    proposalReview: DaoAuthoringReview,
    publishedContent: DaoPublishedContent,
    transactionHash: Hex,
    identity: DaoDecodedProposeIdentity
  ) => {
    setWallet({
      state: "identity_decoded",
      transactionHash,
      identity,
    });

    try {
      await (services?.register ?? registerMockDaoProposalAwaitingIndex)(
        proposalReview,
        publishedContent,
        identity,
        serviceLatencyMs
      );
      setWallet({
        state: "awaiting_index",
        transactionHash,
        identity,
      });
      const indexed = await (services?.index ?? completeMockDaoProposalIndex)(
        identity.ref,
        now,
        serviceLatencyMs
      );
      if (indexed) {
        setWallet({ state: "indexed", transactionHash, identity });
        return;
      }
    } catch {
      // A verified receipt is still valid when the indexer cannot be reached.
    }
    setWallet({
      state: "index_failed", transactionHash, identity,
      message: daoProposeCopy.proposal.indexingDelayedBody,
    });
  };

  const create = () => runWallet(async () => {
    if (!review || publication.state !== "published" || !proposer.canPropose ||
        wallet.state === "waiting" || getWalletTransactionHash(wallet) !== null ||
        (wallet.state === "failed" && wallet.code === "SUBMISSION_UNKNOWN")) return;
    setWallet({ state: "waiting" });
    let submitted: Extract<WalletState, { state: "receipt_pending" }> | undefined;
    let result: DaoProposalSubmissionResult;
    try {
      result = await (services?.submit ?? submitMockDaoProposal)({
        onSubmitted: (hash, walletSubmission) => {
          submitted = { state: "receipt_pending", transactionHash: hash, walletSubmission };
          setWallet(submitted);
        },
        review, publication: publication.publication,
        outcome: transactionOutcome, latencyMs: serviceLatencyMs,
      });
    } catch {
      if (submitted) {
        await confirmAndIndex(submitted.transactionHash, submitted.walletSubmission);
      } else {
        setWallet({ state: "failed", code: "SUBMISSION_UNKNOWN", message: daoProposeCopy.proposal.submissionUnknown });
      }
      return;
    }
    if (result.state === "failed") {
      setWallet({
        state: "failed", code: result.error.code, walletSubmission: result.walletSubmission,
        message: result.error.message, failedTransactionHash: result.error.transactionHash,
      });
      return;
    }
    await confirmAndIndex(result.transactionHash, result.walletSubmission);
  });

  useEffect(() => {
    if (!resumed.current && recovery?.transactionHash) {
      resumed.current = true;
      const { transactionHash, walletSubmission } = recovery;
      void runWallet(() => confirmAndIndex(transactionHash, walletSubmission));
    }
  });

  const retry = () => runWallet(async () => {
    if (!review || publication.state !== "published") return;
    if (wallet.state === "receipt_failed" || wallet.state === "awaiting_execution") {
      await confirmAndIndex(wallet.transactionHash);
    } else if (wallet.state === "index_failed") {
      await indexProposal(review, publication.publication, wallet.transactionHash, wallet.identity);
    }
  });

  const recover = services?.recoverSubmission;
  const finish = services?.finishWalletReview;
  return {
    ...state,
    startReview, publish, create, retry,
    edit: () => startReview(null),
    confirm: (value: boolean) => dispatch({ type: "confirm", value }),
    recover: recover && ((hash: Hex) => runWallet(async () => {
      const result = await recover(hash).catch(() => null);
      if (!result || result.state === "failed") {
        // A failed lookup cannot release an unresolved wallet intent for another send.
        if (wallet.state === "awaiting_execution" || wallet.state === "receipt_failed" ||
            (wallet.state === "failed" && wallet.code === "SUBMISSION_UNKNOWN")) {
          setWallet({ ...wallet, message: result?.error.message ?? daoProposeCopy.proposal.recoveryFailed });
        }
        return;
      }
      await confirmAndIndex(result.transactionHash, result.walletSubmission);
    })),
    finishWalletReview: finish && (() => runWallet(async () => {
      const submission = wallet.walletSubmission ?? recovery?.walletSubmission;
      if (submission && await finish(submission)) {
        setWallet({ state: "reconciled", message: daoProposeCopy.proposal.reconciled });
      }
    })),
  };
}
