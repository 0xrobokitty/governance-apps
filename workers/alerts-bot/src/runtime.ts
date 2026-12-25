import { encodeFunctionData } from "viem";
import { renderCatalogueMessages, type RenderedAlertMessage } from "./catalogue";
import {
  initializeMessaging,
  messagingStateSchema,
  type YethMessagingState,
} from "./domains/yeth/messaging-state";
import { readAuctionSnapshot } from "./domains/yeth/auction-chain";
import { scanMessagingRange } from "./domains/yeth/messaging-scanner";
import {
  domainConfigs,
  runtimeConfig,
  type AlertsEnv,
  type DomainConfig,
  type RuntimeConfig,
} from "./config";
import {
  ERC4626_TOTAL_ASSETS_ABI,
} from "./abis";
import {
  YETH_RECOVERY_VAULT,
  YETH_YIELD_VAULT,
} from "./contracts";
import {
  ALERT_DOMAIN_GENESIS_BLOCKS,
  getAlertDomainRegistration,
  isActiveAlertDomainRegistration,
  isAlertDomainId,
  type ActiveAlertDomainId,
} from "./domain-registry";
import {
  buildYethRepaymentAlertActions,
  buildYethRepaymentMetrics,
  createEmptyYethState,
  loadYethRepaymentMetrics,
  loadYethState,
  serializeYethRepaymentMetrics,
  serializeYethState,
  type StoredYethRepaymentMetrics,
  type StoredYethState,
  type YethFlowSummary,
  type YethRepaymentMetrics,
  type YethState,
} from "./domains/yeth/accounting";
import { scanChunkForActionsWithProgress } from "./domains/styfi-veyfi/scanner";
import { scanYethBlocks } from "./domains/yeth/scanner";
import {
  createEmptyTeamsState,
  loadTeamsState,
  scanTeamsBlocks,
  serializeTeamsState,
  type StoredTeamsState,
  type TeamsState,
} from "./domains/teams/scanner";
import {
  createEmptyYbcState,
  loadYbcState,
  scanYbcBlocks,
  serializeYbcState,
  type StoredYbcState,
  type YbcState,
} from "./domains/ybc/scanner";
import {
  createRpcClient,
  isRpcUnavailable,
  RpcRequestError,
  type RpcBlock,
  type RpcClient,
} from "./rpc";
import {
  sendMessage,
  TelegramRateLimitError,
  TelegramSendError,
} from "./telegram";
import { isBlockingRpcFailure, rpcNoticeHtml, type RpcNotice } from "./rpc-notices";
import type { NormalizedAction } from "./types";
import type { AlertAction } from "./product-types";
import { createEmptyDaoState, loadDaoState, scanDaoBlocks } from "./domains/dao/scanner";
import { isDaoAlertAction, type DaoAlertState } from "./domains/dao/types";
import { pendingDaoVote } from "./domains/dao/delivery";
import { DaoAlertContentError, DaoAlertContentReader } from "./domains/dao/content";
import { ADDRESS_HEX_PATTERN, HASH_32_PATTERN, LOWERCASE_HASH_PATTERN } from "../../../lib/patterns";

const STATUS_CODE_PATTERN = /^[a-z0-9_:-]{1,120}$/;
const IDENTIFIER_PATTERN = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const SIGNED_INTEGER_PATTERN = /^-?\d+$/;
const CONFIG_ERROR_PATTERN = /^alert_config_[a-z_]+$/;
const ALERT_PREFIX_PATTERN = /^alert_/;
const YETH_ERROR_PATTERN = /^yeth_[a-z_]{1,100}$/;

const STATE_KEY = "state:v1";
const RECEIPT_PREFIX = "sent:";
const TELEGRAM_SPACING_MS = 1_100;
const STALE_RUN_SECONDS = 5 * 60;
const RPC_FALLBACK_SECONDS = 10 * 60;
const RPC_NOTICE_RETRY_SECONDS = 5 * 60;
const ZERO_FLOW = Object.freeze({ recoveryNetFlowEth: 0n, yieldNetFlowEth: 0n });

interface StoredDomainState {
  readonly version: 1;
  readonly domainId: ActiveAlertDomainId;
  readonly cursorBlock: number;
  readonly cursorHash: string | null;
  readonly lastObservedHead: number | null;
  readonly headChangedAt?: number;
  readonly lastRunAt: number | null;
  readonly lastSuccessAt: number | null;
  readonly lastErrorCode: string | null;
  readonly lastFailure?: ReturnType<typeof failureStatus> | null;
  readonly rpcSource?: "primary" | "fallback";
  readonly rpcFallbackUntil?: number | null;
  readonly rpcNotice?: RpcNotice | null;
  readonly telegramRetryAfterUntil: number | null;
  readonly yethState: StoredYethState | null;
  readonly yethMetrics: StoredYethRepaymentMetrics | null;
  /** Absent on legacy state. Null means the next checkpoint establishes a baseline. */
  readonly yethCheckpointMetrics?: StoredYethRepaymentMetrics | null;
  readonly yethDailyFlow: {
    readonly recoveryNetFlowEth: string;
    readonly yieldNetFlowEth: string;
  } | null;
  readonly teamsState: StoredTeamsState | null;
  readonly ybcState: StoredYbcState | null;
  readonly daoState?: DaoAlertState | null;
  readonly yethMessaging?: YethMessagingState;
  readonly yethPendingBlock?: number;
  readonly yethPendingHash?: string;
}

interface ScanOutcome {
  readonly terminalBlock: number;
  readonly actions: readonly AlertAction[];
  readonly yethState: YethState | null;
  readonly yethMetrics: YethRepaymentMetrics | null;
  readonly yethCheckpointMetrics?: YethRepaymentMetrics | null;
  readonly yethDailyFlow: YethFlowSummary;
  readonly teamsState: TeamsState | null;
  readonly ybcState: YbcState | null;
  readonly daoState?: DaoAlertState;
  readonly terminalHash?: string;
  readonly yethMessaging?: YethMessagingState;
  readonly messages?: readonly RenderedAlertMessage[];
}

class AlertRunError extends Error {
  constructor(
    readonly code: string,
    readonly diagnostic: {
      readonly reason: string;
      readonly contract: string | null;
      readonly blockNumber: number | null;
      readonly transactionHash: string | null;
      readonly eventName: string | null;
    } | null = null,
  ) {
    super(code);
    this.name = "AlertRunError";
  }
}

type AlertRunStage =
  | "configuration"
  | "head"
  | "cursor_validation"
  | "scan"
  | "terminal"
  | "render"
  | "receipt_read"
  | "telegram_send"
  | "receipt_write"
  | "state_commit";

function safeExceptionName(error: unknown): string {
  if (!(error instanceof Error)) return "NonError";
  switch (error.name) {
    case "Error":
    case "TypeError":
    case "RangeError":
    case "SyntaxError":
    case "AbortError":
      return error.name;
    default:
      return "Error";
  }
}

function safeFailureDiagnostic(error: unknown) {
  if (error instanceof AlertRunError) {
    const diagnostic = error.diagnostic;
    return {
      failureKind: "controlled",
      failureReason:
        diagnostic !== null && STATUS_CODE_PATTERN.test(diagnostic.reason)
          ? diagnostic.reason
          : null,
      contract:
        diagnostic?.contract !== null &&
        diagnostic?.contract !== undefined &&
        ADDRESS_HEX_PATTERN.test(diagnostic.contract)
          ? diagnostic.contract.toLowerCase()
          : null,
      blockNumber:
        diagnostic?.blockNumber !== null &&
        diagnostic?.blockNumber !== undefined &&
        Number.isSafeInteger(diagnostic.blockNumber) &&
        diagnostic.blockNumber >= 0
          ? diagnostic.blockNumber
          : null,
      transactionHash:
        diagnostic?.transactionHash !== null &&
        diagnostic?.transactionHash !== undefined &&
        HASH_32_PATTERN.test(diagnostic.transactionHash)
          ? diagnostic.transactionHash.toLowerCase()
          : null,
      eventName:
        diagnostic?.eventName !== null &&
        diagnostic?.eventName !== undefined &&
        IDENTIFIER_PATTERN.test(diagnostic.eventName)
          ? diagnostic.eventName
          : null,
    };
  }
  if (error instanceof RpcRequestError) {
    return {
      failureKind: "rpc",
      rpcMethod: error.method,
      rpcKind: error.kind,
      rpcCode: error.rpcCode ?? null,
      httpStatus: error.httpStatus ?? null,
      rangeLimit: error.rangeLimit,
      batchLimit: error.batchLimit,
    };
  }
  if (error instanceof TelegramSendError) {
    return {
      failureKind: "telegram",
      telegramKind: error.kind,
      httpStatus: error.httpStatus,
      telegramErrorCode: error.telegramErrorCode,
    };
  }
  return {
    failureKind: "unexpected",
    exceptionName: safeExceptionName(error),
  };
}

// Store only the operational fields needed to distinguish a broken schedule,
// provider outage and rejected send. Keep scanner evidence in the logs.
function failureStatus(stage: AlertRunStage, error: unknown) {
  if (error instanceof RpcRequestError || error instanceof TelegramSendError) {
    return { stage, ...safeFailureDiagnostic(error) };
  }
  return { stage, failureKind: safeFailureDiagnostic(error).failureKind };
}

function fallbackEndpoint(env: AlertsEnv): string | null {
  const value = env.RPC_FALLBACK_URL?.trim();
  if (!value || value === env.RPC_URL?.trim()) return null;
  const url = URL.parse(value);
  return url?.protocol === "https:" && !url.username && !url.password && !url.hash ? value : null;
}

function nowSeconds(): number {
  return Math.floor(Date.now() / 1_000);
}

function activeDomain(value: string | null): ActiveAlertDomainId | null {
  if (!isAlertDomainId(value)) return null;
  const registration = getAlertDomainRegistration(value);
  return isActiveAlertDomainRegistration(registration) ? registration.id : null;
}

function initialState(domainId: ActiveAlertDomainId): StoredDomainState {
  return Object.freeze({
    version: 1,
    domainId,
    cursorBlock: ALERT_DOMAIN_GENESIS_BLOCKS[domainId] - 1,
    cursorHash: null,
    lastObservedHead: null,
    lastRunAt: null,
    lastSuccessAt: null,
    lastErrorCode: null,
    telegramRetryAfterUntil: null,
    yethState: domainId === "yeth" ? serializeYethState(createEmptyYethState()) : null,
    yethMetrics: null,
    yethCheckpointMetrics: null,
    yethDailyFlow:
      domainId === "yeth"
        ? { recoveryNetFlowEth: "0", yieldNetFlowEth: "0" }
        : null,
    teamsState:
      domainId === "teams" ? serializeTeamsState(createEmptyTeamsState()) : null,
    ybcState:
      domainId === "ybc" ? serializeYbcState(createEmptyYbcState()) : null,
    daoState: domainId === "dao" ? createEmptyDaoState() : null,
  });
}

function validateStoredState(
  value: StoredDomainState,
  domainId: ActiveAlertDomainId,
): StoredDomainState {
  if (
    value === null ||
    typeof value !== "object" ||
    value.version !== 1 ||
    value.domainId !== domainId ||
    !Number.isSafeInteger(value.cursorBlock) ||
    value.cursorBlock < ALERT_DOMAIN_GENESIS_BLOCKS[domainId] - 1 ||
    (value.cursorHash !== null && !LOWERCASE_HASH_PATTERN.test(value.cursorHash))
  ) {
    throw new AlertRunError("stored_state_invalid");
  }
  if (value.yethMessaging) {
    const messaging = messagingStateSchema.parse(value.yethMessaging);
    if (domainId !== "yeth" ||
        messaging.snapshot.block !== Math.max(value.cursorBlock, messaging.cutoverBlock)) {
      throw new AlertRunError("stored_state_invalid");
    }
  }
  if (value.yethPendingBlock !== undefined && (
    !value.yethMessaging || !Number.isSafeInteger(value.yethPendingBlock) ||
    value.yethPendingBlock <= value.cursorBlock ||
    !LOWERCASE_HASH_PATTERN.test(value.yethPendingHash ?? "")
  )) {
    throw new AlertRunError("stored_state_invalid");
  }
  return value;
}

function loadFlow(value: StoredDomainState["yethDailyFlow"]): YethFlowSummary {
  if (
    value === null ||
    !SIGNED_INTEGER_PATTERN.test(value.recoveryNetFlowEth) ||
    !SIGNED_INTEGER_PATTERN.test(value.yieldNetFlowEth)
  ) {
    return { ...ZERO_FLOW };
  }
  return {
    recoveryNetFlowEth: BigInt(value.recoveryNetFlowEth),
    yieldNetFlowEth: BigInt(value.yieldNetFlowEth),
  };
}

function addFlow(left: YethFlowSummary, right: YethFlowSummary): YethFlowSummary {
  return {
    recoveryNetFlowEth: left.recoveryNetFlowEth + right.recoveryNetFlowEth,
    yieldNetFlowEth: left.yieldNetFlowEth + right.yieldNetFlowEth,
  };
}

function storeFlow(flow: YethFlowSummary): StoredDomainState["yethDailyFlow"] {
  return {
    recoveryNetFlowEth: flow.recoveryNetFlowEth.toString(),
    yieldNetFlowEth: flow.yieldNetFlowEth.toString(),
  };
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function nextYethCheckpoint(
  cursorBlock: number,
  interval: number,
): number {
  const base = ALERT_DOMAIN_GENESIS_BLOCKS.yeth - 1;
  const completed = Math.floor(Math.max(0, cursorBlock - base) / interval);
  return base + (completed + 1) * interval;
}

function abs(value: bigint): bigint {
  return value < 0n ? -value : value;
}

function dailyActionDelta(action: NormalizedAction): bigint {
  switch (action.kind) {
    case "yeth_recovery_progress":
    case "yeth_recovery_setback":
      return abs(
        action.amounts.yethCurrentRecoveryShortfallEth! -
          action.amounts.yethPreviousRecoveryShortfallEth!,
      );
    case "yeth_yield_capacity_up":
    case "yeth_yield_capacity_down":
      return abs(
        action.amounts.yethCurrentYieldVaultAssetsEth! -
          action.amounts.yethPreviousYieldVaultAssetsEth!,
      );
    default:
      return 0n;
  }
}

function recoveryShortfall(metrics: YethRepaymentMetrics): bigint | null {
  if (metrics.recoveryVaultAssetsEth === null) return null;
  return metrics.snapshotStayedEth > metrics.recoveryVaultAssetsEth
    ? metrics.snapshotStayedEth - metrics.recoveryVaultAssetsEth
    : 0n;
}

function decodeWord(value: string): bigint {
  if (!HASH_32_PATTERN.test(value)) {
    throw new AlertRunError("vault_assets_invalid");
  }
  return BigInt(value);
}

async function readYethVaultAssets(
  rpc: RpcClient,
  block: RpcBlock,
): Promise<readonly [bigint, bigint]> {
  const data = encodeFunctionData({
    abi: ERC4626_TOTAL_ASSETS_ABI,
    functionName: "totalAssets",
  });
  const values = await rpc.call(
    [
      { to: YETH_RECOVERY_VAULT.toLowerCase(), data },
      { to: YETH_YIELD_VAULT.toLowerCase(), data },
    ],
    { blockHash: block.hash, requireCanonical: true },
  );
  if (values.length !== 2) throw new AlertRunError("vault_assets_invalid");
  return [decodeWord(values[0]!), decodeWord(values[1]!)];
}

async function scanYfiRange(params: {
  readonly domainId: "styfi" | "veyfi";
  readonly rpc: RpcClient;
  readonly fromBlock: number;
  readonly requestedToBlock: number;
}): Promise<{ readonly terminalBlock: number; readonly actions: readonly NormalizedAction[] }> {
  let toBlock = params.requestedToBlock;
  while (true) {
    const result = await scanChunkForActionsWithProgress(
      params.rpc,
      params.fromBlock,
      toBlock,
      { domainId: params.domainId },
    );
    if (result.failure?.code === "range_too_large" && toBlock > params.fromBlock) {
      toBlock = params.fromBlock + Math.floor((toBlock - params.fromBlock) / 2);
      continue;
    }
    if (result.failure !== null || !result.chunkComplete) {
      throw new AlertRunError(`scan_${result.failure?.code ?? "incomplete"}`);
    }
    return { terminalBlock: toBlock, actions: result.actions };
  }
}

async function scanYethRange(params: {
  readonly rpc: RpcClient;
  readonly fromBlock: number;
  readonly requestedToBlock: number;
  readonly state: YethState;
}): Promise<{
  readonly terminalBlock: number;
  readonly state: YethState;
  readonly actions: readonly NormalizedAction[];
  readonly flow: YethFlowSummary;
}> {
  let toBlock = params.requestedToBlock;
  while (true) {
    let result = await scanYethBlocks({
      rpc: params.rpc,
      fromBlock: params.fromBlock,
      toBlock,
      state: params.state,
    });
    if (result.failure?.code === "range_too_large" && toBlock > params.fromBlock) {
      toBlock = params.fromBlock + Math.floor((toBlock - params.fromBlock) / 2);
      continue;
    }
    if (result.failure !== null) {
      throw new AlertRunError(`scan_${result.failure.code}`);
    }
    const eventBlocks = [...new Set(result.actions.map((action) => action.blockNumber))];
    if (eventBlocks.length > 1) {
      toBlock = eventBlocks[0]!;
      result = await scanYethBlocks({
        rpc: params.rpc,
        fromBlock: params.fromBlock,
        toBlock,
        state: params.state,
      });
      if (result.failure !== null) {
        throw new AlertRunError(`scan_${result.failure.code}`);
      }
    }
    return {
      terminalBlock: toBlock,
      state: result.state,
      actions: result.actions,
      flow: result.flow,
    };
  }
}

async function scanTeamsRange(params: {
  readonly rpc: RpcClient;
  readonly fromBlock: number;
  readonly requestedToBlock: number;
  readonly state: TeamsState;
}): Promise<{ readonly terminalBlock: number; readonly state: TeamsState; readonly actions: readonly AlertAction[] }> {
  let toBlock = params.requestedToBlock;
  while (true) {
    const result = await scanTeamsBlocks({
      rpc: params.rpc,
      fromBlock: params.fromBlock,
      toBlock,
      state: params.state,
    });
    if (result.failure?.code === "range_too_large" && toBlock > params.fromBlock) {
      toBlock = params.fromBlock + Math.floor((toBlock - params.fromBlock) / 2);
      continue;
    }
    if (result.failure !== null) {
      throw new AlertRunError(`scan_teams_${result.failure.code}`, result.failure);
    }
    return { terminalBlock: toBlock, state: result.state, actions: result.actions };
  }
}

async function scanYbcRange(params: {
  readonly rpc: RpcClient;
  readonly fromBlock: number;
  readonly requestedToBlock: number;
  readonly state: YbcState;
}): Promise<{ readonly terminalBlock: number; readonly state: YbcState; readonly actions: readonly AlertAction[] }> {
  let toBlock = params.requestedToBlock;
  while (true) {
    const result = await scanYbcBlocks({
      rpc: params.rpc,
      fromBlock: params.fromBlock,
      toBlock,
      state: params.state,
    });
    if (result.failure?.code === "range_too_large" && toBlock > params.fromBlock) {
      toBlock = params.fromBlock + Math.floor((toBlock - params.fromBlock) / 2);
      continue;
    }
    if (result.failure !== null) {
      throw new AlertRunError(`scan_ybc_${result.failure.code}`, result.failure);
    }
    return { terminalBlock: toBlock, state: result.state, actions: result.actions };
  }
}

async function scanRange(params: {
  readonly domainId: ActiveAlertDomainId;
  readonly rpc: RpcClient;
  readonly config: RuntimeConfig;
  readonly state: StoredDomainState;
  readonly requestedToBlock: number;
  readonly app?: Pick<Fetcher, "fetch">;
}): Promise<ScanOutcome> {
  const fromBlock = params.state.cursorBlock + 1;
  if (params.domainId === "yeth" && params.state.yethMessaging &&
      fromBlock > params.state.yethMessaging.cutoverBlock) {
    const result = await scanMessagingRange({
      rpc: params.rpc, fromBlock, toBlock: params.requestedToBlock,
      ledger: params.state.yethState ? loadYethState(params.state.yethState) : createEmptyYethState(),
      messaging: messagingStateSchema.parse(params.state.yethMessaging),
      now: nowSeconds(), app: params.app,
    });
    return {
      terminalBlock: result.terminalBlock, terminalHash: result.terminalHash,
      actions: [], messages: result.messages, yethMessaging: result.state,
      yethState: result.ledger, yethMetrics: result.metrics, yethCheckpointMetrics: result.metrics,
      yethDailyFlow: { ...ZERO_FLOW }, teamsState: null, ybcState: null,
    };
  }
  if (params.domainId === "dao") {
    const scan = await scanDaoBlocks({
      rpc: params.rpc, fromBlock, toBlock: params.requestedToBlock,
      state: loadDaoState(params.state.daoState), includeVotes: params.config.daoIncludeVotes,
    });
    return {
      terminalBlock: scan.terminalBlock, terminalHash: scan.terminalHash, actions: scan.actions,
      daoState: scan.state, teamsState: null, ybcState: null, yethState: null,
      yethMetrics: null, yethDailyFlow: { ...ZERO_FLOW },
    };
  }
  if (params.domainId === "styfi" || params.domainId === "veyfi") {
    const scan = await scanYfiRange({
      domainId: params.domainId,
      rpc: params.rpc,
      fromBlock,
      requestedToBlock: params.requestedToBlock,
    });
    return {
      terminalBlock: scan.terminalBlock,
      actions: scan.actions,
      yethState: null,
      yethMetrics: null,
      yethDailyFlow: { ...ZERO_FLOW },
      teamsState: null,
      ybcState: null,
    };
  }

  if (params.domainId === "teams") {
    const scan = await scanTeamsRange({
      rpc: params.rpc,
      fromBlock,
      requestedToBlock: params.requestedToBlock,
      state: params.state.teamsState === null || params.state.teamsState === undefined
        ? createEmptyTeamsState()
        : loadTeamsState(params.state.teamsState),
    });
    return {
      terminalBlock: scan.terminalBlock,
      actions: scan.actions,
      yethState: null,
      yethMetrics: null,
      yethDailyFlow: { ...ZERO_FLOW },
      teamsState: scan.state,
      ybcState: null,
    };
  }

  if (params.domainId === "ybc") {
    const scan = await scanYbcRange({
      rpc: params.rpc,
      fromBlock,
      requestedToBlock: params.requestedToBlock,
      state: params.state.ybcState === null || params.state.ybcState === undefined
        ? createEmptyYbcState()
        : loadYbcState(params.state.ybcState),
    });
    return {
      terminalBlock: scan.terminalBlock,
      actions: scan.actions,
      yethState: null,
      yethMetrics: null,
      yethDailyFlow: { ...ZERO_FLOW },
      teamsState: null,
      ybcState: scan.state,
    };
  }

  const startingYeth =
    params.state.yethState === null
      ? createEmptyYethState()
      : loadYethState(params.state.yethState);
  const previousMetrics = loadYethRepaymentMetrics(params.state.yethMetrics);
  // Legacy metrics are consistent only when the saved cursor is a checkpoint.
  // A mid-interval upgrade must establish a fresh baseline, including fresh flows.
  const previousCheckpointMetrics = params.state.yethCheckpointMetrics === undefined
    ? (params.state.cursorBlock > ALERT_DOMAIN_GENESIS_BLOCKS.yeth - 1 &&
        nextYethCheckpoint(params.state.cursorBlock, params.config.yethDailyCheckpointBlocks) -
          params.config.yethDailyCheckpointBlocks === params.state.cursorBlock
        ? previousMetrics
        : null)
    : loadYethRepaymentMetrics(params.state.yethCheckpointMetrics);
  const scan = await scanYethRange({
    rpc: params.rpc,
    fromBlock,
    requestedToBlock: params.requestedToBlock,
    state: startingYeth,
  });
  const accumulatedFlow = addFlow(loadFlow(params.state.yethDailyFlow), scan.flow);
  const stateMetrics = buildYethRepaymentMetrics(
    scan.state,
    previousMetrics?.recoveryVaultAssetsEth ?? null,
    previousMetrics?.yieldVaultAssetsEth ?? null,
  );
  const actions = [...scan.actions];
  const lastEvent = scan.actions.at(-1);
  if (lastEvent !== undefined) {
    const eventBlock = await params.rpc.getBlockByNumber(lastEvent.blockNumber);
    actions.push(
      ...buildYethRepaymentAlertActions({
        previous: previousMetrics,
        current: stateMetrics,
        flow: scan.flow,
        blockNumber: eventBlock.number,
        blockHash: eventBlock.hash,
      }).filter((action) => action.kind === "yeth_debt_paid_down"),
    );
  }

  const checkpoint = nextYethCheckpoint(
    params.state.cursorBlock,
    params.config.yethDailyCheckpointBlocks,
  );
  if (scan.terminalBlock !== checkpoint) {
    return {
      terminalBlock: scan.terminalBlock,
      actions: actions.sort((left, right) =>
        left.blockNumber - right.blockNumber || left.logIndex - right.logIndex),
      yethState: scan.state,
      yethMetrics: stateMetrics,
      yethCheckpointMetrics: previousCheckpointMetrics,
      yethDailyFlow: accumulatedFlow,
      teamsState: null,
      ybcState: null,
    };
  }

  const checkpointBlock = await params.rpc.getBlockByNumber(checkpoint);
  const [recoveryAssets, yieldAssets] = await readYethVaultAssets(
    params.rpc,
    checkpointBlock,
  );
  const dailyMetrics = buildYethRepaymentMetrics(
    scan.state,
    recoveryAssets,
    yieldAssets,
  );
  const dailyCandidates = buildYethRepaymentAlertActions({
    previous: previousCheckpointMetrics,
    current: dailyMetrics,
    flow: accumulatedFlow,
    blockNumber: checkpoint,
    blockHash: checkpointBlock.hash,
  }).filter((action) => action.kind !== "yeth_debt_paid_down");
  const previousShortfall = previousCheckpointMetrics === null
    ? null
    : recoveryShortfall(previousCheckpointMetrics);
  const currentShortfall = recoveryShortfall(dailyMetrics);
  const rawRecoveryDelta =
    previousShortfall === null || currentShortfall === null
      ? null
      : abs(currentShortfall - previousShortfall);
  const rawYieldDelta =
    previousCheckpointMetrics?.yieldVaultAssetsEth == null ||
    dailyMetrics.yieldVaultAssetsEth === null
      ? null
      : abs(dailyMetrics.yieldVaultAssetsEth - previousCheckpointMetrics.yieldVaultAssetsEth);
  console.log(JSON.stringify({
    event: "alert_yeth_daily_checkpoint",
    block: checkpoint,
    thresholdWei: params.config.yethDailyMinDeltaWei.toString(),
    recoveryDeltaWei: rawRecoveryDelta?.toString() ?? null,
    yieldDeltaWei: rawYieldDelta?.toString() ?? null,
    candidates: dailyCandidates.map((action) => ({
      kind: action.kind,
      deltaWei: dailyActionDelta(action).toString(),
      emitted: dailyActionDelta(action) >= params.config.yethDailyMinDeltaWei,
    })),
  }));
  actions.push(
    ...dailyCandidates.filter(
      (action) => dailyActionDelta(action) >= params.config.yethDailyMinDeltaWei,
    ),
  );
  return {
    terminalBlock: scan.terminalBlock,
    actions: actions.sort((left, right) =>
      left.blockNumber - right.blockNumber || left.logIndex - right.logIndex),
    yethState: scan.state,
    yethMetrics: dailyMetrics,
    yethCheckpointMetrics: dailyMetrics,
    yethDailyFlow: { ...ZERO_FLOW },
    teamsState: null,
    ybcState: null,
  };
}

function withRunMetadata(
  state: StoredDomainState,
  fields: Partial<StoredDomainState>,
): StoredDomainState {
  return { ...state, ...fields };
}

async function waitForTelegram(lastSendAt: number): Promise<void> {
  const wait = TELEGRAM_SPACING_MS - (Date.now() - lastSendAt);
  if (lastSendAt > 0 && wait > 0) await sleep(wait);
}

export class AlertState implements DurableObject {
  private running: Promise<Response> | null = null;

  constructor(
    private readonly state: DurableObjectState,
    private readonly env: AlertsEnv,
  ) {}

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    const domainId = activeDomain(url.searchParams.get("domain"));
    if (domainId === null) return Response.json({ error: "invalid_domain" }, { status: 400 });
    if (url.pathname === "/status" && request.method === "GET") {
      return this.status(domainId);
    }
    if (url.pathname !== "/run" || request.method !== "POST") {
      return Response.json({ error: "not_found" }, { status: 404 });
    }
    if (this.running !== null) {
      return Response.json({ domain: domainId, outcome: "busy" }, { status: 202 });
    }
    this.running = this.run(domainId).finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async load(domainId: ActiveAlertDomainId): Promise<StoredDomainState> {
    const stored = await this.state.storage.get<StoredDomainState>(STATE_KEY);
    return stored === undefined ? initialState(domainId) : validateStoredState(stored, domainId);
  }

  private async status(domainId: ActiveAlertDomainId): Promise<Response> {
    let stored: StoredDomainState;
    try {
      stored = await this.load(domainId);
    } catch {
      return Response.json(
        { domain: domainId, status: "invalid_state" },
        { status: 500 },
      );
    }
    const age = nowSeconds() - (stored.lastRunAt ?? 0);
    const stale = !stored.lastRunAt || age < 0 || age > STALE_RUN_SECONDS;
    return Response.json({
      domain: domainId,
      stale,
      rpcSource: stored.rpcSource ?? null,
      rpcFallbackUntil: stored.rpcFallbackUntil ?? null,
      lastFailure: stored.lastFailure ?? null,
      rpcNotice: stored.rpcNotice ?? null,
      cursorBlock: stored.cursorBlock,
      cursorHash: stored.cursorHash,
      lastObservedHead: stored.lastObservedHead,
      headChangedAt: stored.headChangedAt ?? null,
      caughtUp:
        !stale && stored.lastErrorCode === null &&
        stored.cursorBlock === stored.lastObservedHead,
      lastRunAt: stored.lastRunAt,
      lastSuccessAt: stored.lastSuccessAt,
      lastErrorCode: stored.lastErrorCode,
      telegramRetryAfterUntil: stored.telegramRetryAfterUntil,
      ...(domainId === "yeth" ? {
        messagingVersion: stored.yethMessaging ? 2 : 1,
        messagingCutoverBlock: stored.yethMessaging?.cutoverBlock ?? null,
        messagingPendingBlock: stored.yethPendingBlock ?? null,
      } : {}),
    });
  }

  // Run only after committing the original outcome. A failed notice must never
  // overwrite the scan error, undo a checkpoint or create an event receipt.
  private async updateRpcNotice(
    stored: StoredDomainState,
    outage: boolean,
    lastTelegramSendAt: number,
  ): Promise<void> {
    const { domainId, rpcNotice } = stored;
    if (outage && rpcNotice?.announced) return;
    if (!outage && (!rpcNotice || stored.rpcSource !== "primary" ||
        stored.cursorBlock !== stored.lastObservedHead)) return;
    try {
      if (!outage && !rpcNotice?.announced) {
        // The warning never reached Telegram. Do not send an orphan recovery.
        await this.state.storage.put(STATE_KEY, { ...stored, rpcNotice: null });
        return;
      }
      const now = nowSeconds();
      if ((stored.telegramRetryAfterUntil ?? 0) > now || (rpcNotice?.retryAt ?? 0) > now) return;
      const chatId = domainConfigs(this.env).find(d => d.domainId === domainId && d.enabled)?.chatId;
      const token = this.env.TELEGRAM_BOT_TOKEN?.trim();
      if (!chatId || !token) return;

      // Persist a cooldown before sending in case delivery is ambiguous.
      const pending: RpcNotice = {
        since: rpcNotice?.since ?? now,
        announced: rpcNotice?.announced ?? false,
        retryAt: now + RPC_NOTICE_RETRY_SECONDS,
      };
      await this.state.storage.put(STATE_KEY, { ...stored, rpcNotice: pending });
      await waitForTelegram(lastTelegramSendAt);
      try {
        await sendMessage(chatId, rpcNoticeHtml(domainId, outage), token);
      } catch (error) {
        if (error instanceof TelegramRateLimitError) {
          await this.state.storage.put(STATE_KEY, {
            ...stored, rpcNotice: pending,
            telegramRetryAfterUntil: nowSeconds() + error.retryAfterSeconds,
          });
        }
        throw error;
      }
      await this.state.storage.put(STATE_KEY, {
        ...stored, rpcNotice: outage ? { ...pending, announced: true, retryAt: null } : null,
      });
    } catch (error) {
      console.error(JSON.stringify({
        event: "alert_rpc_notice_failed", domain: domainId, outage,
        ...(error instanceof TelegramRateLimitError
          ? { failureKind: "telegram", telegramKind: "rate_limited" }
          : safeFailureDiagnostic(error)),
      }));
    }
  }

  private async recordError(
    stored: StoredDomainState,
    code: string,
    observedHead: number | null = stored.lastObservedHead,
    lastFailure: StoredDomainState["lastFailure"] = null,
  ): Promise<StoredDomainState> {
    const failed = withRunMetadata(stored, {
      lastObservedHead: observedHead,
      lastRunAt: nowSeconds(),
      lastErrorCode: code,
      lastFailure,
    });
    await this.state.storage.put(STATE_KEY, failed);
    return failed;
  }

  private async run(domainId: ActiveAlertDomainId): Promise<Response> {
    let stored: StoredDomainState;
    try {
      stored = await this.load(domainId);
    } catch {
      console.error(JSON.stringify({ event: "alert_run_failed", domain: domainId, code: "stored_state_invalid" }));
      return Response.json({ domain: domainId, outcome: "failed", code: "stored_state_invalid" }, { status: 500 });
    }
    let stage: AlertRunStage = "configuration";
    let lastTelegramSendAt = 0;
    try {
      const domain = domainConfigs(this.env).find((entry) => entry.domainId === domainId);
      if (domain === undefined || !domain.enabled) {
        return Response.json({ domain: domainId, outcome: "disabled" });
      }
      if (domain.chatId === null) {
        throw new AlertRunError(`config_${domainId}_chat_missing`);
      }
      let config: RuntimeConfig;
      try {
        config = runtimeConfig(this.env);
      } catch (error) {
        const safeCode =
          error instanceof Error && CONFIG_ERROR_PATTERN.test(error.message)
            ? error.message.replace(ALERT_PREFIX_PATTERN, "")
            : "config_invalid";
        throw new AlertRunError(safeCode);
      }
      const currentTime = nowSeconds();
      if (
        stored.telegramRetryAfterUntil !== null &&
        stored.telegramRetryAfterUntil > currentTime
      ) {
        return Response.json({ domain: domainId, outcome: "telegram_backoff" }, { status: 202 });
      }
      // Pin the entire run to one provider. Only an existing canonical cursor
      // can anchor a change of provider. No retry inside a delivery attempt.
      const fallback = fallbackEndpoint(this.env);
      const useFallback = fallback !== null && stored.cursorHash !== null &&
        (stored.rpcFallbackUntil ?? 0) > currentTime;
      stored = {
        ...stored,
        rpcSource: useFallback ? "fallback" : "primary",
        rpcFallbackUntil: useFallback ? stored.rpcFallbackUntil : null,
      };
      const rpc = createRpcClient(useFallback ? fallback : config.rpcUrl);
      stage = "head";
      const latest = await rpc.getBlockNumber();
      const confirmedHead = Math.max(0, latest - config.confirmations);
      const headChangedAt = stored.lastObservedHead === confirmedHead
        ? stored.headChangedAt ?? currentTime : currentTime;
      stored = withRunMetadata(stored, { lastObservedHead: confirmedHead, headChangedAt });
      if (stored.cursorHash !== null) {
        // A lagging provider may not even have the saved block yet.
        if (confirmedHead < stored.cursorBlock) throw new AlertRunError("rpc_head_behind_cursor");
        stage = "cursor_validation";
        const cursor = await rpc.getBlockByNumber(stored.cursorBlock);
        if (cursor.number !== stored.cursorBlock || cursor.hash !== stored.cursorHash) {
          throw new AlertRunError("cursor_reorg_detected");
        }
      }
      if (confirmedHead === stored.cursorBlock && currentTime - headChangedAt > STALE_RUN_SECONDS) {
        stage = "head";
        throw new AlertRunError("rpc_head_stalled");
      }
      if (domainId === "yeth") {
        if (stored.yethMessaging && !config.yethUpgradedMessages) {
          // Once activated, disabling the upgrade pauses this stream instead of
          // advancing its cursor with the legacy scanner and losing auction events.
          await this.recordError(stored, "messaging_paused", confirmedHead);
          return Response.json({ domain: domainId, outcome: "messaging_paused", cursorBlock: stored.cursorBlock });
        }
        if (config.yethUpgradedMessages && !stored.yethMessaging) {
          const activationBlock = await rpc.getBlockByNumber(confirmedHead);
          if (activationBlock.number !== confirmedHead) throw new AlertRunError("yeth_cutover_block_invalid");
          const snapshot = await readAuctionSnapshot(rpc, activationBlock);
          stored = { ...stored, yethMessaging: initializeMessaging(snapshot) };
          // Persist once before any send. Never reset the existing cursor or sent receipts.
          await this.state.storage.put(STATE_KEY, stored);
        }
        if (stored.yethMessaging && stored.cursorBlock < stored.yethMessaging.cutoverBlock) {
          const cutover = await rpc.getBlockByNumber(stored.yethMessaging.cutoverBlock);
          if (cutover.hash !== stored.yethMessaging.snapshot.hash) throw new AlertRunError("yeth_cutover_reorg_detected");
        }
      }
      if (stored.cursorBlock >= confirmedHead) {
        stored = withRunMetadata(stored, {
          lastObservedHead: confirmedHead,
          lastRunAt: currentTime,
          lastSuccessAt: currentTime,
          lastFailure: null,
          lastErrorCode: null,
          telegramRetryAfterUntil: null,
        });
        stage = "state_commit";
        await this.state.storage.put(STATE_KEY, stored);
        await this.updateRpcNotice(stored, false, lastTelegramSendAt);
        return Response.json({ domain: domainId, outcome: "caught_up", cursorBlock: stored.cursorBlock });
      }

      let messagesSent = 0;
      const daoContent = domainId === "dao" ? new DaoAlertContentReader(this.env.DAO_APP, this.state.storage) : undefined;
      let ranges = 0;
      while (
        stored.cursorBlock < confirmedHead &&
        ranges < config.maxRangesPerRun &&
        messagesSent < config.maxMessagesPerRun
      ) {
        const fromBlock = stored.cursorBlock + 1;
        let requestedToBlock = Math.min(
          confirmedHead,
          fromBlock + config.logRangeSize - 1,
        );
        if (domainId === "yeth") {
          // Legacy backlog still uses its original checkpoint boundaries.
          if (!stored.yethMessaging || fromBlock <= stored.yethMessaging.cutoverBlock) {
            requestedToBlock = Math.min(requestedToBlock,
              nextYethCheckpoint(stored.cursorBlock, config.yethDailyCheckpointBlocks));
          }
          if (stored.yethMessaging && fromBlock <= stored.yethMessaging.cutoverBlock) {
            requestedToBlock = Math.min(requestedToBlock, stored.yethMessaging.cutoverBlock);
          }
          if (stored.yethPendingBlock !== undefined) {
            if (stored.yethPendingBlock > confirmedHead) throw new AlertRunError("yeth_pending_block_unconfirmed");
            requestedToBlock = stored.yethPendingBlock;
          }
        }
        stage = "scan";
        const scan = await scanRange({
          domainId,
          rpc,
          config,
          state: stored,
          requestedToBlock,
          app: this.env.DAO_APP,
        });
        stage = "terminal";
        const terminal = await rpc.getBlockByNumber(scan.terminalBlock);
        if (terminal.number !== scan.terminalBlock ||
            (scan.terminalHash !== undefined && terminal.hash !== scan.terminalHash)) {
          throw new AlertRunError("terminal_block_invalid");
        }
        if (stored.yethPendingBlock !== undefined && (
          terminal.number !== stored.yethPendingBlock || terminal.hash !== stored.yethPendingHash
        )) {
          throw new AlertRunError("yeth_pending_block_changed");
        }
        if (scan.yethMessaging && scan.messages?.length && stored.yethPendingBlock === undefined) {
          // Freeze the range before sending. A retry must not create different
          // block-based IDs merely because the confirmed head advanced.
          stored = { ...stored, yethPendingBlock: scan.terminalBlock, yethPendingHash: terminal.hash };
          stage = "state_commit";
          await this.state.storage.put(STATE_KEY, stored);
        }
        stage = "render";
        const pendingActions: AlertAction[] = [];
        for (const action of scan.actions) {
          if (isDaoAlertAction(action) && action.kind === "dao_proposal" && action.event === "vote") {
            stage = "receipt_read";
            const pending = await pendingDaoVote(action, {
              read: async id => await this.state.storage.get<boolean>(`${RECEIPT_PREFIX}${id}`) === true,
              mark: async id => { await this.state.storage.put(`${RECEIPT_PREFIX}${id}`, true); },
            });
            if (pending) pendingActions.push(pending);
          } else pendingActions.push(action);
        }
        stage = "render";
        const rendered = scan.messages ?? await renderCatalogueMessages({ domainId, actions: pendingActions, rpc, daoContent });
        const unsent = [] as typeof rendered[number][];
        for (const message of rendered) {
          stage = "receipt_read";
          const sent = await this.state.storage.get<boolean>(`${RECEIPT_PREFIX}${message.eventId}`);
          if (sent !== true) unsent.push(message);
        }
        const remaining = config.maxMessagesPerRun - messagesSent;
        const selected = unsent.slice(0, remaining);
        for (const message of selected) {
          await waitForTelegram(lastTelegramSendAt);
          stage = "telegram_send";
          await sendMessage(domain.chatId, message.html, config.botToken);
          lastTelegramSendAt = Date.now();
          stage = "receipt_write";
          await this.state.storage.put(`${RECEIPT_PREFIX}${message.eventId}`, true);
          messagesSent += 1;
        }
        if (selected.length < unsent.length) {
          stage = "state_commit";
          await this.recordError(stored, "message_cap_reached", confirmedHead);
          return Response.json({
            domain: domainId,
            outcome: "message_cap",
            cursorBlock: stored.cursorBlock,
            messagesSent,
          }, { status: 202 });
        }

        const successTime = nowSeconds();
        stored = {
          ...stored,
          cursorBlock: scan.terminalBlock,
          cursorHash: terminal.hash,
          lastObservedHead: confirmedHead,
          lastRunAt: successTime,
          lastSuccessAt: successTime,
          lastFailure: null,
          lastErrorCode: null,
          telegramRetryAfterUntil: null,
          yethState:
            scan.yethState === null ? stored.yethState : serializeYethState(scan.yethState),
          yethMetrics:
            scan.yethMetrics === null
              ? stored.yethMetrics
              : serializeYethRepaymentMetrics(scan.yethMetrics),
          yethDailyFlow:
            domainId === "yeth" ? storeFlow(scan.yethDailyFlow) : stored.yethDailyFlow,
          yethCheckpointMetrics: scan.yethCheckpointMetrics === undefined
            ? stored.yethCheckpointMetrics
            : scan.yethCheckpointMetrics === null
              ? null
              : serializeYethRepaymentMetrics(scan.yethCheckpointMetrics),
          teamsState:
            scan.teamsState === null ? stored.teamsState : serializeTeamsState(scan.teamsState),
          ybcState:
            scan.ybcState === null ? stored.ybcState : serializeYbcState(scan.ybcState),
          daoState: scan.daoState ?? stored.daoState ?? null,
          yethMessaging: scan.yethMessaging ?? stored.yethMessaging,
          yethPendingBlock: undefined,
          yethPendingHash: undefined,
        };
        stage = "state_commit";
        await this.state.storage.put(STATE_KEY, stored);
        ranges += 1;
      }
      if (stored.cursorBlock === confirmedHead && messagesSent < config.maxMessagesPerRun) {
        await this.updateRpcNotice(stored, false, lastTelegramSendAt);
      }
      return Response.json({
        domain: domainId,
        outcome: stored.cursorBlock >= confirmedHead ? "caught_up" : "progress",
        cursorBlock: stored.cursorBlock,
        confirmedHead,
        ranges,
        messagesSent,
      });
    } catch (error) {
      if (error instanceof TelegramRateLimitError) {
        const retryAfterUntil = nowSeconds() + error.retryAfterSeconds;
        await this.state.storage.put(
          STATE_KEY,
          withRunMetadata(stored, {
            lastRunAt: nowSeconds(),
            lastErrorCode: "telegram_rate_limited",
            lastFailure: { stage, failureKind: "telegram" },
            telegramRetryAfterUntil: retryAfterUntil,
          }),
        );
        console.warn(JSON.stringify({ event: "alert_run_delayed", domain: domainId, code: "telegram_rate_limited", retryAfterUntil }));
        return Response.json({ domain: domainId, outcome: "telegram_backoff" }, { status: 202 });
      }
      const code = error instanceof AlertRunError || error instanceof DaoAlertContentError ? error.code
        : domainId === "yeth" && error instanceof Error && YETH_ERROR_PATTERN.test(error.message) ? error.message : "processing_failed";
      const diagnostic = safeFailureDiagnostic(error);
      let errorStateRecorded = true;
      try {
        if (stored.rpcSource === "primary" && stored.cursorHash !== null &&
            (isRpcUnavailable(error) || code === "rpc_head_stalled" || code === "rpc_head_behind_cursor") &&
            fallbackEndpoint(this.env)) {
          stored = { ...stored, rpcFallbackUntil: nowSeconds() + RPC_FALLBACK_SECONDS };
        } else if (stored.rpcSource === "fallback" && stage !== "telegram_send") {
          stored = { ...stored, rpcFallbackUntil: null };
        }
        stored = await this.recordError(stored, code, stored.lastObservedHead, failureStatus(stage, error));
        if (isBlockingRpcFailure(error, code)) {
          await this.updateRpcNotice(stored, true, lastTelegramSendAt);
        }
      } catch {
        errorStateRecorded = false;
      }
      console.error(JSON.stringify({
        event: "alert_run_failed",
        domain: domainId,
        code,
        stage,
        ...diagnostic,
        rpcSource: stored.rpcSource ?? null,
        rpcFallbackUntil: stored.rpcFallbackUntil ?? null,
        errorStateRecorded,
        cursorBlock: stored.cursorBlock,
        nextBlock: stored.cursorBlock + 1,
      }));
      return Response.json({ domain: domainId, outcome: "failed", code }, { status: 500 });
    }
  }
}

export function activeDomainConfigs(env: AlertsEnv): readonly DomainConfig[] {
  return domainConfigs(env).filter((domain) => domain.enabled);
}
