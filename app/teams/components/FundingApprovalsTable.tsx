"use client";

import { useId, useState } from "react";
import type { Address } from "viem";
import { cn } from "@/lib/cn";
import { formatAddress } from "@/lib/format";
import {
  applyMockTeamsFundingClaim,
  applyMockTeamsFundingReturn,
  formatTeamsAmount,
  formatTeamsTokenAmount,
  formatTeamsUsd,
  getTeamsFundingReturnableRaw,
  isTeamsFundingApprovalClaimable,
  isTeamsFundingApprovalReturnable,
  multiplyTeamsDecimalsToFixed,
  parsePositiveTeamsTokenAmountRaw,
  resolveTeamsFundingUnitPriceDecimalUsd,
  type FundingApproval,
  type TeamRecord,
  type TeamsViewerContext,
} from "@/lib/clients/teams";
import { AmountInput } from "@/components/ui/AmountInput";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import {
  AddressLink,
  TransactionLink,
} from "@/components/ui/ExplorerLink";
import { formatInputAmount, formatTokenAmount } from "@/lib/format";
import type { TxState } from "@/lib/tx/types";
import { useTokenAllowance } from "@/lib/hooks/useTokenAllowance";
import { useTokenBalance } from "@/lib/hooks/useTokenBalance";
import { UtcTime } from "@/components/ui/UtcTime";
import { teamsCopy } from "../messages";
import { canVerifySpend, TeamsSpendReview, TeamsSpendStatus } from "./TeamsSpendReview";
import { isTeamsTxPending, TeamsTransactionFeedback } from "./TeamsTransactionFeedback";

type FundingApprovalsTableProps = {
  team: TeamRecord;
  viewer: TeamsViewerContext | null;
  currentPeriod: number;
  onUpdateTeam: (team: TeamRecord) => void;
  onClaimFunding?: (
    team: TeamRecord,
    approval: FundingApproval,
    amount: string,
    recipient: string
  ) => Promise<boolean>;
  onReturnFunding?: (
    team: TeamRecord,
    approval: FundingApproval,
    amount: string
  ) => Promise<boolean>;
  onApproveFundingReturn?: (
    team: TeamRecord,
    approval: FundingApproval,
    amount: string
  ) => Promise<boolean>;
  txState?: TxState;
};

type FundingAction = "claim" | "return";
type FundingSelection = { id: string; action: FundingAction };

type ClaimErrors = {
  recipient: string | null;
  amount: string | null;
};

const EMPTY_CLAIM_ERRORS: ClaimErrors = {
  recipient: null,
  amount: null,
};

const ADDRESS_PATTERN = /^0x[a-fA-F0-9]{40}$/;
const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

export function FundingApprovalsTable(props: FundingApprovalsTableProps) {
  const { team, viewer, currentPeriod, txState } = props;
  const [selection, setSelection] = useState<FundingSelection | null>(null);
  const [receipt, setReceipt] = useState<{ id: string; message: string } | null>(null);
  const copy = teamsCopy.funding;
  const approved = team.fundingApprovals;
  const current = approved.filter((item) => item.approvedPeriod === currentPeriod);
  const other = approved.filter((item) => item.approvedPeriod !== currentPeriod);
  const hasClaims = current.some((item) => isTeamsFundingApprovalClaimable(item, currentPeriod));
  const hasReturns = current.some((item) => isTeamsFundingApprovalReturnable(item, currentPeriod));
  const untrusted = viewer?.actionStateTrusted === false && viewer.walletStatus === "mainnet";
  const blockedReason = viewer?.walletStatus === "switch-mainnet" ? copy.network :
    !viewer?.address ? copy.connect :
      untrusted ? copy.untrusted : null;

  if (approved.length === 0 && team.fundingReturns.length === 0) {
    return (
      <Card>
        <FundingSectionHeader level={2} title={copy.emptyTitle} description={copy.emptyBody} />
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <Card className="space-y-4 p-4 shadow-none sm:px-6">
        <FundingSectionHeader level={2} title={copy.title} description={copy.description} />
        <div className="grid gap-3 sm:grid-cols-3">
          <FundingMetric
            label={copy.summary.claimableUsd}
            value={team.financialData.status === "available" && team.fundingSummary.claimableUsd !== null
              ? formatTeamsUsd(team.fundingSummary.claimableUsd)
              : teamsCopy.financialData.unavailableValue}
          />
          <FundingMetric
            label={copy.summary.refundableUsd}
            value={team.financialData.status === "available" && team.fundingSummary.refundableUsd !== null
              ? formatTeamsUsd(team.fundingSummary.refundableUsd)
              : teamsCopy.financialData.unavailableValue}
          />
          <FundingMetric label={copy.summary.state} value={copy.summaryStates[team.fundingSummary.state]} />
        </div>

        {(hasClaims || hasReturns || untrusted) && (
          <div className="grid gap-3 empty:hidden sm:grid-cols-2">
            {(hasClaims || untrusted) && !viewer?.canClaimFunding && (
              <DisabledAction body={blockedReason ?? copy.claimForm.disabledPermission} cta={copy.claimForm.disabledPermissionCta} />
            )}
            {(hasReturns || untrusted) && !viewer?.canReturnFunding && (
              <DisabledAction body={blockedReason ?? copy.returnForm.disabledPermission} cta={copy.returnForm.disabledPermissionCta} />
            )}
          </div>
        )}

        <ul className="divide-y divide-border border-t border-border">
          {[...current, ...other].map((approval) => {
            const status = copy.statuses[approval.status];
            const canClaim = viewer?.canClaimFunding && isTeamsFundingApprovalClaimable(approval, currentPeriod);
            const canReturn = viewer?.canReturnFunding && isTeamsFundingApprovalReturnable(approval, currentPeriod);
            const active = selection?.id === approval.id ? selection.action : null;
            const formId = `teams-funding-${approval.idx}`;
            const pending = isTeamsTxPending(txState);
            return (
              <li key={approval.id} className="min-w-0 space-y-3 py-4">
                <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_auto]">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold">{copy.approval(approval.idx)} · {approval.symbol}</h3>
                      <Badge variant={status.variant}>{status.label}</Badge>
                    </div>
                    <p className="text-sm text-text-secondary">{getApprovalScopeText(approval, currentPeriod)}</p>
                    <p className="text-sm text-text-secondary">{getApprovalFlowText(approval)}</p>
                  </div>
                  <div className="space-y-1">
                    <FundingMetric
                      label={copy.headers.unclaimed}
                      value={formatUnclaimedAllocation(approval)}
                    />
                    {isTeamsFundingApprovalReturnable(approval, currentPeriod) && (
                      <p className="text-sm text-text-secondary">
                        {copy.aggregate(formatTeamsTokenAmount(getReturnableInputAmount(approval), approval.symbol))}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 lg:justify-end">
                    {(["claim", "return"] as const).map((action) => {
                      if (!(action === "claim" ? canClaim : canReturn)) return null;
                      const expanded = active === action;
                      return (
                        <Button
                          key={action}
                          className="h-auto min-h-11 px-4 py-2"
                          variant={expanded ? "primary" : "secondary"}
                          aria-label={copy.actions[action].label(approval.idx)}
                          aria-expanded={expanded}
                          aria-controls={expanded ? formId : undefined}
                          disabled={pending}
                          onClick={() => {
                            setSelection(expanded ? null : { id: approval.id, action });
                          }}
                        >
                          {copy.actions[action].text}
                        </Button>
                      );
                    })}
                  </div>
                </div>
                <details>
                  <summary className="w-fit cursor-pointer py-3 text-sm font-medium text-text-secondary hover:text-text-primary">
                    {copy.details}
                  </summary>
                  <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                    <div>
                      <p className="mb-1 text-text-secondary">{copy.headers.token}</p>
                      <AddressLink address={approval.tokenAddress} variant="compact" />
                    </div>
                    <div>
                      <p className="mb-1 text-text-secondary">{copy.headers.recipient}</p>
                      {approval.recipient ? (
                        <AddressLink address={approval.recipient} variant="compact" />
                      ) : copy.recipientMissing}
                    </div>
                    <FundingMetric label={copy.headers.totalApproved} value={formatApprovalAmount(approval.totalApproved, approval.symbol)} />
                    <div>
                      <FundingMetric label={copy.headers.used} value={formatApprovalAmount(approval.used, approval.symbol)} />
                      {team.financialData.status === "available" && approval.claimedCostUsd !== null && (
                        <p className="text-sm text-text-secondary">{formatTeamsUsd(approval.claimedCostUsd)}</p>
                      )}
                    </div>
                  </div>
                </details>
                {receipt?.id === approval.id && (
                  <MessageBox tone="success" role="status">{receipt.message}</MessageBox>
                )}
                {active && (active === "claim" ? canClaim : canReturn) && (
                  <div id={formId} className="max-w-2xl space-y-4 border-l-2 border-border px-4 py-2">
                    <FundingEditor
                      key={[active, approval.tokenAddress, approval.recipient].join(":")}
                      {...props}
                      action={active}
                      approval={approval}
                      onSuccess={(message) => setReceipt({ id: approval.id, message })}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
      <Card className="min-w-0 space-y-3 p-4 shadow-none sm:px-6">
        <div>
          <h2 className="text-lg font-semibold">
            {teamsCopy.funding.history.title}
          </h2>
        </div>

        {team.fundingReturns.length === 0 ? (
          <p className="text-sm text-text-secondary">{teamsCopy.funding.history.empty}</p>
        ) : (
          <div className="space-y-2">
            {team.fundingReturns.map((entry) => (
              <div
                key={entry.id}
                className="min-w-0"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-1">
                    <p className="text-sm text-text-secondary">
                      {teamsCopy.funding.history.record}
                    </p>
                    {entry.txHash ? (
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <TransactionLink
                          hash={entry.txHash}
                          variant="compact"
                        />
                        {entry.logIndex !== undefined ? (
                          <span className="font-number text-xs text-text-secondary">
                            {teamsCopy.funding.history.logIndex(entry.logIndex)}
                          </span>
                        ) : null}
                      </div>
                    ) : (
                      <p className="text-sm font-medium text-text-secondary">
                        {teamsCopy.funding.history.localRecord}
                      </p>
                    )}
                  </div>
                  <p className="font-number text-sm font-bold text-text-primary">
                    {team.financialData.status === "available" &&
                    entry.refundValueUsd !== null
                      ? formatTeamsUsd(entry.refundValueUsd)
                      : teamsCopy.financialData.unavailableValue}
                  </p>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-text-secondary">
                  <span>{formatApprovalAmount(entry.amount, entry.symbol)}</span>
                  <span>{teamsCopy.funding.history.period(entry.period)}</span>
                  <span>{teamsCopy.funding.history.approval(entry.approvalIdx)}</span>
                  <span>{teamsCopy.funding.history.returnedBy}:</span>
                  <AddressLink
                    address={entry.returnedBy}
                    variant="compact"
                  />
                  <UtcTime timestamp={entry.createdAt} format="date" />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function FundingEditor({
  team,
  viewer,
  currentPeriod,
  onUpdateTeam,
  onClaimFunding,
  onReturnFunding,
  onApproveFundingReturn,
  txState,
  approval,
  action,
  onSuccess,
}: FundingApprovalsTableProps & {
  approval: FundingApproval;
  action: FundingAction;
  onSuccess: (message: string) => void;
}) {
  const selectedClaimApproval = action === "claim" ? approval : null;
  const selectedReturnApproval = action === "return" ? approval : null;
  const [claimRecipient, setClaimRecipient] = useState(approval.recipient ?? viewer?.address ?? "");
  const [claimAmount, setClaimAmount] = useState("");
  const [returnAmount, setReturnAmount] = useState("");
  const [claimErrors, setClaimErrors] = useState<ClaimErrors>(EMPTY_CLAIM_ERRORS);
  const [returnAmountError, setReturnAmountError] = useState<string | null>(null);
  const liveClaimMode = Boolean(onClaimFunding);
  const liveReturnMode = Boolean(onReturnFunding);
  const claimAmountRaw = selectedClaimApproval
    ? parsePositiveTeamsTokenAmountRaw(claimAmount, selectedClaimApproval.decimals)
    : null;
  const returnAmountRaw = selectedReturnApproval
    ? parsePositiveTeamsTokenAmountRaw(
        returnAmount,
        selectedReturnApproval.decimals
      )
    : null;
  const returnTokenBalance = useTokenBalance(
    (selectedReturnApproval?.tokenAddress ?? ZERO_ADDRESS) as Address,
    viewer?.address as Address | null | undefined
  );
  const returnAvailableBalance = returnTokenBalance.isError ? undefined : returnTokenBalance.data;
  const hasReturnAvailableBalance = returnAvailableBalance !== undefined;
  const returnExceedsAvailableBalance =
    liveReturnMode &&
    hasReturnAvailableBalance &&
    returnAmountRaw !== null &&
    returnAmountRaw > returnAvailableBalance;
  const returnAllowance = useTokenAllowance(
    (selectedReturnApproval?.tokenAddress ?? ZERO_ADDRESS) as Address,
    team.address as Address
  );
  const spendUnavailable = liveReturnMode && !canVerifySpend(returnTokenBalance, returnAllowance);
  const returnNeedsApproval =
    liveReturnMode &&
    returnAmountRaw !== null &&
    !returnExceedsAvailableBalance &&
    !spendUnavailable &&
    returnAllowance.data !== undefined &&
    returnAllowance.data < returnAmountRaw;
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const isTxPending = isTeamsTxPending(txState) || (hasSubmitted && txState?.status === "pending");
  function changeClaimAmount(value: string) {
    setHasSubmitted(false);
    setClaimAmount(value);
    setClaimErrors((current) => ({ ...current, amount: null }));
  }
  function changeReturnAmount(value: string) {
    setHasSubmitted(false);
    setReturnAmount(value);
    setReturnAmountError(null);
  }

  return selectedClaimApproval ? (
    <>
      <FundingSectionHeader title={teamsCopy.funding.claimForm.title} description={teamsCopy.funding.claimForm.description} />
      <div className="space-y-2">
        <label
          htmlFor="teams-claim-recipient"
          className="text-sm font-medium text-text-secondary"
        >
          {teamsCopy.funding.claimForm.recipient}
        </label>
        <input
          id="teams-claim-recipient"
          type="text"
          value={claimRecipient}
          disabled={isTxPending}
          aria-invalid={Boolean(claimErrors.recipient)}
          aria-describedby={claimErrors.recipient ? "teams-claim-error" : undefined}
          onChange={(event) => {
            setHasSubmitted(false);
            setClaimRecipient(event.target.value);
            setClaimErrors((current) => ({ ...current, recipient: null }));
          }}
          placeholder={teamsCopy.funding.claimForm.recipientPlaceholder}
          className={cn(
            "w-full rounded-box border bg-app px-4 py-3 text-base text-text-primary outline-none transition-colors",
            claimErrors.recipient
              ? "border-red-500"
              : "border-border focus:border-text-primary"
          )}
        />
        <FieldError error={claimErrors.recipient} />
      </div>

      <div className="space-y-2">
        <label
          htmlFor="teams-claim-amount"
          className="text-sm font-medium text-text-secondary"
        >
          {teamsCopy.funding.claimForm.amount}
        </label>
        <AmountInput
          id="teams-claim-amount"
          value={claimAmount}
          disabled={isTxPending}
          onChange={changeClaimAmount}
          tokenSymbol={selectedClaimApproval.symbol}
          onMaxClick={() =>
            changeClaimAmount(
              formatInputAmount(
                BigInt(selectedClaimApproval.claimableRaw),
                selectedClaimApproval.decimals
              )
            )
          }
          maxLabel={`${teamsCopy.funding.claimForm.maxLabel}: ${formatApprovalAmount(selectedClaimApproval.claimable, selectedClaimApproval.symbol)}`}
          error={claimErrors.amount ?? undefined}
        />
      </div>

      <MessageBox tone="neutral">
        {getClaimHelperText(selectedClaimApproval, currentPeriod)}
      </MessageBox>

      {claimAmountRaw !== null && ADDRESS_PATTERN.test(claimRecipient.trim()) && claimRecipient.trim() !== ZERO_ADDRESS && (
        <TeamsSpendReview
          label={teamsCopy.spend.claim}
          address={claimRecipient.trim()}
          amount={formatInputAmount(claimAmountRaw, approval.decimals) + " " + approval.symbol}
        />
      )}
      <Button
        onClick={() => {
          void handleClaim();
        }}
        className="w-full"
        disabled={isTxPending}
        isLoading={isTxPending}
      >
        {teamsCopy.funding.claimForm.submit}
      </Button>
      {hasSubmitted && <TeamsTransactionFeedback state={txState} />}
    </>
  ) : selectedReturnApproval ? (
    <>
      <FundingSectionHeader title={teamsCopy.funding.returnForm.title} description={teamsCopy.funding.returnForm.description} />
      <div className="grid gap-3 sm:grid-cols-2">
        <FundingMetric
          label={teamsCopy.funding.returnForm.averagePrice}
          value={team.financialData.status === "available" ? getAveragePriceLabel(selectedReturnApproval) : teamsCopy.financialData.unavailableValue}
        />
        <FundingMetric
          label={teamsCopy.funding.returnForm.estimate}
          value={team.financialData.status === "available" ? formatReturnEstimate(selectedReturnApproval, returnAmount) : teamsCopy.financialData.unavailableValue}
        />
      </div>

      <div className="space-y-2">
        <label
          htmlFor="teams-return-amount"
          className="text-sm font-medium text-text-secondary"
        >
          {teamsCopy.funding.returnForm.amount}
        </label>
        <AmountInput
          id="teams-return-amount"
          value={returnAmount}
          disabled={isTxPending}
          onChange={changeReturnAmount}
          tokenSymbol={selectedReturnApproval.symbol}
          onMaxClick={() =>
            changeReturnAmount(
              getReturnMaxInputAmount(
                selectedReturnApproval,
                liveReturnMode ? returnAvailableBalance : undefined
              )
            )
          }
          maxLabel={getReturnMaxLabel(
            selectedReturnApproval,
            liveReturnMode ? returnAvailableBalance : undefined
          )}
          error={
            returnAmountError ??
            (returnExceedsAvailableBalance
              ? teamsCopy.funding.returnForm.errors.amountExceedsBalance
              : undefined)
          }
        />
      </div>

      <MessageBox tone="neutral">{teamsCopy.funding.returnForm.note}</MessageBox>
      {liveReturnMode && (
        <TeamsSpendStatus balance={returnTokenBalance} allowance={returnAllowance} />
      )}
      {returnAmountRaw !== null && (
        <TeamsSpendReview
          label={teamsCopy.spend.returned}
          address={team.address}
          amount={formatInputAmount(returnAmountRaw, approval.decimals) + " " + approval.symbol}
        />
      )}
      {returnNeedsApproval && <p className="text-sm text-text-secondary">{teamsCopy.funding.returnForm.approvalHint}</p>}

      <Button
        onClick={() => {
          void handleReturn();
        }}
        className="w-full"
        disabled={
          isTxPending ||
          returnExceedsAvailableBalance ||
          spendUnavailable
        }
        isLoading={isTxPending}
      >
        {returnNeedsApproval
          ? teamsCopy.funding.returnForm.approve
          : teamsCopy.funding.returnForm.submit}
      </Button>
      {hasSubmitted && <TeamsTransactionFeedback state={txState} />}
    </>
  ) : null;

  async function handleClaim() {
    if (!selectedClaimApproval || !viewer?.canClaimFunding) {
      return;
    }

    const recipient = claimRecipient.trim();
    const nextErrors: ClaimErrors = {
      recipient: null,
      amount: null,
    };

    if (!recipient) {
      nextErrors.recipient = teamsCopy.funding.claimForm.errors.recipientRequired;
    } else if (!ADDRESS_PATTERN.test(recipient) || recipient === ZERO_ADDRESS) {
      nextErrors.recipient = teamsCopy.funding.claimForm.errors.recipientInvalid;
    }

    const amountError = validateAmount(
      claimAmount,
      BigInt(selectedClaimApproval.claimableRaw),
      selectedClaimApproval.decimals,
      teamsCopy.funding.claimForm.errors.amountRequired,
      teamsCopy.funding.claimForm.errors.amountInvalid,
      teamsCopy.funding.claimForm.errors.amountExceeds
    );

    if (nextErrors.recipient || amountError) {
      setClaimErrors({
        recipient: nextErrors.recipient,
        amount: amountError,
      });
      return;
    }

    if (liveClaimMode && onClaimFunding) {
      setHasSubmitted(true);
      const submitted = await onClaimFunding(
        team,
        selectedClaimApproval,
        claimAmount,
        recipient
      );
      if (!submitted) return;
      onSuccess(teamsCopy.funding.claimForm.success(
          formatTeamsAmount(claimAmount),
          selectedClaimApproval.symbol,
          selectedClaimApproval.idx,
          formatAddress(recipient)
        ));
      setClaimAmount("");
      setClaimErrors(EMPTY_CLAIM_ERRORS);
      return;
    }

    const nextTeam = applyMockTeamsFundingClaim(
      team,
      {
        approvalId: selectedClaimApproval.id,
        amount: claimAmount,
        recipient,
      },
      currentPeriod
    );

    onUpdateTeam(nextTeam);
    onSuccess(teamsCopy.funding.claimForm.success(
        formatTeamsAmount(claimAmount),
        selectedClaimApproval.symbol,
        selectedClaimApproval.idx,
        formatAddress(recipient)
      ));
    setClaimAmount("");
    setClaimErrors(EMPTY_CLAIM_ERRORS);
  }

  async function handleReturn() {
    if (!selectedReturnApproval || !viewer?.canReturnFunding || !viewer.address || spendUnavailable) {
      return;
    }

    const amountError = validateAmount(
      returnAmount,
      getTeamsFundingReturnableRaw(selectedReturnApproval),
      selectedReturnApproval.decimals,
      teamsCopy.funding.returnForm.errors.amountRequired,
      teamsCopy.funding.returnForm.errors.amountInvalid,
      teamsCopy.funding.returnForm.errors.amountExceeds
    );

    if (amountError || returnAmountRaw === null) {
      setReturnAmountError(amountError);
      return;
    }

    if (returnExceedsAvailableBalance) {
      setReturnAmountError(teamsCopy.funding.returnForm.errors.amountExceedsBalance);
      return;
    }

    if (liveReturnMode && onReturnFunding) {
      setHasSubmitted(true);
      if (returnNeedsApproval) {
        if (!onApproveFundingReturn) {
          return;
        }
        const approved = await onApproveFundingReturn(
          team,
          selectedReturnApproval,
          returnAmount
        );
        if (!approved) return;
        await returnAllowance.refetch();
        return;
      }

      const submitted = await onReturnFunding(
        team,
        selectedReturnApproval,
        returnAmount
      );
      if (!submitted) return;
      await returnTokenBalance.refetch();
      onSuccess(teamsCopy.funding.returnForm.success(
          formatTeamsAmount(returnAmount),
          selectedReturnApproval.symbol,
          selectedReturnApproval.idx,
          formatReturnEstimate(selectedReturnApproval, returnAmount)
        ));
      setReturnAmount("");
      setReturnAmountError(null);
      return;
    }

    const nextTeam = applyMockTeamsFundingReturn(team, {
      approvalId: selectedReturnApproval.id,
      amount: returnAmount,
      returnedBy: viewer.address,
      currentPeriod,
    });

    onUpdateTeam(nextTeam);
    onSuccess(teamsCopy.funding.returnForm.success(
        formatTeamsAmount(returnAmount),
        selectedReturnApproval.symbol,
        selectedReturnApproval.idx,
        formatReturnEstimate(selectedReturnApproval, returnAmount)
      ));
    setReturnAmount("");
    setReturnAmountError(null);
  }
}

function FundingSectionHeader({
  level = 3,
  title,
  description,
}: {
  level?: 2 | 3;
  title: string;
  description: string;
}) {
  return (
    <div className="space-y-1">
      {level === 2 ? (
        <h2 className="text-xl font-bold text-text-primary">{title}</h2>
      ) : (
        <h3 className="text-xl font-bold text-text-primary">{title}</h3>
      )}
      <p className="text-sm leading-6 text-text-secondary">{description}</p>
    </div>
  );
}

function FundingMetric({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <div className="min-w-0">
      <p className="text-sm font-medium text-text-secondary">
        {label}
      </p>
      <p className="mt-1 font-number text-base font-semibold text-text-primary">{value}</p>
    </div>
  );
}

function DisabledAction({ body, cta }: { body: string; cta: string }) {
  const descriptionId = useId();

  return (
    <div className="space-y-3">
      <div id={descriptionId}>
        <MessageBox tone="neutral">{body}</MessageBox>
      </div>
      <Button disabled className="h-auto min-h-11 w-full py-2" aria-describedby={descriptionId}>
        {cta}
      </Button>
    </div>
  );
}

function MessageBox({
  children,
  tone,
  role,
}: {
  children: string;
  tone: "success" | "neutral" | "error";
  role?: "status" | "alert";
}) {
  return (
    <div
      role={role}
      className={cn(
        "rounded-box border px-4 py-3 text-sm",
        tone === "success"
          ? "border-green-200 bg-green-50 text-green-900"
          : tone === "error"
            ? "border-red-200 bg-red-50 text-red-900"
          : "border-border bg-app text-text-secondary"
      )}
    >
      {children}
    </div>
  );
}

function FieldError({ error }: { error: string | null }) {
  if (!error) {
    return null;
  }

  return (
    <p id="teams-claim-error" className="text-sm font-medium text-red-600" role="alert">
      {error}
    </p>
  );
}

function formatApprovalAmount(amount: string, symbol: string) {
  return `${formatTeamsAmount(amount)} ${symbol}`;
}

function formatUnclaimedAllocation(approval: FundingApproval) {
  const amountRaw = BigInt(approval.amountRaw);
  const usedRaw = BigInt(approval.usedRaw);
  const unclaimedRaw = amountRaw > usedRaw ? amountRaw - usedRaw : 0n;
  return `${formatTokenAmount(unclaimedRaw, approval.decimals)} ${approval.symbol}`;
}

function getReturnMaxInputAmount(
  approval: FundingApproval,
  availableBalance: bigint | undefined
) {
  const decimals = approval.decimals;
  const returnableRaw = getReturnableAmountRaw(approval);
  if (
    availableBalance === undefined ||
    availableBalance >= returnableRaw
  ) {
    return getReturnableInputAmount(approval);
  }

  return formatInputAmount(availableBalance, decimals);
}

function getReturnMaxLabel(
  approval: FundingApproval,
  availableBalance: bigint | undefined
) {
  if (availableBalance === undefined) {
    return `${teamsCopy.funding.returnForm.maxLabel}: ${formatApprovalAmount(
      getReturnableInputAmount(approval),
      approval.symbol
    )}`;
  }

  return `${teamsCopy.funding.returnForm.balanceLabel}: ${formatTokenAmount(
    availableBalance,
    approval.decimals
  )} ${approval.symbol}`;
}

function getReturnableInputAmount(approval: FundingApproval) {
  const returnableRaw = getReturnableAmountRaw(approval);
  return formatInputAmount(returnableRaw, approval.decimals);
}

function getReturnableAmountRaw(approval: FundingApproval) {
  return getTeamsFundingReturnableRaw(approval);
}

function getApprovalScopeText(approval: FundingApproval, currentPeriod: number) {
  if (approval.status === "expired") {
    return teamsCopy.funding.periodScope.expired(approval.approvedPeriod);
  }

  if (approval.status === "scheduled") {
    return teamsCopy.funding.periodScope.future(approval.approvedPeriod);
  }

  if (approval.status === "current-unavailable") {
    return teamsCopy.funding.periodScope.currentUnavailable(
      approval.approvedPeriod
    );
  }

  if (approval.status === "fully-used") {
    return teamsCopy.funding.periodScope.spent(approval.approvedPeriod);
  }

  if (approval.approvedPeriod === currentPeriod) {
    return teamsCopy.funding.periodScope.currentPeriod(approval.approvedPeriod);
  }

  return teamsCopy.funding.periodScope.currentPeriod(approval.approvedPeriod);
}

function getApprovalFlowText(approval: FundingApproval) {
  if (approval.status === "expired") {
    return teamsCopy.funding.flow.expired;
  }

  if (approval.status === "scheduled") {
    return teamsCopy.funding.flow.future;
  }

  if (approval.status === "current-unavailable") {
    return teamsCopy.funding.flow.currentUnavailable;
  }

  if (approval.status === "fully-used") {
    return teamsCopy.funding.flow.spent;
  }

  return approval.streamDurationDays > 0
    ? teamsCopy.funding.flow.vestingWindow(
        formatFundingDuration(approval.streamDurationDays)
      )
    : teamsCopy.funding.flow.immediate;
}

function getClaimHelperText(approval: FundingApproval, currentPeriod: number) {
  if (approval.status === "expired") {
    return teamsCopy.funding.claimForm.helpers.expired;
  }

  if (approval.status === "scheduled") {
    return teamsCopy.funding.claimForm.helpers.future;
  }

  if (approval.status === "current-unavailable") {
    return teamsCopy.funding.claimForm.helpers.currentUnavailable;
  }

  if (approval.status === "fully-used") {
    return teamsCopy.funding.claimForm.helpers.spent;
  }

  if (approval.approvedPeriod === currentPeriod) {
    return approval.streamDurationDays > 0
      ? teamsCopy.funding.claimForm.helpers.vestingWindow(
          formatFundingDuration(approval.streamDurationDays)
        )
      : teamsCopy.funding.claimForm.helpers.immediate;
  }

  return teamsCopy.funding.claimForm.helpers.expired;
}

function formatFundingDuration(durationDays: number) {
  const totalMinutes = durationDays * 24 * 60;
  if (totalMinutes < 1) {
    return "<1 minute";
  }

  const remainingMinutes = Math.max(
    1,
    Math.floor(totalMinutes + Number.EPSILON)
  );
  const days = Math.floor(remainingMinutes / (24 * 60));
  const hours = Math.floor((remainingMinutes % (24 * 60)) / 60);
  const minutes = remainingMinutes % 60;
  const parts = [
    formatDurationPart(days, "day"),
    formatDurationPart(hours, "hour"),
    formatDurationPart(minutes, "minute"),
  ].filter((part): part is string => part !== null);

  return parts.join(" ");
}

function formatDurationPart(value: number, unit: string) {
  if (value === 0) return null;
  return `${value} ${unit}${value === 1 ? "" : "s"}`;
}

function validateAmount(
  rawAmount: string,
  maxAmountRaw: bigint,
  decimals: number,
  requiredMessage: string,
  invalidMessage: string,
  exceedsMessage: string
) {
  if (!rawAmount.trim()) {
    return requiredMessage;
  }

  const amount = parsePositiveTeamsTokenAmountRaw(rawAmount, decimals);
  if (amount === null) {
    return invalidMessage;
  }

  if (amount > maxAmountRaw) {
    return exceedsMessage;
  }

  return null;
}

function getAveragePriceLabel(approval: FundingApproval) {
  const resolvedUnitPriceUsd =
    resolveTeamsFundingUnitPriceDecimalUsd(approval);
  if (resolvedUnitPriceUsd === null) {
    return "Unavailable";
  }

  return formatTeamsUsd(resolvedUnitPriceUsd, 2);
}

function formatReturnEstimate(approval: FundingApproval, amount: string) {
  const averagePrice =
    resolveTeamsFundingUnitPriceDecimalUsd(approval);
  const estimate =
    averagePrice === null
      ? null
      : multiplyTeamsDecimalsToFixed(amount, averagePrice, 2);

  if (!estimate || estimate === "0" || estimate === "0.00") {
    return teamsCopy.financialData.unavailableValue;
  }

  return formatTeamsUsd(estimate, 2);
}
