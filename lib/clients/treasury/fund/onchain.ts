import type { Address, Hex } from "viem";
import { createDaoRawSha256Cid } from "@/lib/clients/dao/content";
import { parseFundFeed, type FundFeed } from "@/lib/schemas/discretionary-fund";
import { fetchTreasuryPublication, validateTreasuryPublication } from "../feed";
import type { FundSnapshot, Movement } from "./model";

export async function readFund(lastGood?: FundFeed) {
  const feed = await fetchTreasuryPublication("/api/treasury-discretionary", parseFundFeed);
  validateTreasuryPublication(feed, lastGood);
  return feed;
}

type Position = FundFeed["transfers"][number]["at"];
const evidence = (at: Position) => ({ tx: at.transactionHash as Hex, timestamp: at.blockTimestamp });

// The producer verifies the digest. Render excerpts as text without exposing
// third-party link targets or embedding content from the document.
function excerpt(text: string | null) {
  return text?.replace(/\[([^\]\n]+)\]\(https?:\/\/[^)\s]+\)/g, "$1");
}

export function fundSnapshot(feed: FundFeed, directory: readonly {address: string; name: string}[] = []): FundSnapshot {
  const tokens = new Map(feed.tokens.map((t) => [t.address, t]));
  const names = new Map(directory.map((t) => [t.address.toLowerCase(), t.name]));
  const { shares, idleAssets, convertedAssets } = feed.holdings;
  return {
    blockNumber: feed.blockNumber, timestamp: feed.blockTimestamp, period: feed.period,
    shares: BigInt(shares), idleUsdc: BigInt(idleAssets),
    convertedUsdc: convertedAssets === null ? null : BigInt(convertedAssets),
    funding: feed.transfers.flatMap((t) => {
      if (t.kind === "claim" || t.kind === "return") return [];
      const vault = t.token === feed.holdings.vault;
      if (!vault && (t.kind === "withdrawal" || t.kind === "deposit")) return [];
      return [{ ...evidence(t.at), amount: BigInt(t.amount), inbound: t.to === feed.distributor,
        symbol: vault ? "yvUSDC-1" : "USDC", kind: t.kind }];
    }),
    approvals: feed.approvals.map((a) => {
      const token = tokens.get(a.token)!;
      const movements: (Movement & { at: Position })[] = [
        ...a.claims.map((c) => ({
          ...evidence(c.at), at: c.at, kind: "claim" as const, amount: BigInt(c.amount), cost: BigInt(c.costUsd),
          recipient: c.recipient as Address, vest: c.vest as Address | null,
        })),
        ...a.returns.map((r) => ({
          ...evidence(r.at), at: r.at, kind: "return" as const, amount: BigInt(r.amount),
          refund: BigInt(r.refundUsd), sender: r.sender as Address,
        })),
      ];
      movements.sort((x, y) => x.at.blockNumber - y.at.blockNumber || x.at.logIndex - y.at.logIndex);
      return {
        ...evidence(a.at), index: a.id, team: a.team as Address, teamName: names.get(a.team), period: a.period,
        token: { address: a.token as Address, symbol: token.symbol ?? a.token, decimals: token.decimals },
        amount: BigInt(a.amount), used: BigInt(a.used), claimable: BigInt(a.claimable), movements,
        cid: createDaoRawSha256Cid(a.ipfsDigest as Hex),
        title: a.metadata.status === "verified" ? a.metadata.title ?? undefined : undefined,
        description: a.metadata.status === "verified" ? excerpt(a.metadata.description) : undefined,
        signal: (a.metadata.ybcProposalId ?? undefined) as Hex | undefined,
      };
    }),
  };
}
