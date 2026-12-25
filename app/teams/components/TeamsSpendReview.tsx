import { Button } from "@/components/ui/Button";
import { teamsCopy } from "../messages";

type TokenRead = {
  data: bigint | undefined;
  isError?: boolean;
  isLoading: boolean;
  isFetching?: boolean;
  refetch: () => Promise<unknown>;
};

export function canVerifySpend(balance: TokenRead, allowance: TokenRead) {
  return [balance, allowance].every(
    (read) => !read.isLoading && !read.isError && read.data !== undefined
  );
}

export function TeamsSpendStatus({
  balance,
  allowance,
}: {
  balance: TokenRead;
  allowance: TokenRead;
}) {
  if (canVerifySpend(balance, allowance)) return null;
  const loading = balance.isLoading || allowance.isLoading || balance.isFetching || allowance.isFetching;
  return (
    <div role="status" className="flex flex-wrap items-center justify-between gap-2 text-sm text-text-secondary">
      <span>{loading ? teamsCopy.spend.checking : teamsCopy.spend.unavailable}</span>
      {!loading && (
        <Button
          variant="secondary"
          onClick={() => {
            void Promise.allSettled([balance.refetch(), allowance.refetch()]);
          }}
        >
          {teamsCopy.spend.retry}
        </Button>
      )}
    </div>
  );
}

export function TeamsSpendReview({
  label,
  amount,
  address,
}: {
  label: string;
  amount?: string;
  address: string;
}) {
  return (
    <p className="min-w-0 text-sm text-text-secondary [overflow-wrap:anywhere]">
      {amount && <strong className="block font-number text-text-primary">{amount}</strong>}
      {label} <span className="font-number text-text-primary">{address}</span>
    </p>
  );
}
