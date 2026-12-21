import { cancelBody, readBoundedJson, withFeedRequest, type FeedTransportPolicy } from "@/lib/feed-transport";
import { parseTreasuryFeed, TREASURY_FEED_MAX_PAYLOAD_BYTES, TreasuryFeedError, type TreasuryFeed } from "@/lib/schemas/treasury-feed";

export { TreasuryFeedError, TREASURY_FEED_STALE_SECONDS } from "@/lib/schemas/treasury-feed";
export const TREASURY_FEED_POLICY: FeedTransportPolicy = {
  maximumPayloadBytes: TREASURY_FEED_MAX_PAYLOAD_BYTES,
  fatalUtf8: true,
  requestTimeoutMs: 10_000,
  // Workers rejects redirect: "error"; both callers reject non-OK responses.
  fetchOptions: { cache: "no-store", redirect: "manual" },
  createPayloadTooLargeError: () => new TreasuryFeedError("oversized", "Treasury feed exceeds the payload limit."),
  createTimeoutError: () => new TreasuryFeedError("timeout", "Treasury feed request timed out."),
  payloadTooLargeCancelReason: "Treasury payload limit",
  timeoutCancelReason: "Treasury request deadline",
};

export async function fetchTreasuryFeed(): Promise<TreasuryFeed> {
  return fetchTreasuryPublication("/api/treasury-data", parseTreasuryFeed);
}

type Publication = Pick<TreasuryFeed, "generatedAt" | "blockNumber" | "blockHash" | "blockTimestamp" | "mode">;

export async function fetchTreasuryPublication<T extends Publication>(url: string, parse: (data: unknown) => T): Promise<T> {
  return withFeedRequest(url, TREASURY_FEED_POLICY, async (response, context) => {
    if (!response.ok) {
      cancelBody(response.body);
      throw new TreasuryFeedError(response.status === 504 ? "timeout" : "unavailable", "Treasury feed is unavailable.");
    }
    const feed = parse(await readBoundedJson(response, context, TREASURY_FEED_POLICY));
    if (feed.mode !== "live") throw new TreasuryFeedError("invalid", "A live feed cannot contain example data.");
    return feed;
  });
}

/** Scoped to one client. Failed, delayed and conflicting publications cannot replace good data. */
export class TreasuryFeedReader {
  private sequence = 0;
  private lastGood: TreasuryFeed | null = null;
  constructor(private readonly fetchFeed: () => Promise<TreasuryFeed> = fetchTreasuryFeed) {}

  async refresh(): Promise<TreasuryFeed> {
    const sequence = ++this.sequence;
    const candidate = await this.fetchFeed();
    if (sequence !== this.sequence) {
      if (this.lastGood) return this.lastGood;
      throw new TreasuryFeedError("unavailable", "Treasury request was superseded.");
    }
    validateTreasuryPublication(candidate, this.lastGood);
    this.lastGood = candidate;
    return candidate;
  }

  current(): TreasuryFeed | null { return this.lastGood; }
}

export function validateTreasuryPublication<T extends Publication>(candidate: T, lastGood?: T | null) {
  if (candidate.generatedAt > Math.floor(Date.now() / 1000) + 60) {
    throw new TreasuryFeedError("invalid", "Treasury observation time is in the future.");
  }
  if (lastGood) {
    if (candidate.blockNumber < lastGood.blockNumber || (candidate.blockNumber === lastGood.blockNumber && (candidate.blockHash !== lastGood.blockHash || candidate.blockTimestamp !== lastGood.blockTimestamp))) {
      throw new TreasuryFeedError("invalid", "Treasury block regressed or conflicts with the accepted block.");
    }
    if (candidate.generatedAt < lastGood.generatedAt) {
      throw new TreasuryFeedError("invalid", "An older treasury publication was received.");
    }
    if (candidate.generatedAt === lastGood.generatedAt && JSON.stringify(candidate) !== JSON.stringify(lastGood)) {
      throw new TreasuryFeedError("invalid", "Treasury publications disagree at the same observation time.");
    }
  }
}
