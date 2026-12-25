# DAO Telegram alerts

For a production delivery gap, use the [six-stream recovery procedure](../../alerts-bot.md#recover-an-existing-six-stream-deployment). Preserve the existing cursor and delivery receipts.
The shared Worker now posts [RPC outage and recovery notices](../../alerts-bot.md#telegram-outage-and-recovery-notices) in this chat.

The DAO stream extends the existing `governance-alerts-bot-v2` Worker.
It uses one chat and the independent Durable Object `alerts:dao:v3`.
Its cursor starts at Ethereum block `25883944`.
The committed DAO flag is enabled. Existing streams retain their configuration.

## Alert catalogue

| Event | Message and next action |
| --- | --- |
| Proposal created | Proposal link, type, proposer, threshold, voting dates, and execution permissions. Read the proposal and join its discussion. |
| Discussion ending | Reminders 24 hours and 1 hour before voting opens. |
| Voting opens | Voting deadline and a link to the proposal. |
| Vote recorded | One transaction/proposal summary with personal choices and weights, collective changes, approval bar, and threshold gap. |
| Voting ending | Reminders 24 hours and 1 hour before voting closes. |
| Vote weight decay | Notice at the first block where the pinned Voter reduces new personal vote weight. Existing votes do not decay automatically. |
| Voting closes | Approval or rejection, final totals, and threshold. Zero turnout fails even when the threshold is zero. |
| Signal approved | Approval notice with no request for an execution transaction. |
| Execution window opens | Deadline, operator restriction or permissionless access, and instructions to review and simulate execution in the app. |
| Execution window ending | Reminders 24 hours and 1 hour before expiry. |
| Execution confirmed | The executor account and transaction. A signal finalization states that no actions ran. |
| Execution expires | The approved executable proposal missed its window and can no longer execute. |
| Author retracts | Voting and execution are unavailable. |
| Operator flags | The contract reason and notice that voting and execution are blocked. |
| Guardian vetoes | The contract reason and permanent execution block. Voting remains available only when the proposal was not also retracted. |
| Vetoed voting closes | Final totals with an explicit reminder that voting cannot remove the veto. |

All dates use `26 Oct, 11:53 UTC`, including the observation time at the end.
Transaction events link to Etherscan transactions. Deadline alerts link to their confirmed blocks.
Proposal links include the chain and Voting address, so numeric proposal IDs remain unambiguous.

Votes produce one message per transaction and proposal. Each message combines personal
vote updates, any identified YBC collective update, and the resulting proposal tally.
Separate transactions remain separate messages. A transaction that votes on two
proposals produces two messages.

Personal weights use the recorded Vote event, including LL/veYFI weight and vote decay.
The bot never assigns a share of collective weight to an individual member.
The YBC section combines its recorded contribution with stYFIx.
If role reads fail or role configuration changes within the block, all rows use
neutral account labels. Confirmed votes remain deliverable.

Messages show at most eight account updates, reducing this limit if needed to stay
within 4,096 HTML characters. An explicit omitted count links readers to the transaction.
Repeated account updates remain separate rows; replacement weights are never added together.
Tiny positive weights display as `<0.01` instead of zero.

A text bar shows approval from 0% to 100%. Its marker uses the proposal's stored
threshold, which can differ from 50%. The bar is approximate; passing status uses
exact integer arithmetic and requires positive turnout. Equality meets the threshold.
Percentages and percentage-point changes are rounded to two decimals.
Tiny nonzero changes remain explicit. A percentage-point gap shows the distance
from the threshold.

While voting remains open, the message says `Currently passing` or `Below threshold`.
A veto, flag, or retraction takes priority over a passing tally.
Those restrictions are labelled as end-of-block observations.
The voting deadline remains visible. Final result and execution alerts remain separate.

The footer lists Proposal, Discussion, Transaction, then the UTC observation time,
omitting unavailable links. Vote messages put these links on one line.

Message headings use one emoji, following the other alert channels:

| Emoji | Message type |
| --- | --- |
| 📝 | New proposal |
| 🗳️ | Vote recorded or voting opened |
| 💬 | Discussion ending |
| ⏰ | Voting or execution deadline approaching |
| 📉 | Vote weight decay started |
| 👍 / ❌ | Proposal approved / rejected |
| ▶️ / ✅ / ⌛ | Execution opens / completes / expires |
| ↩️ / 🚩 / 🛑 | Retraction / flag / veto |
| ⚙️ / 🔐 | Protocol configuration / role change |

Text labels remain explicit, including when the same emoji groups related events.

All proposal alert types use the verified title and available forum link, including votes, deadlines, results, moderation, and execution.
New-proposal announcements also include a summary excerpt. The bot and website share the summary selection helper.
An explicit Summary section takes precedence over author attribution below the title.

The `DAO_APP` service binding calls `/api/dao-data` on the existing `governance-apps` Worker.
That route uses the website's existing `DAO_DATA_URL`. No feed URL or secret needs to be entered for the bot.
The bot uses the same bounded feed reader and content validator as the website.
Service requests use `redirect: "manual"` and reject non-success responses, including redirects.
Cloudflare rejects `redirect: "error"` before dispatch, so that mode must not be used here.
It matches the chain, Voting address, proposal ID, and on-chain digest before accepting `contentBytes`.
Feed timestamps, status, and vote totals never replace confirmed chain observations in alerts.
The bot makes no direct IPFS requests and does not fetch URLs from proposal content.

Verified titles, summary excerpts, and forum links persist in the DAO object's storage, keyed by proposal identity and digest.
A feed request occurs at most once per run when uncached content is needed.
Cached content remains usable during feed outages and after restarts.
For uncached content, feed failures or producer delays preserve the cursor and retry on the next cron.
These retries continue for ten minutes from the first failure for that proposal and digest.
After ten minutes, alerts continue with the proposal ID and links.
The bot keeps trying the feed on later runs and caches content when it becomes available.
Controlled errors appear in `/status`; fallback warnings appear in structured logs without content or credentials.
The `dao_content_feed_failed` log identifies the failure stage, HTTP status when available, and a controlled error kind.
For example, `stage: "request"`, `httpStatus: null`, and `kind: "type_error"` indicate a request failure before any response.
A missing service binding is a configuration error and stops uncached DAO proposal delivery until corrected.

## Operator configuration alerts

The bot monitors every event in the pinned Voting and Voter contracts.
The configuration messages explain these changes:

- Proposal weight, cooldown, and blacklist contract.
- Voting period and Voter implementation.
- Execution delay, execution guard, and Executor implementation.
- Approval threshold. This change affects new proposals only.
- Proposal hooks, weight measure, and operator.
- Pending and accepted guardian or management transfers.
- Voter decay interval, delegated staking, YBC, and YBC weight aggregator.

Voting and execution parameter changes also affect existing proposals.
The scanner refreshes active proposals and recalculates their future deadlines.
It reads proposal thresholds from stored proposal data, rather than the current global threshold.

The supported deployment matches [the app configuration](examples/mainnet-deployments.json).
The ABI source is [Voting.vy](https://github.com/yearn/stYFI/blob/9395d5e6fffdfe21fda32af94d32fca1a4f7840b/contracts/governance/Voting.vy)
and [Voter.vy](https://github.com/yearn/stYFI/blob/9395d5e6fffdfe21fda32af94d32fca1a4f7840b/contracts/governance/Voter.vy).
An unreviewed Voter disables decay assumptions and produces a compatibility notice when configured.
A new Voting deployment or Voter implementation needs a coverage review and an explicit scanner update.

## Delivery and recovery

The shared cron runs once per minute and uses six confirmations.
Each DAO scan stops at the first event block or pending deadline, whichever comes first.
A binary search finds the first block at a deadline. Deadline alerts therefore work without contract events.
Events in that block take precedence over reminders. Retraction, flagging, or execution suppresses obsolete reminders.
The pinned Voter starts decay strictly after its configured boundary; the bot follows that comparison.

RPC reads use canonical block hashes with `requireCanonical: true`.
For vote changes, the bot reads parent-block proposal totals and prior account contributions.
It replaces each account's prior contribution with the event's recorded weight and support.
The replay must match the confirmed end-of-block totals before any transaction changes are shown.
Missing history or a mismatch removes changes and labels the tally `Approval at end of block`.
Role reads are also optional. Required event validation and final-block reads remain mandatory.
The scanner does not infer unique voters, sum replacement votes, or identify moderation callers from transaction senders.

Historical replay includes historical deadlines. Message timestamps describe those historical observations.
The final private chat must reach the confirmed head before participants rely on it.
Cancelled or elapsed reminder windows do not produce current-action messages.

The worker sends at most five messages per domain run.
Receipts prevent resending accepted messages when a run reaches its cap or restarts.
New vote receipts use `dao:<transaction>:<proposal>:vote-group:v1`.
Existing per-log receipts suppress already reported rows during an interrupted upgrade.
A fully reported old group receives its group receipt without another message.
A partially reported group states that totals cover the whole transaction.
Collective-only groups remain deliverable. Optional enrichment never changes the group identity.
New deliveries write the group receipt only; rollback to per-log delivery needs operator review.
The cursor and proposal state advance only after all messages for the scanned block have receipts.
Telegram `retry_after` pauses delivery without consuming the block.
The existing duplicate window remains: Telegram can accept a message before its receipt reaches durable storage.

Malformed events, missing required reads, and canonical hash mismatches stop the DAO stream at its saved cursor.
The other streams continue independently. Errors appear in structured logs and authenticated `GET /status`.
This extension does not send infrastructure warnings to Telegram.

## Consolidated vote validation

The grouped-alert change retains the existing `alerts:dao:v3` object, cursor, and
lifecycle receipts. It requires no full replay or storage reset.
The earlier content-replay rollout below describes the existing v3 generation.

The historical fixture in
[dao-vote-crossing.json](../../../tests/unit/workers/fixtures/dao-vote-crossing.json)
comes from the published gov-apps-stats feed at
[dao.json](https://data.dao-ops.com/prod/dao.json).
It records transaction `0x6b8a0d2a38e0fddd6e61890020a70c9fa47e60e612d53cb35d1c097002f9e5c3`,
where one member vote and two collective updates move approval from 100% to about 31.25%.
The fixture records the feed hash and snapshot block.
It is producer evidence, not independent RPC verification.
Runtime alert totals continue to come from confirmed contract observations.

The tests cover this crossing, replacement votes, separate transactions within a
block, multiple proposals, missing history, unknown roles, and legacy receipts.
They also cover threshold equality, zero turnout, unusual thresholds, and large messages.
[Grouped-message snapshots](../../../tests/unit/workers/__snapshots__/alerts-bot.dao-vote-summary.test.ts.snap)
show the actual renderer output. Local HTML inspection cannot prove native Telegram
layout; a private-chat acceptance check remains part of deployment.

## Configuration and rollout

| Setting | Purpose | Current configuration |
| --- | --- | --- |
| `DAO_TELEGRAM_CHAT_ID` | Cloudflare secret for the final DAO chat | Managed on the deployed Worker |
| `ALERTS_DAO_ENABLED` | Enable DAO scanning and delivery | `true` |
| `DAO_ALERT_VOTES_ENABLED` | Include grouped vote messages | `true` |
| `DAO_APP` | Service binding to the website's configured feed route | `governance-apps` |

The existing `RPC_URL`, `TELEGRAM_BOT_TOKEN`, and `ADMIN_TOKEN` are shared.
The RPC must support historical calls by canonical block hash.
Setting `DAO_ALERT_VOTES_ENABLED=false` suppresses grouped vote messages; proposal totals and lifecycle alerts remain active.

For the content fix and fresh replay, deploy the alert Worker with the committed service binding.
The existing website route needs no deployment or new configuration.
Keep the current Worker name and chat ID. The registry now selects a fresh DAO object, `alerts:dao:v3`.
Its empty cursor, receipts, and content cache restart the full DAO history from block 25,883,944 inclusive.
The old `alerts:dao:v1` and `alerts:dao:v2` objects remain stored. Their receipts do not suppress messages in the fresh replay.
Other domains retain their object names, cursors, and receipts.
Existing Telegram posts remain; replay adds new messages with titles and icons to the configured group.

To start the prepared replay, deploy the current checkout:

```fish
npx wrangler deploy --config wrangler.alerts.jsonc --keep-vars
```

The enabled cron starts replay automatically. No storage deletion, reset endpoint, migration, or new secret is required.
Check the DAO entry in authenticated `/status` for `objectName: "alerts:dao:v3"`.
Before its first run, `cursorBlock` is 25883943. Then it advances until `caughtUp: true` without an error.
Review the new messages before accepting the replay. Old messages can be removed manually if a clean group history is desired.
Subsequent deployments keep the `v3` cursor and resume; they do not restart replay again.

Deploy this replay together with the supported-redirect service-request fix.
The first deployment replays the complete DAO history, including events previously delivered without titles.
It creates new Telegram posts; it does not edit or delete existing messages.

For a new installation, keep DAO disabled until the destination secret is configured:

1. Create the final private DAO chat and add the existing bot with permission to post.
2. Configure `DAO_TELEGRAM_CHAT_ID` with `npx wrangler secret put DAO_TELEGRAM_CHAT_ID --config wrangler.alerts.jsonc`.
3. Review the DAO message snapshots and run the checks below.
4. Set `ALERTS_DAO_ENABLED=true` in the reviewed deployment configuration.
5. Deploy the alert Worker through the existing release process.
6. Check the authenticated status until DAO reports `caughtUp: true` without a saved error.
7. Review replay messages, links, deadline ordering, and Telegram delivery in the private chat.
8. Make the chat available to participants after replay acceptance.

To pause DAO delivery, set `ALERTS_DAO_ENABLED=false` and deploy the configuration.
Its stored cursor and receipts remain available when delivery resumes.
Do not change the object name for routine deployments or reuse another stream's cursor.
Another deliberate full replay requires a new DAO generation in a reviewed change, following the shared runbook.

## Validation

```fish
npm run typecheck
npm run lint
npm run test
npx wrangler deploy --dry-run --config wrangler.alerts.jsonc --outdir /tmp/dao-alerts-bundle
```

The focused suites cover event decoding, quiet deadlines, cancellations, vote replacement semantics, configuration changes, canonical reads, feed identity, content integrity, message bounds, and recovery.
Content tests cover the website's configured feed route, all proposal alert types, durable caching, bounded retries, timeouts, and oversized responses.
The workerd integration test bundles the actual reader and renderer and calls a second local Worker through a service binding.
It verifies proposal #0 enrichment and redirect rejection in the Workers runtime, where Node fetch mocks missed the unsupported redirect mode.
Exact HTML examples are in [the snapshot catalogue](../../../tests/unit/workers/__snapshots__/alerts-bot.dao.test.ts.snap).
These examples use fictional proposal data and observation times.
No app route or UI flow changes are required.

Local validation including the service-request fix on 5 October 2026 passed typecheck, lint, the Worker dry-run build,
and all 1,924 tests across 178 files with two test workers.
All 33 DAO message snapshots include the event icons.
The routing test checks that DAO starts fresh while other domain cursors and old DAO receipts remain intact.
The lower concurrency avoids an intermittent timeout in an existing publication-store test.
All 560 local DAO documentation targets passed the link check.
The new reader verified the two live proposals from the website feed in a read-only check.
Both returned a title, summary, and forum link using one feed response.
The earlier live-feed check used a simulated binding and did not validate Cloudflare request-option support.
On 5 October 2026, an isolated Cloudflare preview using the production compatibility date reproduced the invalid redirect error.
The same preview called the live `governance-apps` binding with `redirect: "manual"` and received HTTP 200 with both proposal titles.
The service-request fix still requires a bot deployment. These read-only checks did not send Telegram messages or change replay state.

## Coverage limits and integrator notes

Reverted transactions emit no successful contract events. The bot cannot observe failed execution attempts or wallet simulation failures through this scanner.
An execution-window alert describes timing and permissions. It does not prove that an execution simulation succeeds.
Forum replies, private drafts, content uploads without proposals, and per-wallet eligibility changes are outside this on-chain stream.
The app remains the source for fresh wallet eligibility and transaction preparation.

No new dependency, Durable Object class, or storage migration is required.
The content update adds the configured `DAO_APP` service binding and separate additive content cache records.
Existing domain records load without a DAO state field. New DAO records use their own object identity.
The DAO extension can merge independently of frontend changes.
Enabling delivery requires the destination secret and private replay acceptance.
This change does not deploy the Worker or send live Telegram messages.
