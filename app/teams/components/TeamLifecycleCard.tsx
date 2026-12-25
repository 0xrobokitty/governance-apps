import type { ReactNode } from "react";
import { AddressLink } from "@/components/ui/ExplorerLink";
import { isEthereumAddress } from "@/lib/explorer";
import {
  formatTeamsDate,
  type TeamRecord,
} from "@/lib/clients/teams";
import { TeamOwnership } from "./TeamOwnership";
import { Card } from "@/components/ui/Card";
import { teamsCopy } from "../messages";

type TeamLifecycleCardProps = {
  team: TeamRecord;
};

export function TeamLifecycleCard({ team }: TeamLifecycleCardProps) {
  const migrationState = teamsCopy.lifecycle.migrationReadiness[team.lifecycle.migrationReadiness];

  return (
    <Card className="space-y-4 p-4 shadow-none sm:px-6">
      <h2 className="text-lg font-semibold">{teamsCopy.lifecycle.title}</h2>
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <LifecycleField
          label={teamsCopy.lifecycle.fields.owner}
          value={<TeamOwnership owner={team.owner} pendingOwner={team.pendingOwner} />}
        />
        <LifecycleField
          label={teamsCopy.workspace.fields.contract}
          value={<AddressLink address={team.address} variant="compact" />}
        />
        <LifecycleField label={teamsCopy.workspace.fields.teamId} value={team.id} />
        <LifecycleField
          label={teamsCopy.lifecycle.fields.retirement}
          value={formatRetirement(team)}
        />
        <LifecycleField
          label={teamsCopy.lifecycle.fields.migration}
          value={migrationState.label}
        />
        <LifecycleField
          label={teamsCopy.lifecycle.fields.successor}
          value={
            team.lifecycle.successorTeamId &&
            isEthereumAddress(team.lifecycle.successorTeamId) ? (
              <AddressLink
                address={team.lifecycle.successorTeamId}
                variant="compact"
              />
            ) : (
              team.lifecycle.successorTeamId ??
              teamsCopy.lifecycle.successorNone
            )
          }
        />
      </dl>
    </Card>
  );
}

function LifecycleField({
  label,
  value,
}: {
  label: string;
  value: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-text-secondary">
        {label}
      </dt>
      <dd className="mt-1 min-w-0 text-sm font-medium text-text-primary">
        {value}
      </dd>
    </div>
  );
}

function formatRetirement(team: TeamRecord) {
  const effectivePeriod = team.lifecycle.retirementEffectivePeriod;
  const announcedAt = formatTeamsDate(team.lifecycle.retirementAnnouncedAt);

  if (team.status === "active") {
    return teamsCopy.lifecycle.retirement.active;
  }

  const effectiveLabel =
    effectivePeriod === null
      ? teamsCopy.lifecycle.retirement.notScheduled
      : `${team.status === "retired" ? teamsCopy.lifecycle.retirement.retiredPrefix : teamsCopy.lifecycle.retirement.retiringPrefix} ${effectivePeriod}`;

  if (!announcedAt) {
    return effectiveLabel;
  }

  return `${effectiveLabel} • ${teamsCopy.lifecycle.retirement.announcedPrefix} ${announcedAt}`;
}
