"use client";

import { useMemo } from "react";
import { isPositionPending, usePositionAmount } from "@/lib/hooks/usePositionAmount";
import { useIdentity } from "@/state/identity";
import { LlyfiTokenState } from "@/lib/clients/veyfi";
import { useLlyfiStartCooldown, useLlyfiWithdraw } from "@/lib/hooks/useVeyfi";
import { parseAmount } from "@/lib/parse";
import { formatInputAmount } from "@/lib/format";
import { UnstakePanel } from "@/components/domain/UnstakePanel";
import { getLlyfiDisplaySymbol } from "@/lib/clients/veyfi/display";

export function LlyfiUnstakeTab({ token }: { token: LlyfiTokenState }) {
  const { canTransact } = useIdentity();
  const { write: startCooldown, state: cooldownState } =
    useLlyfiStartCooldown();
  const [input, setInput] = usePositionAmount(cooldownState);

  const { amount, isValid } = useMemo(() => parseAmount(input), [input]);
  const displaySymbol = getLlyfiDisplaySymbol(token.symbol);
  const scale = token.exchangeRate > 0n ? token.exchangeRate : 1n;
  const roundedAmount = isValid ? amount - (amount % scale) : 0n;
  const effectiveAmount = isValid ? roundedAmount : 0n;
  const { write: withdraw, state: withdrawState } = useLlyfiWithdraw();

  // Contract truth
  const totalExiting = token.cooldownBalance;
  const liquidAssets = token.withdrawable;

  const streamingEstimate =
    totalExiting > liquidAssets ? totalExiting - liquidAssets : 0n;

  const isSubmitting = isPositionPending(cooldownState, withdrawState);

  const insufficient = isValid && effectiveAmount > token.stakedBalance;

  const handleMaxClick = () => {
    const roundedMax = token.stakedBalance - (token.stakedBalance % scale);
    setInput(formatInputAmount(roundedMax));
  };

  const handleStart = async (amt: bigint) => {
    if (amt <= 0n) return;
    await startCooldown(token.symbol, amt);
  };

  const handleWithdraw = async () => {
    await withdraw(token.symbol);
  };

  return (
    <div className="max-w-xl">
      <UnstakePanel
        variant="veyfi"
        tokenSymbol={displaySymbol}
        availableBalance={token.stakedBalance}
        totalExiting={totalExiting}
        liquidEstimate={liquidAssets}
        streamingEstimate={streamingEstimate}
        cooldown={token.cooldown}
        onStartCooldown={handleStart}
        onWithdraw={handleWithdraw}
        isSubmitting={isSubmitting}
        canWithdraw={canTransact && liquidAssets > 0n && !isSubmitting}
        canStart={
          canTransact &&
          isValid &&
          effectiveAmount > 0n &&
          !insufficient &&
          !isSubmitting
        }
        amount={effectiveAmount}
        isValid={isValid}
        insufficientBalance={!isSubmitting && insufficient}
        onAmountChange={setInput}
        onMaxClick={handleMaxClick}
        inputValue={input}
      />
    </div>
  );
}
