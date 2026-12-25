import {
  formatTeamsUsd,
  getFinancialNetState,
  type TeamFinancials,
} from "@/lib/clients/teams";
import { teamsCopy } from "../messages";

type TeamOverviewCardProps = {
  title: string;
  financials: TeamFinancials;
};

export function TeamOverviewCard({
  title,
  financials,
}: TeamOverviewCardProps) {
  const netState = getFinancialNetState(financials);
  const netToneClassName =
    netState.tone === "profit"
      ? "text-green-700 dark:text-green-400"
      : netState.tone === "loss"
        ? "text-red-700 dark:text-red-400"
        : "text-text-primary";

  return (
    <div className="min-w-0 space-y-3 py-4 first:pt-0 last:pb-0">
      <h2 className="text-lg font-semibold text-text-primary">{title}</h2>

      <dl className="grid grid-cols-3 gap-3">
        <OverviewMetric
          label={teamsCopy.workspace.cards.revenue}
          value={formatTeamsUsd(financials.revenueUsd)}
        />
        <OverviewMetric
          label={teamsCopy.workspace.cards.cost}
          value={formatTeamsUsd(financials.costUsd)}
        />
        <OverviewMetric
          label={netState.label}
          value={formatTeamsUsd(netState.value)}
          valueClassName={netToneClassName}
        />
      </dl>
    </div>
  );
}

function OverviewMetric({
  label,
  value,
  valueClassName,
}: {
  label: string;
  value: string;
  valueClassName?: string;
}) {
  return (
    <div className="min-w-0 space-y-1">
      <dt className="text-sm text-text-secondary">
        {label}
      </dt>
      <dd className={`break-words font-number text-base font-bold text-text-primary [overflow-wrap:anywhere] ${valueClassName ?? ""}`}>
        {value}
      </dd>
    </div>
  );
}
