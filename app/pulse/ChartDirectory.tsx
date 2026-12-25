"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { Period } from "@/lib/clients/pulse/types";
import { liveCopy as copy } from "./messages";

const sections = [
  ["tvl", copy.tvl],
  ["flows", copy.flows],
  ["accounts", copy.accounts],
  ["lockers", copy.ylockers],
  ["flex", copy.flexTitle],
  ["products", copy.movers],
  ["governance", copy.governance],
  ["treasury", copy.treasury],
  ["audience", copy.x],
  ["recovery", copy.recovery],
] as const;

export const chartAnchor = (title: string) => sections.find(([, label]) => label === title)?.[0];

const change = "pulse:range";
function subscribe(onChange: () => void) {
  window.addEventListener(change, onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    window.removeEventListener(change, onChange);
    window.removeEventListener("popstate", onChange);
  };
}

function getRange(): Period {
  const value = new URLSearchParams(window.location.search).get("days");
  return value === "7" ? 7 : value === "90" ? 90 : value === "365" ? 365 : 30;
}

function setRange(period: Period) {
  const url = new URL(window.location.href);
  if (period === 30) url.searchParams.delete("days");
  else url.searchParams.set("days", String(period));
  window.history.replaceState(null, "", url);
  window.dispatchEvent(new Event(change));
}

export function useChartRange() {
  const period = useSyncExternalStore<Period>(subscribe, getRange, () => 30);
  return [period, setRange] as const;
}

export function ChartDirectory() {
  useEffect(() => {
    // The target may be unavailable until the first verified feed arrives.
    const target = sections.find(([anchor]) => "#" + anchor === window.location.hash);
    if (target) document.getElementById(target[0])?.scrollIntoView?.({ block: "start" });
  }, []);

  return (
    <details className="group min-w-0 open:w-full" onKeyDown={(event) => {
      if (event.key === "Escape") {
        event.currentTarget.open = false;
        event.currentTarget.querySelector("summary")?.focus();
      }
    }}>
      <summary className="flex min-h-11 w-fit cursor-pointer items-center gap-2 rounded text-sm font-medium focus-visible:outline-2 focus-visible:outline-yearn-blue">
        {copy.jump}
        <span aria-hidden="true" className="text-xl group-open:rotate-90">›</span>
      </summary>
      <nav aria-label={copy.jump} className="grid gap-x-4 border-t border-border py-2 sm:grid-cols-2 lg:grid-cols-3">
        {sections.map(([anchor, title]) => (
          <a key={anchor} href={"#" + anchor} className="flex min-h-11 items-center rounded text-sm hover:underline focus-visible:outline-2 focus-visible:outline-yearn-blue" onClick={(event) => {
            if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            const menu = event.currentTarget.closest("details");
            if (menu) menu.open = false;
          }}>
            {title}
          </a>
        ))}
      </nav>
    </details>
  );
}
