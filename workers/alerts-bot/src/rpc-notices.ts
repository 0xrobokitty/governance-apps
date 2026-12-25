import type { ActiveAlertDomainId } from "./domain-registry";
import { RpcRequestError } from "./rpc";

export interface RpcNotice {
  readonly since: number;
  readonly announced: boolean;
  readonly retryAt: number | null;
}

const labels = {
  styfi: "stYFI", veyfi: "veYFI", yeth: "yETH", teams: "Teams", ybc: "YBC", dao: "DAO",
} satisfies Record<ActiveAlertDomainId, string>;

// These scanners return a controlled failure instead of throwing the RPC error.
// Only inspect terminal failures, after any successful range/batch reductions.
export function isBlockingRpcFailure(error: unknown, code: string): boolean {
  return error instanceof RpcRequestError ||
    code === "config_rpc_missing" ||
    code === "rpc_head_stalled" || code === "rpc_head_behind_cursor" ||
    code === "scan_lookup_failed" || code === "scan_range_too_large" ||
    code === "yeth_messaging_scan_lookup_failed" || code === "yeth_messaging_scan_range_too_large" ||
    code === "scan_teams_rpc_failed" || code === "scan_teams_range_too_large" ||
    code === "scan_ybc_rpc_failed" || code === "scan_ybc_range_too_large";
}

export function rpcNoticeHtml(domainId: ActiveAlertDomainId, outage: boolean): string {
  const name = labels[domainId];
  return outage
    ? `⚠️ <b>${name} alerts may be delayed</b>\n\nThe bot couldn’t read Ethereum data via RPC. It will retry automatically from its last checkpoint.`
    : `✅ <b>${name} alerts are back to normal</b>\n\nThe primary Ethereum RPC is working again and the bot has caught up.`;
}
