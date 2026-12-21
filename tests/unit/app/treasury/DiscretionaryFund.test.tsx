import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TreasuryDashboard } from "@/app/treasury/TreasuryPageClient";
import { createTreasuryMockFeed } from "@/lib/clients/treasury/mock";
import { firstPayment, reviewFund } from "@/lib/clients/treasury/fund/mock";
import { decision, expenseTotals, fundDollars, spendingByTeam, summarizeFund } from "@/lib/clients/treasury/fund/model";

function show(live = false) {
  const feed = createTreasuryMockFeed();
  if (live) feed.mode = "live";
  render(<TreasuryDashboard feed={feed} now={feed.generatedAt} onRefresh={vi.fn()} />);
}

describe("discretionary fund", () => {
  it("keeps the replay out of live Treasury", () => {
    show(true);
    expect(screen.queryByRole("tab", { name: "Discretionary fund" })).toBeNull();
    expect(screen.queryByText("trace-interop")).toBeNull();
  });

  it("separates the authorized budget, converted holdings and both historical totals", () => {
    const { current, history, paid, held, remaining } = summarizeFund(reviewFund);
    expect(current).toHaveLength(1);
    expect(current[0].team).toBe("Global");
    expect(held).toBe(140665519609n);
    expect(fundDollars(paid)).toBe("$10,000");
    expect(fundDollars(remaining)).toBe("$240,000");
    expect(history).toHaveLength(16);
    expect(new Set(history.map((row) => row.id)).size).toBe(16);
    expect(history.filter((row) => row.status === "paid")).toHaveLength(14);
    expect(fundDollars(expenseTotals(history).paid)).toBe("$413,196.53");
    expect(fundDollars(expenseTotals(history).committed)).toBe("$50,000");
    expect(fundDollars(expenseTotals(history.filter((row) => row.team === "Global")).paid)).toBe("$239,050");
    expect(summarizeFund({ ...reviewFund, convertedUsdc: null }).held).toBeNull();
  });

  it("breaks down each authorization separately and clears a team without changing the budget", async () => {
    const { current, history } = summarizeFund(reviewFund);
    const totals = spendingByTeam([...current, ...history]);
    expect(fundDollars(totals.get("Global")!.current)).toBe("$10,000");
    expect(fundDollars(totals.get("Global")!.previous)).toBe("$239,050");
    expect(fundDollars(totals.get("DAO-ops")!.committed)).toBe("$25,000");
    expect(totals.get("yAudit")!.current).toBe(0n);
    const user = userEvent.setup();
    show();
    await user.click(screen.getByRole("tab", { name: "Discretionary fund" }));
    await user.click(screen.getByRole("button", { name: "Spending by attribution" }));
    const filter = screen.getByRole("button", { name: "Filter expenses by DAO-ops" });
    await user.click(filter);
    expect(filter).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText("Attribution")).toHaveValue("DAO-ops");
    expect(screen.queryByRole("table", { name: "Distributor activity" })).toBeNull();
    expect(screen.getByText("$240,000")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(filter).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("table", { name: "Distributor activity" })).toBeVisible();
  });

  it("accounts for partial payments and refunds at their own reported costs without reopening usage", () => {
    const approval = reviewFund.approvals[0];
    const { current: [row], paid } = summarizeFund({ ...reviewFund, approvals: [{
      ...approval, amount: approval.used * 2n, team: approval.token.address, teamName: "Vaults",
      movements: [...approval.movements, {
        kind: "return", amount: 2000000n, refund: 1990000000000000000n, sender: approval.token.address,
        tx: firstPayment, timestamp: reviewFund.timestamp,
      }],
    }] });
    expect(row.team).toBe("Vaults");
    expect(row.status).toBe("partial");
    expect(row.source === "distributor" && row.unclaimed).toBe(approval.used);
    expect(fundDollars(paid)).toBe("$9,998.01");
    expect(spendingByTeam([row]).get("Vaults")?.current).toBe(paid);
    expect(() => summarizeFund({ ...reviewFund, approvals: [{ ...approval, movements: [] }] })).toThrow("Incomplete");
  });

  it("does not charge unused and expired approvals to paid spending", () => {
    const approval = { ...reviewFund.approvals[0], movements: [], used: 0n };
    const pending = summarizeFund({ ...reviewFund, approvals: [approval] });
    expect(pending.paid).toBe(0n);
    expect(pending.current[0].status).toBe("committed");
    expect(summarizeFund({ ...reviewFund, period: approval.period + 1, approvals: [approval] }).current[0].status).toBe("expired");
  });

  it("keeps fund filters separate and shows payment and governance evidence", async () => {
    const user = userEvent.setup();
    show();
    await user.click(screen.getByRole("tab", { name: "Discretionary fund" }));
    expect(screen.queryByText("Portfolio value")).toBeNull();
    expect(screen.queryByText("Exclude YFI")).toBeNull();
    expect(screen.getByText("140,665.52")).toBeVisible();
    await user.click(screen.getByRole("button", { name: /trace-interop/ }));
    expect(screen.getByText("Budget period #4")).toBeVisible();
    expect(screen.getByText(/yChad approval/)).toHaveAttribute("href", "https://etherscan.io/tx/" + firstPayment);
    expect(screen.getByRole("link", { name: /YBC vote/ })).toHaveAttribute("href", expect.stringContaining("ybc.styfi.eth"));
    await user.selectOptions(screen.getByLabelText("Attribution"), "DAO-ops");
    expect(screen.getByText("$174,146.53")).toBeVisible();
    expect(screen.getByText("$240,000")).toBeVisible();
    await user.selectOptions(screen.getByLabelText("Status"), "committed");
    const table = within(screen.getByRole("table", { name: "Earlier expenses" }));
    await user.click(table.getByRole("button", { name: /Proposal & Vote boost/ }));
    expect(table.getByText(/Reconciliation/)).toHaveAttribute("href", decision);
    expect(table.queryByText("Payment transaction")).toBeNull();
    await user.selectOptions(screen.getByLabelText("Attribution"), "Global");
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(screen.getByText("$413,196.53")).toBeVisible();
  });
});
