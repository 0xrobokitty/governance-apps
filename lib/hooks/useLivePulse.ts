"use client";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PulseFeedReader, PulseRequestError } from "@/lib/clients/pulse/feed";
import { useDocumentVisibility } from "./usePollingGate";
import { createQueryScopedReader } from "@/lib/query/scoped-reader";
const pulseKey = ["pulse", "live"] as const;
const getReader = createQueryScopedReader(() => new PulseFeedReader());
export function useLivePulse() {
  const client = useQueryClient();
  const reader = getReader(client);
  const visible = useDocumentVisibility();
  const [now, setNow] = useState(0);
  useEffect(() => {
    const update = () => setNow(Math.floor(Date.now() / 1000));
    update(); const timer = setInterval(update, 30000); return () => clearInterval(timer);
  }, []);
  const query = useQuery({
    queryKey: pulseKey,
    queryFn: () => reader.read(),
    structuralSharing: false,
    staleTime: 60000,
    refetchInterval: visible ? 300000 : false,
    retry: (failureCount, error) =>
      failureCount === 0 && error instanceof PulseRequestError && client.getQueryData(pulseKey) === undefined,
    retryDelay: 1000,
  });
  return { ...query, now, stale: Boolean(query.data && now - query.data.generatedAt > 3600) };
}
