import { z } from "./zod";
import { TreasuryFeedError } from "./treasury-feed";

const address = z.string().regex(/^0x[0-9a-f]{40}$/);
const hash = z.string().regex(/^0x[0-9a-f]{64}$/);
const index = z.number().int().nonnegative();
const uint = z.string().refine((s) => /^(0|[1-9][0-9]{0,77})$/.test(s) && BigInt(s) < (1n << 256n));
const fund = "0x7637734ff8e9c84bde59177fd061a125e3b72f19";
const usdc = "0xa0b86991c6218b36c1d19d4a2e9eb0ce3606eb48";
const vault = "0xbe53a109b494e5c9f97b9cd39fe969be68bf6204";
const at = z.strictObject({
  blockNumber: index, blockHash: hash, blockTimestamp: index, transactionHash: hash,
  transactionIndex: index, logIndex: index,
});
const group = { team: address, period: index, token: address };
const approval = z.strictObject({
  ...group, id: index, at, amount: uint, used: uint, durationSeconds: uint, claimable: uint, ipfsDigest: hash,
  metadata: z.strictObject({
    status: z.enum(["verified", "invalid", "unavailable"]),
    title: z.string().min(1).max(180).nullable(), description: z.string().min(1).max(1024).nullable(),
    ybcProposalId: hash.nullable(),
  }),
  claims: z.array(z.strictObject({ at, amount: uint, costUsd: uint, recipient: address, vest: address.nullable() })),
  returns: z.array(z.strictObject({ at, amount: uint, refundUsd: uint, sender: address })),
});
const schema = z.strictObject({
  version: z.literal(1), chainId: z.literal(1), mode: z.enum(["fixture", "live"]),
  distributor: z.literal(fund), fromBlock: z.literal(26391599),
  fromBlockHash: z.literal("0xc01ee629122a2bfe1ad316eb0f6aecfbbff43488249ca631efd1707bec5bd00f"),
  generatedAt: index, blockNumber: index.min(26391599), blockHash: hash, blockTimestamp: index,
  period: index, numApprovals: index,
  tokens: z.array(z.strictObject({ address, symbol: z.string().min(1).max(32).nullable(), decimals: index.max(255).nullable() })),
  approvals: z.array(approval),
  costs: z.array(z.strictObject({ ...group, amount: uint, price: uint })),
  holdings: z.strictObject({ asset: z.literal(usdc), vault: z.literal(vault), idleAssets: uint, shares: uint, convertedAssets: uint.nullable() }),
  transfers: z.array(z.strictObject({
    at, token: z.enum([usdc, vault]), from: address, to: address, amount: uint,
    kind: z.enum(["funding", "withdrawal", "deposit", "claim", "return", "unclassified"]),
    relatedLogIndex: index.nullable(),
  })),
});
export type FundFeed = z.infer<typeof schema>;

function check(ok: boolean) {
  if (!ok) throw new TreasuryFeedError("invalid", "Discretionary ledger does not reconcile.");
}
const pool = (row: { team: string; token: string; period: number }) => [row.team, row.period, row.token].join("/");
export function parseFundFeed(value: unknown): FundFeed {
  const result = schema.safeParse(value);
  if (!result.success) throw new TreasuryFeedError("invalid", "Invalid discretionary feed.");
  const feed = result.data;
  check(feed.generatedAt >= feed.blockTimestamp && feed.approvals.length === feed.numApprovals);
  const tokens = new Map(feed.tokens.map((t) => [t.address, t.decimals]));
  check(tokens.size === feed.tokens.length && tokens.get(usdc) === 6 && tokens.get(vault) === 6);
  const seen = new Set<string>();
  function position(p: z.infer<typeof at>) {
    const key = p.blockNumber + "/" + p.logIndex;
    check(p.blockNumber >= feed.fromBlock && p.blockNumber <= feed.blockNumber && !seen.has(key));
    check(p.blockTimestamp <= feed.blockTimestamp && (p.blockNumber !== feed.blockNumber ||
      (p.blockHash === feed.blockHash && p.blockTimestamp === feed.blockTimestamp)));
    seen.add(key);
    return (BigInt(p.blockNumber) << 64n) + BigInt(p.logIndex);
  }
  const balances = new Map<string, bigint>();
  feed.approvals.forEach((row, id) => {
    const start = position(row.at);
    const used = BigInt(row.used);
    check(id === row.id && tokens.has(row.token) && BigInt(row.amount) > 0n);
    check(used + BigInt(row.claimable) <= BigInt(row.amount) && (row.period === feed.period || row.claimable === "0"));
    let claimed = 0n, returned = 0n;
    for (const claim of row.claims) {
      check(position(claim.at) > start);
      claimed += BigInt(claim.amount);
    }
    for (const refund of row.returns) {
      check(position(refund.at) > start);
      returned += BigInt(refund.amount);
    }
    check(used === claimed);
    balances.set(pool(row), (balances.get(pool(row)) ?? 0n) + used - returned);
  });
  for (const cost of feed.costs) {
    check(balances.get(pool(cost)) === BigInt(cost.amount));
    balances.delete(pool(cost));
  }
  check(!balances.size);
  const custody = { [usdc]: 0n, [vault]: 0n };
  let last = -1n;
  for (const t of feed.transfers) {
    const next = position(t.at);
    check(next > last && (t.to === fund || t.from === fund));
    last = next;
    if (t.from === fund) custody[t.token] -= BigInt(t.amount);
    check(custody[t.token] >= 0n);
    if (t.to === fund) custody[t.token] += BigInt(t.amount);
  }
  check(custody[usdc] === BigInt(feed.holdings.idleAssets) && custody[vault] === BigInt(feed.holdings.shares));
  return feed;
}
