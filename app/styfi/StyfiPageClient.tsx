"use client";

import { GovernanceAppNotice } from "../GovernanceShell";
import { useChainModal, useConnectModal } from "@/web3/wallet-ui";
import { useIdentity } from "@/state/identity";
import { Button } from "@/components/ui/Button";
import { StatsBar } from "@/components/ui/StatsBar";
import { Tooltip } from "@/components/ui/Tooltip";
import { formatPercent, formatTokenAmount } from "@/lib/format";
import {
  useStyfiAccount,
  useStyfiStats,
} from "@/lib/hooks/useStyfi";
import { useStyfiApr } from "@/lib/hooks/useStyfiApr";
import { useVeyfiAccount, useVeyfiStats } from "@/lib/hooks/useVeyfi";
import { StyfiCockpit } from "./components/StyfiCockpit";
import { AccountSummary, OtherPositions } from "./components/AccountSummary";
import type { StyfiAsset } from "./components/types";
import { styfiCopy as copy } from "./messages";
import { MockControls } from "./components/MockControls";
import { useProtocol } from "@/state/protocol";
import { useCallback, useEffect, useRef, useState } from "react";
import type { StyfiAccountState } from "@/lib/clients/styfi/types";
import { useEpochClock } from "@/lib/hooks/useEpochClock";
import { CrossAppNudge } from "@/components/domain/CrossAppNudge";
import { useCrossChainNudge } from "@/lib/hooks/useCrossChainNudge";
import { scrollToTargetWhenReady } from "@/lib/scrollToTarget";
import { deriveExternalPositions } from "./external-positions";
import { getLlyfiBackingYfi } from "@/lib/portfolio/governance";
import { ContractsFooter } from "@/components/domain/ContractsFooter";
import {
  REWARD_CLAIMER_ADDRESS,
  REWARD_TOKEN_CONFIG,
  STYFI_ADDRESS,
  STYFIX_ADDRESS,
  YFI_ADDRESS,
} from "@/lib/constants";

function deriveBalances(account: StyfiAccountState) {
  const styfiActive = account.styfiActive;
  const styfiUnstaking = account.styfiInCooldown + account.styfiUnlocked;
  const styfiWithdrawable = account.styfiWithdrawable;
  const styfiTotalRaw = styfiActive + styfiUnstaking;
  const styfiTotal = styfiTotalRaw > 0n ? styfiTotalRaw : styfiWithdrawable;

  const styfixActive =
    account.styfiX.assetsActive > 0n
      ? account.styfiX.assetsActive
      : account.styfiX.sharesActive;
  const styfixUnstaking = account.styfiX.assetsUnlocked + (
    account.styfiX.assetsInCooldown > 0n
      ? account.styfiX.assetsInCooldown
      : account.styfiX.sharesInCooldown);
  const styfixWithdrawable = account.styfiX.assetsWithdrawable;
  const styfixTotalRaw =
    styfixActive + styfixUnstaking;
  const styfixTotal = styfixTotalRaw > 0n ? styfixTotalRaw : styfixWithdrawable;

  return {
    styfi: {
      active: styfiActive,
      unstaking: styfiUnstaking,
      withdrawable: styfiWithdrawable,
      total: styfiTotal,
    },
    styfix: {
      active: styfixActive,
      unstaking: styfixUnstaking,
      withdrawable: styfixWithdrawable,
      total: styfixTotal,
    },
  };
}

type StyfiPageClientProps = {
  hostname?: string | null;
};

export function StyfiPageClient({ hostname }: StyfiPageClientProps) {
  const { address } = useIdentity();
  const { usesMockBackend } = useProtocol();
  const [lastAddress, setLastAddress] = useState(address);
  const [initialAsset, setInitialAsset] = useState<StyfiAsset>();
  // Carry an explicit voting choice across connection only. Every wallet
  // gets a fresh form and switching or disconnecting resets the preference.
  if (address !== lastAddress) {
    setLastAddress(address);
    if (lastAddress) setInitialAsset(undefined);
  }

  return (
    <>
      <StyfiPageShell key={address} hostname={hostname} initialAsset={initialAsset} onChooseBeforeConnect={setInitialAsset} />
      {usesMockBackend && <MockControls />}
    </>
  );
}

function StyfiPageShell({ hostname, initialAsset, onChooseBeforeConnect }: StyfiPageClientProps & {
  initialAsset?: StyfiAsset;
  onChooseBeforeConnect: (asset: StyfiAsset) => void;
}) {
  const { isConnected, isWrongNetwork } = useIdentity();
  const { openChainModal } = useChainModal();
  const { openConnectModal } = useConnectModal();
  const { data: apr } = useStyfiApr();
  const { data: stats } = useStyfiStats();
  const staking = useStyfiAccount();
  const account = staking.isError ? null : staking.data;
  const { data: veyfiAccount, isLoading: isVeyfiLoading, isError: isVeyfiError } = useVeyfiAccount();
  const { data: veyfiStats } = useVeyfiStats();
  const { globalData } = useProtocol();
  const { epochInfo, now } = useEpochClock({ tickMs: 60_000 });
  const [selectedAsset, setSelectedAsset] = useState<StyfiAsset | undefined>(initialAsset);
  const cockpitRef = useRef<HTMLDivElement>(null);
  const { nudge, dismiss } = useCrossChainNudge({
    currentApp: "styfi",
    hostname,
  });

  const handleSelectAsset = useCallback((asset: StyfiAsset) => {
    setSelectedAsset(asset);
  }, []);

  const [activeTab, setActiveTab] = useState<"stake" | "unstake">("stake");
  const handleHeroSelect = useCallback((asset: StyfiAsset, withdraw = false) => {
    setSelectedAsset(asset);
    setActiveTab(withdraw ? "unstake" : "stake");
    if (!isConnected) {
      onChooseBeforeConnect(asset);
      return;
    }
    const target = cockpitRef.current;
    if (!target) return;
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "start" });
  }, [isConnected, onChooseBeforeConnect]);

  // Resolve the initial selection once, without an effect-driven render.
  if (selectedAsset === undefined && account) {
    const derived = deriveBalances(account);
    setSelectedAsset(
      derived.styfi.total > derived.styfix.total ? "stYFI" : "stYFIx"
    );
  }

  useEffect(() => {
    if (typeof window === "undefined") return;

    const search = new URLSearchParams(window.location.search);
    const focus = search.get("focus");
    const hash = window.location.hash.slice(1);
    const targetId =
      hash ||
      (focus === "rewards"
        ? "rewards"
        : focus === "stake"
          ? "stake-manage"
          : "");
    if (!targetId) return;

    return scrollToTargetWhenReady(targetId);
  }, []);

  // Dynamic stats or loading placeholder
  const totalSupply = stats
    ? formatTokenAmount(stats.totalSupply, 18, 0) + " YFI"
    : "-- YFI";

  const statsApyBps = apr?.baseAprBps ?? undefined;
  const formattedApy = apr?.styfixAprBps == null
    ? "--%"
    : formatPercent(Number(apr.styfixAprBps) / 10000, 2);
  const activeAsset = selectedAsset ?? "stYFIx";
  const balances = account ? deriveBalances(account) : null;
  const externalPositions = deriveExternalPositions(
    veyfiAccount,
    epochInfo?.currentEpoch ?? null,
    globalData,
    statsApyBps,
  );
  const hasGlobalStakedData = !!stats && !!veyfiStats;
  const styfiStaked = stats?.totalStaked ?? 0n;
  const migratedVeYfi = veyfiStats?.migratedYfi ?? 0n;
  const llyfiLocked =
    veyfiStats?.tokens.reduce((sum, token) => {
      return (
        sum +
        getLlyfiBackingYfi({
          symbol: token.symbol,
          fallbackCapacity: token.redemption.capacity,
          globalData,
        })
      );
    }, 0n) ?? 0n;
  const globalStaked = styfiStaked + migratedVeYfi + llyfiLocked;
  const globalStakedLabel = `${formatTokenAmount(globalStaked, 18, 0)} YFI`;
  let stakedPercentage = "0.0";
  if (hasGlobalStakedData && stats.totalSupply > 0n) {
    const ratio = Number((globalStaked * 10000n) / stats.totalSupply) / 100;
    stakedPercentage = ratio.toFixed(1);
  }
  const stakedTooltipContent = hasGlobalStakedData ? (
    <div className="w-full min-w-[240px] text-xs leading-tight">
      <div className="mb-2 font-bold uppercase tracking-wide text-neutral-500">
        Ecosystem Breakdown
      </div>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-neutral-600">stYFI & stYFIx</span>
        <span className="font-medium font-number">
          {formatTokenAmount(styfiStaked, 18, 0)} YFI
        </span>
      </div>
      <div className="mb-1 flex items-center justify-between">
        <span className="text-neutral-600">Liquid Lockers</span>
        <span className="font-medium font-number">
          {formatTokenAmount(llyfiLocked, 18, 0)} YFI
        </span>
      </div>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-neutral-600">Migrated veYFI</span>
        <span className="font-medium font-number">
          {formatTokenAmount(migratedVeYfi, 18, 0)} YFI
        </span>
      </div>
      <div className="my-1.5 border-t border-neutral-200" />
      <div className="flex items-center justify-between">
        <span className="font-bold text-neutral-900">Total Participating</span>
        <span className="font-bold font-number text-neutral-900">
          {formatTokenAmount(globalStaked, 18, 0)} YFI
        </span>
      </div>
    </div>
  ) : null;
  const stakedValue = hasGlobalStakedData ? (
    <Tooltip content={stakedTooltipContent} side="bottom">
      <button
        type="button"
        className="min-h-10 min-w-10 cursor-help border-b border-dotted border-neutral-400 transition-colors hover:text-neutral-700 focus:outline-none focus-visible:text-neutral-700"
        aria-label="View ecosystem staking breakdown"
      >
        {globalStakedLabel} ({stakedPercentage}%)
      </button>
    </Tooltip>
  ) : "-- YFI";
  const hasStake = !!balances && (balances.styfi.total > 0n || balances.styfix.total > 0n);

  return (
    <div className="space-y-0">
      <StatsBar
        data-testid="styfi-stats"
        items={[
          {
            label: copy.page.stats.totalSupply.label,
            value: totalSupply,
          },
          {
            label: copy.page.stats.staked.label,
            value: stakedValue,
          },
          {
            label: copy.page.stats.apr.label,
            value: (
              <Tooltip content={copy.rewards.apr.delegatedTooltip} side="bottom">
                <button
                  type="button"
                  aria-label={copy.page.stats.apr.label}
                  onClick={event => event.currentTarget.focus()}
                  onKeyDown={event => { if (event.key === "Escape") event.currentTarget.blur(); }}
                  className="relative cursor-help tabular-nums underline decoration-dotted decoration-neutral-400 underline-offset-4 transition-colors after:absolute after:inset-x-0 after:-inset-y-3 hover:text-neutral-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-neutral-900"
                >
                  {formattedApy}
                </button>
              </Tooltip>
            ),
          },
        ]}
      />
      <GovernanceAppNotice placement="after-stats" />

      <div className="container mx-auto px-4 md:px-6 pt-6 space-y-6 pb-16">
        <h1 className="text-2xl font-semibold tracking-tight text-neutral-900 md:text-3xl">
          {copy.accountSummary.title}
        </h1>
        <AccountSummary
          selectedAsset={activeAsset}
          onSelectAsset={handleHeroSelect}
          balances={balances}
          isLoading={staking.isLoading}
          isConnected={isConnected}
          isWrongNetwork={isWrongNetwork}
          onConnect={openConnectModal}
        />

        {isWrongNetwork && openChainModal && (
          <Button variant="secondary" onClick={openChainModal}>{copy.page.switchNetwork}</Button>
        )}
        {isConnected && !isWrongNetwork && staking.isError && (
          <Button variant="secondary" disabled={staking.isFetching} onClick={() => void staking.refetch()}>{copy.page.retry}</Button>
        )}

        <div id="stake-manage" ref={cockpitRef} tabIndex={-1} className="scroll-mt-24 rounded-box focus-visible:outline-2 focus-visible:outline-yearn-blue">
          {isConnected && !isWrongNetwork && !!balances && (
            <StyfiCockpit
              selectedAsset={activeAsset}
              onSelectAsset={handleSelectAsset}
              hasStake={hasStake}
              activeTab={activeTab}
              onTabChange={setActiveTab}
            />
          )}
        </div>

        {isConnected && !isWrongNetwork && (
          <OtherPositions
            now={now}
            externalPositions={externalPositions}
            ybcMembership={apr?.account?.ybcMembership}
            hostname={hostname}
            isLoading={isVeyfiLoading}
            unavailable={isVeyfiError}
          />
        )}
        <CrossAppNudge nudge={nudge} onDismiss={dismiss} />
        <ContractsFooter
          contracts={[
            { label: "YFI Token", address: YFI_ADDRESS },
            { label: "stYFI (Staking)", address: STYFI_ADDRESS },
            { label: "stYFIx (Delegated Vault)", address: STYFIX_ADDRESS },
            { label: "Reward Claimer", address: REWARD_CLAIMER_ADDRESS },
            {
              label: `Reward Token (${REWARD_TOKEN_CONFIG.symbol})`,
              address: REWARD_TOKEN_CONFIG.address,
            },
          ]}
        />
      </div>
    </div>
  );
}
