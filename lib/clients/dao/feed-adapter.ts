import { keccak256, type Address, type Hex } from "viem";
import { DAO_EPOCH_SECONDS, DAO_MAX_TIMESTAMP, DaoFeedError, type DaoFeedWire, type DaoProposalWire } from "@/lib/schemas/dao-feed";
import { assertDaoDeployments, type DaoDeployment } from "./deployment";
import { DAO_EMPTY_SCRIPT_HASH, deriveDaoDisplayGroup, deriveDaoDisplayStatus } from "./domain";
import { readDaoContentBytes } from "./content-bytes";
import { DAO_PINNED_VOTING_SOURCE } from "./provenance";
import { analyzeDaoScript } from "./script-analysis";
import { getDaoDiscussionUrl } from "./read-display";
import type { DaoSnapshot, DaoProposal, DaoProtocolStatus } from "./types";

function daoVotingWindow(epoch: string, deployment: DaoDeployment, voteStart: string) {
  const voteEnd = BigInt(deployment.genesis) + (BigInt(epoch) + 1n) * BigInt(DAO_EPOCH_SECONDS);
  if (voteEnd + BigInt(DAO_EPOCH_SECONDS) > BigInt(DAO_MAX_TIMESTAMP)) throw new DaoFeedError("invalid", "Proposal timing exceeds the supported date range.");
  const voteEndsAt = Number(voteEnd);
  const voteStartsAt = voteEndsAt - DAO_EPOCH_SECONDS + Number(voteStart);
  return { voteStartsAt, voteEndsAt };
}

export function adaptDaoProposal(
  p: DaoProposalWire,
  snapshot: Pick<DaoFeedWire, "chainId" | "block">,
  configuration: DaoFeedWire["deployments"][number]["configuration"],
  deployment: DaoDeployment,
  previous?: { wire: DaoProposalWire; proposal: DaoProposal },
): DaoProposal {
  const type = p.scriptHash === DAO_EMPTY_SCRIPT_HASH ? "signal" : "executable";
  const { voteStartsAt, voteEndsAt } = daoVotingWindow(p.epoch, deployment, configuration.voteStart);
  const protocolStatus = p.status.toLowerCase() as DaoProtocolStatus;
  const displayStatus = deriveDaoDisplayStatus(protocolStatus, type);
  const supported = deployment.supportedExecutors.includes(configuration.executor as Address);
  // A reorg or delayed enrichment can replace bytes without changing the advertised commitment.
  const content = previous && previous.wire.contentBytes === p.contentBytes &&
    previous.proposal.content.digest === p.contentDigest
    ? previous.proposal.content
    : readDaoContentBytes(p.contentBytes, p.contentDigest as Hex);
  const framing = supported ? "supported" : "unsupported";
  const sameScript = previous && previous.proposal.script.hash === p.scriptHash &&
    previous.proposal.script.bytes === p.scriptBytes && previous.proposal.script.framing === framing;
  const discussionUrl = getDaoDiscussionUrl(content.value?.discussionUrl);
  const events: DaoProposal["events"] = p.events.map((e) => ({
    type: e.type,
    log: { ...e.log, blockNumber: BigInt(e.log.blockNumber), blockHash: e.log.blockHash as Hex, transactionHash: e.log.transactionHash as Hex },
    // These are event identities. Transaction sender and current roles are
    // deliberately not used to identify historical callers.
    actor: e.type === "propose" ? p.proposer as Address
      : e.type === "vote" ? e.account as Address
        : e.type === "execute" ? e.executor as Address : null,
    yeaBps: e.type === "vote" ? Number(e.yea) : null,
    direction: e.type === "vote" && e.yea === "10000" ? "yea" : e.type === "vote" && e.yea === "0" ? "nay" : null,
    weight: e.type === "vote" ? BigInt(e.weight) : null,
    reason: e.type === "flag" || e.type === "veto" ? e.reason : null,
  }));
  return {
    ref: { chainId: snapshot.chainId, votingAddress: p.votingAddress as Address, proposalId: BigInt(p.id) },
    proposer: p.proposer as Address,
    votingEpoch: BigInt(p.epoch),
    createdAt: p.events[0].log.timestamp,
    voteStartsAt, voteEndsAt,
    executionStartsAt: type === "signal" ? null : voteEndsAt + Number(configuration.executeDelay),
    executionEndsAt: type === "signal" ? null : voteEndsAt + DAO_EPOCH_SECONDS,
    thresholdBps: Number(p.threshold),
    totalWeight: BigInt(p.votes), yeaWeight: BigInt(p.yea), nayWeight: BigInt(p.votes) - BigInt(p.yea),
    retracted: p.retracted, executed: p.executed, flagged: p.flagged, vetoed: p.vetoed,
    protocolStatus, displayStatus, displayGroup: deriveDaoDisplayGroup(displayStatus, type), type,
    rules: {
      approvalThresholdBps: Number(p.threshold), snapshotThresholdBps: Number(configuration.threshold), thresholdSnapshottedAtCreation: true,
      minimumTurnout: null, passageRequiresPositiveTotal: true, proposalType: type,
      votingPeriodSeconds: DAO_EPOCH_SECONDS - Number(configuration.voteStart),
      executionDelaySeconds: type === "signal" ? null : Number(configuration.executeDelay),
      executionGuard: type === "signal" ? null : configuration.executeGuard ? "guarded" : "permissionless",
      votingAddress: p.votingAddress as Address,
      votingSource: DAO_PINNED_VOTING_SOURCE, votingSourcePath: "contracts/governance/Voting.vy",
      observationBlockNumber: BigInt(snapshot.block.number),
    },
    content,
    discussion: {
      state: discussionUrl ? "unverified" : "unavailable",
      // Canonical content does not verify a live forum topic or ancestry.
      url: discussionUrl,
      title: null, categoryId: null, category: null, categorySlugPath: [],
    },
    script: sameScript ? previous.proposal.script : {
      bytes: p.scriptBytes as Hex | null, hash: p.scriptHash as Hex,
      hashVerified: p.scriptBytes === null ? null : keccak256(p.scriptBytes as Hex) === p.scriptHash,
      framing,
    },
    analysis: sameScript ? previous.proposal.analysis : analyzeDaoScript(p.scriptBytes as Hex | null, supported),
    events,
    moderation: {
      flagReason: events.findLast((e) => e.type === "flag")?.reason ?? null,
      vetoReason: events.findLast((e) => e.type === "veto")?.reason ?? null,
    },
  };
}

/** Preserve the full adapter's deployment and timing checks without decoding content or scripts. */
export function adaptDaoVotingFeed(feed: DaoFeedWire, deployments: readonly DaoDeployment[]) {
  assertDaoDeployments(feed, deployments);
  return {
    generatedAt: new Date(feed.observedAt * 1000).toISOString(),
    canonicalBlock: { timestamp: feed.block.timestamp },
    chainId: feed.chainId,
    contracts: deployments.map(({ votingAddress }) => ({ votingAddress })),
    proposals: feed.proposals.map(p => {
      const deployment = deployments.find(d => d.votingAddress === p.votingAddress)!;
      const { configuration } = feed.deployments.find(d => d.votingAddress === p.votingAddress)!;
      return {
        ref: { chainId: feed.chainId, votingAddress: deployment.votingAddress },
        protocolStatus: p.status.toLowerCase() as DaoProtocolStatus,
        retracted: p.retracted, flagged: p.flagged, vetoed: p.vetoed, executed: p.executed,
        ...daoVotingWindow(p.epoch, deployment, configuration.voteStart),
      };
    }),
  };
}

export function adaptDaoFeed(
  feed: DaoFeedWire,
  deployments: readonly DaoDeployment[],
  previous?: { wire: DaoFeedWire; snapshot: DaoSnapshot } | null,
): DaoSnapshot {
  assertDaoDeployments(feed, deployments);
  return {
    schemaVersion: 2, chainId: feed.chainId,
    generatedAt: new Date(feed.observedAt * 1000).toISOString(),
    canonicalBlock: { number: BigInt(feed.block.number), hash: feed.block.hash as Hex, timestamp: feed.block.timestamp },
    contracts: feed.deployments.map((d) => {
      const trusted = deployments.find((entry) => entry.votingAddress === d.votingAddress)!;
      return {
        votingAddress: trusted.votingAddress,
        voterAddress: d.configuration.voter as Address, executorAddress: d.configuration.executor as Address,
        deploymentBlock: BigInt(trusted.deploymentBlock), active: trusted.active,
      };
    }),
    proposals: feed.proposals.map((p, index) => {
      // Only reuse an exact identity at the same slot of this reader's last accepted publication.
      const prior = previous?.wire.proposals[index];
      const match = prior && prior.id === p.id && prior.votingAddress === p.votingAddress &&
        previous.wire.chainId === feed.chainId;
      return adaptDaoProposal(p, feed,
        feed.deployments.find(d => d.votingAddress === p.votingAddress)!.configuration,
        deployments.find(d => d.votingAddress === p.votingAddress)!,
        match ? { wire: prior, proposal: previous.snapshot.proposals[index] } : undefined);
    }),
  };
}
