import { test, expect } from "@playwright/test";
import {
  waitForTestBridge,
  resetBridge,
  setScenario,
  setBalance,
  setAllowance,
} from "../utils";
import { SPENDER_REDEMPTION } from "../../../lib/constants";

test("disables redeem when caps are exhausted", async ({ page }) => {
  await page.goto("/veyfi");
  await waitForTestBridge(page);
  await resetBridge(page);
  await setScenario(page, "caps_exhausted");
  await setBalance(page, "sdYFI", "1");
  await setAllowance(page, "sdYFI", SPENDER_REDEMPTION, "1000");

  const rowToggle = page.getByRole("button", { name: /sdYFI/i }).first();
  await rowToggle.click();

  const rowContainer = rowToggle.locator("..");
  await rowContainer.getByRole("tab", { name: /^Trade$/i }).click();

  const tradeInput = page.getByPlaceholder("0.00").first();
  await tradeInput.fill("1");

  await expect(rowContainer.getByRole("alert")).toHaveText(/Cap exceeded|Insufficient protocol inventory/i);

  const sellButton = page.getByRole("button", { name: /Sell sdYFI/i });
  await expect(sellButton).toBeDisabled();
});
