import { cn } from "@/lib/cn";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/Table";
import {
  formatTeamsDate,
  formatTeamsTokenAmount,
  formatTeamsUsd,
  getFinancialNetState,
  type FundingApproval,
  isTeamsFundingApprovalClaimable,
  isTeamsFundingApprovalReturnable,
  type TeamRecord,
  type TeamsViewerContext,
} from "@/lib/clients/teams";
import type { TxState } from "@/lib/tx/types";
import { BonusCard } from "./BonusCard";
import { FundingApprovalsTable } from "./FundingApprovalsTable";
import { RevenueDepositCard } from "./RevenueDepositCard";
import { TeamLifecycleCard } from "./TeamLifecycleCard";
import { TeamOverviewCard } from "./TeamOverviewCard";
import { teamsCopy } from "../messages";
import { createTeamsRouteHref, shouldHandleInternalNavigation, type TeamsRouteSection } from "../route-state";

type TeamWorkspaceProps = {
  section: TeamsRouteSection;
  team: TeamRecord | null;
  viewer: TeamsViewerContext | null;
  currentPeriod: number | null;
  onUpdateTeam: (team: TeamRecord) => void;
  onNavigateSection: (section: TeamsRouteSection) => void;
  revenueCardKey: string;
  state: "ready" | "loading" | "empty";
  liveWrites?: TeamsLiveWriteHandlers;
};

export type TeamsLiveWriteHandlers = {
  approveRevenueDeposit: (
    team: TeamRecord,
    tokenAddress: string,
    amount: string
  ) => Promise<boolean>;
  approveFundingReturn: (
    team: TeamRecord,
    approval: FundingApproval,
    amount: string
  ) => Promise<boolean>;
  depositRevenue: (
    team: TeamRecord,
    tokenAddress: string,
    amount: string,
    decimals: number
  ) => Promise<boolean>;
  claimFunding: (
    team: TeamRecord,
    approval: FundingApproval,
    amount: string,
    recipient: string
  ) => Promise<boolean>;
  returnFunding: (
    team: TeamRecord,
    approval: FundingApproval,
    amount: string
  ) => Promise<boolean>;
  claimBonus: (team: TeamRecord, recipient: string) => Promise<boolean>;
  state: TxState;
};

function describeViewerRole(team: TeamRecord, viewer: TeamsViewerContext | null) {
  const roles = teamsCopy.viewerRoles;
  if (!viewer || viewer.walletStatus === "disconnected") return roles.observer;
  if (viewer.actionStateTrusted === false) return teamsCopy.navigation.verifying;
  if (viewer.address?.toLowerCase() === team.owner.toLowerCase()) return roles["team-owner"];
  return viewer.role === "team-owner" ? roles.observer : roles[viewer.role];
}

export function TeamWorkspace({
  section,
  team,
  viewer,
  currentPeriod,
  onUpdateTeam,
  onNavigateSection,
  revenueCardKey,
  state,
  liveWrites,
}: TeamWorkspaceProps) {
  if (state !== "ready" || !team) {
    const loading = state === "loading";
    return (
      <Card className="space-y-3" aria-busy={loading}>
        <h2 className="text-xl font-semibold">
          {loading ? teamsCopy.workspace.loadingTitle : teamsCopy.workspace.emptyTitle}
        </h2>
        {loading ? (
          <Skeleton className="h-40 w-full" />
        ) : (
          <p>{teamsCopy.workspace.emptyBody}</p>
        )}
      </Card>
    );
  }

  const status = teamsCopy.statuses[team.status];
  const period = team.financialPeriods.find((entry) => entry.period === currentPeriod);
  const tabs = ["overview", "funding", "revenue", "bonus"] as const;
  const activeSection = section === "actions" || section === "lifecycle" ? "overview" : section;
  const links = (destination: typeof tabs[number]) => ({
    href: createTeamsRouteHref("/teams", {
      section: destination,
      teamAddress: team.address,
    }),
    onClick: (event: React.MouseEvent<HTMLAnchorElement>) => {
      if (!shouldHandleInternalNavigation(event)) return;
      event.preventDefault();
      onNavigateSection(destination);
    },
  });
  const role = describeViewerRole(team, viewer);

  return (
    <div className="min-w-0 space-y-5 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-text-secondary">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Badge variant={status.variant}>{status.label}</Badge>
          {team.readOnlyReason && <span>{teamsCopy.readOnlyReasons[team.readOnlyReason]}</span>}
          <span>{role}</span>
        </div>
        {currentPeriod !== null && (
          <p className="font-number">
            {teamsCopy.directory.scope.currentPeriodLabel(currentPeriod)}
            {period?.startsAt != null && period.endsAt != null && (
              <> · {formatPeriodRange(period.startsAt, period.endsAt)}</>
            )}
          </p>
        )}
      </div>
      <nav
        aria-label={teamsCopy.navigation.workspace}
        className="flex min-w-0 flex-wrap gap-x-4 border-b border-border sm:gap-x-6"
      >
        {tabs.map((tab) => (
          <a
            key={tab}
            {...links(tab)}
            aria-current={activeSection === tab ? "page" : undefined}
            className={cn(
              "-mb-px inline-flex min-h-11 items-center border-b-2 text-sm font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-text-primary",
              activeSection === tab
                ? "border-text-primary text-text-primary"
                : "border-transparent text-text-secondary hover:border-border-hover hover:text-text-primary"
            )}
          >
            {teamsCopy.navigation.sections[tab]}
          </a>
        ))}
      </nav>

      {activeSection === "overview" && (
        <section id="overview" className="space-y-5">
          <div className="grid min-w-0 gap-5 lg:grid-cols-2">
            {team.financialData.status === "available" ? (
              <Card className="min-w-0 divide-y divide-border p-4 shadow-none sm:px-6">
                <TeamOverviewCard title={teamsCopy.workspace.cards.current} financials={team.currentPeriod} />
                <TeamOverviewCard title={teamsCopy.workspace.cards.lifetime} financials={team.lifetime} />
              </Card>
            ) : (
              <FinancialDataUnavailableCard />
            )}
            <Card id="actions" className="min-w-0 scroll-mt-24 p-4 shadow-none sm:px-6">
              <h2 className="mb-1 text-lg font-semibold">{teamsCopy.workspace.actions.title}</h2>
              <ul className="divide-y divide-border">
                {(["funding", "revenue", "bonus"] as const).map((task) => (
                  <li key={task}>
                    <a
                      {...links(task)}
                      className="group flex min-h-11 items-center justify-between gap-3 rounded-sm py-3 text-sm focus-visible:ring-2 focus-visible:ring-text-primary"
                    >
                      <span>
                        <span className="block font-semibold group-hover:underline">
                          {teamsCopy.workspace.actions[task]}
                        </span>
                        <span className="mt-1 block text-text-secondary">
                          {getTaskSummary(task, team, viewer, currentPeriod)}
                        </span>
                      </span>
                      <span aria-hidden="true">→</span>
                    </a>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
          <div id="lifecycle" className="scroll-mt-24">
            <TeamLifecycleCard team={team} />
          </div>
          {team.financialData.status === "available" && (
            <FinancialHistoryTable team={team} currentPeriod={currentPeriod} />
          )}
        </section>
      )}

      {activeSection === "funding" && currentPeriod !== null && (
        <section id="funding">
          <FundingApprovalsTable
            key={[team.address, viewer?.address, viewer?.walletStatus, currentPeriod].join(":")}
            team={team}
            viewer={viewer}
            currentPeriod={currentPeriod}
            onUpdateTeam={onUpdateTeam}
            onClaimFunding={liveWrites?.claimFunding}
            onReturnFunding={liveWrites?.returnFunding}
            onApproveFundingReturn={liveWrites?.approveFundingReturn}
            txState={liveWrites?.state}
          />
        </section>
      )}

      {activeSection === "revenue" && (
        <section id="revenue" className="min-w-0">
          <RevenueDepositCard
            key={revenueCardKey}
            team={team}
            viewer={viewer}
            currentPeriod={currentPeriod}
            onUpdateTeam={onUpdateTeam}
            state={state}
            onDepositRevenue={liveWrites?.depositRevenue}
            onApproveRevenueDeposit={liveWrites?.approveRevenueDeposit}
            txState={liveWrites?.state}
          />
        </section>
      )}

      {activeSection === "bonus" && (
        <section id="bonus" className="mx-auto max-w-3xl">
          <BonusCard
            key={getBonusCardKey(team, viewer)}
            bonus={team.bonus}
            financialDataAvailable={team.financialData.status === "available"}
            canClaimBonus={viewer?.canClaimBonus ?? false}
            viewerAddress={viewer?.address ?? null}
            permissionsUnverified={viewer?.actionStateTrusted === false && viewer.walletStatus === "mainnet"}
            onClaimBonus={
              liveWrites ? (recipient) => liveWrites.claimBonus(team, recipient) : undefined
            }
            txState={liveWrites?.state}
          />
        </section>
      )}
    </div>
  );
}

function getTaskSummary(
  task: "funding" | "revenue" | "bonus",
  team: TeamRecord,
  viewer: TeamsViewerContext | null,
  currentPeriod: number | null
) {
  const copy = teamsCopy.workspace.actions;
  if (task === "revenue") {
    return viewer?.canDepositRevenue && team.revenueOptions.length
      ? teamsCopy.revenue.permissionless.title
      : copy.ledger;
  }
  if (task === "bonus") {
    return team.bonus.status === "claimable"
      ? copy.gross(formatTeamsTokenAmount(team.bonus.totalClaimable, team.bonus.tokenSymbol))
      : teamsCopy.bonus.statuses[team.bonus.status].label;
  }
  const approvals = currentPeriod === null ? [] : team.fundingApprovals.filter(
    (approval) => isTeamsFundingApprovalClaimable(approval, currentPeriod)
  );
  if (approvals.length === 1) {
    const approval = approvals[0]!;
    return copy.claimable(formatTeamsTokenAmount(approval.claimable, approval.symbol));
  }
  if (approvals.length > 1) return copy.approvals(approvals.length);
  if (currentPeriod !== null && team.fundingApprovals.some(
    (approval) => isTeamsFundingApprovalReturnable(approval, currentPeriod)
  )) return copy.returns;
  return teamsCopy.funding.summaryStates[team.fundingSummary.state];
}

function FinancialHistoryTable({
  team,
  currentPeriod,
}: {
  team: TeamRecord;
  currentPeriod: number | null;
}) {
  const periods = team.financialPeriods;

  return (
    <Card className="overflow-hidden p-0 shadow-none">
      <div className="border-b border-border px-5 py-4">
        <h2 className="text-lg font-semibold text-text-primary">
          {teamsCopy.workspace.financialHistory.title}
        </h2>
      </div>
      {periods.length === 0 ? (
        <div className="px-5 py-6 text-sm text-text-secondary">
          {teamsCopy.workspace.financialHistory.empty}
        </div>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{teamsCopy.workspace.financialHistory.headers.period}</TableHead>
              <TableHead>{teamsCopy.workspace.financialHistory.headers.dates}</TableHead>
              <TableHead className="text-right">
                {teamsCopy.workspace.financialHistory.headers.revenue}
              </TableHead>
              <TableHead className="text-right">
                {teamsCopy.workspace.financialHistory.headers.cost}
              </TableHead>
              <TableHead className="text-right">
                {teamsCopy.workspace.financialHistory.headers.net}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {periods.map((entry) => {
              const net = getFinancialNetState(entry.financials);
              const netToneClassName =
                net.tone === "profit"
                  ? "text-green-700 dark:text-green-400"
                  : net.tone === "loss"
                    ? "text-red-700 dark:text-red-400"
                    : "text-text-primary";

              return (
                <TableRow key={entry.period}>
                  <TableCell>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-number font-bold text-text-primary">
                        {teamsCopy.directory.scope.periodLabel(entry.period)}
                      </span>
                      {currentPeriod === entry.period ? (
                        <Badge variant="brand">
                          {teamsCopy.workspace.financialHistory.currentBadge}
                        </Badge>
                      ) : null}
                    </div>
                  </TableCell>
                  <TableCell className="font-number text-text-secondary">
                    {formatPeriodRange(entry.startsAt, entry.endsAt)}
                  </TableCell>
                  <TableCell className="text-right font-number text-text-primary">
                    {formatTeamsUsd(entry.financials.revenueUsd)}
                  </TableCell>
                  <TableCell className="text-right font-number text-text-primary">
                    {formatTeamsUsd(entry.financials.costUsd)}
                  </TableCell>
                  <TableCell className={`text-right font-number font-bold ${netToneClassName}`}>
                    {net.label} {formatTeamsUsd(net.value)}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      )}
    </Card>
  );
}

function formatPeriodRange(
  startsAt: number | null | undefined,
  endsAt: number | null | undefined
) {
  const start = formatTeamsDate(startsAt);
  const end = formatTeamsDate(endsAt);

  if (start && end) {
    return `${start} - ${end}`;
  }

  return "--";
}

function FinancialDataUnavailableCard() {
  return (
    <Card className="flex min-h-48 flex-col justify-center border-yellow-500/30 bg-yellow-500/5">
      <h3 className="text-lg font-bold text-text-primary">
        {teamsCopy.financialData.unavailableTitle}
      </h3>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-text-secondary">
        {teamsCopy.financialData.unavailableBody}
      </p>
    </Card>
  );
}

function getBonusCardKey(team: TeamRecord, viewer: TeamsViewerContext | null) {
  const periodKey = team.bonus.periods
    .map(
      (period) =>
        `${period.period}:${period.status}:${period.finalized}:${period.claimed}:${period.claimableYfi}`
    )
    .join("|");

  return [
    team.id,
    viewer?.role ?? "observer",
    viewer?.address ?? "no-address",
    viewer?.teamId ?? "no-team",
    viewer?.canClaimBonus ? "claimable" : "read-only",
    team.bonus.status,
    team.bonus.totalClaimable,
    team.bonus.includedPeriodCount,
    periodKey,
  ].join("::");
}
