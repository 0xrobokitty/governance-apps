"use client";

import { isPositionPending } from "@/lib/hooks/usePositionAmount";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useIdentity } from "@/state/identity";
import { Button } from "@/components/ui/Button";
import { AmountInput } from "@/components/ui/AmountInput";
import {
  useVeyfiAccount,
  useLlyfiRedeem,
  useLlyfiMint,
  veyfiKeys,
} from "@/lib/hooks/useVeyfi";
import { useTokenApprove } from "@/lib/hooks/useTokenApprove";
import { useTokenAllowance } from "@/lib/hooks/useTokenAllowance";
import { formatInputAmount, formatTokenAmount, formatPercent } from "@/lib/format";
import { parseAmount } from "@/lib/parse";
import { LlyfiTokenState } from "@/lib/clients/veyfi";
import { RadioGroup } from "@/components/ui/RadioGroup";
import { YFI_ADDRESS, SPENDER_REDEMPTION } from "@/lib/constants";
import { getLlyfiDisplaySymbol } from "@/lib/clients/veyfi/display";
import { veyfiCopy as copy } from "../../messages";
import { lockerTradePreview } from "@/lib/clients/veyfi/trade-quote";

export function LlyfiTradeTab({ token }: { token: LlyfiTokenState }) {
  const { canTransact, yfiBalance, blacklistStatus, address } = useIdentity();
  const queryClient = useQueryClient();
  const { data } = useVeyfiAccount();
  const [mode, setMode] = useState<"sell" | "buy">("sell");
  const [input, setInput] = useState("");

  const { amount, isValid } = useMemo(() => parseAmount(input), [input]);

  const { write: redeem, state: redeemState } = useLlyfiRedeem();
  const { write: mint, state: mintState } = useLlyfiMint();
  const { write: approve, isLoading: approving, state: approval } = useTokenApprove();
  const approveLoading = approving || (approval && isPositionPending(approval));

  const { data: yfiAllowance = 0n, refetch: refetchYfiAllowance } =
    useTokenAllowance(YFI_ADDRESS, SPENDER_REDEMPTION);

  const { data: llyfiAllowance = 0n, refetch: refetchLlyfiAllowance } =
    useTokenAllowance(token.address, SPENDER_REDEMPTION);

  const isSell = mode === "sell";
  const userBalance = isSell ? token.walletBalance : yfiBalance;
  const displaySymbol = getLlyfiDisplaySymbol(token.symbol);
  const sourceSymbol = isSell ? displaySymbol : "YFI";
  const targetSymbol = isSell ? "YFI" : displaySymbol;

  const feePercent = token.redemption.fee;
  const {
    hasValidExchangeRate, netOutput, feeAmountYfi, maxProtocolInput, maxTrade,
    capExceeded, inventoryExceeded,
  } = lockerTradePreview({
    amount,
    exchangeRate: token.exchangeRate,
    isSell,
    availableYfi: data?.inventory.availableYfi ?? 0n,
    wallet: userBalance,
    redemption: token.redemption,
  });

  const currentAllowance = isSell ? llyfiAllowance : yfiAllowance;
  const needsApproval =
    hasValidExchangeRate && isValid && amount > 0n && amount > currentAllowance;

  const handleApprove = async () => {
    if (!hasValidExchangeRate || amount <= 0n) return;
    const tokenAddress = isSell ? token.address : YFI_ADDRESS;
    await approve(tokenAddress, SPENDER_REDEMPTION, amount, {
      invalidate: async () => {
        await Promise.all([
          isSell ? refetchLlyfiAllowance() : refetchYfiAllowance(),
          queryClient.invalidateQueries({ queryKey: veyfiKeys.account(address) }),
        ]);
      },
    });
  };

  const isSubmitting = isPositionPending(redeemState, mintState);

  const transactionStatuses = `${redeemState.status}:${mintState.status}`;
  const [previousStatuses, setPreviousStatuses] = useState(transactionStatuses);
  if (previousStatuses !== transactionStatuses) {
    setPreviousStatuses(transactionStatuses);
    const [previousRedeem, previousMint] = previousStatuses.split(":");
    if (
      (redeemState.status === "success" && previousRedeem !== "success") ||
      (mintState.status === "success" && previousMint !== "success")
    ) {
      setInput("");
    }
  }

  if (!token.redemption.enabled) {
    return (
      <p className="text-sm text-neutral-600">
        Trading is currently unavailable for {displaySymbol}.
      </p>
    );
  }

  // Error logic with Instructive Messages
  let errorMsg = undefined;
  if (!isSubmitting) {
    if (!hasValidExchangeRate) {
      errorMsg =
        "Trading is temporarily unavailable because the token exchange rate is invalid.";
    } else if (capExceeded || inventoryExceeded) {
      errorMsg = capExceeded ? copy.manage.trade.redeem.capExceeded : copy.manage.row.insufficientInventory;
    } else if (isValid && amount > 0n && netOutput <= 0n) {
      errorMsg = copy.manage.row.tooSmall;
    } else if (isValid && amount > userBalance) {
      errorMsg = "Insufficient balance";
    }
  }

  return (
    <div className="space-y-4">
      <div className="pb-2 border-b border-neutral-100">
        <RadioGroup
          className="flex-wrap gap-x-4 gap-y-0"
          name={`trade-${token.symbol}`}
          value={mode}
          onChange={(nextMode) => {
            if (isSubmitting || approveLoading) return;
            setMode(nextMode);
            setInput("");
          }}
          options={[
            { value: "sell", label: `Sell ${displaySymbol}` },
            { value: "buy", label: `Buy ${displaySymbol}` },
          ]}
        />
      </div>

      <div className="space-y-2 text-sm text-neutral-600 [overflow-wrap:anywhere]">
        <p>{copy.manage.row.wallet} · {formatTokenAmount(userBalance)} {sourceSymbol}</p>
        <p>{copy.manage.row.tradeLimit} · {hasValidExchangeRate
          ? `${formatInputAmount(maxProtocolInput)} ${sourceSymbol}` : "—"}</p>
      </div>
      <AmountInput
        aria-label={copy.manage.row.tradeAmount(sourceSymbol)}
        value={input}
        onChange={setInput}
        tokenSymbol={sourceSymbol}
        maxLabel={`${copy.manage.row.maxTrade} · ${formatTokenAmount(maxTrade)} ${sourceSymbol}`}
        onMaxClick={() => setInput(formatInputAmount(maxTrade))}
        disabled={isSubmitting || approveLoading}
        error={errorMsg}
      />

      {isValid && amount > 0n && !errorMsg && (
        <div className="space-y-1 text-sm text-neutral-600 [overflow-wrap:anywhere]">
          <p>{copy.manage.row.estimate} · <strong>{formatTokenAmount(netOutput)} {targetSymbol}</strong></p>
          <p>{copy.manage.row.tradeWarning}</p>
          {needsApproval && <p>{copy.manage.row.tradeApproval}</p>}
        </div>
      )}

      {isSell && isValid && amount > 0n && !capExceeded && (
        <div className="flex items-center justify-between px-3 py-2 bg-neutral-50 rounded-md border border-neutral-200 text-xs text-neutral-600">
          <span>Exit Fee ({formatPercent(Number(feePercent) / 1e18)})</span>
          <span className="font-number font-medium">
            -{formatTokenAmount(feeAmountYfi)} YFI
          </span>
        </div>
      )}

      <div className="flex justify-end pt-2">
        {needsApproval ? (
          <Button
            variant="secondary"
            disabled={
              !canTransact ||
              !hasValidExchangeRate ||
              !!errorMsg ||
              isSubmitting ||
              blacklistStatus === "blocked" ||
              approveLoading
            }
            isLoading={approveLoading}
            onClick={handleApprove}
          >
            Approve {sourceSymbol}
          </Button>
        ) : (
          <Button
            variant="veyfi"
            disabled={
              !isValid ||
              amount <= 0n ||
              !!errorMsg ||
              !canTransact ||
              !hasValidExchangeRate ||
              blacklistStatus === "blocked" ||
              approveLoading ||
              isSubmitting
            }
            isLoading={isSubmitting}
            onClick={() => {
              if (isSell) {
                redeem(token.symbol, amount);
              } else {
                mint(token.symbol, amount);
              }
            }}
          >
            {isSell ? `Sell ${displaySymbol}` : `Buy ${displaySymbol}`}
          </Button>
        )}
      </div>
      {blacklistStatus === "blocked" && (
        <p className="text-xs text-red-600">
          This address is restricted from making token transfers.
        </p>
      )}
    </div>
  );
}
