"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTreasuryView } from "@/lib/hooks/useTreasury";
import { useTeamsData } from "@/lib/hooks/useTeamsData";
import { useDocumentVisibility } from "@/lib/hooks/usePollingGate";
import type { FundFeed } from "@/lib/schemas/discretionary-fund";
import { fundSnapshot, readFund } from "@/lib/clients/treasury/fund/onchain";
import { Fragment, useEffect, useState } from "react";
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
import { Chevron, MissingValue, TreasurySelect, treasuryLinkClass } from "./TreasuryPrimitives";

const signalBase = "https://snapshot.box/#/s:ybc.styfi.eth/proposal/";
const numeric = "font-number tabular-nums";
const secondary = "text-sm text-text-secondary";

function Reference({ href, children }: { href: string; children: React.ReactNode }) {
  return <a className={treasuryLinkClass} href={href} target="_blank" rel="noopener noreferrer">{children} ↗</a>;
}

function FundSummary({ snapshot, update }: { snapshot: ReturnType<typeof summarizeFund>; update?: React.ReactNode }) {
  const { paid, remaining, percentRemaining, held } = snapshot;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <div className="space-y-1.5">
          <h2 className={secondary}>{copy.remaining}</h2>
          <div className="flex flex-wrap items-baseline gap-x-3">
            <span className={numeric + " text-4xl font-semibold leading-tight tracking-tight sm:text-5xl"}>
              {fundDollars(remaining)}
            </span>
            <span className="text-sm font-medium text-text-secondary">{percentRemaining}% {copy.left}</span>
          </div>
        </div>
        {update}
      </div>
      <ProgressBar value={percentRemaining} role="progressbar" aria-label={copy.remaining} aria-valuenow={percentRemaining}
        aria-valuetext={fundDollars(remaining)} className="h-2 bg-border motion-reduce:[&>div]:transition-none" />
      <dl className="flex flex-wrap justify-between gap-2 text-sm">
        {([[copy.paid, paid], [copy.budget, allocation]] as const).map(([label, amount]) => (
          <div key={label} className="flex flex-col gap-1 last:text-right sm:flex-row sm:items-baseline sm:gap-2">
            <dt className={secondary}>{label}</dt>
            <dd className={numeric + " font-medium"}>{fundDollars(amount)}</dd>
          </div>
        ))}
      </dl>
      <p className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
        <span className="text-text-secondary">{copy.balance}</span>
        <span className={numeric}>{held === null ? copy.missingPrice : usdcBalance(held) + " USDC"}</span>
      </p>
    </div>
  );
}

function FundingDetails({ data }: { data: FundSnapshot }) {
  return (
    <section className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3">
        <h2 className="text-base font-bold">{copy.funding}</h2>
        <Reference href={treasuryAddressHref(distributor)}>{copy.distributor}</Reference>
      </div>
      <dl className="space-y-2 text-xs">
        {([
          [copy.shares, formatTreasuryAmount(String(data.shares), 6) + " yvUSDC-1"],
          [copy.idle, formatTreasuryAmount(String(data.idleUsdc), 6) + " USDC"],
        ] as const).map(([label, amount]) => (
          <div key={label} className="flex flex-wrap justify-between gap-x-3 gap-y-1">
            <dt className="text-text-secondary">{label}</dt>
            <dd className={numeric}>{amount}</dd>
          </div>
        ))}
      </dl>
      {data.funding?.length ? (
        <ul className="divide-y divide-border border-t border-border text-xs">
          {data.funding.map((t, i) => (
            <li key={t.tx + i} className="flex flex-wrap items-center gap-x-3 py-1">
              <span className="mr-auto">{copy.movements[t.kind]} <span className={secondary}>· <UtcTime timestamp={t.timestamp} format="date" /></span></span>
              <span className={numeric}>{t.inbound ? "+" : "−"}{formatTreasuryAmount(String(t.amount), 6)} {t.symbol}</span>
              <TransactionLink variant="compact" hash={t.tx} />
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function AttributionBreakdown({ totals, selected, onSelect }: {
  totals: ReturnType<typeof spendingByTeam>;
  selected: string;
  onSelect: (name: string) => void;
}) {
  return (
    <section className="min-w-0 space-y-3">
      <h2 className="flex min-h-10 items-center text-base font-bold">{copy.breakdown}</h2>
      <Table aria-label={copy.breakdown} className="table-fixed max-sm:block">
        <TableHeader className="max-sm:sr-only">
          <TableRow className="[&_th]:h-auto [&_th]:px-1 [&_th]:pb-2 [&_th]:align-bottom [&_th]:text-xs [&_th]:text-text-secondary">
            <TableHead scope="col" className="w-[28%] !pl-0">{copy.filter}</TableHead>
            <TableHead scope="col" className="text-right">{copy.currentPaid}</TableHead>
            <TableHead scope="col" className="text-right">{copy.earlierPaid}</TableHead>
            <TableHead scope="col" className="text-right !pr-0">{copy.earlierCommitted}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody className="max-sm:block">
          {Array.from(totals, ([name, values]) => (
            <TableRow key={name} className="max-sm:grid max-sm:pb-2">
              <TableCell className="p-0">
                <button type="button" className={treasuryLinkClass + " max-w-full text-left font-bold aria-pressed:underline"}
                  aria-pressed={selected === name} aria-label={copy.filterBy + " " + name}
                  onClick={() => onSelect(selected === name ? "" : name)}>
                  <span className="min-w-0">{name}</span><span aria-hidden>↑</span>
                </button>
              </TableCell>
              {([[copy.currentPaid, values.current], [copy.earlierPaid, values.previous], [copy.earlierCommitted, values.committed]] as const).map(([label, amount]) => (
                <TableCell key={label} className={numeric + " px-1 py-2 text-right text-xs last:pr-0 max-sm:flex max-sm:justify-between max-sm:gap-2 max-sm:px-0 max-sm:py-1"}>
                  <span aria-hidden className="text-left font-sans text-text-secondary sm:hidden">{label}</span>
                  {amount === 0n ? "—" : fundDollars(amount)}
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </section>
  );
}

function ExpenseDetails({ expense }: { expense: Expense }) {
  if (expense.source === "manual") {
    const { record } = expense;
    return (
      <div className="flex flex-wrap items-center gap-x-5">
        <span>{record.category}</span>
        {"index" in record ? <Reference href={decision}>{copy.decision} · #{record.index}</Reference> : null}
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

function Expenses({ rows, title, earlier = false, filtered }: { rows: Expense[]; title: string; earlier?: boolean; filtered: boolean }) {
  const { params, updateView } = useTreasuryView();
  const expanded = rows.find((row) => row.id === params.get("expense"))?.id;
  const [showHistory, setShowHistory] = useState(false);
  const visible = !earlier || filtered || showHistory || !!expanded;
  useEffect(() => {
    if (expanded) document.getElementById("expense-" + expanded)?.scrollIntoView?.({ block: "nearest" });
  }, [expanded]);
  const totals = expenseTotals(rows);
  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <div className="flex flex-wrap items-center gap-x-3">
          <h3 className="text-sm font-bold">{title} <span className={secondary + " ml-1"}>({rows.length})</span></h3>
          <Reference href={decision}>{earlier ? copy.reportDate : copy.authorization}</Reference>
        </div>
        {earlier || filtered ? (
          <div className={secondary + " flex flex-wrap gap-x-4 gap-y-1"}>
            <span>{earlier ? copy.settled : copy.paid} <strong className={numeric + " text-text-primary"}>{fundDollars(totals.paid)}</strong></span>
            {totals.committed > 0n ? <span>{copy.committed} <strong className={numeric + " text-text-primary"}>{fundDollars(totals.committed)}</strong></span> : null}
          </div>
        ) : null}
      </div>
      {earlier && !filtered ? (
        <button type="button" className={treasuryLinkClass + " font-medium"} aria-expanded={visible}
          aria-controls="previous-expenses" onClick={() => {
            if (expanded) updateView({ expense: "" });
            setShowHistory(!visible);
          }}>
          <Chevron open={visible} />{visible ? copy.hideHistory : copy.viewHistory(rows.length)}
        </button>
      ) : null}
      <div id={earlier ? "previous-expenses" : undefined} hidden={!visible} className="overflow-hidden rounded-lg border border-border bg-surface shadow-sm">
        {visible ? <Table aria-label={title} className="table-fixed">
          <TableHeader>
            <TableRow className="bg-surface-secondary/30 [&_th]:text-text-secondary">
              <TableHead scope="col" className="h-9 w-[59%] px-3 text-xs md:w-[35%]">{copy.activity}</TableHead>
              <TableHead scope="col" className="hidden h-9 w-[14%] px-2 text-xs md:table-cell">{copy.date}</TableHead>
              <TableHead scope="col" className="hidden h-9 w-[13%] px-2 text-xs md:table-cell">{copy.filter}</TableHead>
              <TableHead scope="col" className="hidden h-9 w-[13%] px-2 text-xs md:table-cell">{copy.method}</TableHead>
              <TableHead scope="col" className="hidden h-9 w-[11%] px-2 text-xs md:table-cell">{copy.status}</TableHead>
              <TableHead scope="col" className="h-9 w-[41%] px-1.5 sm:px-3 text-right text-xs md:w-[14%]">{copy.amount}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((expense) => {
              const open = expanded === expense.id;
              const date = expense.timestamp ? <UtcTime timestamp={expense.timestamp} format="date" /> : <MissingValue />;
              const status = copy.labels[expense.status];
              const method = copy.methods[expense.source];
              const amount = expense.source === "distributor" && expense.status === "committed"
                ? tokenAmount(expense.record, expense.unclaimed) : fundDollars(expense.paid + expense.committed);
              return (
                <Fragment key={expense.id}>
                  <TableRow id={"expense-" + expense.id} className="scroll-mt-24">
                    <TableCell className="px-3 py-1.5">
                      <button type="button" className="flex min-h-11 w-full items-center gap-2 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-text-primary"
                        onClick={() => { if (earlier && !filtered) setShowHistory(true); updateView({ expense: open ? "" : expense.id }); }} aria-expanded={open} aria-controls={open ? "details-" + expense.id : undefined}>
                        <span className="text-text-secondary"><Chevron open={open} /></span>
                        <span className="min-w-0">
                          <span className="block text-xs font-bold sm:text-sm">{expense.source === "manual" ? expense.record.title : expense.title ?? copy.approvals + " #" + expense.record.index}</span>
                          <span className="mt-1 block text-xs text-text-secondary md:hidden">{expense.team} · {method}{expense.timestamp ? <> · {date}</> : null}</span>
                        </span>
                      </button>
                    </TableCell>
                    <TableCell className="hidden px-2 py-2 text-xs text-text-secondary md:table-cell">{date}</TableCell>
                    <TableCell className="hidden px-2 py-2 text-xs md:table-cell">{expense.team}</TableCell>
                    <TableCell className="hidden px-2 py-2 text-xs text-text-secondary md:table-cell">{method}</TableCell>
                    <TableCell className="hidden px-2 py-2 text-xs md:table-cell">{status}</TableCell>
                    <TableCell className="px-1.5 py-2 text-right sm:px-3">
                      <span data-testid="fund-amount" className={numeric + " text-xs font-medium sm:text-sm"}>{amount}</span>
                      <span className="mt-1 block text-xs text-text-secondary md:hidden">{status}</span>
                    </TableCell>
                  </TableRow>
                  {open ? (
                    <TableRow className="bg-surface-secondary/40" id={"details-" + expense.id}>
                      <TableCell colSpan={6} className="px-4 py-2 text-xs leading-5"><ExpenseDetails expense={expense} /></TableCell>
                    </TableRow>
                  ) : null}
                </Fragment>
              );
            })}
          </TableBody>
        </Table> : null}
      </div>
    </section>
  );
}

export function DiscretionaryFund({ data = reviewFund, preview = true, update }: {
  data?: never; preview?: true; update?: never;
} | { data: FundSnapshot; preview: false; update?: React.ReactNode }) {
  const snapshot = summarizeFund(data);
  const allExpenses = [...snapshot.current, ...snapshot.history];
  const totals = spendingByTeam(allExpenses);
  const statuses = [...new Set(allExpenses.map((row) => row.status))];
  const { params, updateView } = useTreasuryView();
  const team = params.get("attribution") ?? "";
  const status = params.get("payment");
  const selectedTeam = totals.has(team) ? team : "";
  const selectedStatus = statuses.find((value) => value === status) ?? "";
  const filtered = Boolean(selectedTeam || selectedStatus);
  const matches = (row: Expense) => (!selectedTeam || row.team === selectedTeam) && (!selectedStatus || row.status === selectedStatus);
  const current = snapshot.current.filter(matches), history = snapshot.history.filter(matches);

  return (
    <section role="tabpanel" id="treasury-panel-fund" aria-labelledby="treasury-tab-fund" className="min-w-0 space-y-8">
      <FundSummary snapshot={snapshot} update={update} />
      <section className="min-w-0 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="fund-expenses" tabIndex={-1} className="scroll-mt-24 text-lg font-bold focus:outline-none">{copy.records}</h2>
          <div className="flex w-full min-w-0 flex-wrap items-center gap-2 max-sm:[&>span]:flex-[1_1_8rem] sm:w-auto sm:max-w-full">
            {filtered ? (
              <Button size="sm" variant="ghost" className="order-last min-h-11 sm:order-first" onClick={() => { updateView({ attribution: "", payment: "", expense: "" }); }}>
                {copy.clear}
              </Button>
            ) : null}
            <TreasurySelect aria-label={copy.filter} value={selectedTeam} onChange={(event) => updateView({ attribution: event.target.value, expense: "" })}>
              <option value="">{copy.all}</option>
              {Array.from(totals.keys(), (name) => <option key={name}>{name}</option>)}
            </TreasurySelect>
            <TreasurySelect aria-label={copy.status} value={selectedStatus} onChange={(event) => updateView({ payment: event.target.value, expense: "" })}>
              <option value="">{copy.allStatuses}</option>
              {statuses.map((id) => <option key={id} value={id}>{copy.labels[id]}</option>)}
            </TreasurySelect>
          </div>
        </div>
        {filtered ? <p className={secondary}>{copy.expenseScope}</p> : null}
        {current.length ? <Expenses rows={current} title={copy.current} filtered={filtered} /> : null}
        {!filtered && !current.length ? <p className={secondary}>{copy.noActivity}</p> : null}
        {history.length ? <Expenses rows={history} title={copy.history} earlier filtered={filtered} /> : null}
        {!current.length && !history.length ? <p role="status" className={secondary}>{copy.empty}</p> : null}
      </section>
      <div className="grid gap-8 border-t border-border pt-5 lg:grid-cols-2 lg:gap-14">
        <AttributionBreakdown totals={totals} selected={selectedTeam} onSelect={(name) => {
          updateView({ attribution: name, payment: "", expense: "" });
          const heading = document.getElementById("fund-expenses");
          heading?.focus({ preventScroll: true });
          heading?.scrollIntoView?.({ block: "start" });
        }} />
        <FundingDetails data={data} />
      </div>
      {preview && !filtered ? (
        <section className="space-y-2">
          <h2 className="text-base font-bold">{copy.signals}</h2>
          <p className={secondary}>{copy.signalNote}</p>
          <ul>{otherSignals.map((item) => <li key={item.id} className="flex items-center justify-between gap-3"><Reference href={signalBase + item.id}>{item.title}</Reference><span className={numeric}>${item.amount.toLocaleString("en-US")}</span></li>)}</ul>
        </section>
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
  const update = (
    <div className="flex flex-wrap items-center gap-x-2 text-xs text-text-secondary">
      <span role="status">
        {query.isError ? treasuryCopy.failedRefreshTitle + " · " : stale ? treasuryCopy.staleTitle + " · " : null}
        {copy.updated} <UtcTime timestamp={query.data.generatedAt} />
      </span>
      {refresh}
    </div>
  );
  return <DiscretionaryFund data={fundSnapshot(query.data, directory.data?.feed.teams)} preview={false} update={update} />;
}
