import { test, expect } from "@playwright/test";
import {
  waitForTestBridge,
  resetBridge,
  setScenario,
  setBalance,
  setAllowance,
  getState,
  E2E_ADDRESS,
} from "../utils";
import { SPENDER_REDEMPTION } from "../../../lib/constants";

test("migrate legacy veYFI and redeem sdYFI", async ({ page }) => {
  await page.goto("/veyfi");
  await waitForTestBridge(page);
  await resetBridge(page);
  await setScenario(page, "legacy_user");

  await expect(page.getByText(/Your legacy lock/i)).toBeVisible();
  await page.getByText("Review migration", { exact: true }).click();
  await expect(page.getByText(/does not withdraw your YFI/)).toBeVisible();
  await page.getByRole("button", { name: "Migrate veYFI" }).click();
  await expect(page.getByText(/veYFI Boost Active/i)).toBeVisible();

  await setBalance(page, "sdYFI", "100");
  await setAllowance(page, "sdYFI", SPENDER_REDEMPTION, "1000");

  const rowToggle = page.getByRole("button", { name: /sdYFI/i }).first();
  await rowToggle.click();

  const rowContainer = rowToggle.locator("..");
  await rowContainer.getByRole("tab", { name: /^Trade$/i }).click();

  const before = await getState(page);
  const yfiBefore = Number(before?.balances.YFI ?? "0");
  const sdBefore = Number(before?.balances.sdYFI ?? "0");

  const tradeInput = page.getByPlaceholder("0.00").first();
  await tradeInput.fill("10");
  await page.getByRole("button", { name: /Sell sdYFI/i }).click();

  await page.waitForFunction(
    async ({
      addr,
      prevYfi,
      prevSd,
    }: {
      addr: typeof E2E_ADDRESS;
      prevYfi: number;
      prevSd: number;
    }) => {
      const state = await window.__TEST__?.getState(addr);
      if (!state) return false;
      return (
        Number(state.balances.YFI) > Number(prevYfi) &&
        Number(state.balances.sdYFI) < Number(prevSd)
      );
    },
    { addr: E2E_ADDRESS, prevYfi: yfiBefore, prevSd: sdBefore }
  );
});

test("reflows a linked locker, keeps a trade draft on collapse, and keeps closed forms out of tab order", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/veyfi?focus=manage&locker=sdYFI#llyfi-ledger");
  await waitForTestBridge(page);
  await resetBridge(page);
  const ledger = page.locator("#llyfi-ledger");
  const button = ledger.getByRole("button", { name: /sdYFI/ }).first();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await ledger.getByRole("tab", { name: "Trade" }).click();
  const amount = ledger.getByRole("textbox", { name: "Amount to spend in sdYFI" });
  await amount.fill("3");
  await button.click();
  await expect(ledger.getByRole("textbox")).toHaveCount(0);
  await button.click();
  await expect(amount).toHaveValue("3");
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
});
