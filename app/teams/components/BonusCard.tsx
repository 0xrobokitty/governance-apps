"use client";

import { useId, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { AddressLink } from "@/components/ui/ExplorerLink";
import {
  estimateTeamsBonusSplit,
  formatTeamsPercentFromBps,
  formatTeamsTokenAmount,
  formatTeamsUsd,
  type TeamBonusState,
} from "@/lib/clients/teams";
import type { TxState } from "@/lib/tx/types";
import { teamsCopy } from "../messages";
import { isTeamsTxPending, TeamsTransactionFeedback } from "./TeamsTransactionFeedback";

type BonusCardProps = {
  bonus: TeamBonusState;
  financialDataAvailable?: boolean;
  canClaimBonus: boolean;
  permissionsUnverified?: boolean;
  viewerAddress?: string | null;
  onClaimBonus?: (recipient: string) => Promise<boolean>;
  txState?: TxState;
};

export function BonusCard({
  bonus,
  financialDataAvailable = true,
  canClaimBonus,
  viewerAddress,
  permissionsUnverified,
  onClaimBonus,
  txState,
}: BonusCardProps) {
  const [isMockClaimStaged, setIsMockClaimStaged] = useState(false);
  const split = estimateTeamsBonusSplit(bonus);
  const actionDescriptionId = useId();
  const status = teamsCopy.bonus.statuses[bonus.status];
  const pendingPeriods = bonus.periods.filter(
    (period) => period.status === "pending-finalization"
  ).length;
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const isTxPending = isTeamsTxPending(txState) || (hasSubmitted && txState?.status === "pending");
  const action = getBonusAction({
    bonus,
    canClaimBonus,
    hasLiveClaim: Boolean(onClaimBonus),
    hasRecipient: Boolean(viewerAddress),
    isMockClaimStaged,
    isTxPending,
  });

  return (
    <Card className="space-y-5 p-4 shadow-none sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-text-primary">{teamsCopy.bonus.title}</h2>
          <p className="text-sm leading-6 text-text-secondary">
            {teamsCopy.bonus.description}
          </p>
        </div>

        <Badge variant={status.variant}>{status.label}</Badge>
      </div>

      <dl className="grid gap-4 sm:grid-cols-3">
        <BonusMetric
          label={teamsCopy.bonus.summary.claimable}
          value={formatTeamsTokenAmount(bonus.totalClaimable, bonus.tokenSymbol)}
        />
        {split && (
          <>
            <BonusMetric
              label={teamsCopy.bonus.estimatedYbc}
              value={formatTeamsTokenAmount(split.ybc, bonus.tokenSymbol, 4)}
            />
            <BonusMetric
              label={teamsCopy.bonus.estimatedRecipient}
              value={formatTeamsTokenAmount(split.recipient, bonus.tokenSymbol, 4)}
            />
          </>
        )}
      </dl>

      {bonus.status === "claimable" && !split && (
        <p className="text-sm text-text-secondary">{teamsCopy.bonus.splitUnavailable}</p>
      )}
      <dl className="flex flex-wrap gap-x-8 gap-y-3">
        <BonusMetric
          label={teamsCopy.bonus.summary.periods}
          value={formatPeriodCount(bonus.includedPeriodCount)}
        />
        <BonusMetric
          label={teamsCopy.bonus.summary.awaitingFinalization}
          value={pendingPeriods > 0 ? formatPeriodCount(pendingPeriods) : teamsCopy.bonus.summary.noPendingFinalization}
        />
        {viewerAddress && canClaimBonus && (
          <div className="min-w-0">
            <dt className="text-sm text-text-secondary">{teamsCopy.bonus.recipient}</dt>
            <dd><AddressLink address={viewerAddress} variant="compact" /></dd>
          </div>
        )}
      </dl>

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4">
        <div className="min-w-0 flex-1 basis-64">
          <p id={actionDescriptionId} className="text-sm leading-6 text-text-primary">
            {permissionsUnverified && bonus.status === "claimable" ? teamsCopy.bonus.action.unverified : action.body}
          </p>
        </div>

        <Button
          className="h-auto min-h-11 py-2"
          variant={action.variant}
          disabled={action.disabled}
          isLoading={action.isLoading}
          aria-describedby={action.disabled ? actionDescriptionId : undefined}
          onClick={() => {
            if (action.canSubmitLiveClaim && onClaimBonus && viewerAddress) {
              setHasSubmitted(true);
              void onClaimBonus(viewerAddress).catch(() => undefined);
              return;
            }

            if (!action.canStageMockClaim) return;
            setIsMockClaimStaged(true);
          }}
        >
          {permissionsUnverified && bonus.status === "claimable" ? teamsCopy.bonus.action.unverifiedCta : action.label}
        </Button>
      </div>

      {hasSubmitted && <TeamsTransactionFeedback state={txState} />}

      <details className="border-t border-border">
        <summary className="cursor-pointer py-3 text-sm font-bold text-text-primary transition-colors hover:text-yearn-blue">
          {teamsCopy.bonus.periodDetailSummary}
        </summary>

        <div className="divide-y divide-border">
          {bonus.periods.length > 0 ? (
            bonus.periods.map((period) => {
              const periodStatus = teamsCopy.bonus.periodStatuses[period.status];

              return (
                <div
                  key={period.period}
                  className="py-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-bold text-text-primary">
                          {teamsCopy.bonus.periodLabel(period.period)}
                        </p>
                        <Badge variant={periodStatus.variant}>{periodStatus.label}</Badge>
                      </div>
                      <p className="text-sm leading-6 text-text-secondary">
                        {teamsCopy.bonus.periodStatuses[period.status].body}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <p className="text-sm text-text-secondary">
                          {teamsCopy.bonus.periodClaimable}
                        </p>
                        <p className="font-number text-base font-bold text-text-primary">
                          {formatTeamsTokenAmount(period.claimableYfi, bonus.tokenSymbol)}
                        </p>
                      </div>
                    </div>
                  </div>
                  <details className="mt-2">
                    <summary className="cursor-pointer py-3 text-sm font-medium text-text-secondary hover:text-text-primary">
                      {teamsCopy.bonus.mathTrigger}
                    </summary>
                    <BonusCalculation bonus={bonus} period={period} financialDataAvailable={financialDataAvailable} />
                  </details>
                </div>
              );
            })
          ) : (
            <p className="text-sm text-text-secondary">{teamsCopy.bonus.noPeriods}</p>
          )}
        </div>
      </details>
    </Card>
  );
}

function BonusCalculation({
  bonus,
  period,
  financialDataAvailable,
}: {
  bonus: TeamBonusState;
  period: TeamBonusState["periods"][number];
  financialDataAvailable: boolean;
}) {
  return (
    <dl className="grid min-w-0 gap-3 text-sm">
      <MathRow
        label={teamsCopy.bonus.math.profit}
        value={
          financialDataAvailable
            ? formatTeamsUsd(period.profitUsd)
            : teamsCopy.financialData.unavailableValue
        }
      />
      <MathRow
        label={teamsCopy.bonus.math.adjustedPrice}
        value={
          financialDataAvailable
            ? formatTeamsUsd(period.adjustedPriceUsd, 2)
            : teamsCopy.financialData.unavailableValue
        }
      />
      <MathRow
        label={teamsCopy.bonus.math.bonusFactor}
        value={formatTeamsPercentFromBps(period.bonusFactorBps)}
      />
      <MathRow
        label={teamsCopy.bonus.math.ybcSplit}
        value={period.ybcSplitBps === null ? teamsCopy.financialData.unavailableValue : formatTeamsPercentFromBps(period.ybcSplitBps, 2)}
      />
      <MathRow
        label={teamsCopy.bonus.math.yfiOutput}
        value={formatTeamsTokenAmount(period.claimableYfi, bonus.tokenSymbol)}
      />
    </dl>
  );
}

function BonusMetric({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="min-w-0">
      <dt className="text-sm text-text-secondary">
        {label}
      </dt>
      <dd className="mt-1 font-number text-base font-bold text-text-primary">{value}</dd>
    </div>
  );
}

function MathRow({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="grid min-w-0 grid-cols-2 items-start gap-3">
      <dt className="min-w-0 text-text-secondary">{label}</dt>
      <dd className="min-w-0 break-words text-right font-number font-bold text-text-primary [overflow-wrap:anywhere]">
        {value}
      </dd>
    </div>
  );
}

function formatPeriodCount(count: number) {
  return teamsCopy.bonus.periodCount(count);
}

function getBonusAction({
  bonus,
  canClaimBonus,
  hasLiveClaim,
  hasRecipient,
  isMockClaimStaged,
  isTxPending,
}: {
  bonus: TeamBonusState;
  canClaimBonus: boolean;
  hasLiveClaim: boolean;
  hasRecipient: boolean;
  isMockClaimStaged: boolean;
  isTxPending: boolean;
}) {
  if (isMockClaimStaged) {
    return {
      label: teamsCopy.bonus.action.stagedCta,
      body: teamsCopy.bonus.action.stagedBody,
      disabled: true,
      isLoading: false,
      variant: "secondary" as const,
      canStageMockClaim: false,
      canSubmitLiveClaim: false,
    };
  }

  if (bonus.status === "claimable" && canClaimBonus) {
    return {
      label: teamsCopy.bonus.action.claimCta,
      body: hasLiveClaim
        ? teamsCopy.bonus.action.liveClaimBody
        : teamsCopy.bonus.action.claimBody,
      disabled: isTxPending || (hasLiveClaim && !hasRecipient),
      isLoading: isTxPending,
      variant: "primary" as const,
      canStageMockClaim: !hasLiveClaim,
      canSubmitLiveClaim: hasLiveClaim && hasRecipient,
    };
  }

  if (bonus.status === "claimable") {
    return {
      label: teamsCopy.bonus.action.permissionCta,
      body: teamsCopy.bonus.action.permissionBody,
      disabled: true,
      isLoading: false,
      variant: "secondary" as const,
      canStageMockClaim: false,
      canSubmitLiveClaim: false,
    };
  }

  if (bonus.status === "pending-finalization") {
    return {
      label: teamsCopy.bonus.action.pendingCta,
      body: teamsCopy.bonus.action.pendingBody,
      disabled: true,
      isLoading: false,
      variant: "secondary" as const,
      canStageMockClaim: false,
      canSubmitLiveClaim: false,
    };
  }

  if (bonus.status === "claimed") {
    return {
      label: teamsCopy.bonus.action.claimedCta,
      body: teamsCopy.bonus.action.claimedBody,
      disabled: true,
      isLoading: false,
      variant: "secondary" as const,
      canStageMockClaim: false,
      canSubmitLiveClaim: false,
    };
  }

  return {
    label: teamsCopy.bonus.action.noneCta,
    body: teamsCopy.bonus.action.noneBody,
    disabled: true,
    isLoading: false,
    variant: "secondary" as const,
    canStageMockClaim: false,
    canSubmitLiveClaim: false,
  };
}
