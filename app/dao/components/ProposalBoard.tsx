"use client";

import { type ReactNode, useMemo, useState } from "react";
import Link from "next/link";
import { IconLinkOut } from "@/components/icons/IconLinkOut";
import { AddressLink } from "@/components/ui/ExplorerLink";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Tabs } from "@/components/ui/Tabs";
import { UtcTime } from "@/components/ui/UtcTime";
import type {
  DaoDisplayGroup,
  DaoProposal,
} from "@/lib/clients/dao";
import { getDaoDiscussionUrl, parseDaoProposalContent, serializeDaoProposalRef } from "@/lib/clients/dao";
import { isDaoVoteReviewOpen, type DaoWalletParticipation, type DaoParticipationMap } from "@/lib/clients/dao/participation";
import { DaoWalletAction } from "./DaoWalletAction";
import { cn } from "@/lib/cn";
import {
  createDaoProposalHref,
  DAO_BOARD_GROUPS,
  parseDaoBoardGroup,
  type DaoBoardGroupCounts,
} from "../route-state";
import { daoCopy } from "../messages";
import { getDaoDisplayTitle } from "@/lib/clients/dao/title-overrides";
import { ProposalTitleCorrection } from "./ProposalTitleCorrection";
import styles from "./ProposalBoard.module.css";
import {
  ProposalHeadingFacts,
  ProposalTiming,
  ProposalVoteSummary,
} from "./ProposalReadPrimitives";

export function ProposalBoard({
  hostname,
  now,
  onSelectGroup,
  onSearch,
  proposals,
  currentHref,
  snapshotNotice = null,
  participation = {},
}: {
  hostname?: string;
  now: number;
  onSearch?: (value: string) => void;
  onSelectGroup?: (group: DaoDisplayGroup) => void;
  proposals: DaoProposal[];
  currentHref?: string;
  snapshotNotice?: ReactNode;
  participation?: DaoParticipationMap;
}) {
  const { counts, earliestUpcomingVote } = useMemo(() => {
    const counts: DaoBoardGroupCounts = { active: 0, closed: 0, upcoming: 0 };
    let earliestUpcomingVote: number | null = null;
    for (const proposal of proposals) {
      counts[proposal.displayGroup]++;
      if (proposal.displayGroup === "upcoming") {
        earliestUpcomingVote = Math.min(earliestUpcomingVote ?? Infinity, proposal.voteStartsAt);
      }
    }
    return { counts, earliestUpcomingVote };
  }, [proposals]);
  const routeGroup = useMemo(() => parseDaoBoardGroup(currentHref ?? "/dao", counts), [currentHref, counts]);
  const [localGroup, setLocalGroup] = useState<DaoDisplayGroup>(routeGroup);
  const filter = currentHref === undefined ? localGroup : routeGroup;
  const selectGroup = (group: DaoDisplayGroup) => {
    if (currentHref === undefined) setLocalGroup(group);
    onSelectGroup?.(group);
  };
  const [localSearch, setLocalSearch] = useState("");
  const search = onSearch && currentHref ? new URL(currentHref, "https://dao.yearn.fi").searchParams.get("q") ?? "" : localSearch;
  const query = search.trim().toLowerCase();
  const setSearch = onSearch ?? setLocalSearch;
  const filteredProposals = useMemo(
    () => proposals.filter(proposal => {
      if (proposal.displayGroup !== filter) return false;
      if (!query) return true;
      const title = proposal.content.value ? parseDaoProposalContent(proposal.content.value).title : undefined;
      const displayTitle = getDaoDisplayTitle(proposal.ref, proposal.content.digest, title);
      return [displayTitle, title, proposal.proposer, "#" + proposal.ref.proposalId.toString()]
        .some(value => value?.toLowerCase().includes(query));
    })
      .sort((left, right) => left.ref.proposalId > right.ref.proposalId ? -1 : 1),
    [filter, proposals, query]
  );

  return (
    <section aria-label={daoCopy.board.title} className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="max-w-full overflow-x-auto pb-1">
          <Tabs
            aria-label={daoCopy.board.filterLabel}
            activeTab={filter}
            onChange={(nextFilter) => {
              if (DAO_BOARD_GROUPS.some((group) => group === nextFilter)) {
                selectGroup(nextFilter as DaoDisplayGroup);
              }
            }}
            getPanelId={(id) => `dao-proposals-${id}`}
            getTabId={(id) => `dao-proposals-${id}-tab`}
            className={styles.filterTabs}
            tabs={DAO_BOARD_GROUPS.map((group) => ({
              id: group,
              label: daoCopy.board.filters[group],
              badge: (
                <span className="font-number text-[11px] tabular-nums">
                  {counts[group]}
                </span>
              ),
            }))}
          />
        </div>
        <input
          type="search"
          aria-label={daoCopy.board.search}
          placeholder={daoCopy.board.search}
          value={search}
          onChange={event => setSearch(event.currentTarget.value)}
          className="min-h-11 w-full min-w-0 rounded-box border border-border bg-surface px-3 text-base focus-visible:ring-2 sm:w-72"
        />
      </div>

      <div
        id={`dao-proposals-${filter}`}
        role="tabpanel"
        aria-labelledby={`dao-proposals-${filter}-tab`}
        tabIndex={0}
        className="min-w-0 rounded-box focus:outline-none focus-visible:ring-2 focus-visible:ring-text-primary focus-visible:ring-offset-2 focus-visible:ring-offset-app"
      >
        <p className="sr-only" aria-live="polite">
          {daoCopy.board.filteredCount(
            filteredProposals.length,
            daoCopy.board.filters[filter]
          )}
        </p>
        {filteredProposals.length > 0 ? (
          <Card className="min-w-0 divide-y divide-border p-0">
            {filteredProposals.map((proposal) => (
              <ProposalBoardRow
                key={`${proposal.ref.votingAddress}:${proposal.ref.proposalId.toString()}`}
                now={now}
                proposal={proposal}
                origin={filter}
                hostname={hostname}
                participation={participation[serializeDaoProposalRef(proposal.ref)]}
              />
            ))}
            {snapshotNotice ? <div className="px-4 py-2 md:px-5">{snapshotNotice}</div> : null}
          </Card>
        ) : query ? (
          <Card className="space-y-3">
            <p>{daoCopy.board.noMatches(daoCopy.board.filters[filter])}</p>
            <Button variant="secondary" size="sm" onClick={() => setSearch("")}>{daoCopy.board.clearSearch}</Button>
            {snapshotNotice}
          </Card>
        ) : (
          <FilteredEmptyState
            counts={counts}
            earliestUpcomingVote={earliestUpcomingVote}
            filter={filter}
            onSelect={selectGroup}
            snapshotNotice={snapshotNotice}
          />
        )}
      </div>
    </section>
  );
}

function ProposalBoardRow({
  hostname,
  now,
  origin,
  proposal,
  participation,
}: {
  hostname?: string;
  now: number;
  origin: DaoDisplayGroup;
  proposal: DaoProposal;
  participation?: DaoWalletParticipation;
}) {
  const proposalId = proposal.ref.proposalId.toString();
  const content = proposal.content.value;
  const originalTitle = useMemo(() => content ? parseDaoProposalContent(content).title : undefined, [content]);
  const title = getDaoDisplayTitle(proposal.ref, proposal.content.digest, originalTitle) ?? daoCopy.detail.eyebrow(proposalId);
  const proposalHref = createDaoProposalHref(proposalId, origin, hostname, proposal.ref);

  return (
    <article
      aria-labelledby={`dao-proposal-${proposalId}-title`}
      className="relative min-w-0 cursor-pointer p-4 transition-[background-color] duration-150 ease-out first:rounded-t-box last:rounded-b-box hover:bg-surface-secondary/40 motion-reduce:transition-none md:p-5"
    >
      <div className={cn("grid min-w-0 gap-5 lg:items-center", participation
        ? "lg:grid-cols-[minmax(0,1fr)_8rem_minmax(14rem,18rem)]"
        : "lg:grid-cols-[minmax(0,1fr)_minmax(15rem,21rem)]")}>
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <ProposalHeadingFacts proposal={proposal} />
          </div>

          <div className="min-w-0 space-y-1.5">
            <p className="break-words font-number text-xs font-bold tabular-nums text-text-secondary [overflow-wrap:anywhere]">
              {daoCopy.detail.eyebrow(proposalId)}
            </p>
            <div className="flex min-w-0 items-start">
              <h3
                id={`dao-proposal-${proposalId}-title`}
                className="min-w-0 text-balance text-lg font-bold md:text-xl"
              >
                <Link
                  href={proposalHref}
                  aria-label={daoCopy.board.proposalLink(proposalId, title)}
                  className="inline-flex min-h-10 max-w-full items-center rounded py-1 text-left transition-[color] duration-150 ease-out hover:text-yearn-blue focus:outline-none focus-visible:after:absolute focus-visible:after:inset-0 focus-visible:after:rounded-box focus-visible:after:ring-2 focus-visible:after:ring-text-primary focus-visible:after:ring-offset-2 focus-visible:after:ring-offset-app after:absolute after:inset-0 after:rounded-box after:content-[''] motion-reduce:transition-none dark:hover:text-blue-300"
                >
                  <span className="break-words [overflow-wrap:anywhere]">{title}</span>
                </Link>
              </h3>
              <ProposalTitleCorrection proposal={proposal} originalTitle={originalTitle} />
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-2 text-xs text-text-secondary sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4">
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <span className="shrink-0">{daoCopy.board.proposer}</span>
              <AddressLink
                address={proposal.proposer}
                variant="compact"
                copyLabel={daoCopy.detail.copyValue(daoCopy.board.proposer)}
                className="relative z-10 min-w-0"
              />
            </span>
            <DiscussionState proposal={proposal} />
          </div>

          <ProposalWarnings proposal={proposal} />
        </div>

        <DaoWalletAction participation={participation} votingOpen={isDaoVoteReviewOpen(proposal, now)} href={`${proposalHref}#dao-proposal-actions`} />
        <div data-testid="dao-proposal-results" className={cn("min-w-0 space-y-3 border-t border-border pt-4 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0", participation && "lg:col-start-3")}>
          <ProposalTiming now={now} proposal={proposal} />
          {proposal.displayStatus !== "discussion" && <ProposalVoteSummary compact proposal={proposal} />}
          {proposal.type === "signal" &&
          proposal.displayStatus === "approved" ? (
            <p className="text-pretty text-xs font-bold text-text-secondary">
              {daoCopy.board.noExecutableActions}
            </p>
          ) : null}
        </div>
      </div>
    </article>
  );
}

function DiscussionState({ proposal }: { proposal: DaoProposal }) {
  const url = useMemo(() => getDaoDiscussionUrl(proposal.discussion.url), [proposal.discussion.url]);
  if (!url) return null;
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={daoCopy.detail.forumAccessibleLabel}
      className="relative z-10 inline-flex min-h-10 w-fit items-center gap-1.5 rounded font-bold text-yearn-blue transition-colors hover:text-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-text-primary motion-reduce:transition-none dark:text-blue-300 dark:hover:text-blue-200"
    >
      {daoCopy.detail.discussion}
      <IconLinkOut className="size-3.5 shrink-0" aria-hidden />
    </a>
  );
}

function ProposalWarnings({ proposal }: { proposal: DaoProposal }) {
  if (proposal.content.state === "available") return null;
  return (
    <p
      role="status"
      className="max-w-2xl text-pretty text-xs font-bold text-error-700 dark:text-red-300"
    >
      {proposal.content.state === "unavailable"
        ? daoCopy.board.contentUnavailable
        : daoCopy.board.contentInvalid}
    </p>
  );
}

function FilteredEmptyState({
  counts,
  earliestUpcomingVote,
  filter,
  onSelect,
  snapshotNotice,
}: {
  counts: Record<DaoDisplayGroup, number>;
  earliestUpcomingVote: number | null;
  filter: DaoDisplayGroup;
  onSelect: (filter: DaoDisplayGroup) => void;
  snapshotNotice: ReactNode;
}) {
  const empty = daoCopy.board.emptyByFilter[filter];
  return (
    <Card variant="flat" className="space-y-4">
      <h3 className="text-balance text-lg font-bold">{empty.title}</h3>
      <p className="max-w-2xl text-pretty text-sm leading-6 text-text-secondary">
        {empty.body}
      </p>
      {filter === "active" ? (
        <>
          {earliestUpcomingVote !== null ? (
            <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-pretty text-sm text-text-secondary">
              <span className="font-bold text-text-primary">
                {daoCopy.board.nextScheduledVote}
              </span>
              <UtcTime
                timestamp={earliestUpcomingVote}
                className="font-number tabular-nums"
              />
            </p>
          ) : null}
          <div
            role="group"
            className="flex flex-wrap gap-2"
            aria-label={daoCopy.board.otherFilterActions}
          >
            {(["upcoming", "closed"] as const).map((group) => (
              <Button
                key={group}
                type="button"
                variant="secondary"
                size="sm"
                className="min-h-11 motion-reduce:transition-none motion-reduce:active:scale-100"
                aria-label={daoCopy.board.viewFilter(group, counts[group])}
                onClick={() => {
                  onSelect(group);
                }}
              >
                {daoCopy.board.filters[group]}{" "}
                <span className="font-number tabular-nums">
                  ({counts[group]})
                </span>
              </Button>
            ))}
          </div>
        </>
      ) : (
        <p className="max-w-2xl text-pretty text-sm leading-6 text-text-secondary">
          {daoCopy.board.viewOtherFilters}
        </p>
      )}
      {snapshotNotice ? <div className="border-t border-border pt-2">{snapshotNotice}</div> : null}
    </Card>
  );
}
