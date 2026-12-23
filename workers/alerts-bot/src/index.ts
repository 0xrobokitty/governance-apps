/// <reference types="@cloudflare/workers-types" />

import {
  domainConfigs,
  isAuthorizedStatusRequest,
  type AlertsEnv,
} from "./config";
import { ALERT_DOMAIN_OBJECT_NAMES } from "./domain-registry";
import { activeDomainConfigs, AlertState } from "./runtime";

interface AlertsExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

async function runEnabledDomains(env: AlertsEnv): Promise<void> {
  const enabled = activeDomainConfigs(env);
  const outcomes = await Promise.allSettled(
    enabled.map(async ({ domainId }) => {
      const objectName = ALERT_DOMAIN_OBJECT_NAMES[domainId];
      const stub = env.ALERT_STATE.get(env.ALERT_STATE.idFromName(objectName));
      const response = await stub.fetch(
        `https://alerts.internal/run?domain=${domainId}`,
        { method: "POST" },
      );
      await response.body?.cancel();
      if (!response.ok) {
        throw new Error(`alert_domain_run_failed:${domainId}`);
      }
    }),
  );
  let failed = false;
  outcomes.forEach((outcome, index) => {
    if (outcome.status === "rejected") {
      failed = true;
      console.error(JSON.stringify({
        event: "alert_dispatch_failed",
        domain: enabled[index]?.domainId ?? "unknown",
      }));
    }
  });
  // Report a failed Cron Trigger only after every independent stream settles.
  // Never propagate a rejection that could contain a credential-bearing URL.
  if (failed) throw new Error("alert_dispatch_failed");
}

async function readStatuses(env: AlertsEnv): Promise<Response> {
  const statuses = await Promise.all(
    domainConfigs(env).map(async ({ domainId: id, enabled }) => {
      const objectName = ALERT_DOMAIN_OBJECT_NAMES[id];
      try {
        const stub = env.ALERT_STATE.get(
          env.ALERT_STATE.idFromName(objectName),
        );
        const response = await stub.fetch(
          `https://alerts.internal/status?domain=${id}`,
        );
        if (!response.ok) {
          await response.body?.cancel();
          return { domain: id, objectName, enabled, status: "unavailable" };
        }
        const status = await response.json<Record<string, unknown>>();
        return { ...status, objectName, enabled, caughtUp: enabled && status.caughtUp === true };
      } catch {
        return { domain: id, objectName, enabled, status: "unavailable" };
      }
    }),
  );
  return Response.json({ domains: statuses }, { headers: { "cache-control": "no-store" } });
}

const worker = {
  async fetch(request: Request, env: AlertsEnv): Promise<Response> {
    const url = new URL(request.url);
    if (request.method !== "GET" || url.pathname !== "/status") {
      return Response.json({ error: "not_found" }, { status: 404 });
    }
    if (!isAuthorizedStatusRequest(request, env)) {
      return Response.json({ error: "unauthorized" }, { status: 401 });
    }
    return readStatuses(env);
  },

  scheduled(
    _controller: ScheduledController,
    env: AlertsEnv,
    context: AlertsExecutionContext,
  ): void {
    context.waitUntil(runEnabledDomains(env));
  },
};

export default worker;
export { AlertState };
