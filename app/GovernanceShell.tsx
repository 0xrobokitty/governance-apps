"use client";

import { usePathname, useSelectedLayoutSegments } from "next/navigation";
import dynamic from "next/dynamic";
import { AppDirectoryFooter } from "@/components/domain/AppDirectoryFooter";
import { resolveGovernanceAppPathHref } from "@/lib/governance-links";
import { resolveHeaderAppKey } from "@/lib/header-nav";
import { useHostname } from "@/lib/hooks/useHostname";
import { isGovernanceAppEnabled } from "@/lib/app-discovery";
import { isDaoEnabled, isGovernanceDiscoveryEnabled } from "@/lib/runtime/features";
import { governanceDirectory } from "./_shared/directory";
import { governanceShellCopy } from "./messages";

const GovernanceVotingNotice = dynamic(() => import("./GovernanceVotingNotice"), { ssr: false });

function useGovernanceShellRoute() {
  const pathname = usePathname();
  const segments = useSelectedLayoutSegments();
  const hostname = useHostname();
  const app = resolveHeaderAppKey(pathname, segments?.[0] ?? null, hostname);
  return { app, hostname, visible: Boolean(hostname && app && isGovernanceAppEnabled(app) && isGovernanceDiscoveryEnabled()) };
}

export function GovernanceAppFooter() {
  const { app, hostname, visible } = useGovernanceShellRoute();
  if (!visible) return null;
  const copy = governanceShellCopy.directory;
  const groups = governanceDirectory(hostname, app);
  return <AppDirectoryFooter {...copy} groups={groups} />;
}

export function GovernanceAppNotice({ placement = "shell" }: { placement?: "shell" | "after-stats" }) {
  const { app, hostname, visible } = useGovernanceShellRoute();
  if (!visible || app === "pulse" || app === "dao" || !isDaoEnabled()) return null;
  const afterStats = app === "styfi" || app === "veyfi";
  if (afterStats !== (placement === "after-stats")) return null;
  return <GovernanceVotingNotice href={resolveGovernanceAppPathHref("dao", "/", hostname)} />;
}
