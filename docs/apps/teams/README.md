# Team Finances

App name / slug: `teams`
Route key: `/teams`
Beta host: `teams-beta.dao-ops.com`
Production host: `teams.yearn.fi` (controlled by `NEXT_PUBLIC_ENABLE_TEAMS`)
Display label: `Team Finances`

## Product summary

A team-centric finance and operations workspace for registered protocol teams.

It covers the team directory and lifecycle, period and lifetime reporting,
permissionless revenue deposits, funding, bonuses, and scoped operator controls.

Visitors can read the validated Teams feed without a wallet or an Ethereum request. The directory displays its observation time and flags a publication older than 30 minutes. When connected on Mainnet, the directory keeps the last verified snapshot visible during refresh. An identical feed reuses its activation. A changed feed must pass the existing transition and canonical checks before it can authorize an action.

## Naming stance

- Keep the app key and slug stable as `teams`.
- Keep the path stable as `/teams`.
- Use `Team Finances` in product copy and headers.

This keeps routing, hostnames, and domain client keys durable even if the surface
grows.

## Navigation and presentation

`/teams` opens the directory without selecting a team. Table is the default view and
Cards remain available as a saved preference. A team row or card is one native link,
so click, keyboard, modifier-click, and new-tab behavior remain conventional. Nested
owner and contract links keep their own actions.

Choose a budget period or all-time totals from the date-labelled selector. Both
views use the same period. Opening a team writes its address and active section
to the URL. Refresh, browser history and copied links restore the same section.
“All teams” returns to the selected directory record and retains the period
during the visit. Unknown or malformed addresses return safely to the directory.
If the snapshot is unavailable, retrying keeps a valid team URL intact.

The team name replaces the directory title. Overview shows current and lifetime
financials, task summaries, ownership, status and financial history. Funding,
Revenue and Bonus each open one focused view with its own records. Legacy
`actions` and `lifecycle` links still reach those parts of the overview.
Admin stays separate and appears only to an authorized operator.

Owner and contract identities use the shared compact Mainnet explorer treatment.
Pending ownership appears only while a transfer exists. Read-only history rows remain
visually passive. UTC dates and exact decimal formatters are shared with the other
apps. The detailed interaction rules live in
[`ui-spec.md`](ui-spec.md).

## Debug runtime alignment

Teams follows the shared debug model used by `/styfi`, `/veyfi`, and `/yeth`.
Production-like route copy stays visible while named scenarios, time changes, loading,
empty states, viewer roles, and action states live in the floating debug panel and E2E
bridge. An explicit product URL remains the navigation authority when a preset changes.

Financial reporting has explicit scope controls. The directory defaults to current
period values and can switch to a historical period or lifetime values. The workspace
keeps current-period, lifetime, and period-history views separate.

## Live data path

Production consumes one `teams.json` object from the stable
`NEXT_PUBLIC_TEAMS_DATA_URL`. Browsers use the same-origin `/api/teams-data` proxy.
There is no second versioned endpoint or environment variable.

The consumer can parse legacy v1 during the transition, but v1 financial values fail
closed because the payload does not declare compatible USD units. A complete v2
snapshot declares normalized 18-decimal USD units. Financial values become available
only after schema and canonical-block verification. Feed requests and proxy responses
use `no-store`.

The feed is display input, not write authority. Actions use the connected wallet,
Ethereum Mainnet state, exact token units, current protocol bindings, and simulation
through the shared transaction flow. Snapshot age is shown as operational context, not
used as an action cutoff. A refresh failure may leave the last accepted snapshot
visible with a compact warning. Canonical-chain, deployment, or current-state
verification failures keep the affected actions disabled, and a rejected payload must
not replace accepted data.

The feed contract is
[`onchain-integration-plan/teams-feed-schema-v1.md`](onchain-integration-plan/teams-feed-schema-v1.md).
Producer and cutover rules are in
[`../../shared/gov-apps-stats-teams-ybc-feed-brief.md`](../../shared/gov-apps-stats-teams-ybc-feed-brief.md).

## Included docs

- `docs/apps/teams/ui-spec.md`
- `docs/apps/teams/user-stories.md`
- `docs/apps/teams/financial-reporting-scope.md`
- `docs/apps/teams/mock-data-schema-v1.md`
- `docs/apps/teams/examples/mock-data.example.json`
- `docs/apps/teams/onchain-integration-plan/teams-feed-schema-v1.md`
- `docs/apps/teams/onchain-integration-plan/examples/teams-feed.example.json`

## React state compatibility

Unavailable team routes return to the directory after data resolves. URL updates remain browser effects.
Funding forms reset their values and validation state before the changed approval or wallet renders.

See the [compiler and linter requirements](../../shared/testing.md#compiler-and-linter-compatibility) for toolchain compatibility.

## Safe submissions

The shared transaction writer retains unresolved Safe submissions across reloads.
The wallet status panel checks execution without sending another transaction.
See [Safe transaction tracking](../../shared/frontend-architecture.md#safe-transaction-tracking) for receipt checks and recovery limits.

## Refresh failures

When a newer snapshot is delayed or fails verification, the page keeps the available balances and timestamp, explains that data may be out of date and offers a retry. Write permissions still depend on the verified feed.

## Bonus review

The app displays an estimated YBC share and recipient amount only when
the unclaimed period amounts reconcile to the gross bonus and the split
rates are known. Estimates are for review only. The contract determines
the payout. A finalized period alone cannot confirm that the pool has
enough YFI.

## Wallet access

A connected account on another chain can switch networks, and a public
reader can connect from the Revenue view. Until the live writer is available
and the read is current, the app cannot claim, approve, return or deposit.
The public viewer never falls back to simulated actions.

Deposits and returns require both the connected wallet’s balance and the token
allowance. An unavailable or failed read disables spending until a retry or
refresh succeeds. The review shows the exact token amount and team contract.
Funding claims show the full recipient address before the wallet request.
A successful approval keeps the draft for the separate spend action.
Only a confirmed deposit clears the amount.
