import { afterEach, describe, expect, it, vi } from "vitest";
import sample from "@/docs/apps/treasury/discretionary-fund-v1/discretionary-fund.example.json";
import { GET, HEAD } from "@/app/api/treasury-discretionary/route";
import { parseFundFeed } from "@/lib/schemas/discretionary-fund";
import { fundSnapshot, readFund } from "@/lib/clients/treasury/fund/onchain";
import { summarizeFund } from "@/lib/clients/treasury/fund/model";

const live = () => parseFundFeed({ ...structuredClone(sample), mode: "live" });
function configure() {
  vi.stubEnv("NEXT_PUBLIC_RUNTIME_MODE", "production");
  vi.stubEnv("NEXT_PUBLIC_ENABLE_TREASURY", "true");
  vi.stubEnv("NEXT_PUBLIC_ENABLE_DISCRETIONARY_FUND", "true");
  vi.stubEnv("DISCRETIONARY_FUND_DATA_URL", "https://data.dao-ops.com/prod/discretionary-fund.json");
}
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("discretionary fund publications", () => {
  it("uses the reviewed receipt, net cost and converted assets in their own units", () => {
    const snapshot = fundSnapshot(parseFundFeed(sample));
    expect(snapshot.approvals[0].cid).toBe("bafkreigquj5hdigwdd55vpw7ctpiql5a7eh2iyq2fzqsldedvgm47a4pdi");
    expect(snapshot.approvals[0].description).toContain("I started yearn-exporter in 2020");
    expect(snapshot.approvals[0].description).not.toContain("https://");
    expect(snapshot.funding?.map((t) => t.kind)).toEqual(["funding", "withdrawal"]);
    expect(summarizeFund(snapshot)).toMatchObject({ remaining: 240000n * 10n ** 18n, held: 140665519609n });
  });

  it("shows a verified team by address and keeps unavailable valuation separate from zero", () => {
    const feed = live();
    const team = feed.approvals[0].claims[0].recipient;
    feed.approvals[0].team = feed.costs[0].team = team;
    feed.holdings.convertedAssets = null;
    feed.approvals[0].metadata = { status: "unavailable", title: null, description: null, ybcProposalId: null };
    const state = summarizeFund(fundSnapshot(parseFundFeed(feed), [{ address: team, name: "Vaults" }]));
    expect(state.current[0]).toMatchObject({ team: "Vaults", title: null });
    expect(state.held).toBeNull();
    expect(state.paid).toBe(10000n * 10n ** 18n);
  });

  it("subtracts a return once without reducing gross usage", () => {
    const feed = live();
    const a = feed.approvals[0];
    const sender = a.claims[0].recipient;
    const at = { ...a.at, logIndex: 375 };
    a.returns.push({ at, sender, amount: "2500000000", refundUsd: "2500000000000000000000" });
    feed.costs[0].amount = "7500000000";
    feed.transfers.push({ at: { ...at, logIndex: 374 }, kind: "return", amount: "2500000000",
      from: sender, to: feed.distributor, relatedLogIndex: 375, token: feed.holdings.asset });
    feed.holdings.idleAssets = "2500000000";
    const snapshot = fundSnapshot(parseFundFeed(feed));
    expect(summarizeFund(snapshot).remaining).toBe(242500n * 10n ** 18n);
    expect(snapshot.approvals[0].used).toBe(10000000000n);
  });

  it("rejects foreign, incomplete, duplicate, inconsistent and malformed publications", () => {
    const feed = live();
    for (const change of [{ chainId: 10 }, { distributor: feed.holdings.vault }, { numApprovals: 2 },
      { costs: [] }, { transfers: [] }, { tokens: [] }, { extra: true }, { blockTimestamp: 0 }]) {
      expect(() => parseFundFeed({ ...feed, ...change })).toThrow();
    }
    for (const change of [{ used: "0" }, { amount: "01" }, { amount: 10 }, { used: "0x" },
      { claimable: "1" }, { claims: [] }, { at: feed.transfers[0].at }, { amount: (1n << 256n).toString() }]) {
      expect(() => parseFundFeed({ ...feed, approvals: [{ ...feed.approvals[0], ...change }] })).toThrow();
    }
  });

  it("uses the independent feature gate and fixed production endpoint", async () => {
    configure();
    const fetch = vi.fn(async () => Response.json(live()));
    vi.stubGlobal("fetch", fetch);
    vi.stubEnv("DISCRETIONARY_FUND_DATA_URL", "https://example.org/feed");
    expect((await GET()).status).toBe(503);
    vi.stubEnv("NEXT_PUBLIC_ENABLE_DISCRETIONARY_FUND", "false");
    expect((await GET()).status).toBe(404);
    expect(fetch).not.toHaveBeenCalled();
    configure();
    expect(await (await GET()).json()).toEqual(live());
    expect((await HEAD()).body).toBeNull();
    expect(fetch).toHaveBeenCalledWith(process.env.DISCRETIONARY_FUND_DATA_URL, expect.objectContaining({ redirect: "manual" }));
  });

  it("rejects fixtures on both sides and refuses older browser data", async () => {
    configure();
    const fetch = vi.fn(async () => Response.json(sample));
    vi.stubGlobal("fetch", fetch);
    expect((await GET()).status).toBe(502);
    await expect(readFund()).rejects.toThrow();
    const prior = live();
    fetch.mockResolvedValueOnce(Response.json({ ...prior, blockNumber: prior.blockNumber - 1 }));
    await expect(readFund(prior)).rejects.toThrow();
  });
});
