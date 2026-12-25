import { expect, test } from "@playwright/test";

test("moves between apps by keyboard and dismisses desktop menus @enabled-apps", async ({ page }) => {
  await page.setViewportSize({ width: 1360, height: 900 });
  await page.goto("/treasury");
  const nav = page.getByRole("navigation", { name: "Governance apps" });
  const button = nav.getByRole("button", { name: "Positions" });
  await button.focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  const stake = nav.getByRole("link", { name: /Stake YFI/ });
  await expect(stake).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(button).toBeFocused();
  await expect(stake).toHaveCount(0);

  const contributors = nav.getByRole("button", { name: "Contributors" });
  await contributors.hover();
  await expect(nav.getByRole("link", { name: /Team Finances/ })).toHaveAttribute("href", "/teams");
  await nav.getByRole("link", { name: /Builder's Collective/ }).click();
  await expect(page).toHaveURL(/\/ybc$/);
  await expect(contributors).toHaveAttribute("aria-expanded", "false");
  await page.goBack();
  await expect(page).toHaveURL(/\/treasury$/);
});

test("shows all released destinations in the phone menu @enabled-apps", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/dao");
  await page.getByRole("button", { name: "Open navigation menu" }).click();
  const nav = page.getByRole("dialog", { name: "Navigation menu" }).getByRole("navigation");
  for (const app of ["styfi", "veyfi", "yeth", "dao", "teams", "ybc", "treasury"]) {
    await expect(nav.locator('a[href="/' + app + '"]')).toBeVisible();
  }
  await expect(nav.locator('[aria-current="location"]')).toHaveAttribute("href", "/dao");
  await nav.getByRole("link", { name: /Team Finances/ }).click();
  await expect(page).toHaveURL(/\/teams$/);
  await expect(page.getByRole("dialog", { name: "Navigation menu" })).toHaveCount(0);
});

test("restores a proposal search through the browser history @enabled-apps", async ({ page }) => {
  await page.goto("/dao");
  const search = page.getByRole("searchbox", { name: /Search title/ });
  await search.fill("fund protocol");
  await page.getByRole("link", { name: /Open proposal #2:/ }).click();
  await expect(page).toHaveURL(/\/dao\/proposals\/2\?/);
  await page.goBack();
  await expect(search).toHaveValue("fund protocol");
  await expect(page.getByRole("article")).toHaveCount(1);
});

test("opens governance home without leaving a branded app @enabled-apps", async ({ page, baseURL }) => {
  const host = "styfi-beta.dao-ops.com";
  const origin = "https://" + host;
  await page.route(origin + "/**", async route => {
    const target = new URL(route.request().url());
    const response = await route.fetch({
      url: new URL(target.pathname + target.search, baseURL).href,
      headers: { ...route.request().headers(), host, "x-forwarded-host": host, "x-forwarded-proto": "http" },
    });
    await route.fulfill({ response });
  });
  await page.setViewportSize({ width: 768, height: 650 });
  await page.goto(origin);
  const home = page.getByRole("button", { name: "Governance home" });
  await home.click();
  const dialog = page.getByRole("dialog", { name: "Yearn governance" });
  await expect(dialog.getByRole("link", { name: /Voting & Proposals/ })).toHaveAttribute("href", "https://dao-beta.dao-ops.com/");
  await page.keyboard.press("Escape");
  await expect(home).toBeFocused();
  const resources = page.getByRole("button", { name: "Resources" });
  await resources.click();
  await expect(resources).toHaveAttribute("aria-expanded", "true");
  const panel = page.locator('[id="' + await resources.getAttribute("aria-controls") + '"]');
  await expect(panel).toBeInViewport({ ratio: 1 });
});
