import { isProductionMode } from "./runtime-mode";

type FeatureEnv = Record<string, string | undefined>;

// Keep these direct references so Next can embed public flags in client chunks.
// Passing `process.env` through a default parameter leaves the browser-side env
// object empty in production and would incorrectly fall back to development.
function getPublicFeatureEnv(): FeatureEnv {
  return {
    NODE_ENV: process.env.NODE_ENV,
    NEXT_PUBLIC_RUNTIME_MODE: process.env.NEXT_PUBLIC_RUNTIME_MODE,
    NEXT_PUBLIC_USE_MOCKS: process.env.NEXT_PUBLIC_USE_MOCKS,
    NEXT_PUBLIC_ENABLE_DAO: process.env.NEXT_PUBLIC_ENABLE_DAO,
    NEXT_PUBLIC_ENABLE_GOVERNANCE_DISCOVERY:
      process.env.NEXT_PUBLIC_ENABLE_GOVERNANCE_DISCOVERY,
    NEXT_PUBLIC_ENABLE_TREASURY: process.env.NEXT_PUBLIC_ENABLE_TREASURY,
    NEXT_PUBLIC_ENABLE_DISCRETIONARY_FUND: process.env.NEXT_PUBLIC_ENABLE_DISCRETIONARY_FUND,
    NEXT_PUBLIC_ENABLE_DAO_REVIEW_CONTROLS:
      process.env.NEXT_PUBLIC_ENABLE_DAO_REVIEW_CONTROLS,
    NEXT_PUBLIC_ENABLE_TEAMS: process.env.NEXT_PUBLIC_ENABLE_TEAMS,
    NEXT_PUBLIC_ENABLE_YBC: process.env.NEXT_PUBLIC_ENABLE_YBC,
    NEXT_PUBLIC_ENABLE_YETH: process.env.NEXT_PUBLIC_ENABLE_YETH,
    NEXT_PUBLIC_YETH_RECOVERY_PREVIEW: process.env.NEXT_PUBLIC_YETH_RECOVERY_PREVIEW,
    NEXT_PUBLIC_YETH_RECOVERY_LIVE: process.env.NEXT_PUBLIC_YETH_RECOVERY_LIVE,
    NEXT_PUBLIC_ENABLE_DEBUG_UI: process.env.NEXT_PUBLIC_ENABLE_DEBUG_UI,
    NEXT_PUBLIC_ENABLE_SIMULATION_TRANSPORT_FALLBACK:
      process.env.NEXT_PUBLIC_ENABLE_SIMULATION_TRANSPORT_FALLBACK,
  };
}

function isEnabled(value: string | undefined) {
  return (value || "").trim().toLowerCase() === "true";
}

export function isProductionRuntime(
  env: FeatureEnv = getPublicFeatureEnv()
) {
  return isProductionMode(env);
}

export function isDaoEnabled(
  env: FeatureEnv = getPublicFeatureEnv()
) {
  return !isProductionRuntime(env) || isEnabled(env.NEXT_PUBLIC_ENABLE_DAO);
}

/** Explicit mock selection outside production; live failures never select mocks. */
export function isDaoMockRuntimeEnabled(
  env: FeatureEnv = getPublicFeatureEnv()
) {
  return isDaoEnabled(env) && !isProductionRuntime(env) && isEnabled(env.NEXT_PUBLIC_USE_MOCKS);
}

/**
 * Exposes the DAO-only beta review controls without enabling global debug or
 * E2E behavior. Host scoping is enforced by the DAO controls component.
 */
export function isDaoReviewControlsEnabled(
  env: FeatureEnv = getPublicFeatureEnv()
) {
  return (
    isDaoMockRuntimeEnabled(env) &&
    isEnabled(env.NEXT_PUBLIC_ENABLE_DAO_REVIEW_CONTROLS)
  );
}

export function isYethEnabled(env: FeatureEnv = getPublicFeatureEnv()) {
  return !isProductionRuntime(env) || isEnabled(env.NEXT_PUBLIC_ENABLE_YETH);
}

export function isTeamsEnabled(
  env: FeatureEnv = getPublicFeatureEnv()
) {
  return !isProductionRuntime(env) || isEnabled(env.NEXT_PUBLIC_ENABLE_TEAMS);
}

export function isYbcEnabled(env: FeatureEnv = getPublicFeatureEnv()) {
  return !isProductionRuntime(env) || isEnabled(env.NEXT_PUBLIC_ENABLE_YBC);
}

export function isDebugUiEnabled(
  env: FeatureEnv = getPublicFeatureEnv()
) {
  return !isProductionRuntime(env) || isEnabled(env.NEXT_PUBLIC_ENABLE_DEBUG_UI);
}

export function isSimulationTransportFallbackEnabled(
  env: FeatureEnv = getPublicFeatureEnv()
) {
  return isEnabled(env.NEXT_PUBLIC_ENABLE_SIMULATION_TRANSPORT_FALLBACK);
}

export function isTreasuryEnabled(env: FeatureEnv = getPublicFeatureEnv()) {
  return !isProductionRuntime(env) || isEnabled(env.NEXT_PUBLIC_ENABLE_TREASURY);
}

/** Mock data requires an explicit selection outside production. */
export function isTreasuryMockRuntimeEnabled(env: FeatureEnv = getPublicFeatureEnv()) {
  return isTreasuryEnabled(env) && !isProductionRuntime(env) && isEnabled(env.NEXT_PUBLIC_USE_MOCKS);
}

/** Shared app directory and voting notice are staged with one production gate. */
export function isGovernanceDiscoveryEnabled(env: FeatureEnv = getPublicFeatureEnv()) {
  return !isProductionRuntime(env) || isEnabled(env.NEXT_PUBLIC_ENABLE_GOVERNANCE_DISCOVERY);
}

/** Mock acceptance milestone only. Production cannot expose this preview. */
export function isYethRecoveryPreviewEnabled(env: FeatureEnv = getPublicFeatureEnv()) {
  return !isProductionRuntime(env) && isEnabled(env.NEXT_PUBLIC_USE_MOCKS) && isEnabled(env.NEXT_PUBLIC_YETH_RECOVERY_PREVIEW);
}

/** Staged live recovery dashboard. Mock preview remains unavailable in production. */
export function isYethRecoveryLiveEnabled(env: FeatureEnv = getPublicFeatureEnv()) {
  return isYethEnabled(env) && isEnabled(env.NEXT_PUBLIC_YETH_RECOVERY_LIVE);
}

export function isDiscretionaryFundEnabled(env: FeatureEnv = getPublicFeatureEnv()) {
  return isTreasuryEnabled(env) && isEnabled(env.NEXT_PUBLIC_ENABLE_DISCRETIONARY_FUND);
}
