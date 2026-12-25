"use client";

import { useMemo } from "react";
import { isPositionPending, usePositionAmount } from "@/lib/hooks/usePositionAmount";
import { useIdentity } from "@/state/identity";
import { parseAmount } from "@/lib/parse";
import {
  useStyfiAccount,
  useStyfiStartCooldown,
  useStyfiWithdraw,
} from "@/lib/hooks/useStyfi";
import { UnstakePanel } from "@/components/domain/UnstakePanel";
import { StyfiAsset } from "../../types";
import { styfiCopy as copy } from "../../../messages";

type Props = {
  asset: StyfiAsset;
};

export function UnstakeTab({ asset }: Props) {
  const { canTransact } = useIdentity();
  const { data, isLoading } = useStyfiAccount();
  const { write: startCooldown, state: cooldownState } =
    useStyfiStartCooldown();
  const { write: withdraw, state: withdrawState } = useStyfiWithdraw();

  const [input, setInput] = usePositionAmount(cooldownState);
  const { amount, isValid } = useMemo(() => parseAmount(input || "0"), [input]);

  const styfixActive =
    data?.styfiX.sharesActive !== undefined &&
    data.styfiX.sharesActive > 0n
      ? data.styfiX.sharesActive
      : data?.styfiX.assetsActive ?? 0n;
  const available =
    (asset === "stYFI" ? data?.styfiActive : styfixActive) ?? 0n;

  // Use null fallback to satisfy CooldownState type
  const cooldown =
    (asset === "stYFI" ? data?.styfiCooldown : data?.styfiX.cooldown) ?? null;

  const totalExiting =
    (asset === "stYFI"
      ? (data?.styfiInCooldown ?? 0n) + (data?.styfiUnlocked ?? 0n)
      : (data?.styfiX.assetsUnlocked ?? 0n) + (data?.styfiX.assetsInCooldown !== undefined &&
          data.styfiX.assetsInCooldown > 0n
        ? data.styfiX.assetsInCooldown
        : (data?.styfiX.sharesInCooldown ?? 0n)));

  // Contract truth for withdrawable amount
  const contractWithdrawable =
    (asset === "stYFI"
      ? data?.styfiWithdrawable
      : data?.styfiX.assetsWithdrawable) ?? 0n;

  // Derive streaming amount simply by subtraction, relying on contract truth for the liquid portion
  const streamingEstimate =
    totalExiting > contractWithdrawable
      ? totalExiting - contractWithdrawable
      : 0n;

  const insufficient = isValid && amount > available;
  const isSubmitting = isPositionPending(cooldownState, withdrawState);

  const blacklistStatus = data?.blacklistStatus ?? "unknown";

  const disableStart =
    !canTransact ||
    !data ||
    !isValid ||
    amount <= 0n ||
    insufficient ||
    isLoading ||
    isSubmitting;

  const disableWithdraw =
    !canTransact ||
    !data ||
    contractWithdrawable <= 0n ||
    isSubmitting;

  const handleStart = async (amt: bigint) => {
    if (!isValid || amt <= 0n) return;
    await startCooldown(asset, amt);
  };

  const handleWithdraw = async () => {
    await withdraw(asset);
  };

  if (isLoading) {
    return (
      <p className="text-sm text-neutral-600">{copy.unstakeTab.loading}</p>
    );
  }

  if (!data) {
    return (
      <p className="text-sm text-neutral-600">{copy.unstakeTab.disconnected}</p>
    );
  }

  return (
    <div className="space-y-2">
      <UnstakePanel
        variant="styfi"
        tokenSymbol={asset}
        availableBalance={available}
        totalExiting={totalExiting}
        liquidEstimate={contractWithdrawable}
        streamingEstimate={streamingEstimate}
        cooldown={cooldown}
        onStartCooldown={handleStart}
        onWithdraw={handleWithdraw}
        isSubmitting={isSubmitting}
        canWithdraw={!disableWithdraw}
        canStart={!disableStart}
        amount={amount}
        isValid={isValid}
        insufficientBalance={insufficient}
        onAmountChange={setInput}
        inputValue={input}
      />
      {blacklistStatus === "blocked" && (
        <p className="text-xs text-amber-700">
          {copy.unstakeTab.blacklistedHint}
        </p>
      )}
    </div>
  );
}
