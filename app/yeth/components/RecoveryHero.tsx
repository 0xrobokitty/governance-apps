import { formatTokenAmount } from "@/lib/format";
import { yethCopy as copy } from "../messages";

export function RecoveryHero({
  claimableEth,
  recoveredPct,
}: {
  claimableEth: bigint;
  recoveredPct: string;
}) {
  return (
    <section className="flex flex-col items-center py-4 text-center space-y-4">
      <p className="text-sm font-medium text-text-secondary">
        {copy.fields.claimableNow}
      </p>
      <p className="max-w-full font-number text-[clamp(1.75rem,9vw,2.75rem)] font-bold tracking-tight text-text-primary">
        {formatTokenAmount(claimableEth, 18, 4)} ETH
      </p>
      <span className="inline-flex max-w-full items-center gap-2 rounded-full border border-tokyo-600/20 bg-tokyo-100/70 px-4 py-1 text-sm font-bold text-tokyo-900 dark:border-tokyo-100/35 dark:bg-tokyo-600/30 dark:text-tokyo-100">
        {copy.fields.recoveredSoFar}: {recoveredPct}
      </span>
    </section>
  );
}
