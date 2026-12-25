"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tabs } from "@/components/ui/Tabs";
import { UtcTime } from "@/components/ui/UtcTime";
import { useTreasury, useTreasuryView } from "@/lib/hooks/useTreasury";
import { groupTreasuryAccounts, isTreasuryStale, selectTreasuryHoldings, treasurySubtotal, type TreasuryAccountGroup } from "@/lib/clients/treasury/display";
import type { TreasuryFeed } from "@/lib/schemas/treasury-feed";
import type { TreasuryTab } from "@/lib/clients/treasury/types";
import { TreasuryAccountHoldings } from "./components/TreasuryHoldings";
import { TreasuryAllocations, TreasuryHistory } from "./components/TreasuryAllocations";
import { UsdValue, TreasurySelect, treasuryLinkClass, treasurySummaryClass } from "./components/TreasuryPrimitives";
import { isDiscretionaryFundEnabled } from "@/lib/runtime/features";
import { DiscretionaryFund, LiveDiscretionaryFund } from "./components/DiscretionaryFund";
import { fundCopy, treasuryCopy as copy } from "./messages";

const badgeClass = "inline-flex items-center rounded bg-surface-secondary px-2 py-1 text-[11px] text-text-secondary";

export function TreasuryPageClient() {
  const query = useTreasury();
  return (
    <TreasuryDashboard
      feed={query.data}
      navigation={query.navigation}
      loading={query.loading}
      failed={query.isError}
      refreshing={query.isFetching}
      now={query.now}
      onRefresh={() => { void query.refetch(); }}
    />
  );
}

export function TreasuryDashboard({ feed, loading = false, failed = false, refreshing = false, now, onRefresh, navigation: location }: {
  navigation?: { tab: TreasuryTab; selectTab: (tab: TreasuryTab) => void };
  feed?: TreasuryFeed;
  loading?: boolean;
  failed?: boolean;
  refreshing?: boolean;
  now: number;
  onRefresh: () => void;
}) {
  const [localTab, setLocalTab] = useState<TreasuryTab>("portfolio");
  const { tab: requestedTab, selectTab } = location ?? { tab: localTab, selectTab: setLocalTab };
  const { params, updateView } = useTreasuryView();
  const requestedAccount = params.get("address") ?? "";
  const teamId = feed?.teams.find((team) => team.id === params.get("team"))?.id ?? "";
  const excludeYfi = params.get("withoutYfi") === "1";
  const fixture = feed?.mode === "fixture";
  const fundEnabled = fixture || isDiscretionaryFundEnabled();
  const tab = requestedTab === "fund" && !fundEnabled ? "portfolio" : requestedTab;
  const showFund = tab === "fund";
  const allGroups = feed ? groupTreasuryAccounts(feed, feed.holdings, excludeYfi) : [];
  const accountId = allGroups.some((group) => group.id === requestedAccount) ? requestedAccount : "";
  const holdings = feed ? selectTreasuryHoldings(feed, { accountId, teamId }) : [];
  const groups = feed ? groupTreasuryAccounts(feed, holdings, excludeYfi) : [];
  const allocations = feed?.allocations.filter((item) => !teamId || item.accountableTeamId === teamId) ?? [];
  const filtered = Boolean(teamId || (tab === "portfolio" && accountId));
  const pending = allocations.filter((item) => item.status === "pending").length;
  const stale = feed ? isTreasuryStale(feed, now) : false;
  const partial = feed && (feed.coverage.inventory !== "indexed" || feed.summary.unpricedHoldingCount > 0 || (excludeYfi && feed.summary.unknownYfiSplitCount > 0));

  const navigation = (
    <Tabs
      tabs={[{ id: "portfolio", label: copy.portfolioTab }, { id: "allocations", label: copy.allocationsTab }, ...(fundEnabled ? [{ id: "fund", label: fundCopy.tab }] : [])]}
      activeTab={tab}
      onChange={(next) => selectTab(next as TreasuryTab)}
      variant="line"
      className={fundEnabled ? "gap-1.5 sm:gap-5 max-sm:[overflow-wrap:normal] max-sm:flex-wrap max-sm:[&>span]:[flex:1_0_min-content] max-sm:[&>span:first-child]:flex-none max-sm:[&_button]:w-full max-sm:[&_button]:justify-center max-sm:[&_button]:text-xs" : undefined}
      aria-label={copy.tabLabel}
      getTabId={(id) => "treasury-tab-" + id}
      getPanelId={(id) => "treasury-panel-" + id}
    />
  );

  return (
    <div className="min-w-0 bg-app text-text-primary">
      <div className="container mx-auto min-w-0 space-y-5 px-4 pt-6 pb-8 [overflow-wrap:anywhere] md:px-6">
        <header className="space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h1 className="text-2xl md:text-3xl font-semibold tracking-tight">{copy.title}</h1>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <span className={fundEnabled ? "hidden text-xs text-text-secondary sm:inline" : "text-xs text-text-secondary"}>{copy.network}</span>
              {feed?.mode === "fixture" ? <span className={badgeClass} title={showFund ? fundCopy.snapshot : copy.exampleBody}>{showFund ? fundCopy.snapshot : copy.exampleTitle}</span> : null}
            </div>
          </div>
          {navigation}
          {feed && !showFund ? (
            <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
              {tab === "portfolio" ? (
                <div className="min-w-0 space-y-2">
                  <div className="flex flex-wrap items-baseline gap-x-1 gap-y-1 text-sm text-text-secondary">
                    <h2>{copy.valuationLabel} · {excludeYfi ? copy.excludingYfiLabel : copy.includingYfiLabel}</h2>
                    <span className="hidden sm:inline" aria-hidden="true">·</span>
                    <span className="max-sm:basis-full">{copy.summaryScope}</span>
                  </div>
                  <p data-testid="treasury-portfolio-value" className="break-words font-number text-4xl font-semibold leading-tight tracking-tight tabular-nums sm:text-5xl">
                    <UsdValue value={excludeYfi ? feed.summary.pricedUsdValueExcludingYfi : feed.summary.pricedUsdValue} />
                  </p>
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm text-text-secondary">
                    {partial ? <strong className="font-semibold text-text-primary">{copy.partialValuation}</strong> : null}
                    {feed.coverage.inventory === "registry-only" ? <span>{copy.inventoryLimited}</span> : null}
                    {feed.summary.unpricedHoldingCount > 0 ? <span>{feed.summary.unpricedHoldingCount} {copy.unpricedPositions}</span> : null}
                    {excludeYfi && feed.summary.unknownYfiSplitCount > 0 ? <span>{feed.summary.unknownYfiSplitCount} {copy.unknownYfi}</span> : null}
                    {!excludeYfi && feed.holdings.some((holding) => holding.valuation.redemption) ? <span>{copy.includesRedemptionReference}</span> : null}
                  </div>
                  <SnapshotDetails feed={feed} excludeYfi={excludeYfi} />
                </div>
              ) : (
                <h2 aria-live="polite" className="text-xl font-semibold">{copy.allocationsSummary(allocations.length, pending)}</h2>
              )}
              <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 text-sm text-text-secondary">
                <p><UtcTime timestamp={feed.generatedAt} />{failed ? " · " + copy.failedRefreshTitle : stale ? " · " + copy.staleTitle : ""}</p>
                <Button type="button" variant="ghost" size="sm" disabled={refreshing} onClick={onRefresh} className="min-h-10 motion-reduce:transition-none motion-reduce:active:scale-100">{refreshing ? copy.refreshing : copy.refresh}</Button>
              </div>
            </div>
          ) : null}
        </header>

        {showFund ? (fixture ? <DiscretionaryFund /> : <LiveDiscretionaryFund now={now} />) : null}
        {!showFund && loading && !feed ? (
          <Card role="status" aria-busy="true" className="space-y-4">
            <p className="text-sm">{copy.loading}</p>
            <div aria-hidden="true" className="space-y-4"><Skeleton className="h-12 w-56 motion-reduce:animate-none" /><Skeleton className="h-48 w-full motion-reduce:animate-none" /></div>
          </Card>
        ) : null}
        {!showFund && !loading && !feed ? (
          <Card role="alert" className="space-y-3">
            <h2 className="text-lg font-bold">{copy.errorTitle}</h2>
            <p className="text-sm text-text-secondary">{copy.errorBody}</p>
            <Button type="button" variant="secondary" size="sm" onClick={onRefresh}>{copy.refresh}</Button>
          </Card>
        ) : null}

        {feed && !showFund ? (
          <>
            {failed || stale ? <p role="status" className="text-xs text-text-secondary">{failed ? copy.failedRefreshBody : copy.staleBody}</p> : null}
            <div className="flex min-w-0 flex-wrap items-center gap-2 border-t border-border pt-4 max-sm:[&>label]:flex-[1_1_10rem]">
              {tab === "portfolio" ? (
                <button type="button" aria-pressed={!excludeYfi} onClick={() => updateView({ withoutYfi: excludeYfi ? "" : "1" })}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm hover:bg-surface-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-primary">
                  <span aria-hidden="true" className={"flex size-4 items-center justify-center rounded border " + (excludeYfi ? "border-border" : "border-text-primary bg-text-primary text-app")}>{!excludeYfi ? "✓" : ""}</span>
                  {copy.includeYfi}
                </button>
              ) : null}
              {tab === "portfolio" ? (
                <label className="min-w-0">
                  <span className="sr-only">{copy.accountFilter}</span>
                  <TreasurySelect value={accountId} onChange={(event) => updateView({ address: event.target.value })}>
                    <option value="">{copy.allAccounts}</option>
                    {allGroups.map((group) => <option key={group.id} value={group.id}>{accountLabel(group)}</option>)}
                  </TreasurySelect>
                </label>
              ) : null}
              <label className="min-w-0">
                <span className="sr-only">{copy.teamFilter}</span>
                <TreasurySelect value={teamId} onChange={(event) => updateView({ team: event.target.value })}>
                  <option value="">{copy.allTeams}</option>
                  {feed.teams.map((team) => <option key={team.id} value={team.id}>{team.label}</option>)}
                </TreasurySelect>
              </label>
              {filtered ? (
                <Button type="button" variant="ghost" size="sm" className="min-h-11" onClick={() => {
                  updateView(tab === "portfolio" ? { address: "", team: "" } : { team: "" });
                }}>{copy.clear}</Button>
              ) : null}
            </div>

            {tab === "portfolio" ? (
              <section id="treasury-panel-portfolio" role="tabpanel" aria-labelledby="treasury-tab-portfolio" className="space-y-6">
                {filtered && groups.length ? (
                  <p aria-live="polite" className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
                    <span>{copy.selectedTotal}</span>
                    <strong className="font-number text-lg tabular-nums"><UsdValue value={treasurySubtotal(holdings, excludeYfi)} /></strong>
                    {groups.some((group) => group.unpricedCount) ? <span className="text-text-secondary">{copy.pricedOnly}</span> : null}
                  </p>
                ) : null}
                {groups.length ? groups.map((group) => <TreasuryAccountHoldings key={group.id} feed={feed} group={group} excludeYfi={excludeYfi} />) : <EmptyState text={feed.holdings.length ? copy.emptyFiltered : copy.emptyTitle} />}
              </section>
            ) : (
              <section id="treasury-panel-allocations" role="tabpanel" aria-labelledby="treasury-tab-allocations" className="space-y-6">
                {allocations.length ? <TreasuryAllocations feed={feed} allocations={allocations} /> : <EmptyState text={teamId ? copy.emptyAllocations : copy.noAllocations} />}
                <TreasuryHistory history={feed.history} />
              </section>
            )}
          </>
        ) : null}
      </div>
    </div>
  );
}

function accountLabel(group: TreasuryAccountGroup) {
  return group.kind === "robo" ? copy.robo : group.accounts[0].label;
}

function EmptyState({ text }: { text: string }) {
  return <p className="rounded-lg border border-border px-4 py-6 text-sm text-text-secondary">{text}</p>;
}

function SnapshotDetails({ feed, excludeYfi }: { feed: TreasuryFeed; excludeYfi: boolean }) {
  const warnings = feed.mode === "fixture" ? feed.coverage.warnings.filter((warning) => !warning.startsWith("Demonstration amounts.")) : feed.coverage.warnings;
  return (
    <details className="group">
      <summary className={treasurySummaryClass}><span aria-hidden="true" className="transition-transform group-open:rotate-90 motion-reduce:transition-none">›</span>{copy.snapshotDetails}</summary>
      <div className="space-y-2 pb-2 text-sm leading-5 text-text-secondary">
        <p>{copy.snapshotScope}</p>
        <p>{copy.cadence} · <a className={treasuryLinkClass} href={"https://etherscan.io/block/" + feed.blockNumber} target="_blank" rel="noopener noreferrer">{copy.block} {feed.blockNumber.toLocaleString("en-US")} ↗</a></p>
        {feed.summary.unpricedHoldingCount > 0 ? <p>{feed.summary.unpricedHoldingCount} {copy.unpriced}.</p> : null}
        {excludeYfi && feed.summary.unknownYfiSplitCount > 0 ? <p>{feed.summary.unknownYfiSplitCount} {copy.unknownYfi}.</p> : null}
        {warnings.map((warning) => <p key={warning}>{warning}</p>)}
      </div>
    </details>
  );
}
