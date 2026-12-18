import { Button } from "./Button";
import { UtcTime } from "./UtcTime";

export function DataStatusNotice({
  labels,
  isRefreshing = false,
  lastUpdatedAt,
  onRetry,
  readStatus,
  warningMessage,
}: {
  labels: {
    refreshing: string;
    lastUpdated: string;
    retryCta: string;
    retrying: string;
    unavailableTitle?: string;
    unavailableBody?: string;
  };
  isRefreshing?: boolean;
  lastUpdatedAt?: number | null;
  onRetry?: () => void;
  readStatus: "current" | "stale" | "unavailable";
  warningMessage?: string | null;
}) {
  if (readStatus === "current") {
    if (!isRefreshing && lastUpdatedAt == null) return null;
    return (
      <div
        className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-secondary"
        role="status"
        aria-live="polite"
      >
        {isRefreshing ? <span>{labels.refreshing}</span> : null}
        {lastUpdatedAt != null ? (
          <span className="min-w-0 text-pretty break-words [overflow-wrap:anywhere]">
            {labels.lastUpdated}:{" "}
            <UtcTime
              className="font-number tabular-nums"
              timestamp={lastUpdatedAt}
            />
          </span>
        ) : null}
      </div>
    );
  }

  const isUnavailable = readStatus === "unavailable";
  return (
    <div
      className={
        isUnavailable
          ? "flex min-w-0 flex-col gap-3 rounded-box border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-950 sm:flex-row sm:items-start sm:justify-between"
          : "flex min-w-0 flex-col gap-3 rounded-box border border-warning/30 bg-warning/5 px-4 py-3 text-sm text-text-secondary sm:flex-row sm:items-center sm:justify-between"
      }
      role="status"
      aria-live="polite"
    >
      <div className="min-w-0 space-y-1">
        {isUnavailable ? (
          <p className="text-balance font-bold">
            {labels.unavailableTitle}
          </p>
        ) : null}
        {isUnavailable ? (
          <p className="text-pretty text-sm leading-6">
            {labels.unavailableBody}
          </p>
        ) : null}
        {!isUnavailable && warningMessage ? (
          <p className="min-w-0 text-pretty break-words [overflow-wrap:anywhere]">
            {warningMessage}
          </p>
        ) : null}
        {lastUpdatedAt != null ? (
          <p className="min-w-0 break-words font-number text-xs tabular-nums [overflow-wrap:anywhere]">
            {labels.lastUpdated}:{" "}
            <UtcTime timestamp={lastUpdatedAt} />
          </p>
        ) : null}
        {isUnavailable && warningMessage ? (
          <p className="min-w-0 text-pretty break-words font-number text-xs opacity-80 [overflow-wrap:anywhere]">
            {warningMessage}
          </p>
        ) : null}
      </div>
      {onRetry ? (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          className="shrink-0"
          disabled={isRefreshing}
          aria-busy={isRefreshing || undefined}
          onClick={onRetry}
        >
          {isRefreshing ? labels.retrying : labels.retryCta}
        </Button>
      ) : null}
    </div>
  );
}
