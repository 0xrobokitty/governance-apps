# stYFI UI Spec v3.3

**Status:** Final
**Applies to:** `styfi.yearn.fi` (and `/styfi` route)
**Last updated:** 2026-12-25

---

## 1. Scope & Purpose

This document defines the **UI and interaction model** for `styfi.yearn.fi`.
It specifically addresses:

- **State-driven dashboard:** One flat surface that unifies education and utility.
- **Account Summary split:** New users see mode education; returning users see positions.
- **Account-specific actions** appear on the connected network.
- **Clear cooldown semantics:** Explicit Unstaking, Withdrawable, and safety copy.

---

## 2. Core Architecture

### 2.1 State Management (Single Page Client)
- **Location:** `app/styfi/StyfiPageClient.tsx`
- **State:** `selectedAsset` (`"stYFI" | "stYFIx"`)
- **Default selection logic (on mount):**
  1. Fetch account state.
  2. If `stYFIx` balance > `stYFI` balance → select `stYFIx`.
  3. Else if `stYFI` balance > `stYFIx` balance → select `stYFI`.
  4. Else (both 0) → select `stYFIx` (default/recommended).
- **Derived:** `isNewUser = totalBalance === 0`.

### 2.2 Data Flow
- `StyfiPageClient` derives `selectedAsset` and `isNewUser`.
- `StyfiPageClient` also reads `VeyfiAccountState` and derives normalized `externalPositions` (veYFI + staked LLYFI totals in YFI units).
- `AccountSummary` receives local balances. `OtherPositions` receives external positions and membership.
- `StyfiCockpit` receives `selectedAsset` and `onSelectAsset`.
- `useStyfiApr` supplies the reward rates and portfolio contributions. Page components only format these values.

---

## 3. Page Structure

1. Shared navigation, protocol stats and DAO voting notice
2. Stake YFI and either a direct/delegated choice or the wallet's positions
3. Connected management and rewards
4. Other positions and the cross-app notice
5. Contracts disclosure

## 4. Account summary

- Before connecting, compare both routes and connect from one prompt. Keep an explicit voting choice across connection. Switching wallets resets the choice and drafts. On the wrong network, explain how to switch.
- Loading the main account is independent of the locker request. A failed read is distinct from a zero balance.
- First stake and locker-only wallets use one comparison. Select stYFIx by default. Show the cost of switching before requesting a stake.
- Holders see local positions first. Total YFI is active plus the amount leaving, which includes the ready amount. Selecting a released position opens Unstake with the withdrawal controls first. Changing assets clears the amount.
- Other positions follow management. Asset rows show native units alongside the YFI equivalent. A locker’s remaining stream includes any released portion. Count it once, even after the whole stream unlocks. Open the corresponding veYFI row using the host-aware locker link. A migrated lock shows date, status and boost.

### YBC membership

- YBC appears in the governance positions section alongside external token positions.
- The identity uses the app registry's blue Yearn glyph, **Yearn Builders Collective**, and **YBC**.
- One right-aligned YFI value is labeled **Estimated backing**. There is no separate percentage metric.
- Hover, keyboard focus, or tap opens the calculation: reward share × total collective backing ≈ estimated backing.
- The tooltip explains that this allocation supports rewards. It is not an additional deposit or a withdrawable balance.
- Existing unstaking and withdrawable amounts remain in their original token rows.
- A zero-stake member keeps the row. Disabled reward information appears in the tooltip when applicable.

---

## 5. ModeComparison (Shared)

- The recommended stYFIx option appears first. The two options stack on phones and align their rate footers on desktop. Labels and badges can wrap.
- stYFI lets the holder vote directly. Its estimate ranges from base rewards to full participation.
- Recommended stYFIx delegates voting to YBC. Its blue estimate assumes full YBC participation and reflects pool backing and active supply. The actual recorded pool rate appears in the protocol stats bar.
- The estimates are neither forecasts nor guarantees. Missing prices produce unavailable values.

## 6. StakeManageCard

A new holder sees the selected asset next to the amount. Existing holders can switch assets, see the estimate, and compare voting and rewards in a scrollable dialog. Choosing a route closes the dialog and restores focus. The estimate stays visible in both tabs.

### 6.3 Tabs
- **Variant:** Line tabs (text + underline) to differentiate action from scope.
- **Stake:** Approve → Stake flow. Input unit: YFI.
- **Unstake:** Refactored flow (below).

### 6.4 Rewards Card (Yield & Rewards)

The card shows **Current APR** for an active portfolio. Inactive wallets can see the recorded pool rate in the stats bar.
The total includes base rewards, delegated rewards, external positions, Vote Boost, and YBC income.

Hover, keyboard focus, or a tap on the APR opens its calculation tooltip.
Each income source appears once, followed by the total. All contributions use the same active-capital denominator.
The tooltip explains historical reward attribution and the completed reward epoch when applicable.
It labels the percentage contribution as **Vote Boost rewards**.
It retains external income that still streams after a position closes.

Eligible personal positions show a compact **Applied Vote Boost: 2.5×** line below the APR.
This multiplier uses the completed reward epoch's participation and effective component scales.
Its tooltip shows the applied calculation and identifies the reward period.
A separate section shows current six-epoch participation, which affects rewards from the next epoch.
This multiplier applies to stYFI reward weight, not to the total portfolio APR.

Tooltip labels use dotted text underlines. Escape dismisses a focused tooltip.

The reward-token symbol links to its Yearn vault. Its APY badge stays separate from the staking APR.
The payout section retains the claimable USD value, token amount, and **Claim rewards** button.

| State | Display |
| --- | --- |
| Disconnected | Current stYFIx APR and a wallet connection prompt |
| Loading | Skeleton for account data and a dash for pending rates |
| Unavailable APR | Explicit unavailable values; existing rewards remain claimable |
| Stale YFI price | Precise available price timestamp inside the APR tooltip; no repeated notice or asterisk |
| Blacklisted | Existing restriction banner and disabled claim action |

See [Vote Boost APR derivation](vote-boost-apr.md) for contract sources and calculation rules.

---

## 7. Unstake Tab (Refactored)

- **Terminology:** Use **Unstaking** (not Exiting).
- **Withdrawable visibility:** If `withdrawable > 0`, show a Withdraw section **above** the cooldown input.
- **Safety warning:**
  - **Condition:** `withdrawable > 0` while the "Start new cooldown" form is visible.
  - **Banner title:** "Re-locking liquid funds"
  - **Banner body:** "You have **{formattedLiquid} {symbol}** available to withdraw. Starting a new cooldown will re-lock these funds for the full duration."
  - **Behavior:** Warning is informational only; do not disable/block the "Start new cooldown" CTA.
- **Ghost button label:** "Start new cooldown".

---

## 8. Copy & Tone

- **Mode Badges:** "Vote-dependent APR" vs "Delegated".
- **Status Labels:** Active, Unstaking, Withdrawable.
- **Avoid green** for withdrawable values; use brand accents.

---

## 9. State Matrix

| User State | Condition | View |
| :--- | :--- | :--- |
| Active | `stYFI/stYFIx > 0` | Staked YFI rows, plus Other Governance Positions when external data exists |
| Hybrid | `stYFI/stYFIx = 0` and external positions > 0 | Your Governance Positions, then ModeComparison |
| Newbie | `stYFI/stYFIx = 0` and external positions = 0 | ModeComparison only |

---

## 10. Cross-App Nudge

- **Goal:** Contextual guidance to `/veyfi` without interrupting staking flows.
- **Trigger policy:** Show at most one nudge, and only for high-intent actions:
  - legacy veYFI migration available
  - unstaked liquid locker tokens in wallet
  - intentionally **does not** show passive/manage-only nudges to avoid fatigue
- **Connection gating:** Nudge evaluation requires an actual connected wallet (`wagmi` connected), not only mock fallback identity.
- **Data path:** stYFI uses a lightweight veYFI nudge read (`getNudgeState`) instead of full veYFI account hydration.
  - Includes only: legacy migration signal + per-token liquid locker balances.
  - Excludes: allowances, cooldown streams, redemption caps, and cockpit-level data.
- **Copy source:** All nudge copy is defined in shared message config (`app/_shared/messages.ts`), not hardcoded in hook logic.
- **Amount formatting:** token values use standard token formatting with 4 decimal precision; liquid locker copy lists per-token symbols and amounts.
- **Visual treatment:** Brand-tinted banner with row-collapse animation (`grid-template-rows`) and top-right dismiss action.
- **Dismiss behavior:** `X` only; dismissal snoozes for 7 days per wallet and nudge ID.
- **CTA behavior:**
  - Label: "Visit veYFI website"
  - Opens in a new tab with external-link icon
  - Hostname-aware routing via governance link resolver:
    - `localhost` / `app.dao-ops.com` -> path-scoped `/veyfi`
    - `*-beta.dao-ops.com` -> canonical `https://veyfi-beta.dao-ops.com`
    - `*.yearn.fi` -> canonical `https://veyfi.yearn.fi`
- **Deep-link behavior:** CTA routes include `source=nudge` + action/focus params.
- **Scroll reliability:** Target scrolling uses DOM-observer readiness checks (`MutationObserver`) rather than fixed timeout delays.

---

## 11. DAO Governance Discovery

The shared app directory offers the same enabled destinations on desktop and mobile.
The DAO voting link opens in the same window and preserves the current host environment.

- **Active notice:** The shared notice appears immediately below the Total Supply, Staked, and APR stats bar during an open DAO decision vote. stYFI no longer requests Snapshot proposals.
- **Closing time:** The notice shows the proposal count and the earliest closing time. It disappears at the deadline without a page reload.
- **Dismissal:** The browser remembers each dismissed deployment and voting period. A later period can show the notice again.
- **Unavailable data:** Loading, feed errors, stale observations, and invalid data do not produce an active notice.
- **Existing nudges:** The stYFI cross-app nudge operates independently of the shared voting notice.
- **Scope:** Proposal discovery and links only. Eligibility checks and voting remain in the DAO app.

The shared app footer groups staking, governance, and contributor destinations.
Its heading is “Yearn DAO”. A single “veYFI & Liquid Lockers” link opens `/veyfi` to manage both types of position.
Its links preserve the current host environment and respect app release flags.
It also links to the public governance-apps GitHub repository.
Half a viewport of bottom padding lets users scroll the last footer links to the middle of the window.

In production, the footer and notice require `NEXT_PUBLIC_ENABLE_GOVERNANCE_DISCOVERY=true`.
The app directory remains independent of the notice flag.
See [shared discovery delivery notes](../../shared/discovery-20261013.md) for rollout details.
