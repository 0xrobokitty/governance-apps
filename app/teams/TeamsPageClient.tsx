"use client";

import {
  useCallback,
  useEffect,
  useState,
  useRef,
} from "react";
import { getButtonClassName } from "@/components/ui/Button";
import { StatsBar } from "@/components/ui/StatsBar";
import { DataStatusNotice } from "@/components/ui/DataStatusNotice";
import {
  deriveTeamsViewerForTeam,
  type TeamRecord,
} from "@/lib/clients/teams";
import { useTeamsDebugActions, useTeamsState } from "@/lib/hooks/useTeams";
import { useTeamsWrites } from "@/lib/hooks/useTeamsWrites";
import { AdminConsole } from "./components/AdminConsole";
import { MockControls } from "./components/MockControls";
import { TeamWorkspace } from "./components/TeamWorkspace";
import { TeamsDirectory, type DirectoryPeriod } from "./components/TeamsDirectory";
import { teamsCopy } from "./messages";
import {
  createTeamsRouteHref,
  findTeamByRouteAddress,
  getCanonicalTeamsRouteHref,
  getTeamsTopSection,
  isTeamsAdminRouteRequest,
  parseTeamsRouteState,
  shouldHandleInternalNavigation,
  type TeamsRouteSection,
  type TeamsRouteState,
} from "./route-state";

const EMPTY_STATS_VALUE = "--";
const TEAMS_PAGE_TOP_ID = "teams-page-top";

export function TeamsPageClient() {
  const { replaceTeam, setSelectedTeam } = useTeamsDebugActions();
  const [routeState, setRouteState] = useState<TeamsRouteState>({
    section: "directory",
    teamAddress: null,
  });
  const [pendingScrollId, setPendingScrollId] =
    useState<TeamsRouteSection | null>(null);
  const [directoryPeriod, setDirectoryPeriod] = useState<DirectoryPeriod>("current");
  const directorySelection = useRef<string | null>(null);
  const [unavailableTeamAddress, setUnavailableTeamAddress] = useState<string | null>(null);
  const navigateTo = useCallback(
    (
      nextRoute: TeamsRouteState,
      options: { replace?: boolean } = {}
    ) => {
      if (
        nextRoute.section === routeState.section &&
        nextRoute.teamAddress === routeState.teamAddress
      ) {
        return;
      }

      setRouteState(nextRoute);
      setPendingScrollId(nextRoute.section);
      if (typeof window === "undefined") return;

      const method = options.replace ? "replaceState" : "pushState";
      window.history[method](
        null,
        "",
        createTeamsRouteHref(window.location.href, nextRoute)
      );
    },
    [routeState]
  );
  const runtimeQuery = useTeamsState();
  const runtime = runtimeQuery.data ?? null;
  const isLiveBackend =
    runtimeQuery.backend === "feed" || runtime?.backend === "feed";
  const liveReadStatus = runtimeQuery.readStatus ?? "current";
  const teamsWrites = useTeamsWrites(runtimeQuery.writeFeed);
  const data = runtime?.data ?? null;
  const isMockRuntime = !isLiveBackend;
  const renderState =
    runtimeQuery.isPending || runtime?.isLoading
      ? "loading"
      : runtime?.isEmpty
        ? "empty"
        : "ready";
  const routeAuthorizationReady =
    data !== null &&
    !runtimeQuery.isPending &&
    !runtime?.isLoading;
  const selectedTeam = findTeamByRouteAddress(
    data?.teams ?? [],
    routeState.teamAddress
  );
  // A refresh can leave visible balances and even a previously trusted feed.
  // Never let an unavailable live writer fall through to a simulated action.
  const liveWrites = isLiveBackend && liveReadStatus === "current" && runtimeQuery.writeFeed
    ? teamsWrites
    : undefined;
  const selectedViewer =
    data && selectedTeam
      ? deriveTeamsViewerForTeam(
          isLiveBackend && !liveWrites
            ? { ...data.viewer, actionStateTrusted: false }
            : data.viewer,
          selectedTeam,
          data.currentPeriod
        )
      : data?.viewer ?? null;
  const showAdminSection = Boolean(data?.viewer.canUseAdmin);
  const resolvedRouteSection =
    routeState.section === "admin" && !showAdminSection
      ? "directory"
      : routeState.section;
  const resolvedSurface = getTeamsTopSection(resolvedRouteSection);
  const revenueCardKey = [
    renderState,
    runtime?.presetId ?? "default",
    selectedTeam?.id ?? "none",
    selectedViewer?.address ?? "disconnected",
    data?.currentPeriod,
    selectedTeam?.revenueOptions
      .map((option) => `${option.tokenAddress}:${option.previewAmount}`)
      .join("|") ?? "no-options",
  ].join("::");

  const statsItems =
    renderState === "ready" && data
      ? [
          {
            label: teamsCopy.stats.currentPeriod,
            value: `#${data.currentPeriod}`,
          },
          {
            label: teamsCopy.stats.activeTeams,
            value: data.totals.activeTeamCount,
          },
          {
            label: teamsCopy.stats.retiringTeams,
            value: data.totals.retiringTeamCount,
          },
          {
            label: teamsCopy.stats.retiredTeams,
            value: data.totals.retiredTeamCount,
          },
          {
            label: teamsCopy.stats.viewerRole,
            value: teamsCopy.viewerRoles[data.viewer.role],
          },
        ]
      : [
          { label: teamsCopy.stats.currentPeriod, value: EMPTY_STATS_VALUE },
          { label: teamsCopy.stats.activeTeams, value: EMPTY_STATS_VALUE },
          { label: teamsCopy.stats.retiringTeams, value: EMPTY_STATS_VALUE },
          { label: teamsCopy.stats.retiredTeams, value: EMPTY_STATS_VALUE },
          { label: teamsCopy.stats.viewerRole, value: EMPTY_STATS_VALUE },
        ];

  useEffect(() => {
    if (typeof window === "undefined") return;

    const applyLocation = () => {
      const url = new URL(window.location.href);
      const nextRoute = parseTeamsRouteState(url, {
        canUseAdmin: showAdminSection,
        adminAuthorizationReady: routeAuthorizationReady,
      });
      const canonicalHref = getCanonicalTeamsRouteHref(url, nextRoute);
      if (
        canonicalHref &&
        (routeAuthorizationReady ||
          !isTeamsAdminRouteRequest(url))
      ) {
        window.history.replaceState(null, "", canonicalHref);
      }
      setRouteState(nextRoute);
      setPendingScrollId(nextRoute.section);
    };

    applyLocation();
    window.addEventListener("popstate", applyLocation);
    return () => {
      window.removeEventListener("popstate", applyLocation);
    };
  }, [routeAuthorizationReady, showAdminSection]);

  const invalidTeamRoute = Boolean(
    routeState.teamAddress &&
    liveReadStatus !== "unavailable" &&
    renderState !== "loading" &&
    !(renderState === "ready" && selectedTeam)
  );
  if (invalidTeamRoute) {
    setUnavailableTeamAddress(routeState.teamAddress);
    setRouteState({ section: "directory", teamAddress: null });
    setPendingScrollId("directory");
  }

  // Keep the browser URL aligned after an unavailable team route resolves.
  useEffect(() => {
    if (!unavailableTeamAddress || routeState.section !== "directory" || routeState.teamAddress) return;
    const current = parseTeamsRouteState(window.location.href);
    if (current.teamAddress !== unavailableTeamAddress) return;
    window.history.replaceState(
      null,
      "",
      createTeamsRouteHref(window.location.href, routeState)
    );
  }, [routeState, unavailableTeamAddress]);

  if (
    pendingScrollId &&
    renderState === "ready" &&
    getTeamsTopSection(pendingScrollId) === "workspace" &&
    !selectedTeam &&
    !routeState.teamAddress
  ) {
    setPendingScrollId(null);
  }

  useEffect(() => {
    if (!pendingScrollId || renderState !== "ready") return;

    const topSection = getTeamsTopSection(pendingScrollId);
    if (topSection === "workspace" && !selectedTeam) return;
    if (topSection === "admin" && !showAdminSection) return;
    const scrollTargetId = getTeamsScrollTargetId(pendingScrollId);

    const frame = window.requestAnimationFrame(() => {
      const selectedLink = pendingScrollId === "directory" && directorySelection.current
        ? document.getElementById(directorySelection.current)
        : null;
      const target = selectedLink ?? document.getElementById(scrollTargetId);
      if (typeof target?.scrollIntoView === "function") {
        target.scrollIntoView({ block: selectedLink ? "center" : "start" });
        selectedLink?.focus({ preventScroll: true });
        setPendingScrollId(null);
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [
    pendingScrollId,
    renderState,
    resolvedSurface,
    routeState.teamAddress,
    selectedTeam,
    showAdminSection,
  ]);

  const isWorkspaceSurface =
    resolvedSurface === "workspace" && selectedTeam !== null;
  const isAdminSurface = resolvedSurface === "admin";
  const heroTitle = isWorkspaceSurface
    ? selectedTeam.name
    : isAdminSurface
      ? teamsCopy.admin.title
      : teamsCopy.page.title;
  const heroDescription = isWorkspaceSurface
    ? null
    : isAdminSurface
      ? teamsCopy.admin.description
      : teamsCopy.page.description;

  return (
    <div className="bg-app text-text-primary">
      <section
        id={TEAMS_PAGE_TOP_ID}
        className="scroll-mt-24 border-b border-border bg-surface"
      >
        <div className="container mx-auto px-4 pt-6 pb-5 md:px-6">
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 space-y-2">
              {isWorkspaceSurface || isAdminSurface ? (
                <TeamsBreadcrumb onNavigateRoot={navigateToDirectory} />
              ) : null}
              <h1 className="text-2xl font-semibold tracking-tight text-balance [overflow-wrap:anywhere] md:text-3xl">
                {heroTitle}
              </h1>
              {heroDescription ? (
                <p className="max-w-2xl text-sm leading-6 text-pretty text-text-secondary">
                  {heroDescription}
                </p>
              ) : null}
            </div>
            {showAdminSection && !isAdminSurface ? (
              <a
                href="/teams?section=admin"
                className={getButtonClassName({
                  variant: "secondary",
                  size: "sm",
                  className: "shrink-0",
                })}
                onClick={(event) => {
                  if (!shouldHandleInternalNavigation(event)) return;
                  event.preventDefault();
                  navigateTo({
                    section: "admin",
                    teamAddress: null,
                  });
                }}
              >
                {teamsCopy.navigation.admin}
              </a>
            ) : null}
          </div>
        </div>
      </section>

      {resolvedSurface === "directory" && liveReadStatus !== "unavailable" ? <StatsBar items={statsItems} /> : null}

      <div className="container mx-auto space-y-5 px-4 pt-5 pb-10 md:px-6">
        {isLiveBackend ? (
          <DataStatusNotice
            labels={teamsCopy.page}
            isRefreshing={runtimeQuery.isRefreshing}
            lastUpdatedAt={runtimeQuery.lastUpdatedAt}
            onRetry={() => {
              void runtimeQuery.refetch();
            }}
            readStatus={liveReadStatus}
            warningMessage={liveReadStatus === "stale" ? teamsCopy.page.staleBody : null}
          />
        ) : null}

        {liveReadStatus !== "unavailable" && resolvedSurface === "directory" ? (
          <section id="directory">
            <TeamsDirectory
              period={directoryPeriod}
              onPeriodChange={setDirectoryPeriod}
              teams={renderState === "ready" ? data?.teams ?? [] : []}
              currentPeriod={renderState === "ready" ? data?.currentPeriod ?? null : null}
              onSelectTeam={(teamId) => {
                const team = data?.teams.find((entry) => entry.id === teamId);
                if (!team) return;
                directorySelection.current = `teams-directory-${team.address.toLowerCase()}`;
                if (isMockRuntime) {
                  void setSelectedTeam(teamId);
                }
                navigateTo({
                  section: "overview",
                  teamAddress: team.address,
                });
              }}
              state={renderState}
            />
          </section>
        ) : null}

        {liveReadStatus !== "unavailable" && resolvedSurface === "workspace" ? (
          <section id="workspace" className="min-w-0">
            <TeamWorkspace
              key={routeState.teamAddress}
              section={resolvedRouteSection}
              team={renderState === "ready" ? selectedTeam : null}
              viewer={renderState === "ready" ? selectedViewer : null}
              currentPeriod={renderState === "ready" ? data?.currentPeriod ?? null : null}
              onUpdateTeam={handleTeamUpdate}
              onNavigateSection={(section) =>
                navigateTo({
                  section,
                  teamAddress: routeState.teamAddress,
                })
              }
              revenueCardKey={revenueCardKey}
              state={renderState}
              liveWrites={liveWrites}
            />
          </section>
        ) : null}

        {showAdminSection && resolvedSurface === "admin" ? (
          <section id="admin">
            <AdminConsole
              admin={renderState === "ready" ? data?.admin ?? null : null}
              teams={renderState === "ready" ? data?.teams ?? [] : []}
              viewer={renderState === "ready" ? data?.viewer ?? null : null}
              currentPeriod={renderState === "ready" ? data?.currentPeriod ?? null : null}
              state={renderState}
            />
          </section>
        ) : null}
      </div>

      {isMockRuntime ? <MockControls /> : null}
    </div>
  );

  function handleTeamUpdate(nextTeam: TeamRecord) {
    if (isMockRuntime) {
      void replaceTeam(nextTeam);
    }
  }

  function navigateToDirectory() {
    navigateTo({
      section: "directory",
      teamAddress: null,
    });
  }
}

function TeamsBreadcrumb({ onNavigateRoot }: { onNavigateRoot: () => void }) {
  return (
    <nav aria-label={teamsCopy.navigation.hierarchy}>
      <a
        href="/teams"
        className="inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-medium text-text-secondary hover:text-text-primary focus-visible:ring-2 focus-visible:ring-text-primary"
        onClick={(event) => {
          if (!shouldHandleInternalNavigation(event)) return;
          event.preventDefault();
          onNavigateRoot();
        }}
      >
        <span aria-hidden="true">←</span>
        {teamsCopy.navigation.backToDirectory}
      </a>
    </nav>
  );
}

export { shouldHandleInternalNavigation } from "./route-state";

function getTeamsScrollTargetId(section: TeamsRouteSection) {
  return section === "actions" || section === "lifecycle"
    ? section
    : TEAMS_PAGE_TOP_ID;
}
