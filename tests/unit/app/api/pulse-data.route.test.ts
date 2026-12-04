import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/pulse-data/route";
import { parsePulseFeed, PULSE_FEED_POLICY } from "@/lib/clients/pulse/feed";
import { packCapital } from "../../../fixtures/pulse-packed";
import { globalCapitalFixture } from "../../../fixtures/pulse-global-capital";

vi.mock("@/lib/clients/pulse/config", () => ({ isPulseLiveEnabled: () => true }));
vi.mock("@/lib/runtime/runtime-mode", () => ({ isProductionMode: () => false }));

const ray = "0123456789abcdef-AMS";
const request = new Request("https://pulse.yearn.fi/api/pulse-data", { headers: { "cf-ray": ray } });

beforeEach(() => {
  vi.stubEnv("PULSE_DATA_URL", "https://data.dao-ops.com/prod/pulse.json");
  vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("Pulse compact HTTP proxy", () => {
  it("returns sanitized compact history that the browser can decode", async () => {
    vi.stubEnv("PULSE_DATA_URL", "http://127.0.0.1:3210/pulse.json");
    const f = packCapital(globalCapitalFixture());
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(f)));
    const response = await GET(request);
    expect(response.status).toBe(200);
    const wire = await response.json() as typeof f;
    expect(wire.reviewedCapital.schema).toBe("pulse-kong-envio/v4");
    expect(Array.isArray(wire.reviewedCapital.history[0])).toBe(true);
    expect(parsePulseFeed(wire).globalCapital?.history).toHaveLength(1);
    expect(console.warn).not.toHaveBeenCalled();
  });

  it("rejects a v3 upstream publication and logs the validation stage", async () => {
    const f = globalCapitalFixture();
    const legacy = { ...f, reviewedCapital: { ...f.reviewedCapital, schema: "pulse-kong-envio/v3" } };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(legacy)));
    expect((await GET(request)).status).toBe(502);
    expect(console.warn).toHaveBeenCalledWith("Pulse feed request failed", {
      stage: "validate", rayId: ray, upstreamStatus: 200, headersMs: expect.any(Number),
      timedOut: false, elapsedMs: expect.any(Number),
    });
  });

  it("rejects malformed compact references instead of passing them to the browser", async () => {
    const f = packCapital(globalCapitalFixture());
    f.reviewedCapital.history[0][14][6][0][0] = 99999;
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(f)));
    expect((await GET(request)).status).toBe(502);
  });

  it.each([
    ["upstream_status", 503, "upstream diagnostics"],
    ["read_body", 200, "bad JSON"],
  ] as const)("identifies %s without logging the response body", async (stage, status, body) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(body, { status })));
    const response = await GET(request);
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ error: "Pulse feed is unavailable or invalid." });
    expect(console.warn).toHaveBeenCalledWith("Pulse feed request failed", {
      stage, upstreamStatus: status, headersMs: expect.any(Number), elapsedMs: expect.any(Number),
      timedOut: false, rayId: ray,
    });
  });

  it("records a fetch deadline before any upstream headers arrive", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => {})));
    const pending = GET(request);
    await vi.advanceTimersByTimeAsync(PULSE_FEED_POLICY.requestTimeoutMs);
    expect((await pending).status).toBe(502);
    expect(console.warn).toHaveBeenCalledWith("Pulse feed request failed", {
      stage: "fetch", upstreamStatus: undefined, headersMs: undefined,
      elapsedMs: PULSE_FEED_POLICY.requestTimeoutMs, timedOut: true, rayId: ray,
    });
  });
});
