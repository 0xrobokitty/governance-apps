export type TradeQuoteInput = {
  amount: bigint;
  exchangeRate: bigint;
  isSell: boolean;
};

export type TradeQuote = {
  hasValidExchangeRate: boolean;
  yfiValue: bigint;
  llyfiValue: bigint;
};

export function computeTradeQuote({
  amount,
  exchangeRate,
  isSell,
}: TradeQuoteInput): TradeQuote {
  if (exchangeRate <= 0n) {
    return {
      hasValidExchangeRate: false,
      yfiValue: 0n,
      llyfiValue: 0n,
    };
  }

  return {
    hasValidExchangeRate: true,
    yfiValue: isSell ? amount / exchangeRate : amount,
    llyfiValue: isSell ? amount : amount * exchangeRate,
  };
}

/** Display and enforce the same inventory and capacity limits in input units. */
export function lockerTradePreview(input: TradeQuoteInput & {
  availableYfi: bigint;
  wallet: bigint;
  redemption: import("./types").RedemptionState;
}) {
  const { amount, exchangeRate, isSell, redemption, wallet, availableYfi } = input;
  const { hasValidExchangeRate, yfiValue, llyfiValue } = computeTradeQuote(input);
  const remaining = redemption.capacity > redemption.used ? redemption.capacity - redemption.used : 0n;
  const feeAmountYfi = isSell ? (yfiValue * redemption.fee) / 10n ** 18n : 0n;
  const netOutput = isSell ? (yfiValue > feeAmountYfi ? yfiValue - feeAmountYfi : 0n) : llyfiValue;
  const maxProtocolInput = !hasValidExchangeRate ? 0n : isSell
    ? (remaining < availableYfi ? remaining : availableYfi) * exchangeRate
    : redemption.inventory / exchangeRate;
  return {
    hasValidExchangeRate, netOutput, feeAmountYfi, maxProtocolInput,
    maxTrade: wallet < maxProtocolInput ? wallet : maxProtocolInput,
    capExceeded: isSell && amount > remaining * exchangeRate,
    inventoryExceeded: isSell ? amount > availableYfi * exchangeRate : llyfiValue > redemption.inventory,
  };
}
