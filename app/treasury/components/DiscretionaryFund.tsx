"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTeamsData } from "@/lib/hooks/useTeamsData";
import { useDocumentVisibility } from "@/lib/hooks/usePollingGate";
import type { FundFeed } from "@/lib/schemas/discretionary-fund";
import { fundSnapshot, readFund } from "@/lib/clients/treasury/fund/onchain";
import { Fragment, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { AddressLink, TransactionLink } from "@/components/ui/ExplorerLink";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/Table";
import { UtcTime } from "@/components/ui/UtcTime";
import { formatTreasuryAmount, isTreasuryStale, treasuryAddressHref } from "@/lib/clients/treasury/display";
import {
  allocation, decision, distributor, globalCost, expenseTotals, fundDollars, spendingByTeam, summarizeFund, tokenAmount, usdcBalance,
  type Expense, type FundSnapshot,
} from "@/lib/clients/treasury/fund/model";
import { otherSignals, reviewFund } from "@/lib/clients/treasury/fund/mock";
import { fundCopy as copy, treasuryCopy } from "../messages";
import { Chevron, MissingValue, treasuryControlClass, treasuryLinkClass, treasurySummaryClass } from "./TreasuryPrimitives";

const signalBase = "https://snapshot.box/#/s:ybc.styfi.eth/proposal/";
const numeric = "font-number tabular-nums";
const secondary = "text-xs text-text-secondary";
const disclosure = "group rounded-md text-xs";

function Reference({ href, children }: { href: string; children: React.ReactNode }) {
  return <a className={treasuryLinkClass} href={href} target="_blank" rel="noopener noreferrer">{children} ↗</a>;
}

function FundSummary({ data, snapshot }: { data: FundSnapshot; snapshot: ReturnType<typeof summarizeFund> }) {
  const { paid, remaining, percentPaid, held } = snapshot;
  return (
    <Card className="space-y-4 rounded-lg p-4 sm:p-5">
      <div className="grid items-center gap-5 md:grid-cols-2 md:gap-10">
        <div className="min-w-0 space-y-1.5">
          <h2 className={secondary}>{copy.balance}</h2>
          <p className="flex flex-wrap items-baseline gap-x-2">
            <span className={numeric + " text-3xl font-bold tracking-tight sm:text-5xl"}>{held === null ? <MissingValue /> : usdcBalance(held)}</span>
            <span className="text-sm font-bold text-text-secondary">USDC</span>
          </p>
          <p className={secondary}>{held === null ? copy.missingPrice : copy.conversion}</p>
        </div>
        <div className="min-w-0 space-y-3 md:border-l md:border-border md:pl-8">
          <div className="flex flex-wrap items-baseline justify-between gap-1 text-sm">
            <h2 className="font-bold">{copy.budget}</h2>
            <span className={numeric + " font-bold"}>{fundDollars(allocation)}</span>
          </div>
          <ProgressBar value={percentPaid} aria-hidden="true" className="h-2 bg-surface-secondary motion-reduce:[&>div]:transition-none" />
          <dl className="flex flex-wrap justify-between gap-2">
            <div><dt className={secondary}>{copy.paid} · {percentPaid}%</dt><dd className={numeric + " mt-1 font-bold"}>{fundDollars(paid)}</dd></div>
            <div className="text-right"><dt className={secondary}>{copy.remaining}</dt><dd className={numeric + " mt-1 font-bold"}>{fundDollars(remaining)}</dd></div>
          </dl>
        </div>
      </div>
      <div className="border-t border-border pt-3">
        <div className="flex flex-wrap items-center gap-x-4">
          <p className={secondary + " mr-auto leading-5"}>{copy.budgetNote}</p>
          <span className={secondary}>{copy.balancesAt} <UtcTime timestamp={data.timestamp} /></span>
          <Reference href={"https://etherscan.io/block/" + data.blockNumber}>{treasuryCopy.block} {data.blockNumber.toLocaleString("en-US")}</Reference>
        </div>
        <details className={disclosure}>
          <summary className={treasurySummaryClass}><span aria-hidden className="group-open:rotate-90">›</span>{copy.funding}</summary>
          <dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {([
              [copy.shares, data.shares, "yvUSDC-1"],
              [copy.idle, data.idleUsdc, "USDC"],
            ] as const).map(([label, amount, symbol]) => (
              <div key={label}><dt className={secondary}>{label}</dt><dd className={numeric + " mt-1"}>{formatTreasuryAmount(String(amount), 6)} {symbol}</dd></div>
            ))}
          </dl>
          <div className="mt-1 flex flex-wrap gap-x-5">
            <Reference href={treasuryAddressHref(distributor)}>{copy.distributor}</Reference>
            <Reference href={decision}>{copy.authorization}</Reference>
          </div>
          {data.funding?.map((t, i) => (
            <div key={t.tx + i} className="mt-2 flex flex-wrap items-center gap-x-3">
              <UtcTime timestamp={t.timestamp} format="date" />
              <span>{copy.movements[t.kind]}</span>
              <span className={numeric}>{t.inbound ? "+" : "−"}{formatTreasuryAmount(String(t.amount), 6)} {t.symbol}</span>
              <TransactionLink variant="compact" hash={t.tx} />
            </div>
          ))}
        </details>
      </div>
    </Card>
  );
}

function AttributionBreakdown({ totals, selected, onSelect }: {
  totals: ReturnType<typeof spendingByTeam>;
  selected: string;
  onSelect: (name: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" className={treasurySummaryClass} aria-expanded={open} onClick={() => setOpen(!open)}>
        <Chevron open={open} />{copy.breakdown}
      </button>
      {open ? (
        <div className="divide-y divide-border rounded-lg border border-border bg-surface px-3 text-xs">
          {Array.from(totals, ([name, values]) => (
            <div key={name} className="grid items-center gap-x-4 pb-3 sm:grid-cols-4 sm:py-2">
              <button type="button" className={treasuryLinkClass + " text-left font-bold aria-pressed:text-primary"}
                aria-pressed={selected === name} aria-label={copy.filterBy + " " + name}
                onClick={() => onSelect(selected === name ? "" : name)}>
                <span className="min-w-0">{name}</span><span aria-hidden>→</span>
              </button>
              <dl className="grid gap-1 sm:col-span-3 sm:grid-cols-3">
                {([
                  [copy.currentPaid, values.current],
                  [copy.earlierPaid, values.previous],
                  [copy.earlierCommitted, values.committed],
                ] as const).map(([label, amount]) => (
                  <div key={label} className="flex flex-wrap justify-between gap-x-2 sm:block sm:text-right">
                    <dt className={secondary}>{label}</dt>
                    <dd className={numeric + " font-bold sm:mt-1"}>{fundDollars(amount)}</dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ExpenseDetails({ expense }: { expense: Expense }) {
  if (expense.source === "history") {
    const { record } = expense;
    return (
      <div className="flex flex-wrap items-center gap-x-5">
        <span>{record.category}</span>
        <Reference href={decision}>{copy.decision} · #{record.index}</Reference>
        {record.tx ? <Reference href={"https://etherscan.io/tx/" + record.tx}>{copy.reference}</Reference> : null}
        {"report" in record ? <Reference href={record.report}>{copy.report}</Reference> : null}
      </div>
    );
  }
  const { record, unclaimed } = expense;
  return (
    <div className="space-y-1">
      {record.description ? <p>{record.description}</p> : null}
      <div className="flex flex-wrap items-center gap-x-4">
        <span>{copy.approvals} #{record.index} · {tokenAmount(record, record.amount)}</span>
        <span>{copy.period} #{record.period}</span>
        {unclaimed > 0n ? <span>{copy.unclaimed} · {tokenAmount(record, unclaimed)}</span> : null}
        {record.claimable !== undefined && unclaimed > 0n ? <span>{copy.claimable} · {tokenAmount(record, record.claimable)}</span> : null}
        {record.signal ? <Reference href={signalBase + record.signal}>{copy.signal}</Reference> : <span>{copy.missingVote}</span>}
        <Reference href={"https://gateway.pinata.cloud/ipfs/" + record.cid}>{copy.record}</Reference>
        <Reference href={"https://etherscan.io/tx/" + record.tx}>{copy.approval}</Reference>
      </div>
      {record.movements.map((entry, index) => (
        <div key={entry.tx + index} className="flex flex-wrap items-center gap-x-4 border-t border-border">
          <span>{entry.kind === "claim" ? copy.claim : copy.returned} · {tokenAmount(record, entry.amount)}</span>
          <UtcTime timestamp={entry.timestamp} />
          <span className="inline-flex flex-wrap items-center gap-x-1">{entry.kind === "claim" ? copy.recipient : copy.sender}
            <AddressLink variant="compact" address={entry.kind === "claim" ? entry.recipient : entry.sender} />
          </span>
          {entry.kind === "claim" && entry.vest ? <AddressLink variant="compact" label={copy.vesting} address={entry.vest} /> : null}
          <TransactionLink variant="compact" hash={entry.tx} />
        </div>
      ))}
    </div>
  );
}

function Expenses({ rows, title, earlier = false }: { rows: Expense[]; title: string; earlier?: boolean }) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const totals = expenseTotals(rows);
  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div className="flex flex-wrap items-center gap-x-3">
          <h3 className="text-base font-bold">{title} <span className={secondary + " ml-1"}>({rows.length})</span></h3>
          {earlier ? <Reference href={decision}>{copy.authorization}</Reference> : null}
        </div>
        <div className={secondary + " flex flex-wrap gap-x-4 gap-y-1"}>
          <span>{earlier ? copy.settled : copy.paid} <strong className={numeric + " text-text-primary"}>{fundDollars(totals.paid)}</strong></span>
          {earlier ? <span>{copy.committed} <strong className={numeric + " text-text-primary"}>{fundDollars(totals.committed)}</strong></span> : null}
        </div>
      </div>
      {earlier ? <p className={secondary + " leading-5"}>{copy.historicalNote}</p> : null}
      <div className="overflow-hidden rounded-lg border border-border bg-surface shadow-sm">
        <Table aria-label={title} className="table-fixed">
          <TableHeader>
            <TableRow className="bg-surface-secondary/30 [&_th]:text-text-secondary">
              <TableHead scope="col" className="h-9 w-[59%] px-3 text-xs md:w-[37%]">{copy.activity}</TableHead>
              <TableHead scope="col" className="hidden h-9 w-[16%] px-2 text-xs md:table-cell">{copy.date}</TableHead>
              <TableHead scope="col" className="hidden h-9 w-[15%] px-2 text-xs md:table-cell">{copy.filter}</TableHead>
              <TableHead scope="col" className="hidden h-9 w-[15%] px-2 text-xs md:table-cell">{copy.status}</TableHead>
              <TableHead scope="col" className="h-9 w-[41%] px-1.5 sm:px-3 text-right text-xs md:w-[17%]">{copy.amount}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((expense) => {
              const open = expanded === expense.id;
              const date = expense.timestamp ? <UtcTime timestamp={expense.timestamp} format="date" /> : <MissingValue />;
              const status = copy.labels[expense.status];
              const amount = expense.source === "distributor" && expense.status === "committed"
                ? tokenAmount(expense.record, expense.unclaimed) : fundDollars(expense.paid + expense.committed);
              return (
                <Fragment key={expense.id}>
                  <TableRow>
                    <TableCell className="px-3 py-1.5">
                      <button type="button" className="flex min-h-10 w-full items-center gap-2 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-primary"
                        onClick={() => setExpanded(open ? null : expense.id)} aria-expanded={open} aria-controls={open ? "details-" + expense.id : undefined}>
                        <span className="text-text-secondary"><Chevron open={open} /></span>
                        <span className="min-w-0">
                          <span className="block text-xs font-bold sm:text-sm">{expense.title ?? copy.approvals + " #" + expense.record.index}</span>
                          <span className="mt-1 block text-[11px] text-text-secondary md:hidden">{expense.team}{expense.timestamp ? <> · {date}</> : null}</span>
                        </span>
                      </button>
                    </TableCell>
                    <TableCell className="hidden px-2 py-2 text-xs text-text-secondary md:table-cell">{date}</TableCell>
                    <TableCell className="hidden px-2 py-2 text-xs md:table-cell">{expense.team}</TableCell>
                    <TableCell className="hidden px-2 py-2 text-xs md:table-cell">{status}</TableCell>
                    <TableCell className="px-1.5 py-2 text-right sm:px-3">
                      <span data-testid="fund-amount" className={numeric + " text-xs font-medium sm:text-sm"}>{amount}</span>
                      <span className="mt-1 block text-[11px] text-text-secondary md:hidden">{status}</span>
                    </TableCell>
                  </TableRow>
                  {open ? (
                    <TableRow className="bg-surface-secondary/40" id={"details-" + expense.id}>
                      <TableCell colSpan={5} className="px-4 py-2 text-xs leading-5"><ExpenseDetails expense={expense} /></TableCell>
                    </TableRow>
                  ) : null}
                </Fragment>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </section>
  );
}

export function DiscretionaryFund({ data = reviewFund, preview = true }: { data?: never; preview?: true } | { data: FundSnapshot; preview: false }) {
  const snapshot = summarizeFund(data);
  const allExpenses = [...snapshot.current, ...snapshot.history];
  const totals = spendingByTeam(allExpenses);
  const teams = [...totals.keys()];
  const statuses = [...new Set(allExpenses.map((row) => row.status))];
  const [team, setTeam] = useState("");
  const [status, setStatus] = useState("");
  const selectedTeam = totals.has(team) ? team : "";
  const selectedStatus = statuses.find((value) => value === status) ?? "";
  const matches = (row: Expense) => (!selectedTeam || row.team === selectedTeam) && (!selectedStatus || row.status === selectedStatus);
  const current = snapshot.current.filter(matches), history = snapshot.history.filter(matches);
  return (
    <section role="tabpanel" id="treasury-panel-fund" aria-labelledby="treasury-tab-fund" className="min-w-0 space-y-5">
      <FundSummary data={data} snapshot={snapshot} />
      <AttributionBreakdown totals={totals} selected={selectedTeam} onSelect={(name) => { setTeam(name); setStatus(""); }} />
      {snapshot.current.length === 0 ? <p className={secondary}>{copy.noActivity}</p> : null}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold">{copy.records}</h2>
        <div className="flex min-w-0 flex-wrap gap-2">
          {selectedTeam || selectedStatus ? (
            <Button size="sm" variant="ghost" onClick={() => { setTeam(""); setStatus(""); }}>{copy.clear}</Button>
          ) : null}
          <select className={treasuryControlClass} aria-label={copy.filter} value={selectedTeam} onChange={(event) => setTeam(event.target.value)}>
            <option value="">{copy.all}</option>
            {teams.map((name) => <option key={name}>{name}</option>)}
          </select>
          <select className={treasuryControlClass} aria-label={copy.status} value={selectedStatus} onChange={(event) => setStatus(event.target.value)}>
            <option value="">{copy.allStatuses}</option>
            {statuses.map((id) => <option key={id} value={id}>{copy.labels[id]}</option>)}
          </select>
        </div>
      </div>
      {current.length ? <Expenses rows={current} title={copy.current} /> : null}
      {preview && !selectedTeam && !selectedStatus ? (
        <details className={disclosure}>
          <summary className={treasurySummaryClass}><span aria-hidden className="group-open:rotate-90">›</span>{copy.signals} · {otherSignals.length}</summary>
          <p className={secondary}>{copy.signalNote}</p>
          <ul>{otherSignals.map((item) => <li key={item.id} className="flex items-center justify-between gap-3"><Reference href={signalBase + item.id}>{item.title}</Reference><span className={numeric}>${item.amount.toLocaleString("en-US")}</span></li>)}</ul>
        </details>
      ) : null}
      {history.length ? <Expenses rows={history} title={copy.history} earlier /> : null}
      {!current.length && !history.length ? (
        <p role="status" className={secondary}>{copy.empty}</p>
      ) : null}
    </section>
  );
}

const fundKey = ["treasury", "discretionary", "live"] as const;

export function LiveDiscretionaryFund({ now }: { now: number }) {
  const cache = useQueryClient();
  const visible = useDocumentVisibility();
  const query = useQuery({
    queryKey: fundKey,
    queryFn: () => readFund(cache.getQueryData<FundFeed>(fundKey)),
    staleTime: 60_000, refetchInterval: visible ? 60_000 : false, retry: false,
  });
  const directory = useTeamsData(visible && !!query.data?.approvals.some((a) => a.team !== globalCost));
  const refresh = (
    <Button type="button" variant="ghost" size="sm" disabled={query.isFetching} onClick={() => { void query.refetch(); }}>
      {query.isFetching ? treasuryCopy.refreshing : treasuryCopy.refresh}
    </Button>
  );
  if (!query.data) return (
    <section role="tabpanel" id="treasury-panel-fund" aria-labelledby="treasury-tab-fund">
      <Card className="space-y-2" role={query.isPending ? "status" : "alert"}>
        <p>{query.isPending ? copy.loading : copy.unavailable}</p>
        {!query.isPending ? refresh : null}
      </Card>
    </section>
  );
  const stale = isTreasuryStale(query.data, now);
  return (
    <>
      <div className="flex items-center justify-between gap-2 text-xs text-text-secondary">
        <span role="status">{query.isError ? treasuryCopy.failedRefreshTitle + " · " + treasuryCopy.failedRefreshBody
          : stale ? treasuryCopy.staleTitle + " · " + treasuryCopy.staleBody : <>{copy.updated} <UtcTime timestamp={query.data.generatedAt} /></>}</span>
        {refresh}
      </div>
      <DiscretionaryFund data={fundSnapshot(query.data, directory.data?.feed.teams)} preview={false} />
    </>
  );
}
