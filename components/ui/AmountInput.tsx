import * as React from "react";
import { cn } from "@/lib/cn";

const AMOUNT_INPUT_PATTERN = /^\d*\.?\d*$/;

interface AmountInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "onChange"> {
  value: string;
  onChange: (val: string) => void;
  onMaxClick?: () => void;
  maxLabel?: string;
  tokenSymbol?: string;
  error?: string;
}

export const AmountInput = React.forwardRef<HTMLInputElement, AmountInputProps>(
  (
    {
      className,
      value,
      onChange,
      onMaxClick,
      maxLabel,
      tokenSymbol,
      error,
      disabled,
      id,
      name,
      ...props
    },
    ref
  ) => {
    const generatedId = React.useId();
    const inputId = id ?? `amount-${generatedId.replaceAll(":", "")}`;
    const inputName = name ?? inputId;

    return (
      <div className="min-w-0 w-full">
        <div
          className={cn(
            "relative flex min-w-0 items-center rounded-box border bg-surface-secondary transition-colors",
            error
              ? "border-red-500"
              : "border-transparent focus-within:border-text-primary",
            disabled && "opacity-60 cursor-not-allowed",
            className
          )}
        >
          <input
            ref={ref}
            id={inputId}
            name={inputName}
            type="text"
            inputMode="decimal"
            placeholder="0.00"
            disabled={disabled}
            value={value}
            onChange={(e) => {
              // Only allow digits and one decimal point
              if (AMOUNT_INPUT_PATTERN.test(e.target.value)) {
                onChange(e.target.value);
              }
            }}
            className={cn(
              "min-w-0 w-full bg-transparent p-4 text-2xl font-bold outline-none font-number placeholder:text-text-tertiary",
              disabled && "cursor-not-allowed"
            )}
            {...props}
            aria-label={props["aria-label"] ?? (tokenSymbol && !id ? `Amount in ${tokenSymbol}` : undefined)}
            aria-invalid={error ? true : props["aria-invalid"]}
            aria-describedby={[props["aria-describedby"], error && `${inputId}-error`].filter(Boolean).join(" ") || undefined}
          />

          <div className="flex max-w-[50%] shrink-0 flex-wrap items-center justify-end gap-x-2 py-1 pr-3">
            {onMaxClick && (
              <button
                type="button"
                onClick={onMaxClick}
                disabled={disabled}
                className="min-h-10 min-w-10 rounded-md bg-surface border border-border px-2 py-1 text-xs font-bold uppercase text-text-primary shadow-sm transition-[background-color,border-color,box-shadow,translate,transform,opacity] duration-150 ease-out hover:border-border-hover hover:bg-surface-secondary active:translate-y-px disabled:opacity-50 disabled:pointer-events-none"
              >
                Max
              </button>
            )}

            {tokenSymbol && (
              <span
                className="max-w-full truncate whitespace-nowrap text-right text-sm font-bold text-text-primary select-none"
                title={tokenSymbol}
              >
                {tokenSymbol}
              </span>
            )}
          </div>
        </div>

        <div className="mt-1 flex flex-wrap items-center justify-end gap-x-3 text-sm">
          <div className="min-w-0 flex-auto [overflow-wrap:anywhere]">
            {error ? (
              <span id={`${inputId}-error`} role="alert" className="text-red-500 font-medium motion-safe:animate-[hint-in_150ms]">
                {error}
              </span>
            ) : (
              <span>&nbsp;</span>
            )}
          </div>

          {maxLabel && (
            <button
              type="button"
              onClick={onMaxClick}
              disabled={disabled || !onMaxClick}
              className={cn(
                "min-h-10 min-w-10 max-w-full text-text-secondary text-right transition-colors font-number [overflow-wrap:anywhere]",
                onMaxClick && !disabled
                  ? "hover:text-text-primary hover:underline cursor-pointer"
                  : "cursor-default"
              )}
            >
              {maxLabel}
            </button>
          )}
        </div>
      </div>
    );
  }
);
AmountInput.displayName = "AmountInput";
