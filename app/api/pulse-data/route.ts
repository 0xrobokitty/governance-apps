import { cancelBody, readBoundedJson, withFeedRequest } from "@/lib/feed-transport";
import { parsePulseWireFeed, PULSE_FEED_POLICY, PulseRequestError } from "@/lib/clients/pulse/feed";
import { isPulseLiveEnabled } from "@/lib/clients/pulse/config";
import { isProductionMode } from "@/lib/runtime/runtime-mode";

const RAY_ID_PATTERN = /^[a-f0-9]{16}(?:-[a-z]{3})?$/i;

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  if (!isPulseLiveEnabled()) return new Response(null, { status: 404, headers });

  const startedAt = Date.now();
  let stage = "configuration";
  let upstreamStatus: number | undefined;
  let headersMs: number | undefined;
  const source = process.env.PULSE_DATA_URL;
  try {
    if (!source) throw new Error("Missing feed source.");
    const url = new URL(source);
    const local = !isProductionMode() && url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    const remote = url.protocol === "https:" && url.hostname === "data.dao-ops.com" && !url.port && ["/prod/pulse.json", "/staging/pulse.json"].includes(url.pathname);
    if ((!local && !remote) || url.username || url.password || url.search || url.hash) throw new Error("Invalid feed origin.");

    stage = "fetch";
    return await withFeedRequest(source, PULSE_FEED_POLICY, async (response, context) => {
      upstreamStatus = response.status;
      headersMs = Date.now() - startedAt;
      if (!response.ok) {
        stage = "upstream_status";
        cancelBody(response.body);
        throw new Error("Upstream unavailable.");
      }
      stage = "read_body";
      const payload = await readBoundedJson(response, context, PULSE_FEED_POLICY);
      stage = "validate";
      const feed = parsePulseWireFeed(payload);
      stage = "serialize";
      const body = JSON.stringify(feed);
      if (new TextEncoder().encode(body).byteLength > PULSE_FEED_POLICY.maximumPayloadBytes) {
        throw new Error("Pulse response exceeds its limit.");
      }
      return new Response(body, { headers: { ...headers, "Content-Type": "application/json" } });
    });
  } catch (error) {
    const ray = request.headers.get("cf-ray") ?? "";
    console.warn("Pulse feed request failed", {
      stage, elapsedMs: Date.now() - startedAt, headersMs, upstreamStatus,
      timedOut: error instanceof PulseRequestError && error.kind === "timeout",
      rayId: RAY_ID_PATTERN.test(ray) ? ray : undefined,
    });
    if (!source) return Response.json({ error: "Pulse feed is not configured." }, { status: 503, headers });
    return Response.json({ error: "Pulse feed is unavailable or invalid." }, { status: 502, headers });
  }
}
