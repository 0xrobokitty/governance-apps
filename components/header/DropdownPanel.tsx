"use client";

import { useEffect, useLayoutEffect, useId, useRef, type ReactNode } from "react";
import { IconChevron } from "@/components/icons/IconChevron";
import { cn } from "@/lib/cn";

export function DropdownPanel({
  label, open, current, onOpen, onClose, wide, children,
}: {
  label: string;
  open: boolean;
  current?: boolean;
  onOpen: () => void;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  const panelId = useId();
  const root = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pinned = useRef(false);

  function cancelClose() {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }

  useLayoutEffect(() => {
    const button = trigger.current;
    const panel = menu.current;
    if (!open || !button || !panel) return;
    const position = () => {
      const { left, width } = button.getBoundingClientRect();
      const ideal = wide ? left + (width - panel.offsetWidth) / 2 : left;
      const limit = document.documentElement.clientWidth - panel.offsetWidth - 12;
      panel.style.left = Math.max(12, Math.min(ideal, limit)) - left + "px";
    };
    position();
    window.addEventListener("resize", position);
    return () => window.removeEventListener("resize", position);
  }, [open, wide]);

  useEffect(() => {
    if (!open) return;
    function outside(event: Event) {
      if (!root.current?.contains(event.target as Node)) onClose();
    }
    function escape(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      if (root.current?.contains(document.activeElement)) trigger.current?.focus();
      onClose();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      cancelClose();
      pinned.current = false;
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open, onClose]);

  return (
    <div
      ref={root}
      className="relative"
      onPointerEnter={event => {
        cancelClose();
        if (event.pointerType === "mouse" && !open) onOpen();
      }}
      onPointerLeave={() => {
        if (pinned.current || root.current?.contains(document.activeElement)) return;
        cancelClose();
        timer.current = setTimeout(onClose, 180);
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => {
          cancelClose();
          if (open && pinned.current) onClose();
          else {
            pinned.current = true;
            onOpen();
          }
        }}
        className={cn("inline-flex min-h-11 items-center gap-1 rounded-lg px-2 font-medium hover:bg-surface-secondary focus-visible:ring-2",
          open || current ? "bg-surface-secondary text-text-primary" : "text-text-secondary")}
      >
        {label}
        <IconChevron className={cn("size-3 motion-safe:transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open && (
        <div
          ref={menu}
          id={panelId}
          onClick={event => {
            if ((event.target as Element).closest("a")) onClose();
          }}
          className={cn("absolute top-full z-[60] mt-1 max-h-[75dvh] overflow-auto rounded-xl border border-border bg-surface p-2 shadow-xl",
            wide ? "w-[min(36rem,85vw)]" : "left-0 w-72")}
        >
          {children}
        </div>
      )}
    </div>
  );
}
