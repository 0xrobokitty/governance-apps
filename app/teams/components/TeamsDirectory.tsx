"use client";

import { useMemo, type MouseEvent } from "react";
import { Card } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import { AddressLink } from "@/components/ui/ExplorerLink";
import { Skeleton } from "@/components/ui/Skeleton";
import { ViewToggle } from "@/components/ui/ViewToggle";
import { usePersistentViewToggle } from "@/components/ui/usePersistentViewToggle";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/Table";
import {
  formatTeamsUsd,
  formatTeamsDate,
  getFinancialNetState,
  type TeamFinancials,
  type TeamRecord,
} from "@/lib/clients/teams";
import { teamsCopy } from "../messages";

export type DirectoryPeriod = "current" | "lifetime" | number;
type DirectoryFinancialScope = "current" | "period" | "lifetime";
type DirectoryFinancialResult = TeamFinancials | null;

const DIRECTORY_FINANCIAL_PANEL_ID = "teams-directory-financial-panel";
const DIRECTORY_VIEW_STORAGE_KEY = "yearn.teams.directory.view";

type TeamsDirectoryProps = {
  period: DirectoryPeriod;
  onPeriodChange: (period: DirectoryPeriod) => void;
  teams: TeamRecord[];
  currentPeriod: number | null;
  onSelectTeam: (teamId: string) => void;
  state: "ready" | "loading" | "empty";
};

export function TeamsDirectory({
  period,
  onPeriodChange,
  teams,
  currentPeriod,
  onSelectTeam,
  state,
}: TeamsDirectoryProps) {
  const [viewMode, setViewMode] = usePersistentViewToggle(
    DIRECTORY_VIEW_STORAGE_KEY,
    "audit"
  );
  const financialDataAvailable = teams.every(
    (team) => team.financialData.status === "available"
  );
  const periodOptions = useMemo(
    () => getDirectoryPeriodOptions(teams, currentPeriod),
    [currentPeriod, teams]
  );
  const effectiveSelectedPeriod = typeof period === "number" && periodOptions.includes(period)
    ? period
    : null;
  const effectiveFinancialScope = effectiveSelectedPeriod !== null
    ? "period"
    : period === "lifetime" ? "lifetime" : "current";
  const scopeLabel = getDirectoryScopeLabel(
    effectiveFinancialScope,
    effectiveSelectedPeriod,
    currentPeriod
  );

  if (state === "loading") {
    return (
      <section className="space-y-4" aria-busy="true">
        <DirectoryHeader
          title={teamsCopy.directory.loadingTitle}
          description={teamsCopy.directory.loadingBody}
        />
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <Card key={index} variant="flat" className="space-y-4">
              <Skeleton className="h-6 w-32" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-10 w-full" />
            </Card>
          ))}
        </div>
      </section>
    );
  }

  if (state === "empty") {
    return (
      <Card className="space-y-4">
        <DirectoryHeader
          title={teamsCopy.directory.emptyTitle}
          description={teamsCopy.directory.emptyBody}
        />
        <div className="rounded-box border border-dashed border-border bg-app px-5 py-6">
          <p className="text-sm text-text-secondary">{teamsCopy.directory.emptyHint}</p>
        </div>
      </Card>
    );
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <h2 className="sr-only">{teamsCopy.directory.title}</h2>
        <div className="flex w-full min-w-0 flex-wrap items-end justify-between gap-3">
          {financialDataAvailable ? (
            <label className="grid min-w-0 gap-1 text-sm font-medium text-text-secondary">
              {teamsCopy.directory.scope.label}
              <select
                className="min-h-11 w-full min-w-0 rounded-box border border-border bg-surface px-3 text-base text-text-primary focus-visible:ring-2 focus-visible:ring-text-primary"
                aria-controls={DIRECTORY_FINANCIAL_PANEL_ID}
                value={effectiveSelectedPeriod ?? effectiveFinancialScope}
                onChange={(event) => {
                  const value = event.target.value;
                  onPeriodChange(value === "current" || value === "lifetime" ? value : Number(value));
                }}
              >
                <option value="current">{periodLabel(teams, currentPeriod, true)}</option>
                <option value="lifetime">{teamsCopy.directory.scope.lifetime}</option>
                {periodOptions.map((option) => (
                  <option key={option} value={option}>{periodLabel(teams, option)}</option>
                ))}
              </select>
            </label>
          ) : null}
          <ViewToggle
            aria-label="Team directory view"
            value={viewMode}
            onChange={setViewMode}
            className="shrink-0"
          />
        </div>
      </div>

      {!financialDataAvailable ? <FinancialDataUnavailableNotice /> : null}

      <div
        id={DIRECTORY_FINANCIAL_PANEL_ID}
        role="region"
        aria-label={scopeLabel}
      >
        {viewMode === "visual" ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {teams.map((team) => (
              <TeamDirectoryCard
                key={team.id}
                team={team}
                financialScope={effectiveFinancialScope}
                selectedPeriod={effectiveSelectedPeriod}
                scopeLabel={scopeLabel}
                onSelectTeam={onSelectTeam}
              />
            ))}
          </div>
        ) : (
          <DirectoryAuditTable
            teams={teams}
            financialScope={effectiveFinancialScope}
            selectedPeriod={effectiveSelectedPeriod}
            scopeLabel={scopeLabel}
            onSelectTeam={onSelectTeam}
          />
        )}
      </div>
    </section>
  );
}

function TeamDirectoryCard({
  team,
  financialScope,
  selectedPeriod,
  scopeLabel,
  onSelectTeam,
}: {
  team: TeamRecord;
  financialScope: DirectoryFinancialScope;
  selectedPeriod: number | null;
  scopeLabel: string;
  onSelectTeam: (teamId: string) => void;
}) {
  const status = teamsCopy.statuses[team.status];
  const scopedFinancials = getDirectoryFinancials(
    team,
    financialScope,
    selectedPeriod
  );
  const net = scopedFinancials ? getFinancialNetState(scopedFinancials) : null;
  const lifetimeNet =
    team.financialData.status === "available"
      ? getFinancialNetState(team.lifetime)
      : null;
  const netToneClassName =
    net?.tone === "profit"
      ? "text-green-700 dark:text-green-400"
      : net?.tone === "loss"
        ? "text-red-700 dark:text-red-400"
        : "text-text-primary";

  return (
    <Card
      variant="default"
      className="relative flex h-full cursor-pointer flex-col gap-3 p-4 [overflow-wrap:anywhere] bg-surface shadow-none hover:bg-surface-secondary/30 hover:shadow-sm"
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <Badge variant={status.variant}>{status.label}</Badge>
        </div>
        <div className="space-y-1">
          <h3 className="text-xl font-bold text-text-primary">
            <a
              id={`teams-directory-${team.address.toLowerCase()}`}
              href={getTeamHref(team)}
              className="rounded focus:outline-none focus-visible:after:absolute focus-visible:after:inset-0 focus-visible:after:rounded-box focus-visible:after:ring-2 focus-visible:after:ring-text-primary focus-visible:after:ring-offset-2 focus-visible:after:ring-offset-app after:absolute after:inset-0 after:rounded-box after:content-['']"
              aria-label={`Open ${team.name} details`}
              onClick={(event) => handleTeamLinkClick(event, team.id, onSelectTeam)}
            >
              {team.name}
            </a>
          </h3>
          <p className="font-number text-xs text-text-secondary">{team.id}</p>
        </div>
      </div>

      <div className="space-y-2">
        <p className="text-sm text-text-secondary">
          {teamsCopy.directory.headers.owner}
        </p>
        <AddressLink
          address={team.owner}
          variant="compact"
          className="relative z-10"
        />
        {team.readOnlyReason ? (
          <p className="text-xs text-text-secondary">
            {teamsCopy.readOnlyReasons[team.readOnlyReason]}
          </p>
        ) : null}
      </div>

      <div className="min-w-0">
        <p className="text-sm text-text-secondary">
          {teamsCopy.directory.scope.scopedSummary(scopeLabel)}
        </p>
        <p className={`mt-1 font-number text-3xl font-bold ${netToneClassName}`}>
          {net ? formatTeamsUsd(net.value) : teamsCopy.directory.scope.missingPeriodValue}
        </p>
        <p className="mt-1 text-sm text-text-secondary">
          {net?.label ?? teamsCopy.directory.scope.missingPeriod}
        </p>
      </div>

      <dl className="grid gap-3 grid-cols-2">
        <DirectoryMetric
          label={teamsCopy.directory.headers.revenue}
          value={formatDirectoryFinancialValue(scopedFinancials?.revenueUsd)}
        />
        <DirectoryMetric
          label={teamsCopy.directory.headers.cost}
          value={formatDirectoryFinancialValue(scopedFinancials?.costUsd)}
        />
      </dl>

      {financialScope !== "lifetime" && (
      <dl className="grid gap-2 border-t border-border pt-3 sm:grid-cols-3">
        <DirectoryMetricCompact
          label={`${teamsCopy.directory.scope.lifetimeStrip} ${teamsCopy.directory.headers.revenue}`}
          value={formatTeamFinancialValue(team, team.lifetime.revenueUsd)}
        />
        <DirectoryMetricCompact
          label={`${teamsCopy.directory.scope.lifetimeStrip} ${teamsCopy.directory.headers.cost}`}
          value={formatTeamFinancialValue(team, team.lifetime.costUsd)}
        />
        <DirectoryMetricCompact
          label={`${teamsCopy.directory.scope.lifetimeStrip} ${lifetimeNet?.label ?? teamsCopy.directory.headers.net}`}
          value={
            lifetimeNet
              ? formatTeamsUsd(lifetimeNet.value)
              : teamsCopy.financialData.unavailableValue
          }
          tone={lifetimeNet?.tone}
        />
      </dl>
      )}
    </Card>
  );
}

function periodLabel(teams: TeamRecord[], period: number | null, current = false) {
  const copy = teamsCopy.directory.scope;
  if (period === null) return copy.current;
  const label = current ? copy.currentPeriodLabel(period) : copy.periodLabel(period);
  for (const team of teams) {
    const row = team.financialPeriods.find((item) => item.period === period);
    if (row?.startsAt != null && row.endsAt != null) {
      return `${label} · ${formatTeamsDate(row.startsAt)} – ${formatTeamsDate(row.endsAt)}`;
    }
  }
  return label;
}

function DirectoryMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-text-secondary">
        {label}
      </dt>
      <dd className="mt-1 font-number text-sm font-bold text-text-primary">{value}</dd>
    </div>
  );
}

function DirectoryMetricCompact({
  label,
  value,
  tone = "neutral",
}: {
  label: string;
  value: string;
  tone?: "profit" | "loss" | "neutral";
}) {
  const toneClassName =
    tone === "profit"
      ? "text-green-700 dark:text-green-400"
      : tone === "loss"
        ? "text-red-700 dark:text-red-400"
        : "text-text-primary";

  return (
    <div className="min-w-0 space-y-1">
      <dt className="text-sm text-text-secondary">
        {label}
      </dt>
      <dd className={`font-number text-xs font-bold ${toneClassName}`}>{value}</dd>
    </div>
  );
}

function DirectoryAuditTable({
  teams,
  financialScope,
  selectedPeriod,
  scopeLabel,
  onSelectTeam,
}: {
  teams: TeamRecord[];
  financialScope: DirectoryFinancialScope;
  selectedPeriod: number | null;
  scopeLabel: string;
  onSelectTeam: (teamId: string) => void;
}) {
  return (
    <Card className="overflow-hidden p-0">
      <div className="border-b border-border px-5 py-3">
        <p className="text-sm text-text-secondary">
          {teamsCopy.directory.scope.scopedSummary(scopeLabel)}
        </p>
      </div>
      <Table className="max-lg:block max-lg:[&_tbody]:block max-lg:[&_tr]:grid max-lg:[&_tr]:grid-cols-2 max-lg:[&_td]:min-w-0 max-lg:[&_td]:p-3 max-lg:[&_td]:[overflow-wrap:anywhere]">
        <TableHeader className="max-lg:sr-only">
          <TableRow>
            <TableHead>{teamsCopy.directory.headers.team}</TableHead>
            <TableHead>{teamsCopy.directory.headers.owner}</TableHead>
            <TableHead>{teamsCopy.directory.headers.status}</TableHead>
            <TableHead className="text-right">{teamsCopy.directory.headers.revenue}</TableHead>
            <TableHead className="text-right">{teamsCopy.directory.headers.cost}</TableHead>
            <TableHead className="text-right">{teamsCopy.directory.headers.net}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {teams.map((team) => {
            const status = teamsCopy.statuses[team.status];
            const scopedFinancials = getDirectoryFinancials(
              team,
              financialScope,
              selectedPeriod
            );
            const net = scopedFinancials ? getFinancialNetState(scopedFinancials) : null;
            const netToneClassName =
              net?.tone === "profit"
                ? "text-green-700 dark:text-green-400"
                : net?.tone === "loss"
                  ? "text-red-700 dark:text-red-400"
                  : "text-text-primary";

            return (
              <TableRow
                key={team.id}
                interactive
                className="relative cursor-pointer"
              >
                <TableCell className="max-lg:col-span-2">
                  <div className="space-y-1">
                    <a
                      id={`teams-directory-${team.address.toLowerCase()}`}
                      href={getTeamHref(team)}
                      className="font-bold text-yearn-blue hover:underline dark:text-blue-300 focus:outline-none focus-visible:after:absolute focus-visible:after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-text-primary after:absolute after:inset-0 after:content-['']"
                      aria-label={`Open ${team.name} details`}
                      onClick={(event) =>
                        handleTeamLinkClick(event, team.id, onSelectTeam)
                      }
                    >
                      {team.name}
                    </a>
                    <div className="text-xs text-text-secondary">
                      {team.id}
                      {team.readOnlyReason
                        ? ` - ${teamsCopy.readOnlyReasons[team.readOnlyReason]}`
                        : ""}
                    </div>
                  </div>
                </TableCell>
                <TableCell className="max-lg:col-span-2 max-lg:order-last">
                  <span className="mr-2 text-sm text-text-secondary lg:hidden">{teamsCopy.directory.headers.owner}</span>
                  <AddressLink
                    address={team.owner}
                    variant="compact"
                    className="relative z-10"
                  />
                </TableCell>
                <TableCell>
                  <Badge variant={status.variant}>{status.label}</Badge>
                </TableCell>
                <TableCell className="font-number text-text-primary lg:text-right">
                  <span className="block text-left text-text-secondary lg:hidden">{teamsCopy.directory.headers.revenue}</span>
                  {formatDirectoryFinancialValue(scopedFinancials?.revenueUsd)}
                </TableCell>
                <TableCell className="font-number text-text-primary lg:text-right">
                  <span className="block text-left text-text-secondary lg:hidden">{teamsCopy.directory.headers.cost}</span>
                  {formatDirectoryFinancialValue(scopedFinancials?.costUsd)}
                </TableCell>
                <TableCell className={`font-number font-bold max-lg:row-start-2 max-lg:col-start-2 text-right ${netToneClassName}`}>
                  <span className="mr-1">{net?.label}</span>
                  {net
                    ? formatTeamsUsd(net.value)
                    : teamsCopy.directory.scope.missingPeriodValue}
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Card>
  );
}

function getTeamHref(team: TeamRecord) {
  return `/teams?section=overview&team=${team.address.toLowerCase()}`;
}

function handleTeamLinkClick(
  event: MouseEvent<HTMLAnchorElement>,
  teamId: string,
  onSelectTeam: (teamId: string) => void
) {
  if (
    event.button !== 0 ||
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey
  ) {
    return;
  }

  event.preventDefault();
  onSelectTeam(teamId);
}

function getDirectoryFinancials(
  team: TeamRecord,
  financialScope: DirectoryFinancialScope,
  selectedPeriod: number | null
): DirectoryFinancialResult {
  if (team.financialData.status === "unavailable") return null;

  if (financialScope === "lifetime") {
    return team.lifetime;
  }

  if (financialScope === "period" && selectedPeriod !== null) {
    return (
      team.financialPeriods.find((entry) => entry.period === selectedPeriod)
        ?.financials ?? null
    );
  }

  return team.currentPeriod;
}

function getDirectoryPeriodOptions(
  teams: readonly TeamRecord[],
  currentPeriod: number | null
) {
  const periods = new Set<number>();

  for (const team of teams) {
    for (const entry of team.financialPeriods) {
      if (entry.period === currentPeriod) {
        continue;
      }
      periods.add(entry.period);
    }
  }

  return Array.from(periods).sort((left, right) => right - left);
}

function getDirectoryScopeLabel(
  scope: DirectoryFinancialScope,
  selectedPeriod: number | null,
  currentPeriod: number | null
) {
  if (scope === "lifetime") {
    return teamsCopy.directory.scope.lifetime;
  }

  if (scope === "period" && selectedPeriod !== null) {
    return teamsCopy.directory.scope.periodLabel(selectedPeriod);
  }

  return currentPeriod !== null
    ? teamsCopy.directory.scope.currentPeriodLabel(currentPeriod)
    : teamsCopy.directory.scope.current;
}

function formatDirectoryFinancialValue(value: string | null | undefined) {
  return value ? formatTeamsUsd(value) : teamsCopy.directory.scope.missingPeriodValue;
}

function formatTeamFinancialValue(team: TeamRecord, value: string) {
  return team.financialData.status === "available"
    ? formatTeamsUsd(value)
    : teamsCopy.financialData.unavailableValue;
}

function FinancialDataUnavailableNotice() {
  return (
    <Card className="border-warning/40 bg-warning/5">
      <h3 className="text-base font-bold text-text-primary">
        {teamsCopy.financialData.unavailableTitle}
      </h3>
      <p className="mt-1 max-w-3xl text-sm leading-6 text-text-secondary">
        {teamsCopy.financialData.unavailableBody}
      </p>
    </Card>
  );
}

function DirectoryHeader({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  return (
    <div className="space-y-1">
      <h2 className="text-2xl font-bold text-text-primary">{title}</h2>
      <p className="text-sm leading-6 text-text-secondary">{description}</p>
    </div>
  );
}
