import type { TxState } from "@/lib/tx/types";
import { teamsCopy } from "../messages";

// The page owns one writer. While it is busy no form can start a second
// transaction. Later messages belong only to the form that submitted it.
export function isTeamsTxPending(state?: TxState) {
  return (
    state?.status === "simulating" ||
    state?.status === "signing" ||
    state?.status === "submitted" ||
    state?.status === "mining"
  );
}

export function TeamsTransactionFeedback({ state }: { state?: TxState }) {
  if (state?.status === "pending") {
    return <p role="status" className="text-sm text-text-secondary">{teamsCopy.page.pendingTransaction}</p>;
  }
  if (state?.status !== "error" || !state.errorMessage) return null;
  return (
    <p className="text-sm font-medium text-red-600 [overflow-wrap:anywhere]" role="alert">
      {state.errorMessage}
    </p>
  );
}
