"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { AddressLink, TransactionLink } from "@/components/ui/ExplorerLink";
import { UtcTime } from "@/components/ui/UtcTime";
import { IconCopy } from "@/components/icons/IconCopy";
import { IconLinkOut } from "@/components/icons/IconLinkOut";
import { copyTextToClipboard } from "@/lib/clipboard";
import { formatUtcDateTime } from "@/lib/date";
import {
  formatDaoBasisPoints,
  getDaoDiscussionUrl,
  deriveDaoLifecycleFacts,
  parseDaoProposalContent,
  serializeDaoProposalRef,
  type DaoAnalysis,
  type DaoDecodedCall,
  type DaoProposal,
  type DaoProposalReadEnvelope,
  type DaoProposalEvent,
  type DaoVerifiedSource,
} from "@/lib/clients/dao";
import {
  DaoProposalMarkdown,
  DaoProposalMarkdownSource,
} from "../../components/DaoProposalMarkdown";
import { cn } from "@/lib/cn";
import { DaoBreadcrumbs } from "../../components/DaoRouteFrame";
import {
  ProposalHeadingFacts,
  ProposalTiming,
  ProposalVoteSummary,
} from "../../components/ProposalReadPrimitives";
import { daoCopy } from "../../messages";
import { getDaoDisplayTitle } from "@/lib/clients/dao/title-overrides";
import { ProposalTitleCorrection } from "../../components/ProposalTitleCorrection";
import { getDaoSummaryNodeIndex } from "@/lib/clients/dao/content";
import { ProposalVoters } from "../../components/ProposalVoters";
import { isDaoVoteReviewOpen } from "@/lib/clients/dao/participation";
import { ProposalDetailTabs } from "../../components/ProposalDetailTabs";
import { deriveDaoVoterTable } from "@/lib/clients/dao/votes";
import { getDaoCollectiveVoteAddresses } from "@/lib/clients/dao/voter-accounts";
import { isDaoMockRuntimeEnabled } from "@/lib/runtime/features";
import { formatAddress } from "@/lib/format";
import {
  createDaoBoardGroupHref,
  createDaoRootHref,
  resolveDaoProposalOrigin,
} from "../../route-state";

export function ProposalDetail({
  snapshotNotice = null,
  actionPanel = null,
  voterPanel,
  isMock = isDaoMockRuntimeEnabled(),
  envelope,
  hostname,
  now: runtimeNow,
  requestedOrigin = null,
}: {
  snapshotNotice?: React.ReactNode;
  actionPanel?: React.ReactNode;
  voterPanel?: React.ReactNode;
  isMock?: boolean;
  envelope: DaoProposalReadEnvelope;
  hostname?: string;
  now?: number;
  requestedOrigin?: string | null;
}) {
  const { feed, proposal } = envelope;
  const articleRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const header = document.querySelector<HTMLElement>("header.sticky");
    if (!header) return;
    const updateHeight = () => articleRef.current?.style.setProperty("--dao-header-height", `${header.getBoundingClientRect().height}px`);
    updateHeight();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(updateHeight);
    observer?.observe(header);
    window.addEventListener("resize", updateHeight);
    return () => { observer?.disconnect(); window.removeEventListener("resize", updateHeight); };
  }, []);
  const voterCount = useMemo(() => deriveDaoVoterTable(proposal, getDaoCollectiveVoteAddresses(proposal.ref.chainId, isMock)).individualRows.length, [proposal, isMock]);
  const now = runtimeNow ?? feed.canonicalBlock.timestamp;
  const proposalId = proposal.ref.proposalId.toString();
  const parsedContent = proposal.content.value
    ? parseDaoProposalContent(proposal.content.value)
    : null;
  const title = getDaoDisplayTitle(proposal.ref, proposal.content.digest, parsedContent?.title) ?? daoCopy.detail.eyebrow(proposalId);
  const summary = parsedContent?.summary;
  const origin = resolveDaoProposalOrigin(
    requestedOrigin,
    proposal.displayGroup
  );
  const lifecycleFacts = deriveDaoLifecycleFacts(proposal, now);

  return (
    <article ref={articleRef} className="min-w-0 space-y-5">
      <DaoBreadcrumbs
        items={[
          {
            href: createDaoRootHref(hostname),
            label: daoCopy.navigation.proposals,
          },
          {
            href: createDaoBoardGroupHref("/dao", origin, hostname),
            label: daoCopy.board.filters[origin],
          },
          { label: title },
        ]}
      />

      <Card data-testid="dao-proposal-header" className="min-w-0 space-y-4">
        <div className="min-w-0 space-y-2">
          <div className="flex min-w-0 flex-wrap items-start gap-x-3 gap-y-2">
            <p className="inline-flex min-h-6 shrink-0 items-center font-number text-xs font-bold tabular-nums text-text-secondary">
              {daoCopy.detail.eyebrow(proposalId)}
            </p>
            <ProposalHeadingFacts proposal={proposal} />
          </div>
          <div className="flex min-w-0 items-start">
            <h1 className="min-w-0 text-balance text-2xl font-semibold tracking-tight md:text-3xl">
              {title}
            </h1>
            <ProposalTitleCorrection proposal={proposal} originalTitle={parsedContent?.title} />
          </div>
          {summary ? (
            <p className="max-w-[72ch] text-pretty text-base leading-6 text-text-secondary">
              {summary}
            </p>
          ) : null}
        </div>

        <div className="grid min-w-0 items-center gap-x-8 gap-y-2 border-t border-border pt-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2">
            <p className="text-xs font-bold text-text-secondary">
              {daoCopy.detail.proposedBy}
            </p>
            <AddressLink
              address={proposal.proposer}
              variant="compact"
              copyLabel={daoCopy.detail.copyValue(daoCopy.detail.proposedBy)}
            />
          </div>
          <ProposalTiming now={now} proposal={proposal} showExact />
          <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1 sm:col-span-2 xl:col-span-1 xl:justify-end">
            <a
              href="#dao-proposal-votes"
              className="inline-flex min-h-10 items-center rounded text-sm font-bold text-yearn-blue transition-colors hover:text-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-text-primary motion-reduce:transition-none dark:text-blue-300 dark:hover:text-blue-200"
            >
              {daoCopy.voters.viewVotes}
            </a>
            {actionPanel && isDaoVoteReviewOpen(proposal, now) && (
              <a href="#dao-proposal-actions" className="inline-flex min-h-11 items-center rounded text-sm font-bold text-yearn-blue hover:underline focus-visible:ring-2 dark:text-blue-300">
                {daoCopy.voters.jumpToVote}
              </a>
            )}
            <DiscussionLink proposal={proposal} />
          </div>
        </div>
        {snapshotNotice}
        <ContentWarning proposal={proposal} />
      </Card>

      <ProposalDetailTabs
        proposalKey={serializeDaoProposalRef(proposal.ref)}
        voterCount={voterCount}
        labels={daoCopy.detail.tabs}
        sidebar={
          <aside
            className="min-w-0 space-y-5"
            aria-label={daoCopy.detail.actionSidebar}
          >
            <Card className="min-w-0 space-y-5" aria-label={daoCopy.detail.voteResults}>
              <div className="space-y-3">
                <h3 className="text-balance text-xl font-bold md:text-2xl">
                  {daoCopy.detail.voteResults}
                </h3>
                <p className="text-sm font-bold">
                  {lifecycleFacts.voteResult
                    ? daoCopy.detail.voteResult[lifecycleFacts.voteResult]
                    : lifecycleFacts.moderation.kind !== null
                      ? daoCopy.detail.lifecycleFacts.noCommunityResult
                      : daoCopy.detail.lifecycleFacts.notDecided}
                </p>
                <ProposalVoteSummary proposal={proposal} hostname={hostname} />
              </div>

              {proposal.type === "signal" &&
              proposal.displayStatus === "approved" ? (
                <div className="space-y-1 border-t border-border pt-4">
                  <p
                    className="text-lg font-bold text-green-800 dark:text-green-300"
                    data-testid="dao-approved-signal"
                  >
                    {daoCopy.detail.approvedSignal}
                  </p>
                  <p className="text-pretty text-sm font-bold text-text-secondary">
                    {daoCopy.detail.noExecutableActions}
                  </p>
                </div>
              ) : null}

              <ProposalRules proposal={proposal} />
            </Card>
            {actionPanel ? <div id="dao-proposal-actions" className="scroll-mt-24 rounded-box focus:outline-none focus-visible:ring-2 focus-visible:ring-text-primary" tabIndex={-1}>{actionPanel}</div> : null}
          </aside>
        }
        proposal={<>
          <ImmutableContent hostname={hostname} parsed={parsedContent} proposal={proposal} />
          <ProposedActionsSummary proposal={proposal} />
        </>}
        votes={voterPanel ?? <ProposalVoters proposal={proposal} hostname={hostname} isMock={isMock} />}
        details={<>
          <ProposalLifecycle now={now} proposal={proposal} />
          <ExecutionAnalysis proposal={proposal} />
          <TechnicalDetails feed={feed} proposal={proposal} />
        </>}
      />
    </article>
  );
}

function DiscussionLink({ proposal }: { proposal: DaoProposal }) {
  const url = getDaoDiscussionUrl(proposal.discussion.url);
  if (!url) return null;

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={daoCopy.detail.forumAccessibleLabel}
      className="inline-flex min-h-10 w-fit max-w-full shrink-0 items-center gap-1.5 rounded text-sm font-bold text-yearn-blue transition-colors hover:text-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-text-primary motion-reduce:transition-none dark:text-blue-300 dark:hover:text-blue-200"
    >
      <span className="truncate">{daoCopy.detail.discussion}</span>
      <IconLinkOut className="size-3.5 shrink-0" aria-hidden />
    </a>
  );
}

function ContentWarning({ proposal }: { proposal: DaoProposal }) {
  if (proposal.content.state === "available") return null;
  const warning = daoCopy.detail.contentWarnings[proposal.content.state];
  const statusTitle =
    proposal.content.state === "unavailable"
      ? daoCopy.detail.contentUnavailable
      : warning.title;
  return (
    <div
      role="status"
      className="space-y-2 rounded-box bg-red-50 p-4 text-red-950 dark:bg-red-950/40 dark:text-red-100"
    >
      <p className="text-pretty font-bold">{statusTitle}</p>
      <p className="max-w-3xl text-pretty text-sm leading-6">
        {warning.title}. {warning.body}
      </p>
      {proposal.content.error ? (
        <p className="break-words font-number text-xs [overflow-wrap:anywhere]">
          {daoCopy.detail.contentError}: {proposal.content.error}
        </p>
      ) : null}
    </div>
  );
}

function ImmutableContent({
  hostname,
  parsed,
  proposal,
}: {
  hostname?: string;
  parsed: ReturnType<typeof parseDaoProposalContent> | null;
  proposal: DaoProposal;
}) {
  const content = proposal.content.value;
  return (
    <Card className="min-w-0 space-y-5">
      <h2 className="sr-only">{daoCopy.detail.immutableContent}</h2>

      {content && parsed && parsed.errors.length === 0 ? (
        <div className="min-w-0 space-y-6">
          <DaoProposalMarkdown
            context="detail"
            hostname={hostname}
            omitSummary={parsed.ast.children.length > getDaoSummaryNodeIndex(parsed.ast) + 1}
            omitTitle
            parsed={parsed}
          />
          <DaoProposalMarkdownSource source={content.markdown} />
        </div>
      ) : (
        <div className="space-y-2 rounded-box bg-surface-secondary/60 p-4">
          <p className="text-pretty font-bold">
            {proposal.content.state === "invalid"
              ? daoCopy.detail.contentWarnings.invalid.title
              : daoCopy.detail.contentWarnings.unavailable.title}
          </p>
          <p className="text-pretty text-sm leading-6 text-text-secondary">
            {proposal.content.state === "invalid"
              ? daoCopy.detail.contentWarnings.invalid.body
              : daoCopy.detail.contentWarnings.unavailable.body}
          </p>
        </div>
      )}
    </Card>
  );
}

function ProposalRules({ proposal }: { proposal: DaoProposal }) {
  const rules = proposal.rules;
  const threshold = formatDaoBasisPoints(rules.approvalThresholdBps);
  return (
    <details className="group border-t border-border pt-2">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded py-2 text-sm font-bold transition-[color,scale] duration-150 ease-out hover:text-yearn-blue focus:outline-none focus-visible:ring-2 focus-visible:ring-text-primary active:scale-[0.96] motion-reduce:transition-none motion-reduce:active:scale-100 dark:hover:text-blue-300 [&::-webkit-details-marker]:hidden">
        <span>{daoCopy.detail.rules}</span>
        <span
          aria-hidden="true"
          className="text-lg transition-transform duration-150 ease-out group-open:rotate-45 motion-reduce:transition-none"
        >
          +
        </span>
      </summary>
      <div className="min-w-0 space-y-4 pb-2 pt-2">
        <dl className="min-w-0 space-y-3">
          <RuleFact
            label={daoCopy.detail.ruleLabels.threshold}
            value={daoCopy.detail.thresholdOfVotesCast(threshold)}
          />
          <RuleFact label={daoCopy.detail.ruleLabels.snapshotThreshold} value={formatDaoBasisPoints(rules.snapshotThresholdBps)} />
          <RuleFact
            label={daoCopy.detail.ruleLabels.minimumTurnout}
            value={daoCopy.detail.noQuorum}
          />
          <RuleFact
            label={daoCopy.detail.ruleLabels.proposalType}
            value={daoCopy.proposalType[rules.proposalType]}
          />
          <RuleFact
            label={daoCopy.detail.ruleLabels.votingPeriod}
            value={formatRuleDuration(rules.votingPeriodSeconds)}
          />
          <RuleFact
            label={daoCopy.detail.ruleLabels.executionDelay}
            value={
              rules.executionDelaySeconds === null
                ? daoCopy.detail.notApplicable
                : formatRuleDuration(rules.executionDelaySeconds)
            }
          />
          <RuleFact
            label={daoCopy.detail.ruleLabels.executionGuard}
            value={
              rules.executionGuard === null
                ? daoCopy.detail.notApplicable
                : rules.executionGuard === "guarded"
                  ? daoCopy.detail.guardedExecution
                  : daoCopy.detail.permissionlessExecution
            }
          />
          <div className="min-w-0 space-y-1">
            <dt className="text-xs font-bold text-text-secondary">
              {daoCopy.detail.ruleLabels.votingContract}
            </dt>
            <dd className="min-w-0 space-y-2">
              <AddressLink
                address={rules.votingAddress}
                variant="compact"
                copyLabel={daoCopy.detail.copyValue(
                  daoCopy.detail.ruleLabels.votingContract
                )}
                showCopyOnCoarsePointer
              />
              <VerifiedSourceLink source={rules.votingSource} />
            </dd>
          </div>
          <RuleFact
            label={daoCopy.detail.ruleLabels.observationBlock}
            value={rules.observationBlockNumber.toString()}
            numeric
          />
        </dl>
        <div className="space-y-1 border-t border-border pt-3 text-pretty text-xs leading-5 text-text-secondary">
          <p>{daoCopy.detail.thresholdSnapshot}</p>
          <p>{daoCopy.detail.positiveVoteRequired}</p>
        </div>
      </div>
    </details>
  );
}

function RuleFact({
  label,
  numeric = false,
  value,
}: {
  label: string;
  numeric?: boolean;
  value: string;
}) {
  return (
    <div className="min-w-0 space-y-1">
      <dt className="text-xs font-bold text-text-secondary">{label}</dt>
      <dd
        className={cn(
          "break-words text-sm [overflow-wrap:anywhere]",
          numeric && "font-number tabular-nums"
        )}
      >
        {value}
      </dd>
    </div>
  );
}

function formatRuleDuration(seconds: number): string {
  if (seconds % 86_400 === 0) {
    return daoCopy.detail.durationDays(seconds / 86_400);
  }
  return daoCopy.detail.durationHours(seconds / 3_600);
}

function ProposalLifecycle({
  now,
  proposal,
}: {
  now: number;
  proposal: DaoProposal;
}) {
  const facts = deriveDaoLifecycleFacts(proposal, now);
  const moderationLabel =
    facts.moderation.kind === "flagged"
      ? daoCopy.detail.lifecycleFacts.flaggedByOperator
      : facts.moderation.kind === "vetoed"
        ? daoCopy.detail.lifecycleFacts.vetoedByGuardian
        : daoCopy.detail.lifecycleFacts.none;
  const voteResultLabel = facts.voteResult
    ? daoCopy.detail.voteResult[facts.voteResult]
    : facts.moderation.kind !== null
      ? daoCopy.detail.lifecycleFacts.noCommunityResult
      : daoCopy.detail.lifecycleFacts.notDecided;

  return (
    <DetailDisclosure id="dao-proposal-lifecycle" title={daoCopy.detail.lifecycle} description={daoCopy.detail.lifecycleDescription}>
      <dl className="grid min-w-0 gap-4 rounded-box bg-surface-secondary/60 p-4 sm:grid-cols-2">
        <LifecycleFact
          label={daoCopy.detail.lifecycleFacts.status}
          value={daoCopy.detail.protocolStatus[facts.status]}
        />
        <LifecycleFact
          label={daoCopy.detail.lifecycleFacts.voteResult}
          value={voteResultLabel}
        />
        <LifecycleFact
          label={daoCopy.detail.lifecycleFacts.moderation}
          value={moderationLabel}
        />
        <LifecycleFact
          label={daoCopy.detail.lifecycleFacts.execution}
          value={formatExecutionFacts(facts.execution)}
        />
      </dl>

      <ol className="min-w-0 divide-y divide-border" aria-label="Contract schedule">
        <LifecycleRow
          label={daoCopy.detail.lifecycleSteps.proposed}
          value={
            <>
              {daoCopy.detail.createdOn}{" "}
              <UtcTime timestamp={proposal.createdAt} />
            </>
          }
        />
        <LifecycleRow
          label={daoCopy.detail.lifecycleSteps.voting}
          value={
            <>
              <UtcTime timestamp={proposal.voteStartsAt} /> –{" "}
              <UtcTime timestamp={proposal.voteEndsAt} />
            </>
          }
        />
        {proposal.type === "executable" &&
        proposal.executionStartsAt !== null &&
        proposal.executionEndsAt !== null ? (
          <LifecycleRow
            label={daoCopy.detail.lifecycleSteps.execution}
            value={
              <>
                <UtcTime timestamp={proposal.executionStartsAt} /> –{" "}
                <UtcTime timestamp={proposal.executionEndsAt} />
              </>
            }
          />
        ) : null}
      </ol>

      {facts.moderation.kind !== null ? (
        <div className="space-y-2 rounded-box border border-border bg-surface-secondary/40 p-4">
          <p className="text-xs font-bold text-text-secondary">
            {daoCopy.detail.lifecycleFacts.moderationDetails}
          </p>
          <p className="text-pretty text-sm leading-6">
            {formatModerationExplanation(facts, proposal.retracted)}
          </p>
          {facts.moderation.reason ? (
            <p className="break-words text-pretty text-sm font-bold [overflow-wrap:anywhere]">
              {facts.moderation.reason}
            </p>
          ) : null}
        </div>
      ) : null}

      <section className="min-w-0 space-y-3 border-t border-border pt-5">
        <h3 className="text-balance text-base font-bold">
          {daoCopy.detail.recordedEvents}
        </h3>
        <ol className="min-w-0 space-y-3">
          {proposal.events.map((event) => (
            <ProposalEvent
              event={event}
              key={`${event.type}:${event.log.blockNumber.toString()}:${event.log.logIndex}`}
            />
          ))}
        </ol>
      </section>
    </DetailDisclosure>
  );
}

function LifecycleFact({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 space-y-1">
      <dt className="text-xs font-bold text-text-secondary">{label}</dt>
      <dd className="break-words text-sm font-bold [overflow-wrap:anywhere]">
        {value}
      </dd>
    </div>
  );
}

function ProposalEvent({ event }: { event: DaoProposalEvent }) {
  return (
    <li className="min-w-0 space-y-3 rounded-box border border-border p-4">
      <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 font-number text-sm font-bold tabular-nums">
        <span>
          {daoCopy.detail.eventVerbs[event.type]}{" "}
          <UtcTime
            timestamp={event.log.timestamp}
            fallback={daoCopy.detail.timeUnavailable}
          />
        </span>
        {event.log.transactionHash ? (
          <>
            <span aria-hidden="true">·</span>
            <TransactionLink
              hash={event.log.transactionHash}
              label={daoCopy.detail.viewTransaction}
              variant="compact"
              copyLabel={daoCopy.detail.copyValue(
                daoCopy.detail.viewTransaction
              )}
            />
          </>
        ) : null}
      </div>
      <div className="grid min-w-0 gap-1 sm:grid-cols-[9rem_minmax(0,1fr)] sm:items-center">
        <span className="text-xs font-bold text-text-secondary">
          {getEventActorLabel(event)}
        </span>
        {event.actor ? <AddressLink
          address={event.actor}
          variant="compact"
          copyLabel={daoCopy.detail.copyValue(getEventActorLabel(event))}
          showCopyOnCoarsePointer
        /> : <span className="text-sm text-text-secondary">{daoCopy.detail.unavailableValue}</span>}
      </div>
      {event.type === "vote" ? <div className="min-w-0 space-y-1 text-xs text-text-secondary">
        <p className="break-all font-number tabular-nums">{daoCopy.detail.eventWeight}: {event.weight?.toString() ?? daoCopy.detail.unavailableValue}</p>
        <p className="font-number tabular-nums">{daoCopy.detail.eventYea}: {event.yeaBps === null ? daoCopy.detail.unavailableValue : formatDaoBasisPoints(event.yeaBps)}</p>
        <p>{daoCopy.detail.replacementVotes}</p>
      </div> : null}
      {event.reason ? (
        <p className="break-words text-pretty text-sm text-text-secondary [overflow-wrap:anywhere]">
          {event.reason}
        </p>
      ) : null}
      {!event.log.transactionHash ? (
        <p className="text-sm font-bold text-text-secondary">
          {daoCopy.detail.transactionUnavailable}
        </p>
      ) : null}
    </li>
  );
}

function getEventActorLabel(event: DaoProposalEvent): string {
  return daoCopy.detail.eventActors[event.type];
}

function formatExecutionFacts(
  execution: ReturnType<typeof deriveDaoLifecycleFacts>["execution"]
): string {
  const state = daoCopy.detail.lifecycleFacts[execution.state === "no_actions"
    ? "noExecutableActions"
    : execution.state === "scheduled"
      ? "executionScheduled"
      : execution.state];
  if (execution.guard === null || execution.state === "no_actions") return state;
  const guard =
    execution.guard === "guarded"
      ? daoCopy.detail.lifecycleFacts.guarded
      : daoCopy.detail.lifecycleFacts.permissionless;
  return `${state} · ${guard}`;
}

function formatModerationExplanation(
  facts: ReturnType<typeof deriveDaoLifecycleFacts>,
  retracted: boolean,
): string {
  if (facts.moderation.kind === "flagged") {
    return daoCopy.detail.moderationExplanation.flagged;
  }
  if (retracted) return daoCopy.detail.moderationExplanation.retractedVeto;
  return facts.moderation.votingAvailable
    ? daoCopy.detail.moderationExplanation.postVoteVetoOpen
    : daoCopy.detail.moderationExplanation.postVoteVetoClosed;
}

function LifecycleRow({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <li className="grid min-w-0 gap-1 py-4 first:pt-0 last:pb-0 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-4">
      <span className="text-xs font-bold text-text-secondary">{label}</span>
      <span className="min-w-0 break-words font-number text-sm tabular-nums [overflow-wrap:anywhere]">
        {value}
      </span>
    </li>
  );
}

function ExecutionAnalysis({ proposal }: { proposal: DaoProposal }) {
  return (
    <DetailDisclosure id="dao-proposal-script" title={daoCopy.detail.analysis} description={daoCopy.detail.analysisDescription}>
      {proposal.type === "signal" ? <p>{daoCopy.detail.signalAnalysis}</p> : null}
      <ScriptIntegrity proposal={proposal} />
      {proposal.analysis.error ? <p className="break-words text-sm text-text-secondary [overflow-wrap:anywhere]">{proposal.analysis.error}</p> : null}
      <DecodedCalls analysis={proposal.analysis} />
    </DetailDisclosure>
  );
}

function ProposedActionsSummary({ proposal }: { proposal: DaoProposal }) {
  if (proposal.type !== "executable") return null;
  const calls = proposal.analysis.calls;
  return (
    <Card className="min-w-0 space-y-3">
      <h2 className="text-balance text-xl font-bold">{daoCopy.detail.proposedActions}</h2>
      <ScriptIntegrity proposal={proposal} />
      {calls.length > 0 ? (
        <ol className="min-w-0 space-y-2">
          {calls.slice(0, 3).map((call) => (
            <li key={`${call.index}:${call.target}`} className="flex min-w-0 items-start gap-3 text-sm">
              <span className="shrink-0 font-number tabular-nums text-text-tertiary">{call.index + 1}.</span>
              <span className="min-w-0 break-words [overflow-wrap:anywhere]">
                <span className="font-bold">{call.contractName ?? formatAddress(call.target)}</span>
                <span className="text-text-secondary"> · {call.functionSignature ?? daoCopy.detail.unknownCall}</span>
              </span>
            </li>
          ))}
        </ol>
      ) : <p className="text-sm text-text-secondary">{proposal.analysis.error || proposal.script.hashVerified !== true ? daoCopy.detail.actionsUnavailable : daoCopy.detail.noExecutableActions}</p>}
      {calls.length > 3 ? <p className="text-xs text-text-secondary">{daoCopy.detail.moreActions(calls.length - 3)}</p> : null}
      <a href="#dao-proposal-script" className="inline-flex min-h-10 items-center rounded text-sm font-bold text-yearn-blue hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-text-primary dark:text-blue-300">
        {daoCopy.detail.reviewScript}<span aria-hidden className="ml-1.5">→</span>
      </a>
    </Card>
  );
}

function DetailDisclosure({ id, title, description, children }: { id: string; title: string; description: string; children: React.ReactNode }) {
  return (
    <Card id={id} className="min-w-0 scroll-mt-[calc(var(--dao-header-height,4rem)+var(--dao-detail-tabs-height,3.5rem)+1rem)] p-0">
      <details className="group/detail min-w-0">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-box px-6 py-4 transition-[background-color] duration-150 ease-out hover:bg-surface-secondary/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-text-primary motion-reduce:transition-none [&::-webkit-details-marker]:hidden">
          <div className="min-w-0">
            <h2 className="text-balance text-base font-bold">{title}</h2>
            <p className="mt-1 text-pretty text-xs text-text-secondary">{description}</p>
          </div>
          <span aria-hidden className="shrink-0 text-xl group-open/detail:rotate-45">+</span>
        </summary>
        <div className="min-w-0 space-y-5 border-t border-border p-6">{children}</div>
      </details>
    </Card>
  );
}

function ScriptIntegrity({ proposal }: { proposal: DaoProposal }) {
  const state = proposal.script.hashVerified;
  return (
    <p
      role={state === false ? "alert" : "status"}
      className={cn(
        "text-pretty text-sm font-bold",
        state === false
          ? "text-error-700 dark:text-red-300"
          : state === true
            ? "text-success-700 dark:text-green-300"
            : "text-text-secondary"
      )}
    >
      {state === true
        ? daoCopy.detail.scriptHashVerified
        : state === false
          ? daoCopy.detail.scriptHashMismatch
          : daoCopy.detail.scriptUnavailable}
    </p>
  );
}

function DecodedCalls({ analysis }: { analysis: DaoAnalysis }) {
  if (analysis.calls.length === 0) return null;
  return (
    <section className="min-w-0 space-y-3 border-t border-border pt-5">
      <h4 className="text-balance text-base font-bold">
        {daoCopy.detail.orderedCalls}
      </h4>
      {analysis.calls.some((call) => call.decodeStatus !== "verified") ? (
        <p className="text-pretty text-sm leading-6 text-text-secondary">
          {daoCopy.detail.rawCallsExplanation}
        </p>
      ) : null}
      <ol className="min-w-0 space-y-3">
        {analysis.calls.map((call) => (
          <DecodedCall
            key={`${call.index}:${call.offset}:${call.target}`}
            call={call}
          />
        ))}
      </ol>
    </section>
  );
}

function DecodedCall({ call }: { call: DaoDecodedCall }) {
  const stateLabel =
    call.decodeStatus === "verified"
      ? daoCopy.detail.verifiedDecoding
      : call.decodeStatus === "unknown"
        ? daoCopy.detail.unknownCall
        : daoCopy.detail.failedDecoding;
  return (
    <li className="min-w-0 space-y-3 rounded-box bg-surface-secondary/60 p-4">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-2">
        <p className="font-number text-xs font-bold tabular-nums text-text-secondary">
          {daoCopy.detail.callNumber(call.index + 1)}
        </p>
        <Badge
          variant={call.decodeStatus === "failed" ? "warning" : "neutral"}
          className="font-sans"
        >
          {stateLabel}
        </Badge>
      </div>
      <dl className="grid min-w-0 gap-4 sm:grid-cols-2">
        {call.contractName ? (
          <TechnicalFact label={daoCopy.detail.targetContract} value={call.contractName} />
        ) : null}
        <div className="min-w-0 space-y-1 sm:col-span-2">
          <dt className="text-xs font-bold text-text-secondary">
            {daoCopy.detail.target}
          </dt>
          <dd className="min-w-0">
            <AddressLink
              address={call.target}
              label={call.target}
              className="font-number"
              variant="compact"
              copyLabel={daoCopy.detail.copyValue(daoCopy.detail.target)}
              showCopyOnCoarsePointer
            />
          </dd>
        </div>
        {call.functionSignature ? (
          <TechnicalFact label={daoCopy.detail.function} value={call.functionSignature} code />
        ) : null}
        {call.verifiedSource ? <div className="min-w-0 space-y-1">
          <dt className="text-xs font-bold text-text-secondary">
            {daoCopy.detail.verifiedSource}
          </dt>
          <dd className="min-w-0">
            <VerifiedSourceLink source={call.verifiedSource} />
          </dd>
        </div> : null}
        {call.verifiedSource?.revision ? (
          <TechnicalFact
            label={daoCopy.detail.sourceRevision}
            value={call.verifiedSource.revision}
            code
          />
        ) : null}
        {call.sourcePath ? (
          <TechnicalFact
            label={daoCopy.detail.sourcePath}
            value={call.sourcePath}
            code
          />
        ) : null}
        {call.arguments.length > 0 ? (
          <TechnicalFact
            label={daoCopy.detail.arguments}
            value={call.arguments
              .map(
                (argument) =>
                  `${argument.name} (${argument.type}): ${argument.value}`
              )
              .join("\n")}
            code
          />
        ) : null}
      </dl>
      <details className="group/call min-w-0 border-t border-border">
        <summary className="flex min-h-10 cursor-pointer list-none items-center justify-between gap-3 rounded text-sm font-bold text-text-secondary focus:outline-none focus-visible:ring-2 focus-visible:ring-text-primary [&::-webkit-details-marker]:hidden">
          <span>{daoCopy.detail.callData}</span>
          <span className="ml-auto font-number text-xs tabular-nums">{daoCopy.detail.bytes(call.calldataBytes)}</span>
          <span aria-hidden="true" className="text-lg group-open/call:rotate-45">+</span>
        </summary>
        <dl className="grid min-w-0 gap-4 pt-2 sm:grid-cols-2">
          <TechnicalFact
            label={daoCopy.detail.selector}
            value={call.selector ?? daoCopy.detail.noSelector}
            code
          />
          <TechnicalFact
            label={daoCopy.detail.calldata}
            value={call.calldata}
            code
            fullWidth
          />
        </dl>
      </details>
    </li>
  );
}

function VerifiedSourceLink({ source }: { source: DaoVerifiedSource }) {
  return (
    <a
      href={source.url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-10 max-w-full items-center gap-1.5 rounded text-sm font-bold text-yearn-blue transition-[color,scale] duration-150 ease-out hover:text-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-text-primary active:scale-[0.96] motion-reduce:transition-none motion-reduce:active:scale-100 dark:text-blue-300 dark:hover:text-blue-200"
    >
      <span className="min-w-0 break-words [overflow-wrap:anywhere]">
        {source.label}
      </span>
      <IconLinkOut className="size-3.5 shrink-0" aria-hidden />
    </a>
  );
}

function TechnicalDetails({
  feed,
  proposal,
}: {
  feed: DaoProposalReadEnvelope["feed"];
  proposal: DaoProposal;
}) {
  const contract = feed.contracts.find(
    (entry) =>
      entry.votingAddress.toLowerCase() ===
      proposal.ref.votingAddress.toLowerCase()
  );
  const proposeEvent = proposal.events.find((event) => event.type === "propose");
  return (
    <Card id="dao-proposal-technical" className="min-w-0 scroll-mt-[calc(var(--dao-header-height,4rem)+var(--dao-detail-tabs-height,3.5rem)+1rem)] p-0">
      <details className="group min-w-0">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-box px-6 py-4 transition-[background-color] duration-150 ease-out hover:bg-surface-secondary/50 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-text-primary motion-reduce:transition-none [&::-webkit-details-marker]:hidden">
          <span className="min-w-0">
            <span className="block text-balance font-bold">
              {daoCopy.detail.technicalDetails}
            </span>
            <span className="mt-1 block text-pretty text-xs font-normal text-text-secondary">
              {daoCopy.detail.technicalSummary}
            </span>
          </span>
          <span
            aria-hidden="true"
            className="shrink-0 text-xl transition-transform duration-150 ease-out group-open:rotate-45 motion-reduce:transition-none"
          >
            +
          </span>
        </summary>

        <dl className="min-w-0 divide-y divide-border border-t border-border px-6 pb-2">
          <TechnicalDetailRow
            label={daoCopy.detail.chainId}
            value={proposal.ref.chainId.toString()}
          />
          <TechnicalLinkRow
            label={daoCopy.detail.votingContract}
            value={proposal.ref.votingAddress}
            kind="address"
          />
          <TechnicalLinkRow
            label={daoCopy.detail.voterContract}
            value={contract?.voterAddress ?? null}
            kind="address"
          />
          <TechnicalLinkRow
            label={daoCopy.detail.executorContract}
            value={contract?.executorAddress ?? null}
            kind="address"
          />
          <TechnicalDetailRow
            label={daoCopy.detail.proposalIdentity}
            value={serializeDaoProposalRef(proposal.ref)}
            copy
          />
          <TechnicalLinkRow
            label={daoCopy.detail.creationTransaction}
            value={proposeEvent?.log.transactionHash ?? null}
            kind="transaction"
          />
          <TechnicalDetailRow
            label={daoCopy.detail.creationBlock}
            value={
              proposeEvent?.log.blockNumber.toString() ??
              daoCopy.detail.unavailableValue
            }
          />
          <TechnicalDetailRow
            label={daoCopy.detail.rawStatus}
            value={proposal.protocolStatus.toUpperCase()}
          />
          <TechnicalDetailRow
            label={daoCopy.detail.contentCid}
            value={proposal.content.cid ?? daoCopy.detail.unavailableValue}
            copy={proposal.content.cid !== null}
          />
          <TechnicalDetailRow
            label={daoCopy.detail.contentDigest}
            value={proposal.content.digest}
            copy
          />
          <TechnicalDetailRow
            label={daoCopy.detail.scriptHash}
            value={proposal.script.hash}
            copy
          />
          <TechnicalDetailRow
            label={daoCopy.detail.scriptBytes}
            value={proposal.script.bytes ?? daoCopy.detail.unavailableValue}
            copy={proposal.script.bytes !== null}
          />
          <TechnicalDetailRow
            label={daoCopy.detail.sourceRevision}
            value={
              proposal.rules.votingSource.revision ??
              daoCopy.detail.unavailableValue
            }
          />
          <TechnicalDetailRow
            label={daoCopy.detail.sourcePath}
            value={proposal.rules.votingSourcePath}
          />
          <TechnicalDetailRow
            label={daoCopy.detail.ruleLabels.observationBlock}
            value={proposal.rules.observationBlockNumber.toString()}
          />
          <TechnicalDetailRow
            label={daoCopy.detail.feedSnapshotBlock}
            value={
              feed.canonicalBlock.number.toString()
            }
          />
          <TechnicalDetailRow
            label={daoCopy.detail.feedSnapshotTime}
            value={formatUtcDateTime(feed.canonicalBlock.timestamp)}
          />
        </dl>
        <section className="min-w-0 space-y-4 border-t border-border px-6 py-5">
          <h3 className="text-balance text-base font-bold">
            {daoCopy.detail.eventProvenance}
          </h3>
          <ol className="min-w-0 space-y-4">
            {proposal.events.map((event) => (
              <TechnicalEvent
                event={event}
                key={`${event.type}:${event.log.blockNumber.toString()}:${event.log.logIndex}`}
              />
            ))}
          </ol>
        </section>
      </details>
    </Card>
  );
}

function TechnicalEvent({ event }: { event: DaoProposalEvent }) {
  return (
    <li className="min-w-0 overflow-hidden rounded-box border border-border">
      <h4 className="border-b border-border bg-surface-secondary/50 px-4 py-3 text-sm font-bold">
        {daoCopy.detail.eventVerbs[event.type]}
      </h4>
      <dl className="min-w-0 divide-y divide-border px-4">
        <TechnicalDetailRow
          label={daoCopy.detail.creationBlock}
          value={event.log.blockNumber.toString()}
        />
        <TechnicalDetailRow
          label={daoCopy.detail.eventBlockHash}
          value={event.log.blockHash}
        />
        <TechnicalDetailRow
          label={daoCopy.detail.eventBlockTime}
          value={formatUtcDateTime(
            event.log.timestamp,
            daoCopy.detail.timeUnavailable
          )}
        />
        <TechnicalLinkRow
          label={daoCopy.detail.viewTransaction}
          value={event.log.transactionHash}
          kind="transaction"
        />
        <TechnicalDetailRow
          label={daoCopy.detail.eventTransactionIndex}
          value={event.log.transactionIndex.toString()}
        />
        <TechnicalDetailRow
          label={daoCopy.detail.eventLogIndex}
          value={event.log.logIndex.toString()}
        />
      </dl>
    </li>
  );
}

function TechnicalDetailRow({
  copy = false,
  label,
  value,
}: {
  copy?: boolean;
  label: string;
  value: string;
}) {
  return (
    <div className="grid min-w-0 gap-2 py-4 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-center">
      <dt className="text-xs font-bold text-text-secondary">{label}</dt>
      <dd className="min-w-0">
        {copy ? (
          <CopyableValue label={label} value={value} />
        ) : (
          <code className="block max-w-full whitespace-pre-wrap break-all font-number text-xs tabular-nums">
            {value}
          </code>
        )}
      </dd>
    </div>
  );
}

function TechnicalLinkRow({
  kind,
  label,
  value,
}: {
  kind: "address" | "transaction";
  label: string;
  value: string | null;
}) {
  return (
    <div className="grid min-w-0 gap-2 py-4 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-center">
      <dt className="text-xs font-bold text-text-secondary">{label}</dt>
      <dd className="min-w-0">
        {value ? (
          kind === "address" ? (
            <AddressLink
              address={value}
              variant="compact"
              copyLabel={daoCopy.detail.copyValue(label)}
              showCopyOnCoarsePointer
            />
          ) : (
            <TransactionLink
              hash={value}
              variant="compact"
              copyLabel={daoCopy.detail.copyValue(label)}
            />
          )
        ) : (
          <span className="text-sm text-text-secondary">
            {daoCopy.detail.unavailableValue}
          </span>
        )}
      </dd>
    </div>
  );
}

function CopyableValue({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  const resetTimer = useRef<number | undefined>(undefined);

  useEffect(
    () => () => {
      if (resetTimer.current) window.clearTimeout(resetTimer.current);
    },
    [],
  );
  const statusId = useId();

  const copy = async () => {
    const didCopy = await copyTextToClipboard(value);
    if (!didCopy) return;
    setCopied(true);
    if (resetTimer.current) window.clearTimeout(resetTimer.current);
    resetTimer.current = window.setTimeout(() => setCopied(false), 1_200);
  };

  return (
    <div className="flex min-w-0 items-start gap-2">
      <code className="max-h-40 min-w-0 flex-1 overflow-auto whitespace-pre-wrap break-all rounded-box bg-surface-secondary/60 p-2 font-number text-xs tabular-nums">
        {value}
      </code>
      <button
        type="button"
        onClick={() => {
          void copy();
        }}
        aria-describedby={statusId}
        aria-label={daoCopy.detail.copyValue(label)}
        title={
          copied
            ? daoCopy.detail.copiedValue(label)
            : daoCopy.detail.copyValue(label)
        }
        className="inline-flex size-10 shrink-0 items-center justify-center rounded-box text-text-secondary transition-[background-color,color,scale] duration-150 ease-out hover:bg-surface-secondary hover:text-text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-text-primary active:scale-[0.96] motion-reduce:transition-none motion-reduce:active:scale-100"
      >
        <IconCopy className="size-4" aria-hidden />
      </button>
      <span id={statusId} role="status" aria-live="polite" className="sr-only">
        {copied ? daoCopy.detail.copiedValue(label) : ""}
      </span>
    </div>
  );
}

function TechnicalFact({
  code = false,
  fullWidth = false,
  label,
  numeric = false,
  value,
}: {
  code?: boolean;
  fullWidth?: boolean;
  label: string;
  numeric?: boolean;
  value: string;
}) {
  return (
    <div className={cn("min-w-0 space-y-1", fullWidth && "sm:col-span-2")}>
      <dt className="text-xs font-bold text-text-secondary">{label}</dt>
      <dd
        className={cn(
          "min-w-0 whitespace-pre-wrap break-words text-sm [overflow-wrap:anywhere]",
          (code || numeric) && "font-number tabular-nums",
          code && "rounded-box bg-surface p-2 text-xs"
        )}
      >
        {value}
      </dd>
    </div>
  );
}
