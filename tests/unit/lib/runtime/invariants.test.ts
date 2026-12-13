import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assertProductionRuntimeInvariants } from "@/lib/runtime/invariants";

describe("production runtime invariants", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_RUNTIME_MODE", undefined);
    vi.stubEnv("VERCEL_ENV", undefined);
    vi.stubEnv("CF_PAGES_ENV", undefined);
    vi.stubEnv("DEPLOYMENT_ENV", undefined);
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("NEXT_PUBLIC_USE_MOCKS", "false");
    vi.stubEnv("NEXT_PUBLIC_E2E", "false");
    vi.stubEnv("NEXT_PUBLIC_ENABLE_SIMULATION_TRANSPORT_FALLBACK", "false");
    vi.stubEnv("NEXT_PUBLIC_RPC_URLS", "https://rpc.example.invalid");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("accepts a configured production runtime", () => {
    expect(() => assertProductionRuntimeInvariants("test/valid")).not.toThrow();
  });

  it("rejects mocks at both entry points even after the first check throws", () => {
    vi.stubEnv("NEXT_PUBLIC_USE_MOCKS", "true");
    expect(() => assertProductionRuntimeInvariants("web3/wagmi")).toThrow("NEXT_PUBLIC_USE_MOCKS");
    expect(() => assertProductionRuntimeInvariants("state/protocol")).toThrow("NEXT_PUBLIC_USE_MOCKS");
  });

  it("enforces explicit production mode in a development build", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_RUNTIME_MODE", "production");
    vi.stubEnv("NEXT_PUBLIC_E2E", "true");
    expect(() => assertProductionRuntimeInvariants("test/prod")).toThrow("NEXT_PUBLIC_E2E");
  });

  it("requires a non-empty RPC URL in production", () => {
    vi.stubEnv("NEXT_PUBLIC_RPC_URLS", " , ");
    expect(() => assertProductionRuntimeInvariants("test/rpc")).toThrow("NEXT_PUBLIC_RPC_URLS");
  });

  it("allows E2E in preview mode", () => {
    vi.stubEnv("NEXT_PUBLIC_RUNTIME_MODE", "preview");
    vi.stubEnv("NEXT_PUBLIC_E2E", "true");
    expect(() => assertProductionRuntimeInvariants("test/preview")).not.toThrow();
  });

  it("allows mocks in development mode", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("NEXT_PUBLIC_USE_MOCKS", "true");
    expect(() => assertProductionRuntimeInvariants("test/development")).not.toThrow();
  });

  it("forbids simulation transport fallback in production", () => {
    vi.stubEnv("NEXT_PUBLIC_ENABLE_SIMULATION_TRANSPORT_FALLBACK", "true");
    expect(() => assertProductionRuntimeInvariants("test/sim-fallback")).toThrow(
      "NEXT_PUBLIC_ENABLE_SIMULATION_TRANSPORT_FALLBACK"
    );
  });
});
