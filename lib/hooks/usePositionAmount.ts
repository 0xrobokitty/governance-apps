"use client";

import { useState } from "react";
import type { TxState } from "@/lib/tx/types";

export function isPositionPending(...transactions: TxState[]) {
  return transactions.some(({ status }) =>
    status === "simulating" || status === "signing" || status === "submitted" ||
    status === "mining" || status === "pending"
  );
}

// A resolved write can mean rejection or an unexecuted Safe proposal.
// Clear only a confirmed stake or cooldown. An approval keeps the amount.
export function usePositionAmount(transaction: TxState) {
  const [input, setInput] = useState("");
  const success = transaction.status === "success" ? transaction.hash ?? "success" : null;
  const [previous, setPrevious] = useState(success);
  if (previous !== success) {
    setPrevious(success);
    if (success) setInput("");
  }
  return [input, setInput] as const;
}
