"use client";

import { useId, useState } from "react";
import { LlyfiTokenState } from "@/lib/clients/veyfi";
import { IconChevron } from "@/components/icons/IconChevron";
import { formatTokenAmount, formatPercent } from "@/lib/format";
import { cn } from "@/lib/cn";
import { LlyfiInfoTab } from "./tabs/LlyfiInfoTab";
import { LlyfiRowCockpit } from "./LlyfiRowCockpit";
import { useStyfiApy } from "@/lib/hooks/useStyfi";
import { veyfiCopy as copy } from "../messages";
import { useProtocol } from "@/state/protocol";
import { useIdentity } from "@/state/identity";
import { useEpochClock } from "@/lib/hooks/useEpochClock";
import { getLlyfiDisplaySymbol } from "@/lib/clients/veyfi/display";
import { resolveVeyfiDisplayBoostMultiplier } from "@/lib/clients/veyfi/boost";
import { deriveLlyfiAprMetrics } from "@/lib/portfolio/governance";

export const lockerGrid = "lg:grid-cols-[1fr_1.65fr_1fr_1fr_1fr_5rem] items-center gap-4 p-4 [overflow-wrap:anywhere]";

type LlyfiTokenRowProps = {
  accountUnavailable?: boolean;
  initiallyExpanded?: boolean;
  token: LlyfiTokenState;
  maxBoostMultiplier?: number;
};

export function LlyfiTokenRow({
  token,
  maxBoostMultiplier,
  accountUnavailable = false,
  initiallyExpanded = false,
}: LlyfiTokenRowProps) {
  const id = useId();
  const [isExpanded, setIsExpanded] = useState(initiallyExpanded);
  const [visited, setVisited] = useState(initiallyExpanded);
  const { data: baseApyBps } = useStyfiApy();
  const { globalData } = useProtocol();
  const { canTransact, isWrongNetwork } = useIdentity();
  const { epochInfo } = useEpochClock({ tickMs: 60_000 });

  const toNumber = (value?: string | number | null) => {
    if (value === null || value === undefined) return null;
    const numeric = typeof value === "string" ? Number(value) : value;
    return Number.isFinite(numeric) ? numeric : null;
  };

  const formatPercentSmart = (value: number, maximumFractionDigits = 1) => {
    if (!Number.isFinite(value)) return "0%";
    const percentValue = value * 100;
    if (Math.abs(percentValue) >= 1000) {
      const compact = Intl.NumberFormat("en-US", {
        notation: "compact",
        maximumFractionDigits,
      }).format(percentValue);
      return `${compact}%`;
    }
    return formatPercent(value, maximumFractionDigits);
  };

  const displaySymbol = getLlyfiDisplaySymbol(token.symbol);

  // --- Derived Metrics ---
  const staked = token.stakedBalance + token.cooldownBalance;
  const wallet = token.walletBalance;

  const maxBoostBps = toNumber(globalData?.global?.maxBoostBps);
  const boostMultiplier = resolveVeyfiDisplayBoostMultiplier({
    // Connected users should use their lock-specific boost when available.
    statsMaxBoostMultiplier: canTransact ? null : maxBoostMultiplier,
    tokenBoostMultiplier: token.veyfiBoost,
    globalMaxBoostBps: maxBoostBps,
    preferTokenBoost: true,
  });

  const isEpochZero = epochInfo?.currentEpoch === 0;
  const llyfiApr = deriveLlyfiAprMetrics({
    symbol: token.symbol,
    depositorCapacity: token.depositorCapacity,
    depositorTotalSupply: token.depositorTotalSupply,
    boostMultiplier,
    globalData,
    isEpochZero,
    fallbackBaseAprBps: baseApyBps !== undefined ? Number(baseApyBps) : null,
  });
  const utilizationRatioRaw = llyfiApr.utilizationRatio;
  const utilizationRatioLabel =
    utilizationRatioRaw < 0.01 ? "<1%" : formatPercent(utilizationRatioRaw, 2);
  const effectiveApy = llyfiApr.effectiveApr ?? 0;
  const baseApyForTooltip = llyfiApr.baseApr ?? 0;
  const boostedBaseApy = llyfiApr.boostedBaseApr ?? 0;
  const baseApyLabel = isEpochZero
    ? copy.manage.row.tooltips.apr.baseEpoch1
    : copy.manage.row.tooltips.apr.base;
  const effectiveApyLabel = isEpochZero
    ? copy.manage.row.tooltips.apr.effectiveEpoch1
    : copy.manage.row.tooltips.apr.effective;

  // Ratio uses YFI-locked capacity; secondary display uses scaled token amounts.
  const displayStaked = llyfiApr.stakedForRatio;
  const displayCapacity = llyfiApr.backingYfi;
  const displayScale = token.exchangeRate > 0n ? token.exchangeRate : 1n;
  const displayStakedScaled = displayStaked * displayScale;
  const displayCapacityScaled = displayCapacity * displayScale;

  const formatCompact = (val: bigint) => {
    return Intl.NumberFormat("en-US", {
      notation: "compact",
      maximumFractionDigits: 1,
    }).format(Number(val) / 1e18);
  };

  const aprTooltipContent = (
    <div className="w-full text-sm leading-tight">
      <div className="flex justify-between items-center mb-1">
        <span className="text-neutral-500">{baseApyLabel}</span>
        <span className="font-number font-medium">
          {formatPercent(baseApyForTooltip, 2)}
        </span>
      </div>
      <div className="flex justify-between items-center mb-2">
        <span className="text-neutral-500">
          {copy.manage.row.tooltips.apr.boost}
        </span>
        <span className="font-number font-medium">
          × {boostMultiplier.toFixed(2)}
        </span>
      </div>

      <div className="border-t border-neutral-200 my-1.5" />

      <div className="flex justify-between items-center mb-1">
        <span className="text-neutral-900 font-bold">
          {copy.manage.row.tooltips.apr.boostedBase}
        </span>
        <span className="font-number font-bold text-neutral-900">
          {formatPercent(boostedBaseApy, 2)}
        </span>
      </div>
      <div className="flex justify-between items-center mb-2">
        <span className="text-neutral-500">
          {copy.manage.row.tooltips.apr.ratio}
        </span>
        <span className="font-number font-medium">
          ÷ {utilizationRatioLabel}
        </span>
      </div>

      <div className="border-t border-neutral-300 my-1.5" />

      <div className="flex justify-between items-center">
        <span className="text-disco-600 font-bold uppercase tracking-wide">
          {effectiveApyLabel}
        </span>
        <span className="font-number font-bold text-base text-disco-600">
          {formatPercentSmart(effectiveApy, 2)}
        </span>
      </div>
    </div>
  );

  const row = copy.manage.row;
  const hasBalance = canTransact && !accountUnavailable;
  const apr = llyfiApr.effectiveApr;
  const ratio = (
    <span className="block font-number">
      {utilizationRatioLabel}
      <span className="block text-xs text-neutral-600">
        {formatCompact(displayStakedScaled)} / {formatCompact(displayCapacityScaled)}
      </span>
    </span>
  );
  const backing = (
    <span className="block font-number">
      {formatTokenAmount(displayCapacity, 18, 2)} YFI
      <span className="block text-xs text-neutral-600">{row.boostLabel(boostMultiplier.toFixed(2) + "×")}</span>
    </span>
  );
  return (
    <div>
      <button
        type="button"
        aria-expanded={isExpanded}
        aria-controls={id}
        onClick={() => {
          setVisited(true);
          setIsExpanded(!isExpanded);
        }}
        className={cn(lockerGrid,
          "grid w-full grid-cols-[minmax(0,1fr)_minmax(0,1fr)] text-left hover:bg-surface-secondary focus-visible:outline-2 focus-visible:outline-yearn-blue",
          isExpanded && "bg-surface-secondary"
        )}
      >
        <span className="font-semibold text-neutral-900">
          {displaySymbol}
          <span className="block text-sm font-normal text-neutral-600">{token.name}</span>
        </span>
        <span className="col-span-2 text-sm lg:col-span-1 lg:text-right">
          {hasBalance ? (
            <>
              <span className="block font-number font-semibold text-neutral-900">
                <span className="font-sans font-normal text-neutral-600 lg:hidden">{copy.manage.columns.deposits} </span>
                {formatTokenAmount(staked)} {displaySymbol}
              </span>
              {token.withdrawable > 0n && (
                <span className="block font-medium text-yearn-blue">
                  {row.ready} {formatTokenAmount(token.withdrawable)} {displaySymbol}
                </span>
              )}
              {wallet > 0n && (
                <span className="block text-neutral-600">
                  {row.wallet} {formatTokenAmount(wallet)} {displaySymbol}
                </span>
              )}
            </>
          ) : isWrongNetwork ? row.wrongNetworkLabel : accountUnavailable ? row.unknown : row.connectWalletLabel}
        </span>
        <span className="row-start-1 col-start-2 text-right lg:col-auto lg:row-auto">
          <span className="block text-xs text-neutral-600 lg:hidden">{effectiveApyLabel}</span>
          <span className="font-number font-bold text-disco-600 text-lg leading-tight">
            {apr == null ? "—" : formatPercentSmart(apr, 1)}
          </span>
          {llyfiApr.boostedBaseApr != null && (
            <span className="hidden text-xs text-neutral-600 lg:block">
              {row.boostedBaseLabel(formatPercent(boostedBaseApy, 1))}
            </span>
          )}
        </span>
        <span className="hidden text-right lg:block">{backing}</span>
        <span className="hidden text-right lg:block">{ratio}</span>
        <span className="col-span-2 flex items-center justify-between gap-1 text-sm font-semibold text-yearn-blue lg:col-span-1">
          {isExpanded ? row.collapse : row.adjust}
          <IconChevron className={cn("size-4 shrink-0", isExpanded && "rotate-180")} />
        </span>
      </button>
      <div id={id} hidden={!isExpanded} className="p-4 sm:p-6">
        <div className="grid gap-5 lg:grid-cols-2 lg:gap-10">
          {visited && (hasBalance ? <LlyfiRowCockpit token={token} /> : <LlyfiInfoTab token={token} />)}
          <div className="min-w-0 space-y-3 text-sm text-neutral-600 [overflow-wrap:anywhere]">
            {hasBalance && (
              <dl className="space-y-2 border-b border-border pb-3">
                {([
                  [row.wallet, wallet],
                  [row.active, token.stakedBalance],
                  [row.unstaking, token.cooldownBalance],
                  [row.ready, token.withdrawable],
                ] as const).map(([label, amount]) => (
                  <div key={label} className="flex flex-wrap justify-between gap-x-3">
                    <dt>{label}{label === row.ready && <span className="block text-xs">{row.subset}</span>}</dt>
                    <dd className="font-number font-medium text-neutral-900">{formatTokenAmount(amount)} {displaySymbol}</dd>
                  </div>
                ))}
              </dl>
            )}
            <div className="flex flex-wrap justify-between gap-4 lg:hidden">
              <span>{copy.manage.columns.backing}{backing}</span>
              <span>{copy.manage.columns.ratio}{ratio}</span>
            </div>
            <details>
              <summary className="cursor-pointer py-3 font-semibold">{row.details}</summary>
              {apr == null ? row.unknown : aprTooltipContent}
              <p className="mt-2">{row.tooltips.ratio}</p>
            </details>
          </div>
        </div>
      </div>
    </div>
  );
}
