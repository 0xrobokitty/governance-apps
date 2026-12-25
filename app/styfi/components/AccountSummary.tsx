"use client";

import { useState } from "react";
import Image from "next/image";
import { formatUnits } from "viem";
import { Button } from "@/components/ui/Button";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tooltip } from "@/components/ui/Tooltip";
import { LogoStyfi } from "@/components/icons/LogoStyfi";
import { LogoStyfix } from "@/components/icons/LogoStyfix";
import { LogoYearnGlyph } from "@/components/icons/LogoYearnGlyph";
import { IconLinkOut } from "@/components/icons/IconLinkOut";
import { IconPlaceholderToken } from "@/components/icons/IconPlaceholderToken";
import { formatTokenAmount } from "@/lib/format";
import { resolveGovernanceAppHref, resolveGovernanceAppPathHref } from "@/lib/governance-links";
import { getLlyfiDisplaySymbol } from "@/lib/clients/veyfi/display";
import { ModeComparison } from "./ModeComparison";
import type { StyfiAsset } from "./types";
import type { ExternalPosition } from "../external-positions";
import type { StyfiYbcMembership } from "@/lib/clients/styfi/apr-types";
import { styfiCopy } from "../messages";

const EXTERNAL_TOKEN_LOGOS: Record<string, string> = {
  veyfi: "/tokens/veyfi.png",
  sdyfi: "/tokens/sdyfi.svg",
  upyfi: "/tokens/supyfi.svg",
  supyfi: "/tokens/supyfi.svg",
  coveyfi: "/tokens/coveyfi.png",
};

function getExternalTokenLogo(symbol: string): string | null {
  return EXTERNAL_TOKEN_LOGOS[symbol.toLowerCase()] ?? null;
}

function formatUnlockDate(timestamp: number) {
  const date = new Date(timestamp * 1000);
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    year: "numeric",
  }).format(date);
}

function formatCompactTokenAmount(amount: bigint, decimals = 18): string {
  const asNumber = Number.parseFloat(formatUnits(amount, decimals));
  if (!Number.isFinite(asNumber) || asNumber < 1) return formatTokenAmount(amount, decimals);
  return asNumber.toLocaleString("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  });
}

function formatExternalMetricAmount(position: ExternalPosition, amount: bigint) {
  if (getLlyfiDisplaySymbol(position.symbol) === "supYFI") {
    return formatCompactTokenAmount(amount);
  }
  return formatTokenAmount(amount);
}

export type AccountBalances = {
  styfi: {
    active: bigint;
    unstaking: bigint;
    withdrawable: bigint;
    total: bigint;
  };
  styfix: {
    active: bigint;
    unstaking: bigint;
    withdrawable: bigint;
    total: bigint;
  };
};

type AccountSummaryProps = {
  selectedAsset: StyfiAsset;
  onSelectAsset: (asset: StyfiAsset, withdraw?: boolean) => void;
  balances: AccountBalances | null;
  isLoading: boolean;
  isConnected: boolean;
  isWrongNetwork: boolean;
  onConnect?: () => void;
};

const copy = styfiCopy.accountSummary;

export function AccountSummary({
  selectedAsset,
  onSelectAsset,
  balances,
  isLoading,
  isConnected,
  isWrongNetwork,
  onConnect,
}: AccountSummaryProps) {
  if (isWrongNetwork) {
    return <p role="status" className="text-sm text-amber-800">{styfiCopy.page.connectBanner.wrongNetwork}</p>;
  }
  if (isConnected && isLoading) return <Skeleton className="h-20 w-full" />;
  if (isConnected && !balances) {
    return <p role="status" className="text-sm text-amber-800">{copy.unavailable}</p>;
  }

  const rows = isConnected && balances ? [
    { asset: "stYFI" as const, ...balances.styfi },
    { asset: "stYFIx" as const, ...balances.styfix },
  ].filter(row => row.total > 0n || row.withdrawable > 0n) : [];

  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold text-neutral-900">
        {rows.length ? copy.positions : copy.compare}
      </h2>
      {rows.length ? rows.map(row => {
        const Logo = row.asset === "stYFI" ? LogoStyfi : LogoStyfix;
        const hasReleased = row.withdrawable > 0n;
        return (
          <button
            type="button"
            key={row.asset}
            onClick={() => onSelectAsset(row.asset, hasReleased)}
            data-testid="styfi-position-row"
            className={rowClass}
          >
            <span className="flex items-center gap-2 font-semibold text-neutral-900">
              <Logo className="size-8 shrink-0" aria-hidden />
              <span>{row.asset}
                <span className="block text-sm font-medium text-yearn-blue">{hasReleased ? copy.withdraw : copy.manage}</span>
              </span>
            </span>
            <BalanceDetails
              total={formatTokenAmount(row.total)}
              active={formatTokenAmount(row.active)}
              unstaking={formatTokenAmount(row.unstaking)}
              withdrawable={formatTokenAmount(row.withdrawable)}
              hasReleased={hasReleased}
            />
          </button>
        );
      }) : (
        <>
          <ModeComparison selectedAsset={selectedAsset} onSelectAsset={onSelectAsset} />
          <p className="text-sm text-neutral-600">{copy.terms}</p>
          {!isConnected && onConnect && (
            <Button className="w-full sm:w-auto" onClick={onConnect}>
              {styfiCopy.page.connectBanner.cta}
            </Button>
          )}
        </>
      )}
    </section>
  );
}

export function OtherPositions({
  now,
  externalPositions,
  ybcMembership,
  hostname,
  isLoading,
  unavailable,
}: {
  now: number;
  externalPositions: ExternalPosition[];
  ybcMembership?: StyfiYbcMembership | null;
  hostname?: string | null;
  isLoading?: boolean;
  unavailable?: boolean;
}) {
  if (!isLoading && !unavailable && !externalPositions.length && !ybcMembership) return null;
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold text-neutral-900">{copy.ybc.section}</h2>
      {isLoading && <Skeleton className="h-16 w-full" />}
      {unavailable && <p role="status" className="text-sm text-amber-800">{copy.otherUnavailable}</p>}
      {externalPositions.map(position => (
        <ExternalPositionRow
          key={position.id}
          position={position}
          now={now}
          href={resolveGovernanceAppPathHref("veyfi", `/${position.href.slice("/veyfi".length)}`, hostname)}
        />
      ))}
      {ybcMembership && <YbcMembershipRow membership={ybcMembership} href={resolveGovernanceAppHref("ybc", hostname)} />}
    </section>
  );
}

function YbcMembershipRow({ membership, href }: { membership: StyfiYbcMembership; href: string }) {
  const copy = styfiCopy.accountSummary.ybc;
  const share = membership.rewardShareBps === 0n && membership.eligibleStakeYfi > 0n ? "<0.01"
    : formatTokenAmount(membership.rewardShareBps, 2, 2);
  const backing = formatTokenAmount(membership.rewardBackingYfi);
  return (
    <div className="flex flex-col gap-4 rounded-lg border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between" data-testid="ybc-membership-row">
      <a href={href} aria-label={copy.open} className="group inline-flex min-h-10 min-w-0 items-center gap-3 self-start rounded transition-colors hover:text-neutral-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900 sm:self-auto">
        <span aria-hidden className="shrink-0"><LogoYearnGlyph className="size-8" backClassName="text-yearn-blue" frontClassName="text-white" /></span>
        <span className="min-w-0">
          <span className="flex items-center gap-1.5 text-base font-bold text-neutral-900">
            {copy.title}<IconLinkOut className="size-3.5 shrink-0 text-neutral-400" aria-hidden />
          </span>
          <span className="block text-xs font-medium text-neutral-500">{copy.symbol}</span>
        </span>
      </a>
      <div className="flex shrink-0 justify-end text-right md:w-52 lg:w-56">
        <Tooltip side="top" align="end" content={
          <span className="block space-y-2">
            <span className="block font-semibold text-neutral-900">{copy.calculation}</span>
            <span className="block font-number tabular-nums text-neutral-900">{copy.formula(share, formatTokenAmount(membership.totalRewardBackingYfi), backing)}</span>
            <span className="block">{copy.explanation}</span>
            {!membership.rewardsEnabled && <span className="block">{copy.disabled}</span>}
          </span>
        }>
          <button type="button" aria-label={copy.backing} className="flex min-h-12 cursor-help flex-col items-end justify-center gap-0.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900" onClick={event => event.currentTarget.focus()} onKeyDown={event => { if (event.key === "Escape") event.currentTarget.blur(); }}>
            <span className="font-number text-xl font-bold tabular-nums text-neutral-900" data-testid="ybc-estimated-backing">{backing} YFI</span>
            <span className="text-xs font-semibold text-neutral-600 underline decoration-dotted underline-offset-4">{copy.backing}</span>
          </button>
        </Tooltip>
      </div>
    </div>
  );
}

const rowClass = "grid w-full min-w-0 grid-cols-1 items-center gap-3 rounded-box border border-border bg-surface p-4 text-left transition-colors [overflow-wrap:anywhere] hover:bg-surface-secondary/40 focus-visible:outline-2 focus-visible:outline-yearn-blue md:grid-cols-[minmax(9rem,1fr)_minmax(0,4fr)]";
const metricsClass = "grid min-w-0 grid-cols-1 gap-2 text-sm sm:grid-cols-4 sm:text-right";

function Metric({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <span className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 sm:flex-col sm:items-end">
      <span className="text-neutral-600">{label}</span>
      <span className={highlight ? "font-number font-semibold text-yearn-blue" : "font-number font-semibold text-neutral-900"}>
        {value}
      </span>
    </span>
  );
}

function BalanceDetails({ total, active, unstaking, withdrawable, hasReleased, symbol }: {
  total: string;
  active: string;
  unstaking: string;
  withdrawable: string;
  hasReleased: boolean;
  symbol?: string;
}) {
  const unit = symbol || "YFI";
  return (
    <span className={metricsClass}>
      <Metric label={symbol ? copy.equivalent : copy.total} value={`${total} YFI`} />
      <Metric label={copy.active} value={`${active} ${unit}`} />
      <Metric label={copy.unstaking} value={`${unstaking} ${unit}`} />
      <span>
        <Metric label={copy.ready} value={`${withdrawable} ${unit}`} highlight={hasReleased} />
        {hasReleased && <span className="block text-xs text-neutral-600">{copy.included}</span>}
      </span>
    </span>
  );
}

function ExternalPositionRow({ now, position, href }: {
  now: number;
  position: ExternalPosition;
  href: string;
}) {
  const symbol = getLlyfiDisplaySymbol(position.symbol);
  const isVeYfi = position.symbol === "veYFI";
  const total = formatTokenAmount(position.balanceYfi);
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" data-testid="external-position-row" className={rowClass}>
      <span className="flex items-center gap-2">
        <ExternalTokenIcon symbol={position.symbol} />
        <span>
          <span className="flex items-center gap-1 font-semibold text-neutral-900">
            {symbol}<IconLinkOut className="size-3.5 text-neutral-500" aria-hidden />
          </span>
          <span className="text-sm text-neutral-600">{position.subLabel}</span>
        </span>
      </span>
      {isVeYfi ? (
        <span className={metricsClass}>
          <Metric label={copy.total} value={`${total} YFI`} />
          <Metric label={copy.unlock} value={position.unlockTime ? formatUnlockDate(position.unlockTime) : "—"} />
          <Metric label={copy.status} value={!position.unlockTime ? "—" : position.unlockTime <= now ? copy.unlocked : copy.locked} />
          <Metric label={copy.boost} value={`${position.boostMultiplier.toFixed(2)}×`} />
        </span>
      ) : (
        <BalanceDetails
          symbol={symbol}
          total={total}
          active={formatExternalMetricAmount(position, position.activeYfi)}
          unstaking={formatExternalMetricAmount(position, position.unstakingYfi)}
          withdrawable={formatExternalMetricAmount(position, position.withdrawableYfi)}
          hasReleased={position.withdrawableYfi > 0n}
        />
      )}
    </a>
  );
}

function ExternalTokenIcon({ symbol }: { symbol: string }) {
  const [failed, setFailed] = useState(false);
  const src = getExternalTokenLogo(symbol);

  if (!src || failed) {
    return (
      <IconPlaceholderToken
        letters={symbol.slice(0, 2)}
        className="size-8"
      />
    );
  }

  return (
    <Image
      src={src}
      alt=""
      width={32}
      height={32}
      aria-hidden
      className="size-8 shrink-0 rounded-full object-cover"
      onError={() => setFailed(true)}
    />
  );
}
