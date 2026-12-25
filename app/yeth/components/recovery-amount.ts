import { formatEther } from "viem";

// Keep a small positive balance distinct from an empty position.
export function amount(value: bigint, digits = 3) {
  const minimum = 10n ** BigInt(18 - digits);
  if (value > 0n && value < minimum) return "<" + formatEther(minimum);
  return Number(formatEther(value)).toLocaleString("en-US", { maximumFractionDigits: digits, minimumFractionDigits: digits });
}
