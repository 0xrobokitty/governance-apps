import { expect, test } from "@playwright/test";

test("discretionary fund traces payments by approval round and method", { tag: "@enabled-apps" }, async ({ page }) => {
  await page.goto("/treasury");
  await page.getByRole("tab", { name: "Loans & allocations" }).click();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("tab", { name: "Discretionary fund" })).toBeFocused();
  const fund = page.getByRole("tabpanel", { name: "Discretionary fund" });
  await expect(fund).toContainText("140,665.52");
  await expect(fund).toContainText("$240,000");
  await expect(fund.getByRole("progressbar", { name: "Unspent budget" })).toHaveAttribute("aria-valuenow", "96");
  await expect(fund.getByRole("table", { name: "Current round" }).getByRole("cell", { name: "Distributor", exact: true })).toBeVisible();
  await expect(fund.getByRole("table", { name: "Previous round" })).toHaveCount(0);
  await fund.getByRole("button", { name: "View 16 expenses" }).click();
  await expect(fund.getByRole("table", { name: "Previous round" }).getByRole("cell", { name: "Manual", exact: true })).toHaveCount(16);
  await expect(page.getByTestId("governance-app-footer").getByRole("link", { name: /Treasury/ })).toHaveAttribute("href", "/treasury");
  await expect(fund).toContainText("124,420.742053 yvUSDC-1");
  await fund.getByRole("button", { name: /trace-interop/ }).click();
  await expect(fund.getByRole("link", { name: /YBC vote/ })).toHaveAttribute("href", /snapshot\.box/);
  await expect(fund.getByRole("link", { name: /yChad approval/ })).toHaveAttribute("href", /etherscan\.io\/tx\/0xf2ac69/);
  await expect(fund.locator('a[href*="0x7a1057e6" i]')).toBeVisible();
  await expect(fund.getByText(/Vyper compiler/)).toBeVisible();
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.addStyleTag({ content: "html { font-size: 125% }" });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(await page.getByRole("tablist", { name: "Treasury views" }).evaluate((tabs) => tabs.scrollWidth <= tabs.clientWidth)).toBe(true);
    expect(await fund.getByTestId("fund-amount").evaluateAll((amounts) => amounts.every((amount) => amount.getClientRects().length === 1))).toBe(true);
    expect(await fund.getByRole("combobox").evaluateAll((controls) => controls.length === 2 && controls.every((control) => {
      const chevron = control.nextElementSibling!.getBoundingClientRect();
      const inset = control.getBoundingClientRect().right - chevron.right;
      return inset >= 10 && parseFloat(getComputedStyle(control).paddingRight) > chevron.width + inset;
    }))).toBe(true);
    expect(await fund.locator("table").evaluateAll((tables) => tables.every((table) => table.scrollWidth <= table.clientWidth + 1))).toBe(true);
  }
  await fund.getByRole("combobox", { name: "Attribution" }).selectOption("yAudit");
  await expect(fund.getByRole("button", { name: /yBold Lender/ })).toBeVisible();
  await expect(fund).toContainText("$240,000");
  await fund.getByLabel("Status").selectOption("paid");
  await fund.getByRole("button", { name: "Clear filters" }).click();
  await expect(fund).toContainText("$413,196.53");
  await page.getByRole("tab", { name: "Portfolio" }).click();
  await expect(page.getByTestId("treasury-portfolio-value")).toBeVisible();
});

test("fund links survive reload and browser navigation while preserving other parameters", { tag: "@enabled-apps" }, async ({ page }) => {
  await page.goto("/treasury?tab=fund&ref=review#expenses");
  const fund = page.getByRole("tabpanel", { name: "Discretionary fund" });
  await expect(fund).toContainText("$240,000");
  await page.getByRole("tab", { name: "Portfolio", exact: true }).click();
  await expect(page).toHaveURL(/treasury\?ref=review#expenses$/);
  await page.goBack();
  await expect(fund).toBeVisible();
  await page.reload();
  await expect(fund).toContainText("$240,000");
  await page.setViewportSize({ width: 320, height: 800 });
  await expect(fund.getByRole("table", { name: "Spending by attribution" })).toBeVisible();
  await expect(fund).toContainText("$239,050");
  await fund.getByRole("button", { name: "Filter expenses by DAO-ops" }).click();
  await expect(fund.getByLabel("Attribution", { exact: true })).toHaveValue("DAO-ops");
  await expect(fund.getByRole("table", { name: "Current round" })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await fund.getByRole("button", { name: "Clear filters" }).click();
  await expect(fund.getByRole("table", { name: "Current round" })).toBeVisible();
});

test("a link to an earlier expense opens the correct evidence without filtering the budget", async ({ page }) => {
  await page.goto("/treasury?tab=fund&expense=history-12");
  const history = page.getByRole("table", { name: "Previous round" });
  await expect(history.getByRole("button", { name: /Proposal & Vote boost/ })).toHaveAttribute("aria-expanded", "true");
  await expect(history.getByRole("link", { name: /Reconciliation · #12/ })).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Unspent budget" })).toHaveAttribute("aria-valuenow", "96");
  await page.getByRole("button", { name: "Hide expenses" }).click();
  await expect(history).toHaveCount(0);
  await expect(page).toHaveURL(/treasury\?tab=fund$/);
});
