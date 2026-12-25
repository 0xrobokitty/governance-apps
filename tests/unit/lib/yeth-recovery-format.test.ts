import { describe, expect, it } from "vitest";
import { amount } from "@/app/yeth/components/recovery-amount";
import { formatRecoveryPercent } from "@/lib/clients/yeth/recovery/format";
describe("recovery percentage precision", () => {
  it.each([
    [.0001, 1, "<0.1%"],
    [.4845, 1, "48.5%"],
    [.00015, 2, "0.02%"],
    [.9995, 1, "<100%"],
    [.99995, 2, "<100%"],
    [.99949, 1, "99.9%"],
  ] as const)("rounds %s to %s decimal places without crossing full recovery", (value, digits, expected) => {
    expect(formatRecoveryPercent(value, digits)).toBe(expected);
  });
  it("distinguishes a small positive payout from a zero balance", () => {
    expect(amount(1n)).toBe("<0.001");
    expect(amount(1n, 2)).toBe("<0.01");
    expect(amount(1n, 0)).toBe("<1");
    expect(amount(0n)).toBe("0.000");
    expect(amount(10n ** 15n)).toBe("0.001");
  });
  it("does not describe an incomplete recovery as 100%", () => {
    expect(formatRecoveryPercent(.99986396)).toBe("<100%");
    expect(formatRecoveryPercent(.999999999, 2)).toBe("<100%");
    expect(formatRecoveryPercent(1)).toBe("100.0%");
    expect(formatRecoveryPercent(.69)).toBe("69.0%");
    expect(formatRecoveryPercent(Number.NaN)).toBe("—");
  });
});
