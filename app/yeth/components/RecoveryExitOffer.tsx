import { Button } from "@/components/ui/Button";
import { formatRecoveryPercent as pct } from "@/lib/clients/yeth/recovery/format";
import { countdown, recoveryTarget } from "@/lib/clients/yeth/recovery/decisions";
import { exitPlan, type exitOffer, type ExitMode } from "@/lib/clients/yeth/recovery/journey";
import type { RecoverySnapshot } from "@/lib/clients/yeth/recovery/types";
import { recoveryCopy as copy, recoveryDecisionCopy as words, recoveryPolishCopy as text, recoveryProductionCopy as live } from "../messages";
import { amount } from "./recovery-amount";

type Offer = ReturnType<typeof exitOffer>;
type ChoiceProps = {
  offer: Offer;
  snapshot: RecoverySnapshot;
  mode: ExitMode;
  onMode: (mode: ExitMode) => void;
  busy: boolean;
};

function ExitChoices({ offer, snapshot, mode, onMode, busy }: ChoiceProps) {
  if (!offer.quote || offer.coversPosition) return null;
  const full = exitPlan(snapshot, offer.quote, "complete");
  return <fieldset disabled={busy} className="min-w-0 border-b border-border p-4 md:p-5">
    <legend className="float-left mb-3 w-full text-base font-semibold">{text.chooseExit}</legend>
    <div className="clear-both grid gap-3 md:grid-cols-2">
      {(["complete", "auction"] as const).map(value => {
        const complete = value === "complete";
        return <label key={value} className={"flex cursor-pointer items-start gap-3 rounded-box border-2 p-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-tokyo-600 has-[:focus-visible]:ring-offset-2 md:p-4 " + (mode === value ? "border-tokyo-600 bg-tokyo-600/5" : "border-border hover:border-text-tertiary")}>
          <input type="radio" name="exit-mode" value={value} checked={mode === value} onChange={() => onMode(value)} aria-labelledby={"choice-" + value} aria-describedby={"choice-note-" + value} className="mt-1 size-5 shrink-0 accent-tokyo-600" />
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-2">
              <strong id={"choice-" + value}>{complete ? text.exitFully : text.auctionOnly}</strong>
              {complete && <span className="rounded bg-tokyo-100 px-2 py-1 text-xs font-medium text-tokyo-900">{text.recommended}</span>}
            </span>
            <span id={"choice-note-" + value} className="mt-1 block text-sm leading-relaxed text-text-secondary">
              <span className="block font-number font-semibold text-text-primary">{text.payout(amount(complete ? full.payout : offer.quote!.weth))}</span>
              {complete ? text.fullChoice : text.partialChoice(pct(offer.positionFraction), pct(1 - offer.positionFraction))}
            </span>
          </span>
        </label>;
      })}
    </div>
  </fieldset>;
}

export function RecoveryExitOffer({ disabled, reviewing, onReview, ...choice }: ChoiceProps & {
  disabled: boolean;
  reviewing: boolean;
  onReview: () => void;
}) {
  const { snapshot: s, offer } = choice;
  const { quote, partial, rate, holdYears, holdTarget } = offer;
  const compare = quote && !offer.coversPosition;
  const limited = s.live?.maxRedeem != null && !partial && s.live.maxRedeem < offer.remainingShares;
  const auctionState = s.auction.kickedAt === 0 ? copy.auction.waiting : s.auction.remainingWeth === 0n ? copy.auction.empty : copy.auction.ended;
  const holdEstimate = holdYears !== null && holdTarget !== null
    ? text.holdFor(words.time(holdYears), pct(holdTarget))
    : s.live && recoveryTarget(s, 100).status === "outside-claim" ? live.targetBelowClaim : text.holdUnknown;
  return <section aria-labelledby="exit-heading" className="min-w-0 rounded-box border border-border bg-surface [overflow-wrap:anywhere]">
    <ExitChoices {...choice} />
    <div className="grid gap-5 p-4 md:grid-cols-[1.4fr_1fr] md:gap-6 md:p-6">
      <div className="min-w-0">
        {!compare && !limited && <span className="mb-2 inline-flex rounded bg-tokyo-100 px-2 py-1 text-xs font-medium text-tokyo-900">{text.recommendFull}</span>}
        <h2 id="exit-heading" className="text-sm font-medium text-text-secondary">{!quote ? text.vaultPayout : partial || !compare ? text.auctionPayout : text.auctionAndVault}</h2>
        <p data-testid="exit-payout" className="my-2 font-number text-[clamp(1.5rem,9vw,2.5rem)] font-bold leading-tight tracking-tight">{amount(offer.payout)} WETH</p>
        <p data-testid="exit-scope" className="font-medium">{partial ? text.portion(pct(offer.soldFraction)) : text.entireClaim}</p>
        {rate !== null && <p className="mt-1 text-sm text-text-secondary">
          {partial ? text.receivePartial : text.receiveToday} <strong data-testid="exit-rate" className="font-number text-text-primary">{pct(rate)}</strong>
        </p>}
        {quote && compare && <p className="mt-1 text-sm text-text-secondary">
          {partial ? text.keepValue(amount(offer.remainingValue)) : text.fullValue(amount(quote.weth), amount(offer.remainingValue))}
        </p>}
        <p className="mt-2 text-sm text-text-secondary">{text.scopeRisk}</p>
        {limited && <p role="status" className="mt-2 text-sm font-medium">{text.vaultLimit}</p>}
      </div>
      <div className="min-w-0 rounded-box bg-surface-secondary p-4 text-sm max-md:order-last">
        <h3 className="font-semibold">{text.hold}</h3>
        <p data-testid="hold-comparison" className="mt-2 font-medium">{holdEstimate}</p>
        {partial && <p className="mt-1 text-text-secondary">{text.holdScope}</p>}
        <p className="mt-2 leading-relaxed text-text-secondary">{text.holdRisk}</p>
      </div>
      {quote ? <div className="flex flex-col justify-center gap-1 text-sm text-text-secondary md:col-start-2 md:row-start-2" aria-live="off">
        <span>{words.sharedAvailable}: {amount(s.auction.remainingWeth, 2)} WETH</span>
        <span>{offer.nextEvent === "end" ? words.ends : words.nextStep} <time data-testid="auction-timer" className="font-number tabular-nums">{countdown(offer.nextEventIn)}</time></span>
        <span>{text.auctionRisk}</span>
      </div> : !offer.active && <p className="self-center text-sm text-text-secondary md:col-start-2 md:row-start-2">{auctionState}</p>}
      <Button variant="yeth" className="h-auto min-h-12 w-full self-center whitespace-normal py-3 md:col-start-1 md:row-start-2" disabled={disabled || choice.busy} isLoading={reviewing} onClick={onReview}>
        {!quote ? words.exitAction : partial ? text.reviewPartial : text.reviewFull}
      </Button>
    </div>
  </section>;
}
