"use client";

import { useCallback, useState, type ReactElement } from "react";
import Link from "next/link";
import { DirectoryLinks } from "./DirectoryLinks";
import type { DirectoryGroups } from "@/app/_shared/directory";
import { IconLinkOut } from "@/components/icons/IconLinkOut";
import { DropdownPanel } from "./DropdownPanel";
import { cn } from "@/lib/cn";
import { resolveGovernanceHref } from "@/lib/governance-links";
import { useHostname } from "@/lib/hooks/useHostname";
import {
  COMMUNITY,
  INFO_ITEMS,
  PRODUCTS,
  TOOLS,
  isExternalHref,
  type NavItem,
} from "@/lib/nav-data";



function NavTile({
  item,
  hostname,
}: {
  item: NavItem;
  hostname?: string;
}): ReactElement {
  const hasIcon = Boolean(item.icon);
  const isExternal = isExternalHref(item.href);
  const href = resolveGovernanceHref(item.href, hostname);
  const iconWrapperClass =
    item.iconWrapperClass ??
    "bg-white text-neutral-700 dark:bg-[#0a0a0a] dark:text-neutral-200";

  return (
    <Link
      href={href}
      target={isExternal ? "_blank" : undefined}
      rel={isExternal ? "noopener noreferrer" : undefined}
    >
      <div
        className={cn(
          "group/nav-item flex items-center rounded-lg p-2 transition-colors",
          hasIcon ? "gap-3" : "gap-0",
          "hover:bg-surface-secondary",
        )}
      >
        {hasIcon && (
          <div
            className={cn(
              "flex size-8 items-center justify-center rounded-lg",
              iconWrapperClass,
            )}
          >
            {item.icon}
          </div>
        )}
        <div className={cn("flex-1", hasIcon ? "" : "pl-1")}>
          <div className="flex w-full items-center justify-between gap-2">
            <span className="truncate text-sm font-semibold text-text-primary">
              {item.name}
            </span>
            {isExternal && (
              <IconLinkOut className="size-3 opacity-0 transition-opacity group-hover/nav-item:opacity-100 text-text-tertiary" />
            )}
          </div>
          {item.description && (
            <p className="text-xs text-text-secondary">{item.description}</p>
          )}
        </div>
      </div>
    </Link>
  );
}

const resources = (hasDirectory: boolean) => [
  ["Products", PRODUCTS.filter(item => !hasDirectory || isExternalHref(item.href))],
  ["Tools", TOOLS],
  ["Information", INFO_ITEMS],
  ["Community", COMMUNITY],
] as const;

const linkStyle = "inline-flex min-h-11 items-center rounded-lg px-2 font-medium text-text-secondary hover:bg-surface-secondary hover:text-text-primary focus-visible:ring-2";

export function HeaderNavMenu({ groups, governanceLink }: {
  groups: DirectoryGroups;
  governanceLink?: { href: string; label: string };
}) {
  const [active, setActive] = useState<string | null>(null);
  const close = useCallback(() => setActive(null), []);
  const hostname = useHostname();
  const panel = (label: string) => ({
    label, open: active === label, onOpen: () => setActive(label), onClose: close,
  });

  return (
    <nav aria-label="Governance apps" className="flex items-center text-sm">
      {groups.length > 0 && (
        <>
          <div className="hidden items-center @min-[80rem]/shell:flex">
            {groups.map(group => group.links.length === 1 ? (
              <Link key={group.title} className={cn(linkStyle, group.links[0].current && "bg-surface-secondary text-text-primary")}
                href={group.links[0].href} prefetch={false}
                aria-current={group.links[0].current ? "location" : undefined}>
                {group.links[0].label}
              </Link>
            ) : (
              <DropdownPanel key={group.title} {...panel(group.title)} current={group.links.some(link => link.current)}>
                <DirectoryLinks groups={[group]} detail />
              </DropdownPanel>
            ))}
          </div>
          <div className="@min-[80rem]/shell:hidden">
            <DropdownPanel {...panel("Apps")}>
              <DirectoryLinks groups={groups} />
            </DropdownPanel>
          </div>
        </>
      )}
      {governanceLink && (
        <Link className={cn(linkStyle, groups.length > 0 && "@min-[80rem]/shell:hidden")} href={governanceLink.href}>
          {governanceLink.label}
        </Link>
      )}
      <DropdownPanel {...panel("Resources")} wide>
        <div className="grid grid-cols-2 gap-3 p-1">
          {resources(groups.length > 0).map(([label, items]) => (
            <div key={label}>
              <p className="px-2 py-1 text-sm font-medium text-text-secondary">{label}</p>
              {items.map(item => <NavTile key={item.href} item={item} hostname={hostname} />)}
            </div>
          ))}
        </div>
      </DropdownPanel>
    </nav>
  );
}
