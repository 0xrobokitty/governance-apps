import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const SCRIPT_PATH = `${process.cwd()}/scripts/validate-prod-env.mjs`;

function runWithEnv(env: Record<string, string | undefined>) {
  return spawnSync(process.execPath, [SCRIPT_PATH], {
    // The standalone validator runs without the app's required Cloudflare bindings.
    env: env as NodeJS.ProcessEnv,
    encoding: "utf8",
  });
}

describe("validate-prod-env", () => {
  it("skips validation when NODE_ENV is not production", () => {
    const result = runWithEnv({
      NODE_ENV: "development",
      NEXT_PUBLIC_RUNTIME_MODE: undefined,
      NEXT_PUBLIC_USE_MOCKS: "true",
    });

    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Skipping production env validation");
  });

  it("fails when runtime mode is missing in production", () => {
    const result = runWithEnv({
      NODE_ENV: "production",
      NEXT_PUBLIC_RUNTIME_MODE: "",
      NEXT_PUBLIC_USE_MOCKS: "false",
      NEXT_PUBLIC_E2E: "false",
      NEXT_PUBLIC_WC_PROJECT_ID: "placeholder",
      NEXT_PUBLIC_GLOBAL_DATA_URL: "https://example.invalid/global-data.json",
      NEXT_PUBLIC_RPC_URLS: "https://rpc.example.invalid",
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("NEXT_PUBLIC_RUNTIME_MODE is required");
  });

  it.each(["dev", "local", "staging", "invalid"])(
    "rejects explicit mode %s even with production deployment markers",
    (mode) => {
      const result = runWithEnv({
        NODE_ENV: "production",
        VERCEL_ENV: "production",
        NEXT_PUBLIC_RUNTIME_MODE: mode,
        NEXT_PUBLIC_USE_MOCKS: "false",
        NEXT_PUBLIC_E2E: "false",
      });
      expect(result.status).toBe(1);
      expect(result.stderr).toContain("NEXT_PUBLIC_RUNTIME_MODE must resolve to production");
    }
  );

  it.each(["true", " TrUe "])("rejects a forbidden production flag set to %j", (value) => {
    const result = runWithEnv({
      NODE_ENV: "production",
      NEXT_PUBLIC_RUNTIME_MODE: "production",
      NEXT_PUBLIC_USE_MOCKS: value,
      NEXT_PUBLIC_E2E: "false",
      NEXT_PUBLIC_WC_PROJECT_ID: "placeholder",
      NEXT_PUBLIC_GLOBAL_DATA_URL: "https://example.invalid/global-data.json",
      NEXT_PUBLIC_RPC_URLS: "https://rpc.example.invalid",
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("NEXT_PUBLIC_USE_MOCKS must be false");
  });

  it("fails when NEXT_PUBLIC_RPC_URLS is missing in production", () => {
    const result = runWithEnv({
      NODE_ENV: "production",
      NEXT_PUBLIC_RUNTIME_MODE: "production",
      NEXT_PUBLIC_USE_MOCKS: "false",
      NEXT_PUBLIC_E2E: "false",
      NEXT_PUBLIC_WC_PROJECT_ID: "placeholder",
      NEXT_PUBLIC_GLOBAL_DATA_URL: "https://example.invalid/global-data.json",
      NEXT_PUBLIC_RPC_URLS: "   ,   ",
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("NEXT_PUBLIC_RPC_URLS");
  });

  it("fails when simulation transport fallback is enabled in production", () => {
    const result = runWithEnv({
      NODE_ENV: "production",
      NEXT_PUBLIC_RUNTIME_MODE: "production",
      NEXT_PUBLIC_USE_MOCKS: "false",
      NEXT_PUBLIC_E2E: "false",
      NEXT_PUBLIC_ENABLE_SIMULATION_TRANSPORT_FALLBACK: "true",
      NEXT_PUBLIC_WC_PROJECT_ID: "placeholder",
      NEXT_PUBLIC_GLOBAL_DATA_URL: "https://example.invalid/global-data.json",
      NEXT_PUBLIC_RPC_URLS: "https://rpc.example.invalid",
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain(
      "NEXT_PUBLIC_ENABLE_SIMULATION_TRANSPORT_FALLBACK must be false"
    );
  });

  it("fails when yETH is enabled without NEXT_PUBLIC_YETH_GLOBAL_DATA_URL", () => {
    const result = runWithEnv({
      NODE_ENV: "production",
      NEXT_PUBLIC_RUNTIME_MODE: "production",
      NEXT_PUBLIC_USE_MOCKS: "false",
      NEXT_PUBLIC_E2E: "false",
      NEXT_PUBLIC_ENABLE_YETH: "true",
      NEXT_PUBLIC_WC_PROJECT_ID: "placeholder",
      NEXT_PUBLIC_GLOBAL_DATA_URL: "https://example.invalid/global-data.json",
      NEXT_PUBLIC_RPC_URLS: "https://rpc.example.invalid",
      NEXT_PUBLIC_YETH_GLOBAL_DATA_URL: "",
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("NEXT_PUBLIC_YETH_GLOBAL_DATA_URL");
  });

  it("fails when YBC is enabled without NEXT_PUBLIC_YBC_DATA_URL", () => {
    const result = runWithEnv({
      NODE_ENV: "production",
      NEXT_PUBLIC_RUNTIME_MODE: "production",
      NEXT_PUBLIC_USE_MOCKS: "false",
      NEXT_PUBLIC_E2E: "false",
      NEXT_PUBLIC_ENABLE_YBC: "true",
      NEXT_PUBLIC_WC_PROJECT_ID: "placeholder",
      NEXT_PUBLIC_GLOBAL_DATA_URL: "https://example.invalid/global-data.json",
      NEXT_PUBLIC_RPC_URLS: "https://rpc.example.invalid",
      NEXT_PUBLIC_YBC_DATA_URL: "",
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("NEXT_PUBLIC_YBC_DATA_URL");
  });

  it("fails when Teams is enabled without NEXT_PUBLIC_TEAMS_DATA_URL", () => {
    const result = runWithEnv({
      NODE_ENV: "production",
      NEXT_PUBLIC_RUNTIME_MODE: "production",
      NEXT_PUBLIC_USE_MOCKS: "false",
      NEXT_PUBLIC_E2E: "false",
      NEXT_PUBLIC_ENABLE_TEAMS: "true",
      NEXT_PUBLIC_WC_PROJECT_ID: "placeholder",
      NEXT_PUBLIC_GLOBAL_DATA_URL: "https://example.invalid/global-data.json",
      NEXT_PUBLIC_RPC_URLS: "https://rpc.example.invalid",
      NEXT_PUBLIC_TEAMS_DATA_URL: "",
    });

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("NEXT_PUBLIC_TEAMS_DATA_URL");
  });

  it.each(["production", "prod"])("accepts production-safe settings for %s", (mode) => {
    const result = runWithEnv({
      NODE_ENV: "production",
      NEXT_PUBLIC_RUNTIME_MODE: mode,
      NEXT_PUBLIC_USE_MOCKS: "false",
      NEXT_PUBLIC_E2E: "false",
      NEXT_PUBLIC_ENABLE_TEAMS: "true",
      NEXT_PUBLIC_ENABLE_YETH: "true",
      NEXT_PUBLIC_ENABLE_YBC: "true",
      NEXT_PUBLIC_ENABLE_DAO: "true",
      NEXT_PUBLIC_DAO_VOTING_POWER_URL: "https://example.invalid/voting-power.json",
      NEXT_PUBLIC_WC_PROJECT_ID: "placeholder",
      NEXT_PUBLIC_GLOBAL_DATA_URL: "https://example.invalid/global-data.json",
      NEXT_PUBLIC_TEAMS_DATA_URL: "https://example.invalid/teams.json",
      NEXT_PUBLIC_YETH_GLOBAL_DATA_URL:
        "https://example.invalid/yeth-global-data.json",
      NEXT_PUBLIC_YBC_DATA_URL: "https://example.invalid/ybc.json",
      NEXT_PUBLIC_RPC_URLS: "https://rpc.example.invalid",
    });

    expect(result.status).toBe(0);
    expect(result.stdout).toContain("Production environment validation passed.");
  });

  it.each(["", "/dao-voting-power.json", "http://localhost:3109/voting-power.json", "https://user:password@example.invalid/feed.json", "not-a-url"])("rejects a missing or non-production DAO voting-power URL: %s", (url) => {
    const result = runWithEnv({
      NODE_ENV: "production", NEXT_PUBLIC_RUNTIME_MODE: "production",
      NEXT_PUBLIC_USE_MOCKS: "false", NEXT_PUBLIC_E2E: "false",
      NEXT_PUBLIC_ENABLE_DAO: "true", NEXT_PUBLIC_DAO_VOTING_POWER_URL: url,
      NEXT_PUBLIC_WC_PROJECT_ID: "placeholder",
      NEXT_PUBLIC_GLOBAL_DATA_URL: "https://example.invalid/stats.json",
      NEXT_PUBLIC_RPC_URLS: "https://rpc.example.invalid",
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("NEXT_PUBLIC_DAO_VOTING_POWER_URL");
  });
});
