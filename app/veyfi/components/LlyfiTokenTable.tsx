"use client";

import { useSearchParams } from "next/navigation";
import { useLlyfiTokens, useVeyfiAccount, useVeyfiStats } from "@/lib/hooks/useVeyfi";
import { normalizeLlyfiSymbol } from "@/lib/clients/veyfi/display";
import { LlyfiTokenRow, lockerGrid } from "./LlyfiTokenRow";
import { Skeleton } from "@/components/ui/Skeleton";
import { veyfiCopy as copy } from "../messages";
import { useEpochClock } from "@/lib/hooks/useEpochClock";
import { useProtocol } from "@/state/protocol";
import { useIdentity } from "@/state/identity";

export function LlyfiTokenTable() {
  const tokens = useLlyfiTokens();
  const linked = normalizeLlyfiSymbol(useSearchParams().get("locker") ?? "");
  const { data: stats, isError } = useVeyfiStats();
  const { canTransact, isWrongNetwork } = useIdentity();
  const account = useVeyfiAccount();
  const { epochInfo } = useEpochClock({ tickMs: 60_000 });
  const { globalData, usesMockBackend } = useProtocol();
  const isGlobalDataReady =
    usesMockBackend || (!!globalData?.global?.veyfi && !!globalData?.llyfi);
  const accountUnavailable = canTransact && (!account.data || account.isError);
  const loading = !isGlobalDataReady || tokens.length === 0;
  const { columns } = copy.manage;
  const ordered = tokens.toSorted((a, b) => {
    const rank = (t: typeof a) => t.symbol === linked ? 2
      : t.stakedBalance + t.cooldownBalance + t.walletBalance > 0n ? 1 : 0;
    return rank(b) - rank(a); // Linked position first, then holdings.
  });

  return (
    <section id="llyfi-ledger" className="scroll-mt-24 space-y-3">
      <h2 className="text-xl font-semibold text-neutral-900">{copy.manage.title}</h2>
      {accountUnavailable && (
        <p role="status" className="text-sm text-neutral-600">
          {account.isLoading ? copy.manage.loading : copy.manage.balanceError}
        </p>
      )}
      {!canTransact && !isWrongNetwork && <p className="text-sm text-neutral-600">{copy.page.connectBanner.body}</p>}
      {loading ? (
        isError ? <p role="status">{copy.manage.unavailable}</p> : (
          <div className="space-y-2" aria-busy>
            {Array.from({ length: 3 }).map((_, index) => (
              <Skeleton key={index} className="h-20 w-full" />
            ))}
          </div>
        )
      ) : (
        <div className="divide-y divide-border rounded-box border border-border bg-surface">
          <div className={lockerGrid + " hidden text-right text-sm font-medium text-neutral-600 lg:grid"}>
            <span className="text-left">{columns.asset}</span>
            <span>{columns.deposits}</span>
            <span>{epochInfo?.currentEpoch === 0 ? columns.aprEpoch1 : columns.apr}</span>
            <span>{columns.backing}</span>
            <span>{columns.ratio}</span>
          </div>
          {ordered.map(token => (
            <LlyfiTokenRow
              key={token.symbol}
              token={token}
              maxBoostMultiplier={stats?.maxBoostMultiplier}
              accountUnavailable={accountUnavailable}
              initiallyExpanded={token.symbol === linked}
            />
          ))}
        </div>
      )}
    </section>
  );
}
