import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { DataStatusNotice } from "@/components/ui/DataStatusNotice";
import { ybcCopy } from "@/app/ybc/messages";
import { teamsCopy } from "@/app/teams/messages";

it("keeps the last good timestamp visible and prevents duplicate retries", () => {
  const onRetry = vi.fn();
  const props = {
    labels: ybcCopy.page, readStatus: "stale" as const, lastUpdatedAt: 1_785_000_000,
    warningMessage: "Snapshot verification failed.", onRetry,
  };
  const { rerender } = render(<DataStatusNotice {...props} />);
  expect(screen.getByRole("status")).toHaveTextContent(props.warningMessage);
  fireEvent.click(screen.getByRole("button", { name: props.labels.retryCta }));
  expect(onRetry).toHaveBeenCalledOnce();
  rerender(<DataStatusNotice {...props} isRefreshing />);
  const retry = screen.getByRole("button", { name: props.labels.retrying });
  expect(retry).toBeDisabled();
  expect(retry).toHaveAttribute("aria-busy", "true");
  fireEvent.click(retry);
  expect(onRetry).toHaveBeenCalledOnce();
  expect(screen.getByRole("time")).toHaveAttribute("datetime", new Date(props.lastUpdatedAt * 1000).toISOString());
});

it("announces Teams failures and clears the notice on recovery without a timestamp", () => {
  const labels = teamsCopy.page;
  const { rerender } = render(<DataStatusNotice labels={labels} readStatus="unavailable" />);
  expect(screen.getByRole("status")).toHaveTextContent(labels.unavailableTitle);
  expect(screen.getByRole("status")).toHaveTextContent(labels.unavailableBody);
  rerender(<DataStatusNotice labels={labels} readStatus="current" isRefreshing />);
  expect(screen.getByRole("status")).toHaveTextContent(labels.refreshing);
  rerender(<DataStatusNotice labels={labels} readStatus="current" />);
  expect(screen.queryByRole("status")).not.toBeInTheDocument();
});
