"use client";

import { isPositionPending } from "@/lib/hooks/usePositionAmount";

import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Tooltip } from "@/components/ui/Tooltip";
import {
  useVeyfiAccount,
  useVeyfiMigration,
} from "@/lib/hooks/useVeyfi";
import { useStyfiApy } from "@/lib/hooks/useStyfi";
import { formatPercent, formatTokenAmount } from "@/lib/format";
import { veyfiCopy as copy } from "../messages";
import { useProtocol } from "@/state/protocol";
import { useEpochClock } from "@/lib/hooks/useEpochClock";
import { deriveMigratedVeYfiAprMetrics } from "@/lib/portfolio/governance";

export function MigrationCard() {
  const { data, isError } = useVeyfiAccount();
  const { write, state } = useVeyfiMigration();
  const { data: styfiApyBps } = useStyfiApy();
  const { globalData } = useProtocol();
  const { epochInfo } = useEpochClock({ tickMs: 1000 });

  if (isError || !data?.veYfi) return null;

  const {
    legacyBalance,
    lockedAmount,
    migrationEligible,
    migrated,
    unlockTime,
  } = data.veYfi;
  const showAction = legacyBalance > 0n && migrationEligible && !migrated;

  const isEpochZero = epochInfo?.currentEpoch === 0;
  const aprMetrics = deriveMigratedVeYfiAprMetrics({
    boostEpochs: data.veYfi.boostEpochs ?? 0,
    currentEpoch: epochInfo?.currentEpoch ?? 0,
    globalData,
    isEpochZero,
    fallbackBaseAprBps: styfiApyBps !== undefined ? Number(styfiApyBps) : null,
  });
  const baseAprValueLabel =
    aprMetrics.baseApr !== null ? formatPercent(aprMetrics.baseApr, 2) : "--%";
  const effectiveAprValueLabel =
    aprMetrics.effectiveApr !== null
      ? formatPercent(aprMetrics.effectiveApr, 2)
      : "--%";
  const baseAprLabelText = isEpochZero
    ? copy.migration.boost.stats.baseAprEpoch1
    : copy.migration.boost.stats.baseApr;
  const effectiveAprLabelText = isEpochZero
    ? copy.migration.boost.stats.effectiveAprEpoch1
    : copy.migration.boost.stats.effectiveApr;

  const breakdownTooltip = (
    <div className="w-full min-w-[200px] text-xs leading-tight">
      <div className="flex justify-between items-center mb-1">
        <span className="text-neutral-500">
          {baseAprLabelText}
        </span>
        <span className="font-number font-medium">{baseAprValueLabel}</span>
      </div>
      <div className="flex justify-between items-center mb-2">
        <span className="text-neutral-500">veYFI Boost</span>
        <span className="font-number font-medium">
          × {aprMetrics.boostMultiplier.toFixed(2)}
        </span>
      </div>

      <div className="border-t border-neutral-200 my-1.5" />

      <div className="flex justify-between items-center">
        <span className="text-disco-600 font-bold uppercase tracking-wide">
          {effectiveAprLabelText}
        </span>
        <span className="font-number font-bold text-base text-disco-600">
          {effectiveAprValueLabel}
        </span>
      </div>
    </div>
  );

  const unlockDateLabel = unlockTime ? new Date(unlockTime * 1000).toLocaleDateString(
    undefined,
    {
      year: "numeric",
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    },
  ) : "—";

  const formattedLegacy = formatTokenAmount(legacyBalance, 18, 2);
  const formattedLocked = formatTokenAmount(lockedAmount, 18, 2);

  if (legacyBalance > 0n && !migrated) {
    const busy = isPositionPending(state);
    const legacy = copy.migration.legacy;
    return (
      <Card id="migration-card" className="scroll-mt-24 space-y-3 p-4 sm:p-6">
        <h2 className="text-lg font-semibold text-neutral-900">{legacy.title}</h2>
        <p className="font-number text-2xl font-semibold text-neutral-900">{formattedLegacy} YFI</p>
        <p className="text-sm text-neutral-600">{showAction ? legacy.description : legacy.unavailable}</p>
        {showAction && (
          <details>
            <summary className="w-fit cursor-pointer py-3 text-sm font-semibold text-yearn-blue">{legacy.cta}</summary>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="max-w-prose space-y-1 text-sm text-neutral-600">
                <p>{legacy.date} · {unlockDateLabel}</p>
                <p>{legacy.terms}</p>
              </div>
              <Button variant="primary" onClick={() => write()} isLoading={busy} disabled={busy}>
                {legacy.confirm}
              </Button>
            </div>
          </details>
        )}
      </Card>
    );
  }

  if (migrated) {
    const boost = copy.migration.boost;
    return (
      <Card id="migration-card" className="scroll-mt-24 space-y-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <h2 className="text-lg font-semibold text-neutral-900">{boost.title}</h2>
          <a href="https://legacy-veyfi.yearn.fi" target="_blank" rel="noreferrer"
            className="py-3 text-sm font-semibold text-yearn-blue underline underline-offset-4">
            {boost.manageLink}
          </a>
        </div>
        <dl className="grid gap-3 text-sm text-neutral-600 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <dt>{boost.stats.amount}</dt>
            <dd className="text-lg font-semibold text-neutral-900">{formattedLocked} YFI</dd>
          </div>
          <div>
            <dt>{copy.migration.legacy.date}</dt>
            <dd className="text-lg font-semibold text-neutral-900">{unlockDateLabel}</dd>
          </div>
          <div>
            <dt>{boost.stats.currentBoost}</dt>
            <dd className="text-lg font-semibold text-neutral-900">{aprMetrics.boostMultiplier.toFixed(2)}x Boost</dd>
          </div>
          <div>
            <dt>{effectiveAprLabelText}</dt>
            <dd>
              <Tooltip content={breakdownTooltip} side="top" align="end">
                <button type="button" onClick={event => event.currentTarget.focus()}
                  onKeyDown={event => { if (event.key === "Escape") event.currentTarget.blur(); }}
                  className="min-h-10 cursor-help text-lg font-semibold text-neutral-900 underline decoration-dotted underline-offset-4">
                  {effectiveAprValueLabel}
                </button>
              </Tooltip>
            </dd>
          </div>
        </dl>
        <p className="text-sm text-neutral-600">{boost.description}</p>
      </Card>
    );
  }

  return null;
}
