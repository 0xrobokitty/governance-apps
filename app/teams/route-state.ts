import type { MouseEvent } from "react";
import type { TeamRecord } from "@/lib/clients/teams";

const LOWERCASE_ADDRESS_PATTERN = /^0x[a-f0-9]{40}$/;

export const TEAMS_ROUTE_SECTIONS = [
  "directory",
  "overview",
  "actions",
  "revenue",
  "funding",
  "bonus",
  "lifecycle",
  "admin",
] as const;

export type TeamsRouteSection = (typeof TEAMS_ROUTE_SECTIONS)[number];

export type TeamsRouteState = {
  section: TeamsRouteSection;
  teamAddress: string | null;
};

const sectionSet = new Set<string>(TEAMS_ROUTE_SECTIONS);
const workspaceSections = new Set<TeamsRouteSection>([
  "overview",
  "actions",
  "revenue",
  "funding",
  "bonus",
  "lifecycle",
]);

function teamsUrl(href: string | URL) {
  return typeof href === "string" ? new URL(href, "https://teams.yearn.fi") : href;
}

export function parseTeamsRouteState(
  href: string | URL,
  options: {
    canUseAdmin?: boolean;
    adminAuthorizationReady?: boolean;
  } = {}
): TeamsRouteState {
  const url = teamsUrl(href);
  const requestedSection = url.searchParams.get("section");
  let section: TeamsRouteSection = "directory";

  if (requestedSection && sectionSet.has(requestedSection)) {
    section = requestedSection as TeamsRouteSection;
  }

  if (
    section === "admin" &&
    options.adminAuthorizationReady !== false &&
    !options.canUseAdmin
  ) {
    section = "directory";
  }

  const requestedTeamAddress = url.searchParams.get("team");
  const teamAddress = normalizeTeamsRouteAddress(requestedTeamAddress);

  if (requestedTeamAddress !== null && teamAddress === null) {
    return {
      section: "directory",
      teamAddress: null,
    };
  }

  if (workspaceSections.has(section) && teamAddress === null) {
    return {
      section: "directory",
      teamAddress: null,
    };
  }

  return {
    section,
    teamAddress: workspaceSections.has(section) ? teamAddress : null,
  };
}

export function getCanonicalTeamsRouteHref(
  currentHref: string | URL,
  state: TeamsRouteState
): string | null {
  const url = teamsUrl(currentHref);
  const requestedSection = url.searchParams.get("section");
  const requestedTeam = url.searchParams.get("team");
  const normalizedRequestedTeam = normalizeTeamsRouteAddress(requestedTeam);
  const hasHash = url.hash.length > 0;
  const hasCanonicalSection =
    requestedSection === state.section ||
    (requestedSection === null && state.section === "directory");
  const hasCanonicalTeam =
    requestedTeam === state.teamAddress &&
    normalizedRequestedTeam === state.teamAddress;

  if (!hasHash && hasCanonicalSection && hasCanonicalTeam) {
    return null;
  }

  return formatTeamsRouteHref(url, state);
}

export function isTeamsAdminRouteRequest(href: string | URL) {
  const url = teamsUrl(href);
  return url.searchParams.get("section") === "admin";
}

export function createTeamsRouteHref(
  currentHref: string,
  state: TeamsRouteState
) {
  return formatTeamsRouteHref(teamsUrl(currentHref), state);
}

function formatTeamsRouteHref(url: URL, state: TeamsRouteState) {
  const search = new URLSearchParams(url.search);
  if (state.section === "directory") {
    search.delete("section");
  } else {
    search.set("section", state.section);
  }
  if (state.teamAddress) {
    const teamAddress = normalizeTeamsRouteAddress(state.teamAddress);
    if (!teamAddress) {
      throw new Error("Cannot build a Teams route with an invalid team address.");
    }
    search.set("team", teamAddress);
  } else {
    search.delete("team");
  }
  return search.size ? `${url.pathname}?${search}` : url.pathname;
}

export function getTeamsTopSection(section: TeamsRouteSection) {
  if (section === "directory") return "directory" as const;
  if (section === "admin") return "admin" as const;
  return "workspace" as const;
}

export function findTeamByRouteAddress(
  teams: readonly TeamRecord[],
  teamAddress: string | null
) {
  if (!teamAddress) return null;
  return (
    teams.find(
      (team) =>
        normalizeTeamsRouteAddress(team.address) === teamAddress
    ) ?? null
  );
}

export function normalizeTeamsRouteAddress(value: string | null) {
  if (!value) return null;
  const normalized = value.trim().toLowerCase();
  return LOWERCASE_ADDRESS_PATTERN.test(normalized) ? normalized : null;
}

export function shouldHandleInternalNavigation(
  event: Pick<
    MouseEvent<HTMLAnchorElement>,
    "altKey" | "button" | "ctrlKey" | "metaKey" | "shiftKey"
  >
) {
  return (
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}
