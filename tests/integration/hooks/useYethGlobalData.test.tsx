import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, expect, it, vi } from "vitest";
import { useYethGlobalData } from "@/lib/hooks/useYethGlobalData";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function useObservedFeed(enabled = true) {
  const { data, dataUpdatedAt, isError, refetch } = useYethGlobalData(enabled);
  return { data, dataUpdatedAt, isError, refetch };
}

it("retains yETH data only in the owning cache and recovers without another polling subscription", async () => {
  const valid = {
    version: 1, chainId: 1, generatedAt: 100, blockNumber: 24_700_000,
    claim: { closesAt: 1_774_804_800 },
    yieldVault: { tvlEth: "1" },
    recoveryVault: { pps: "2", totalAssetsEth: "3", totalShares: "4" },
  };
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
  const fetcher = vi.fn()
    .mockResolvedValueOnce(Response.json(valid))
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(new Response(null, { status: 503 }))
    .mockResolvedValueOnce(Response.json({ ...valid, generatedAt: 200 }));
  vi.stubGlobal("fetch", fetcher);
  const wrap = (client: QueryClient) => function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
  const wrapper = wrap(new QueryClient());
  const provider = renderHook(() => useObservedFeed(), { wrapper });
  await waitFor(() => expect(provider.result.current.data?.generatedAt).toBe(100));
  const observer = renderHook(() => useObservedFeed(false), { wrapper });
  const timestamp = observer.result.current.dataUpdatedAt;
  await act(async () => { await observer.result.current.refetch(); });
  await waitFor(() => expect(provider.result.current.isError).toBe(true));
  expect(observer.result.current.dataUpdatedAt).toEqual(timestamp);
  expect(observer.result.current.data).toEqual(valid);
  const fresh = renderHook(() => useObservedFeed(), { wrapper: wrap(new QueryClient()) });
  await waitFor(() => expect(fresh.result.current.isError).toBe(true));
  expect(fresh.result.current.data).toBeUndefined();
  await act(async () => { await observer.result.current.refetch(); });
  await waitFor(() => expect(provider.result.current.data?.generatedAt).toBe(200));
  expect(provider.result.current.isError).toBe(false);
  expect(fetcher).toHaveBeenCalledTimes(4);
});
