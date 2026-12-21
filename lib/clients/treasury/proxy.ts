import { cancelBody, readBoundedJson, withFeedRequest } from "@/lib/feed-transport";
import { TREASURY_FEED_POLICY, TreasuryFeedError } from "@/lib/clients/treasury/feed";
import { isProductionRuntime } from "@/lib/runtime/features";

const headers = { "Cache-Control": "no-store" };

export async function serveTreasuryFeed(enabled: boolean, url: string | undefined, parse: (data: unknown) => { mode: string; generatedAt: number }) {
  if (!enabled) return new Response(null, { status: 404, headers });
  if (!url) return Response.json({ error: "Treasury feed is not configured." }, { status: 503, headers });
  try {
    const parsed = new URL(url);
    const localPreview = !isProductionRuntime() && parsed.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
    if ((parsed.protocol !== "https:" && !localPreview) || parsed.username || parsed.password) {
      return Response.json({ error: "Treasury feed configuration is invalid." }, { status: 503, headers });
    }
    return await withFeedRequest(url, TREASURY_FEED_POLICY, async (upstream, context) => {
      if (!upstream.ok) {
        cancelBody(upstream.body);
        return Response.json({ error: "Treasury upstream is unavailable." }, { status: 502, headers });
      }
      const feed = parse(await readBoundedJson(upstream, context, TREASURY_FEED_POLICY));
      if (feed.mode !== "live" || feed.generatedAt > Math.floor(Date.now() / 1000) + 60) {
        return Response.json({ error: "Treasury publication is invalid." }, { status: 502, headers });
      }
      return Response.json(feed, { headers });
    });
  } catch (error) {
    return Response.json({ error: "Treasury upstream is unavailable." }, {
      status: error instanceof TreasuryFeedError && error.kind === "timeout" ? 504 : 502,
      headers,
    });
  }
}
