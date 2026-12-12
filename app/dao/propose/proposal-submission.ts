import type { Hex } from "viem";
import type { DaoAuthoringRecovery } from "@/lib/clients/dao/authoring-services";
import type { DaoAuthoringReview, DaoPublishedContent, DaoProposalSubmissionResult } from "@/lib/clients/dao/authoring-types";
import type { DaoDecodedProposeIdentity } from "@/lib/clients/dao/types";
import type { DaoWalletSubmission as WalletSubmission } from "@/lib/clients/dao/wallet-submission";
import { daoProposeCopy } from "./messages";

export type PublicationState =
  | { state: "idle" }
  | { state: "publishing" }
  | { state: "failed"; message: string }
  | { state: "published"; publication: DaoPublishedContent };

export type WalletState = (
  | { state: "idle" }
  | { state: "waiting" }
  | {
      state: "failed";
      code: Extract<DaoProposalSubmissionResult, { state: "failed" }>["error"]["code"];
      failedTransactionHash?: Hex;
      message: string;
    }
  | { state: "receipt_pending"; transactionHash: Hex }
  | { state: "awaiting_execution"; transactionHash: Hex; message: string }
  | { state: "reconciliation_required"; transactionHash: Hex; message: string }
  | { state: "reconciled"; message: string }
  | {
      state: "receipt_failed";
      transactionHash: Hex;
      code: string;
      message: string;
    }
  | {
      state:
        | "identity_decoded"
        | "awaiting_index"
        | "indexed"
        | "index_failed";
      transactionHash: Hex;
      identity: DaoDecodedProposeIdentity;
      message?: string;
    }) & { walletSubmission?: WalletSubmission };

export function getWalletTransactionHash(wallet: WalletState): Hex | null {
  return "transactionHash" in wallet ? wallet.transactionHash : null;
}

type SubmissionState = {
  review: DaoAuthoringReview | null;
  confirmed: boolean;
  confirmationError: string | null;
  storageWarning: boolean;
  publication: PublicationState;
  wallet: WalletState;
};

type SubmissionEvent =
  | { type: "review"; review: DaoAuthoringReview | null; storageWarning: boolean }
  | { type: "confirm"; value: boolean }
  | { type: "publish" }
  | { type: "publicationFailed"; message: string }
  | { type: "published"; publication: DaoPublishedContent }
  | { type: "wallet"; wallet: WalletState };

function restoreWallet(recovery: DaoAuthoringRecovery): WalletState {
  const { lastFailure, transactionHash, walletSubmission } = recovery;
  if (lastFailure) return {
    state: "failed", code: lastFailure.code, message: lastFailure.message,
    failedTransactionHash: lastFailure.transactionHash, walletSubmission,
  };
  if (transactionHash) return { state: "receipt_pending", transactionHash, walletSubmission };
  if (walletSubmission) return {
    state: "failed", code: "SUBMISSION_UNKNOWN",
    message: daoProposeCopy.proposal.submissionUnknown, walletSubmission,
  };
  return { state: "idle" };
}

export function initialSubmission(recovery?: DaoAuthoringRecovery | null): SubmissionState {
  return {
    review: recovery?.review ?? null,
    confirmed: false,
    confirmationError: null,
    storageWarning: false,
    publication: recovery?.state === "published"
      ? { state: "published", publication: recovery.publication }
      : { state: "idle" },
    wallet: recovery?.state === "published" ? restoreWallet(recovery) : { state: "idle" },
  };
}

export function canEdit(publication: PublicationState) {
  return publication.state === "idle" || publication.state === "failed";
}

export function reduceSubmission(state: SubmissionState, event: SubmissionEvent): SubmissionState {
  switch (event.type) {
    case "review":
      return canEdit(state.publication)
        ? { ...initialSubmission(), review: event.review, storageWarning: event.storageWarning }
        : state;
    case "confirm":
      if (!state.review || !canEdit(state.publication)) return state;
      return { ...state, confirmed: event.value, confirmationError: null };
    case "publish":
      if (!state.review || !canEdit(state.publication)) return state;
      if (!state.confirmed) return { ...state, confirmationError: daoProposeCopy.review.confirmRequired };
      return { ...state, publication: { state: "publishing" } };
    case "publicationFailed":
      return state.publication.state === "publishing"
        ? { ...state, publication: { state: "failed", message: event.message } }
        : state;
    case "published":
      return state.publication.state === "publishing"
        ? { ...state, publication: { state: "published", publication: event.publication } }
        : state;
    case "wallet":
      if (state.publication.state !== "published" || state.wallet.state === "indexed") return state;
      return { ...state, wallet: event.wallet };
  }
}
