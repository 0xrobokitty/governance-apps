# YBC UI Spec

Status: implemented
Applies to: `/ybc` route, `ybc-beta.dao-ops.com` beta host, and gated production
host `ybc.yearn.fi`
Recommended app key: `ybc`
Recommended display label: `Yearn Builder's Collective`
Production gate: disabled until fork smoke, preprod smoke, and production approval

## Feed status

Show the last successful update in UTC while refreshing. On stale data, keep that
timestamp beside the warning. Disable Retry and show Retrying until the request
settles. Omit the status region when there is no message or timestamp.

## 1. Product framing

This is a governance-and-membership workspace, not another generic staking screen.

The surface should emphasize:

- collective status
- membership
- proposal lifecycle
- voting thresholds
- execution timing
- weight maturity
- rewards visibility

## 2. Primary personas

### Observer
Needs:
- what YBC is
- who is in it
- what proposals exist
- how much collective voting power it controls

### Member
Needs:
- personal effective weight
- proposal actions
- vote actions
- execution timing
- rewards visibility

### Operator / management
Needs:
- member overrides in allowed scope
- operator list / thresholds / hooks visibility
- reward distributor and bonus recipient visibility

## 3. Route structure

Recommended initial structure:

```text
/ybc
  page.tsx
  YbcPageClient.tsx
  messages.ts
  components/
    YbcHero.tsx
    MembersTable.tsx
    ProposalBoard.tsx
    ProposalCard.tsx
    RewardsCard.tsx
    OperatorPanel.tsx
```

## 4. Information architecture

The compact overview stays above shared line tabs:

1. Proposals (default).
2. Members.
3. Rewards.
4. Operator, for authorized wallets only.

The overview shows available YBC voting power and its share of all DAO voting
power. The two blue segments distinguish members' own power from power YBC steers. A compact role badge explains observer, member, or operator
access on hover or focus. Epoch and proposal counts stay out of the headline.

Use the root DESIGN.md baseline: neutral surfaces, compact tabular numbers, and
shared controls. Inactive tab panels retain filters and preferences.

Deep links #proposals, #members, #rewards, and #admin select the matching tab.
The operator panel remains permission scoped. #overview returns to the default.
A ?proposal=<numeric-id>#proposals link selects the proper filter and opens the row.
Invalid or unknown IDs are removed while preserving other query parameters.
Browser Back and Forward restore tab selection.

## 5. Core UX rules

## 5.1 Separate stake, weight, and DAO power

Staked YFI is the member's current stake in YFI equivalents. YBC weight is the
amount active for collective allocation after the YBC membership and deposit ramps.
YBC share is the member's percentage of the collective's current voting weight.

Explain these values with shared tooltips. They do not describe asset ownership.
Read members' own DAO power separately through WeightMeasure. The stYFIx and YBC
pools form the power steered by YBC; exclude those addresses from the own-power sum.
Show unavailable values when the verified reads fail.

Zero stake has a muted No stake state. Positive stake below contract precision has
a Below voting precision state. Neither shows an activation date.
For activating positions, show current weight, attainable full weight, and a full
weight date instead of a progress bar. Use verified packed epoch slots when
available; label fallback feed dates as estimates. The date assumes no further
position changes.

Unstaking is independent of activation. It includes withdrawal streams from stYFI
and liquid lockers, including unlocked funds not yet withdrawn. Show both states
when they overlap. Failed stream reads remain unknown.

Table and Distribution views share the position component. On narrow screens,
table rows reflow without horizontal scrolling. An all-zero chart has an empty state.

## 5.2 Make timing obvious

Every proposal should clearly show:
- proposal epoch
- discussion phase
- voting window
- execution window
- expired state

The proposal timeline should use a reusable stepper so phase status is consistent
across proposal cards and testable as a shared primitive.

## 5.3 Make thresholds visible

Do not hide thresholds in docs text only.

Show:
- addition threshold
- expulsion threshold
- current yea / total
- clear passing / failing state

DAO and YBC share VoteResultsBar: Yearn blue for yea and neutral gray for nay.
Domain clients retain their own vote calculations and copy.

Threshold visualization should include a marker or goal line so the user can see how
close the proposal is to passing before reading the numeric values.

## 5.3.1 Disabled and blocked actions

All blocked proposal, reward, or operator CTAs must explain the blocked state in the
button text and in persistent accessible copy next to the action. Tooltip-only
explanations are not enough.

## 5.4 Keep rewards simple

stYFI owns the shared rewards claim flow, including YBC rewards. The Rewards tab
explains this and links to the rewards section in stYFI. Do not duplicate balances
or claim controls. Keep the link available to observers.

## 5.5 Keep identity canonical

Resolve member labels in this order everywhere:

1. A valid name saved in this browser.
2. A reverse and forward verified Mainnet ENS name.
3. A deterministic pseudonym, with stable ordinals for collisions.

Show one resolved name and one linked canonical address. Do not add `Local`, `ENS`, or
`Generated` badges. A local name is a display preference, not identity or protocol
authority, and never replaces the address.

The resolved name is the edit control. Click, Enter, or Space opens the local editor.
Its secondary pencil stays hidden at rest and appears on fine-pointer hover or keyboard
focus without shifting or blurring the row. Save, cancel, reset, and Escape restore
focus to the name.

Member names, addresses, amounts, and statuses must wrap inside table and card layouts
at 360px. The canonical address remains a Mainnet Etherscan target on coarse pointers.

## 6. Hero section

Show available YBC voting power and a full-width shared VoteResultsBar for:

- members' own DAO power in solid blue;
- power steered by YBC in patterned blue;
- all other DAO power in gray.

The whole bar represents the DAO total. Its popover shows the breakdown, with
all percentages relative to that same total. Do not show separate large callouts.

Explain that actual influence depends on participation and voting time.
Keep role help in a small badge. Omit the separate wallet summary.

## 7. Members table and distribution

Table is the default. Distribution is a saved alternative using the shared view toggle.

Table columns:

- member;
- staked YFI;
- YBC weight, with attainable full weight for activating positions;
- share of current YBC weight;
- position and full-weight date.

The interactive donut uses current YBC weights. Hover, focus, click, Enter, or Space
selects a member and displays their stake, weight, share, and position. The legend
also lists members with zero weight. Removed members do not affect the denominator.

Names and canonical addresses use the same identity treatment in the roster,
proposal cards, chart details, and operator panel.

## 8. Proposal board

Separate the member’s effective weight from the collective’s DAO voting power. A membership ballot starts with neither Yea nor Nay selected. Review identifies the change, affected member, direction and current weight. Changing the voter, target or proposal invalidates the selection. Show a queued proposal separately from a wallet signature request and keep repeat submissions disabled while the transaction is in progress.

Each card should show:
- addition vs expulsion
- target account
- proposer
- threshold
- votes
- phase
- next available action

Proposal, reward, operator, and last-updated timestamps use the shared UTC formatter.
Action timing comes from the verified Mainnet block and canonical proposal status, not
the publisher's `generatedAt` value.

Proposal rows start collapsed. A proposal deep link selects the correct filter and opens
the matching row. Users can close that row and change filters after they open the link.

The Active filter contains discussion, voting, and execution-ready proposals. History
contains executed, expired, failed, and retracted proposals. All contains both groups.
The board selects Active when active proposals exist. Otherwise, it selects History.
Search matches proposal IDs, member names, proposer names, and canonical addresses.
Rows use newest-first order.

The New proposal button opens the membership form. Observers see a persistent member
requirement. The form retains address validation and the shared transaction pipeline.
Proposal errors appear beside the affected action. When an action moves a proposal
to History, a completion notice receives focus and links to that proposal.

Each row shows the yea/nay split and a threshold marker before expansion. Zero votes
show an empty bar and no passing claim. Threshold comparisons use exact integer values.
Percentages retain two decimal places at threshold boundaries.
The displayed percentage does not control action eligibility.

The voting record shows the voter, choice, weight, UTC date, and transaction link.
The domain mapper retains feed vote events. Canonical totals remain separate from the
record list because individual records can arrive later. Missing records and missing
dates have explicit states. Search and pagination limit the visible records to ten.
ENS lookups cover the visible voter page separately from the roster.
Closed disclosures do not request voter identities.
The record does not claim completeness or independent verification of each event.

Wallet participation uses the existing trusted wallet context. A recorded choice appears
only when the wallet has voted and a matching event exists. Untrusted reads and
wrong-network reads do not produce a wallet participation claim.
Actions retain the existing domain permissions and shared transaction flow.

Supported proposal actions:
- propose addition
- propose expulsion
- retract
- vote yea
- vote nay
- execute

The route-local scenario controls used during the initial prototype phase are retired.
YBC now seeds observer, member, operator, loading, empty-roster, empty-board, proposal,
rewards, and admin coverage through the shared floating debug panel and the shared E2E
bridge so the default `/ybc` route can keep production-like copy and navigation.
That production-like posture should avoid visible `mock` / `prototype` badges or
route-shell implementation notes on the default surface; debug state switching belongs
in the panel and bridge instead.
When no explicit debug preset is applied, the default runtime should follow the active
wallet on connect, disconnect, and account changes so `/ybc` keeps the same production-
like observer/member split a real connected route would show.
Debug setters that force terminal proposal phases must leave those proposals terminal:
executed, expired, failed, and retracted cards should expose no vote, retract, or
execute affordances after the phase flip.

## 9. Operator Scope For MVP

Expose only in-scope operator/admin affordances:

- add member
- remove member
- operator list visibility
- hooks visibility
- threshold visibility
- reward / bonus-related status

Do **not** build a generic arbitrary-call transaction builder in MVP.

## 10. Debug-backed seed scenarios

These scenarios remain the seed contract for the mock data model, but the debug-backed
runtime now exposes them as hidden debug presets and granular bridge setters instead of
page-local UI controls.
Admin access toggles in that runtime should mutate the viewer's effective operator
membership, not only local booleans, so debug mode can turn operator access on and off
symmetrically.

Required mock scenarios:

1. observer, not a member
2. member with matured weight
3. member with ramping weight
4. proposal in discussion phase
5. proposal in voting phase
6. passed proposal awaiting execution
7. expired proposal
8. operator/admin view

## 11. Copy posture

Prefer:
- `Collective Influence`
- `Voting Weight`
- `Ramping`
- `Proposal`
- `Execute`
- `Awaiting Execution`

Avoid:
- implying instant full weight for new stake
- implying expired proposals can be revived
- implying YBC has a fully generic arbitrary-execution UI in scope

## Shared app discovery

The shared navigation groups positions, DAO voting, contributors and reports. The current app is highlighted.
It includes the public governance-apps GitHub repository.
Links stay within the current local, preview, or production environment.
Destination links respect each app's release flag.

The shared voting notice appears below the header during an open DAO decision vote.
It shows the proposal count and the earliest closing time.
A dismissal applies to that deployment and voting period on the current browser origin.
A later voting period can show the notice again.
The notice stays hidden during loading, feed errors, stale data, and closed voting windows.

Both features require `NEXT_PUBLIC_ENABLE_GOVERNANCE_DISCOVERY=true` in production.
Development and preview enable them by default.
See [shared discovery delivery notes](../../shared/discovery-20261013.md) for validation and rollout details.

### DAO system share and row consistency

Use a full-width shared VoteResultsBar for all DAO voting power. The two blue
segments show members’ own power and power steered by YBC. Gray shows other DAO
power. Keep the split amounts and percentages in accessible hover, focus, and tap
help. Show only the available YBC amount, its share, and the DAO total outside it.
Read the numerator and denominator at the same verified DAO index block. If the
total is missing, stale, zero, or inconsistent, show an empty bar and unavailable
share. Do not substitute raw stake or internal YBC weight for DAO voting power.

Keep position badges equal in visible height even when an adjacent badge has a
larger touch target. Reserve two lines for position details, align badges at the
center, and use equal cell padding. Rows can grow when text wraps or is enlarged.
