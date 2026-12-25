"use client";

import Link from "next/link";
import { usePathname, useSelectedLayoutSegments } from "next/navigation";
import {
  WalletButton,
  type E2EWalletPresentation,
} from "@/components/WalletButton";
import { resolveGovernanceLinkSurface } from "@/lib/runtime/governance-hosts";
import { GovernanceDirectory } from "@/app/_shared/GovernanceDirectory";
import { Modal } from "@/components/ui/Modal";
import { homeCopy } from "@/app/messages";
import { IconMenu } from "@/components/icons/IconMenu";
import { ThemeToggle } from "@/components/ui/ThemeToggle";
import { useEpochClock } from "@/lib/hooks/useEpochClock";
import { Skeleton } from "@/components/ui/Skeleton";
import { useGlobalData } from "@/lib/hooks/useGlobalData";
import { useProtocol } from "@/state/protocol";
import { resolveHeaderAppKey, resolveHeaderPrimaryNav } from "@/lib/header-nav";
import { useRef, useState } from "react";
import { TypeMarkYearn } from "@/components/icons/TypeMarkYearn";
import { HeaderNavMenu } from "@/components/header/HeaderNavMenu";
import { MobileNavMenu } from "@/components/header/MobileNavMenu";
import { useHostname } from "@/lib/hooks/useHostname";
import { resolveGovernanceAppHref } from "@/lib/governance-links";
import { governanceDirectory } from "@/app/_shared/directory";
import { isGovernanceDiscoveryEnabled, isDaoEnabled } from "@/lib/runtime/features";
import { styfiCopy } from "@/app/styfi/messages";
import { useDaoMockRuntime } from "@/lib/hooks/useDao";

export function Header() {
  const [homeOpen, setHomeOpen] = useState(false);
  const homeStyle = "inline-flex shrink-0 items-center rounded-md min-h-11 focus-visible:ring-2";
  const wordmark = (
    <TypeMarkYearn
      className="h-6 w-auto max-w-[28vw] min-w-0 shrink-0 @min-[80rem]/shell:h-8 text-yearn-blue dark:text-text-primary"
      color="currentColor"
    />
  );
  const pathname = usePathname();
  const segments = useSelectedLayoutSegments();
  const segment = segments?.[0] ?? null;
  const hostname = useHostname();
  const appKey = resolveHeaderAppKey(pathname, segment, hostname);
  const isReadOnlyPulse = appKey === "pulse";
  const groups = hostname && isGovernanceDiscoveryEnabled() ? governanceDirectory(hostname, appKey) : [];
  const shouldShowEpochPill = appKey === "styfi" || appKey === "veyfi";
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const mobileMenuTriggerRef = useRef<HTMLButtonElement>(null);
  const daoRuntime = useDaoMockRuntime(
    appKey === "dao" && process.env.NEXT_PUBLIC_E2E === "true"
  );
  const isDaoProposeRoute =
    appKey === "dao" &&
    (pathname === "/propose" || pathname?.startsWith("/dao/propose"));
  const daoIdentity = isDaoProposeRoute
    ? daoRuntime?.proposer
    : daoRuntime?.account;
  const e2eWalletPresentation: E2EWalletPresentation | undefined =
    process.env.NEXT_PUBLIC_E2E === "true" && appKey === "dao" && daoIdentity
      ? {
          address: daoIdentity.address,
          connected: daoIdentity.connected,
          correctChain: daoIdentity.correctChain,
        }
      : undefined;

  // Resolve current app name (stYFI, veYFI, etc)
  const primaryNav = hostname
    ? resolveHeaderPrimaryNav(pathname, segment, hostname)
    : { label: null, path: "/" };
  const governanceLink =
    appKey === "styfi" && isDaoEnabled()
      ? {
          href: resolveGovernanceAppHref("dao", hostname),
          label: styfiCopy.governance.headerLabel,
        }
      : undefined;

  return (
    <>
      <header className="@container/shell sticky top-0 z-40 w-full border-b border-border bg-app/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full lg:container items-center justify-between px-4 @min-[48rem]/shell:px-6">
          <div className="flex min-w-0 items-center gap-2 @min-[80rem]/shell:gap-4">
            {!groups.length ? wordmark : resolveGovernanceLinkSurface(hostname) === "path-scoped" ? (
              <Link href="/" prefetch={false} aria-label="Governance home" className={homeStyle}>{wordmark}</Link>
            ) : (
              <button type="button" aria-label="Governance home" aria-haspopup="dialog" className={homeStyle} onClick={() => setHomeOpen(true)}>{wordmark}</button>
            )}
            {primaryNav.label ? (
              <Link
                href={primaryNav.path}
                aria-label={primaryNav.label}
                className="inline-flex min-h-10 min-w-10 items-center text-sm font-semibold @min-[80rem]/shell:text-base rounded-lg text-text-primary transition-[color,scale] duration-150 ease-out hover:text-yearn-blue active:scale-[0.96] focus:outline-none focus-visible:ring-2 focus-visible:ring-text-primary focus-visible:ring-offset-2 focus-visible:ring-offset-app motion-reduce:transition-none motion-reduce:active:scale-100 @min-[48rem]/shell:inline-flex"
              >
                <span className="truncate">{appKey === "ybc" ? "YBC" : primaryNav.label}</span>
              </Link>
            ) : null}
            <div className="hidden h-6 w-px bg-border @min-[48rem]/shell:block" />
            <div className="hidden @min-[48rem]/shell:block">
              <HeaderNavMenu groups={groups} governanceLink={governanceLink} />
            </div>
          </div>

          <div className="flex items-center gap-2">
            {shouldShowEpochPill ? (
              <div className="hidden whitespace-nowrap @min-[54rem]/shell:block">
                <HeaderEpochClock />
              </div>
            ) : null}
            <div className="hidden @min-[48rem]/shell:block"><ThemeToggle /></div>
            {!isReadOnlyPulse && (
              <div className={appKey ? "hidden @min-[23rem]/shell:block" : "hidden @min-[48rem]/shell:block"}>
                <WalletButton e2ePresentation={e2eWalletPresentation} />
              </div>
            )}
            <button
              ref={mobileMenuTriggerRef}
              type="button"
              onClick={() => setIsMobileMenuOpen(true)}
              className="inline-flex size-10 items-center justify-center rounded-full text-text-secondary transition-colors hover:bg-surface-secondary hover:text-text-primary motion-reduce:transition-none @min-[48rem]/shell:hidden"
              aria-label="Open navigation menu"
              aria-expanded={isMobileMenuOpen}
            >
              <IconMenu className="size-5" />
            </button>
          </div>
        </div>
      </header>
      {homeOpen && (
        <Modal isOpen onClose={() => setHomeOpen(false)} title={homeCopy.title} fitVisualViewport className="max-w-3xl p-4 md:p-6">
          <p className="text-sm text-text-secondary">{homeCopy.description}</p>
          <GovernanceDirectory groups={groups} />
        </Modal>
      )}
      <MobileNavMenu
        isOpen={isMobileMenuOpen}
        onClose={() => setIsMobileMenuOpen(false)}
        returnFocusRef={mobileMenuTriggerRef}
        hideWallet={isReadOnlyPulse}
        e2eWalletPresentation={e2eWalletPresentation}
        groups={groups}
        governanceLink={governanceLink}
      />
    </>
  );
}

function HeaderEpochClock() {
  const clock = useEpochClock({ tickMs: 1000 });
  const preferMocks =
    process.env.NEXT_PUBLIC_USE_MOCKS === "true" ||
    process.env.NEXT_PUBLIC_E2E === "true";
  const { isLoading: isGlobalLoading } = useGlobalData(
    !preferMocks
  );
  const { publicClient } = useProtocol();
  if (!publicClient && isGlobalLoading) return <Skeleton className="h-7 w-36" />;
  return <EpochCountdownBadge epoch={clock.epochInfo} now={clock.now} />;
}

function EpochCountdownBadge({
  epoch,
  now,
}: {
  epoch: { currentEpoch: number; epochEnd: number };
  now: number;
}) {
  const rem = Math.max(0, epoch.epochEnd - now);

  const d = Math.floor(rem / 86400);
  const h = Math.floor((rem % 86400) / 3600);

  return (
    <div className="flex items-center gap-1 rounded-lg border border-border bg-surface-secondary px-3 py-1.5 text-xs font-medium">
      <span className="text-text-secondary">Epoch {epoch.currentEpoch}</span>
      <span className="text-text-tertiary">&#183;</span>
      <span>
        {d}d {h}h left
      </span>
    </div>
  );
}
