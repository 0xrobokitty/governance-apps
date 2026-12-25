"use client";

import { useState } from "react";
import { Modal } from "@/components/ui/Modal";
import type { TrendSeries } from "./TrendChart";
import { fullDate } from "./format";
import { liveCopy as copy } from "./messages";

export function ChartValues({ title, dates, series, format }: {
  title: string;
  dates: string[];
  series: TrendSeries[];
  format: (value: number) => string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="ml-auto min-h-11 rounded text-sm hover:underline focus-visible:outline-2 focus-visible:outline-yearn-blue"
        aria-label={copy.viewData + " · " + title} onClick={() => setOpen(true)}>
        {copy.viewData}
      </button>
      <Modal isOpen={open} onClose={() => setOpen(false)} title={title} fitVisualViewport className="max-w-4xl">
        {open && <div className="max-h-[70dvh] overflow-auto rounded focus-visible:outline-2 focus-visible:outline-yearn-blue"
            tabIndex={0} role="region" aria-label={copy.chartTable}>
            <table className="w-full text-right text-sm tabular-nums">
              <caption className="sr-only">{copy.chartTable}</caption>
              <thead className="sticky top-0 z-10 bg-surface">
                <tr>
                  <th scope="col" className="sticky left-0 bg-surface p-2 text-left">{copy.date}</th>
                  {series.map(item => <th key={item.label} scope="col" className="min-w-28 p-2">{item.label}</th>)}
                </tr>
              </thead>
              <tbody>
                {dates.map((_, offset) => {
                  const index = dates.length - 1 - offset;
                  return (
                    <tr key={dates[index]} className="border-t border-border">
                      <th scope="row" className="sticky left-0 whitespace-nowrap bg-surface p-2 text-left font-medium">{fullDate(dates[index])}</th>
                      {series.map(item => {
                        const value = item.values[index];
                        const display = item.format ?? format;
                        return (
                          <td key={item.label} className="px-2 py-1">
                            {value == null ? <span className="text-xs text-text-secondary">{copy.noObservation}</span> : display(value - (item.floor?.[index] ?? 0))}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
        </div>}
      </Modal>
    </>
  );
}
