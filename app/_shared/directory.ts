import { governanceShellCopy } from "@/app/messages";
import { isGovernanceAppEnabled } from "@/lib/app-discovery";
import { resolveGovernanceAppPathHref, type GovernanceApp } from "@/lib/governance-links";

export function governanceDirectory(hostname?: string, current?: GovernanceApp | null) {
  return governanceShellCopy.directory.groups.map(group => ({
    title: group.title,
    links: group.links.filter(link => isGovernanceAppEnabled(link.app)).map(link => ({
      ...link,
      href: resolveGovernanceAppPathHref(link.app, link.path, hostname),
      current: link.app === current,
    })),
  })).filter(group => group.links.length > 0);
}

export type DirectoryGroups = ReturnType<typeof governanceDirectory>;
