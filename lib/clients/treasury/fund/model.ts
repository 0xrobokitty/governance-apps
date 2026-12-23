import { parseUnits, type Address, type Hex } from "viem";
import { formatTokenAmount, formatUsd } from "@/lib/format";
import { manualPayments, reconciliation, type FundRound, type ManualPayment } from "./history";

export const distributor = "0x7637734ff8E9c84bDe59177FD061a125E3B72F19";
export const globalCost = "0x0000000000000000000000000000000000000001";
export const decision = "https://dao.yearn.fi/proposals/1?chain=1&voting=0x543e8871562a8c53e8b6a26835aeecb3a5a13070";
export const allocation = parseUnits("250000", 18);

type Evidence = { tx: Hex; timestamp: number };
export type Movement = Evidence & { amount: bigint } & (
  | { kind: "claim"; cost: bigint; recipient: Address; vest: Address | null }
  | { kind: "return"; refund: bigint; sender: Address }
);

export type Approval = Evidence & {
  index: number;
  team: Address;
  teamName?: string;
  period: number;
  token: { address: Address; symbol: string; decimals: number | null };
  amount: bigint;
  used: bigint;
  claimable?: bigint;
  movements: Movement[];
  cid: string;
  title?: string;
  description?: string;
  signal?: Hex;
};

export type FundSnapshot = {
  blockNumber: number;
  timestamp: number;
  period: number;
  shares: bigint;
  convertedUsdc: bigint | null;
  idleUsdc: bigint;
  approvals: Approval[];
  funding?: (Evidence & {amount: bigint; symbol: string; kind: "funding" | "withdrawal" | "deposit" | "unclassified"; inbound: boolean})[];
};

export type HistoricalExpense = (typeof reconciliation)[number];
export type Expense = {
  round: FundRound;
  id: string;
  title: string | null;
  team: string;
  timestamp: number | null;
  status: "paid" | "committed" | "partial" | "expired" | "returned";
  paid: bigint;
  committed: bigint;
} & (
  | { source: "manual"; record: HistoricalExpense | ManualPayment }
  | { source: "distributor"; record: Approval; returned: bigint; unclaimed: bigint }
);

// Oracle costs and returns are 18-decimal dollars. Raw token amounts can have
// different units. Refunds reduce cost without reopening approval capacity.
function currentExpense(record: Approval, period: number): Expense {
  let claimed = 0n, cost = 0n, returned = 0n;
  for (const movement of record.movements) {
    if (movement.kind === "claim") {
      claimed += movement.amount;
      cost += movement.cost;
    } else {
      returned += movement.refund;
    }
  }
  if (claimed !== record.used || claimed > record.amount) throw new Error("Incomplete discretionary claims");
  const unclaimed = record.amount - claimed;
  const status = unclaimed > 0n && record.period < period ? "expired"
    : unclaimed > 0n ? (claimed > 0n ? "partial" : "committed")
    : returned >= cost && returned > 0n ? "returned" : "paid";
  return {
    id: "approval-" + record.index, round: "renewal", source: "distributor", record,
    title: record.title ?? null,
    team: record.team === globalCost ? "Global" : record.teamName ?? record.team,
    timestamp: record.timestamp, status, paid: cost - returned, returned, unclaimed,
    committed: 0n, // Unclaimed token amounts have no claim-time USD cost.
  };
}

function manualExpense(record: HistoricalExpense | ManualPayment): Expense {
  const dollars = parseUnits(record.amount, 18);
  const reported = "index" in record;
  const status = reported ? record.status : "paid";
  return {
    id: reported ? "history-" + record.index : "manual-" + record.tx.toLowerCase() + "-" + record.logIndex,
    round: reported ? "original" : record.round,
    source: "manual", record,
    title: record.title, team: record.team, timestamp: record.timestamp, status,
    paid: status === "paid" ? dollars : 0n,
    committed: status === "committed" ? dollars : 0n,
  };
}

export function expenseTotals(rows: Expense[]) {
  return rows.reduce((totals, row) => ({
    paid: totals.paid + row.paid, committed: totals.committed + row.committed,
  }), { paid: 0n, committed: 0n });
}

/** Keep the proposal's historical commitments separate from both periods' payments. */
export function spendingByTeam(expenses: Expense[]) {
  const groups = new Map<string, { current: bigint; previous: bigint; committed: bigint }>();
  for (const row of expenses) {
    const totals = groups.get(row.team) ?? { current: 0n, previous: 0n, committed: 0n };
    if (row.round === "renewal") totals.current += row.paid;
    else {
      totals.previous += row.paid;
      totals.committed += row.committed;
    }
    groups.set(row.team, totals);
  }
  return groups;
}

export function summarizeFund(snapshot: FundSnapshot, payments = manualPayments) {
  const rows = [
    ...snapshot.approvals.map((a) => currentExpense(a, snapshot.period)),
    ...payments.map(manualExpense),
    ...reconciliation.map(manualExpense),
  ];
  if (new Set(rows.map((row) => row.id)).size !== rows.length) throw new Error("Duplicate discretionary expense");
  const current = rows.filter((row) => row.round === "renewal");
  const history = rows.filter((row) => row.round === "original");
  const newestFirst = (a: Expense, b: Expense) => (b.timestamp ?? 0) - (a.timestamp ?? 0);
  const { paid } = expenseTotals(current);
  const remaining = allocation - paid;
  return {
    current: current.sort(newestFirst), history: history.sort(newestFirst),
    held: snapshot.convertedUsdc === null ? null : snapshot.convertedUsdc + snapshot.idleUsdc,
    paid, remaining,
    percentRemaining: Math.min(100, Math.max(0, Number((remaining * 10_000n) / allocation) / 100)),
  };
}

export function fundDollars(wad: bigint): string {
  return formatUsd(wad).replace(/\.00$/, "");
}

export function tokenAmount(record: Approval, amount: bigint): string {
  if (record.token.decimals === null) return amount.toString() + " raw · " + record.token.address;
  return formatTokenAmount(amount, record.token.decimals, record.token.decimals) + " " + record.token.symbol;
}

export function usdcBalance(value: bigint): string {
  return formatTokenAmount(value, 6, 2);
}
