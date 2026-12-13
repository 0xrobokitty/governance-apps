#!/usr/bin/env node
import assert from "node:assert/strict";
import { access, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { unstable_dev } from "wrangler";

const JSON_TYPE_PATTERN = /application\/json/i;
const IMAGE_TYPE_PATTERN = /^image\//i;
const HTML_TYPE_PATTERN = /text\/html/i;
const TITLE_PATTERN = /<title>(.*?)<\/title>/;
const RENDER_ERROR_PATTERN = /id="__next_error__"|NEXT_HTTP_ERROR_FALLBACK;500|Unexpected loadManifest/;

// Exercise the deployed artifact in workerd. A Next.js server or a Wrangler
// deploy dry run does not execute OpenNext's manifest loader.
const config = process.argv[2] || "wrangler.preprod.jsonc";
const root = process.cwd();
const workerPath = path.join(root, ".open-next/worker.js");
await access(workerPath);

process.env.WRANGLER_SEND_METRICS = "false";
process.env.CLOUDFLARE_LOAD_DEV_VARS_FROM_DOT_ENV = "false";

const probes = [
  ["https://app.dao-ops.com/styfi", "stYFI | Yearn Finance"],
  ["https://styfi.yearn.fi/", "stYFI | Yearn Finance"],
  ["https://app.dao-ops.com/veyfi", "veYFI"],
];
// Deployment workflows pass the same DAO flag used for their build. The PR
// verification build keeps DAO gated off and still exercises dynamic stYFI SSR.
if (process.env.NEXT_PUBLIC_ENABLE_DAO === "true") {
  probes.push(
    ["https://app.dao-ops.com/dao", "DAO Governance"],
    ["https://dao.yearn.fi/", "DAO Governance"],
  );
}

if (process.env.NEXT_PUBLIC_ENABLE_YETH === "true") {
  probes.push(
    ["https://app.dao-ops.com/yeth", "yETH Recovery"],
    ["https://yeth.yearn.fi/", "yETH Recovery"],
  );
}

const pulseEnabled = process.env.NEXT_PUBLIC_ENABLE_PULSE === "true";
const pulseOrigin = path.basename(config) === "wrangler.preprod.jsonc"
  ? "https://pulse-beta.dao-ops.com"
  : "https://pulse.yearn.fi";
if (pulseEnabled) {
  probes.push(
    ["https://app.dao-ops.com/pulse", "Pulse | Yearn"],
    [`${pulseOrigin}/`, "Pulse | Yearn"],
  );
}

let worker;
const envDirectory = await mkdtemp(path.join(tmpdir(), "worker-runtime-check-"));
const envFile = path.join(envDirectory, "empty.env");
await writeFile(envFile, "");
let cleanupPromise;
function cleanup() {
  return cleanupPromise ??= (async () => {
    try {
      await worker?.stop();
    } finally {
      await rm(envDirectory, { recursive: true, force: true });
    }
  })();
}

const timeout = setTimeout(async () => {
  console.error("Worker runtime check exceeded 120 seconds.");
  const forceExit = setTimeout(() => process.exit(1), 5_000);
  try {
    await cleanup();
  } finally {
    clearTimeout(forceExit);
    process.exit(1);
  }
}, 120_000);

try {
  worker = await unstable_dev(workerPath, {
    config,
    // An explicit file also prevents Wrangler from loading local .dev.vars.
    envFiles: [envFile],
    local: true,
    port: 0,
    persist: false,
    logLevel: "error",
    vars: { DAO_PUBLICATION_ENABLED: "false" },
    experimental: {
      forceLocal: true,
      disableDevRegistry: true,
      disableExperimentalWarning: true,
      watch: false,
    },
  });

  // Safe fetches this public file from its own origin before it opens an iframe.
  // Cloudflare can serve it directly from ASSETS, bypassing Next.js headers().
  for (const origin of [
    "https://app.dao-ops.com",
    "https://dao.yearn.fi",
    "https://styfi.yearn.fi",
    ...(process.env.NEXT_PUBLIC_ENABLE_YETH === "true" ? ["https://yeth.yearn.fi"] : []),
  ]) {
    const url = `${origin}/manifest.json`;
    const response = await worker.fetch(url, {
      headers: { "x-forwarded-host": new URL(url).host, Origin: "https://app.safe.global" },
      redirect: "manual",
      signal: AbortSignal.timeout(20_000),
    });
    assert.equal(response.status, 200, `${url} must return the manifest without a redirect`);
    assert.equal(response.headers.get("access-control-allow-origin"), "*", `${url} must allow Safe to read the manifest`);
    assert.match(response.headers.get("content-type") || "", JSON_TYPE_PATTERN);
    const manifest = await response.json();
    assert.equal(typeof manifest.name, "string");
    assert.ok(manifest.name.length > 0);
    assert.equal(typeof manifest.description, "string");
    assert.ok(manifest.description.length > 0);
    const iconPath = manifest.icons?.[0]?.src || manifest.iconPath;
    assert.equal(typeof iconPath, "string");
    assert.ok(iconPath.length > 0);
    const iconUrl = new URL(iconPath, `${origin}/`);
    assert.equal(iconUrl.origin, origin, "The Safe app icon must remain a local public asset");
    const icon = await worker.fetch(iconUrl.href, {
      headers: { "x-forwarded-host": iconUrl.host },
      signal: AbortSignal.timeout(20_000),
    });
    assert.equal(icon.status, 200, `${iconUrl} must load the Safe app icon`);
    assert.match(icon.headers.get("content-type") || "", IMAGE_TYPE_PATTERN);
    await icon.arrayBuffer();
    console.log(`PASS ${url}: HTTP 200, cross-origin manifest and public icon`);
  }

  for (const [url, title] of probes) {
    const response = await worker.fetch(url, {
      // Wrangler's local proxy rewrites Host; preserve the intended app host.
      headers: { "x-forwarded-host": new URL(url).host },
      redirect: "manual",
      signal: AbortSignal.timeout(20_000),
    });
    // Consume streamed HTML so a later SSR failure cannot pass on headers alone.
    const html = await response.text();
    assert.equal(response.status, 200, `${url} returned HTTP ${response.status}`);
    assert.match(response.headers.get("content-type") || "", HTML_TYPE_PATTERN);
    assert.ok(html.includes(`<title>${title}`), `${url} did not render its page title: ${html.match(TITLE_PATTERN)?.[1] || "missing"}`);
    assert.ok(html.includes("</html>"), `${url} returned incomplete HTML`);
    assert.doesNotMatch(html, RENDER_ERROR_PATTERN);
    console.log(`PASS ${url}: HTTP 200 and complete server-rendered HTML`);
  }
  if (pulseEnabled) {
    const response = await worker.fetch(`${pulseOrigin}/api/pulse-data`, {
      headers: { "x-forwarded-host": new URL(pulseOrigin).host },
      signal: AbortSignal.timeout(20_000),
    });
    assert.equal(response.status, 200, "Live Pulse feed proxy failed in workerd");
    const body = await response.text();
    assert.ok(Buffer.byteLength(body) <= 8 * 1024 * 1024, "Pulse response exceeds 8 MiB");
    const feed = JSON.parse(body);
    assert.equal(feed.schema, "pulse/v1");
    assert.equal(feed.mode, "live");
    assert.equal(feed.reviewedCapital?.schema, "pulse-kong-envio/v4");
    assert.equal(feed.reviewedCapital?.encoding, "dictionary-tuples/v1");
    console.log(`PASS ${pulseOrigin}/api/pulse-data: live compact v4 feed in workerd`);
  }
  if (process.env.YETH_VERIFY_PUBLIC_FEED === "true") {
    const response = await worker.fetch("https://yeth.yearn.fi/api/yeth-recovery-data", {
      headers: { "x-forwarded-host": "yeth.yearn.fi" },
      signal: AbortSignal.timeout(25_000),
    });
    assert.equal(response.status, 200, "Live recovery feed proxy failed in workerd");
    const envelope = await response.json();
    assert.equal(envelope.head?.schema, "yeth-recovery/v3");
    assert.equal(envelope.head?.mode, "live");
    assert.ok(Object.keys(envelope.documents ?? {}).length > 0);
    console.log("PASS yETH recovery proxy: live v3 feed and verified pages in workerd");
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await cleanup();
  clearTimeout(timeout);
}
