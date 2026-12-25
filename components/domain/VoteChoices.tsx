import { useId } from "react";
import { cn } from "@/lib/cn";

type Choice = "yea" | "nay";

type Props = {
  direction: Choice | null;
  onSelect: (choice: Choice) => void;
  disabled: boolean;
  labels: { chooseDirection: string; yea: string; nay: string; selected: string };
};

export function VoteChoices({ direction, onSelect, disabled, labels }: Props) {
  const groupName = useId();
  return (
    <fieldset disabled={disabled} className="space-y-2">
      <legend className="text-pretty text-sm font-bold text-text-secondary">
        {labels.chooseDirection}
      </legend>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,5.5rem),1fr))] gap-2">
        {(["yea", "nay"] as const).map((choice) => (
          <label
            key={choice}
            className={cn(
              "flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-box border px-2 text-sm font-bold transition-[background-color,border-color,color,scale] duration-150 ease-out focus-within:ring-2 focus-within:ring-text-primary focus-within:ring-offset-2 focus-within:ring-offset-surface active:scale-[0.96] motion-reduce:transition-none motion-reduce:active:scale-100",
              direction === choice
                ? "border-yearn-blue bg-blue-50 text-blue-950 dark:bg-blue-950/40 dark:text-blue-100"
                : "border-border bg-surface hover:bg-surface-secondary",
              disabled && "cursor-not-allowed opacity-50"
            )}
          >
            <input
              type="radio"
              className="size-4 accent-yearn-blue"
              name={groupName}
              value={choice}
              checked={direction === choice}
              onChange={() => onSelect(choice)}
            />
            <span>
              {choice === "yea" ? labels.yea : labels.nay}
            </span>
            {direction === choice ? (
              <span className="sr-only">{labels.selected}</span>
            ) : null}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
