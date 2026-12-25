"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import type { TreasuryTab } from "@/lib/clients/treasury/types";
import { createTreasuryClient } from "@/lib/clients/treasury/client";
import { parseTreasuryMockScenario } from "@/lib/clients/treasury/mock";
import { isTreasuryMockRuntimeEnabled } from "@/lib/runtime/features";
import { useDocumentVisibility, useIsRouteActive } from "./usePollingGate";
import { useHostname } from "./useHostname";
import { resolveHostPrefix } from "@/lib/runtime/host-routing";

const tabChange = "treasury:tab-change";

type ViewKey = "address" | "team" | "withoutYfi" | "attribution" | "payment" | "expense";
type Changes = Partial<Record<ViewKey, string>>;

// Keep Back for tab changes. Within a tab, share exactly the selected report.
function updateView(changes: Changes) {
  const url = new URL(window.location.href);
  for (const [key, value] of Object.entries(changes)) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  if (url.href === window.location.href) return;
  window.history.replaceState(null, "", url);
  window.dispatchEvent(new Event(tabChange));
}

export function useTreasuryView() {
  const search = useSyncExternalStore(subscribeLocation, getSearch, getServerSearch);
  const params = new URLSearchParams(search);
  return { params, updateView };
}

function selectTab(next: TreasuryTab) {
  const url = new URL(window.location.href);
  if (next === "portfolio") url.searchParams.delete("tab");
  else url.searchParams.set("tab", next);
  if (url.href === window.location.href) return;
  window.history.pushState(null, "", url);
  // pushState does not fire popstate. Sync before the next keyboard event.
  window.dispatchEvent(new Event(tabChange));
}

function subscribeLocation(onChange: () => void) {
  window.addEventListener("popstate", onChange);
  window.addEventListener(tabChange, onChange);
  return () => {
    window.removeEventListener("popstate", onChange);
    window.removeEventListener(tabChange, onChange);
  };
}
const getSearch = () => window.location.search;
const getServerSearch = () => "";

export function useTreasury() {
  const { params } = useTreasuryView();
  const view = params.get("tab");
  const tab: TreasuryTab = view === "fund" || view === "allocations" ? view : "portfolio";
  const mocks = isTreasuryMockRuntimeEnabled();
  const scenario = mocks ? parseTreasuryMockScenario(params.get("scenario")) : "ready";
  const client = useMemo(() => createTreasuryClient(scenario), [scenario]);
  const visible = useDocumentVisibility();
  const pathActive = useIsRouteActive(["/treasury"]);
  const hostname = useHostname();
  const routeActive = pathActive || (hostname !== undefined && resolveHostPrefix(hostname) === "/treasury");
  const [now, setNow] = useState(0);
  useEffect(() => {
    const update = () => setNow(Math.floor(Date.now() / 1000));
    update();
    const timer = window.setInterval(update, 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const query = useQuery({
    queryKey: ["treasury", mocks ? "mock" : "live", scenario],
    queryFn: () => client.read(),
    enabled: routeActive && scenario !== "loading",
    staleTime: 60_000,
    refetchInterval: visible && routeActive ? 60_000 : false,
    retry: false,
  });
  return {
    ...query,
    navigation: { tab, selectTab },
    now: mocks && query.data ? query.data.generatedAt + (scenario === "stale" ? 3600 : 60) : now,
    loading: scenario === "loading" || (query.isPending && !query.data),
  };
}
