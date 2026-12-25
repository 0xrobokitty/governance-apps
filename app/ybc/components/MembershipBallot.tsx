"use client";

import { useState } from "react";
import { VoteChoices } from "@/components/domain/VoteChoices";
import { Button } from "@/components/ui/Button";
import { Modal } from "@/components/ui/Modal";
import type { YbcProposalRecord, YbcVoteChoice } from "@/lib/clients/ybc";
import { ybcCopy } from "../messages";

type Props = {
  proposal: YbcProposalRecord;
  targetLabel: string;
  weight: string;
  disabled: boolean;
  onVote: (choice: YbcVoteChoice) => void;
};

export function MembershipBallot({ proposal, targetLabel, weight, disabled, onVote }: Props) {
  const copy = ybcCopy.proposal;
  const [choice, setChoice] = useState<YbcVoteChoice | null>(null);
  const [review, setReview] = useState(false);

  return (
    <div className="w-full space-y-3">
      <VoteChoices disabled={disabled} labels={copy} direction={choice} onSelect={setChoice} />
      <Button className="h-auto min-h-11 w-full py-2" disabled={!choice || disabled} onClick={() => setReview(true)}>
        {copy.review}
      </Button>
      <Modal isOpen={review} onClose={() => setReview(false)} fitVisualViewport title={copy.confirm}>
        {choice && (
          <div className="space-y-4 [overflow-wrap:anywhere]">
            <div>
              <p className="text-sm text-text-secondary">{proposal.id}</p>
              <p className="text-lg font-semibold">{copy.title(proposal.type, targetLabel)}</p>
              <p className="mt-1 font-number text-sm">{proposal.targetAccount}</p>
            </div>
            <p className="text-lg font-semibold">{choice === "yea" ? copy.support : copy.oppose}</p>
            <p className="text-sm">{copy.currentWeight} <span className="font-number">{weight}</span></p>
            <p className="text-pretty text-sm text-text-secondary">{copy.once}</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => setReview(false)}>{copy.back}</Button>
              <Button disabled={disabled} onClick={() => {
                setReview(false);
                onVote(choice);
              }}>{choice === "yea" ? copy.voteYea : copy.voteNay}</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
