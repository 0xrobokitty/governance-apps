# Security Hardening: Production Baseline

Status: Active baseline for all application routes
Updated: 2026-12-12

This document defines the enforced frontend security controls and release invariants.

Operational playbook:

- Runtime mode guide and deploy checklists: `docs/shared/runtime-modes.md`

## 1. Scope and Runtime Split

- `styfi` and `veyfi` are production surfaces.
- Additional applications use explicit production exposure flags. A disabled route must remain inaccessible on paths and dedicated hosts.
- Debug routes are disabled by default in production runtime.

## 2. Supply Chain and Dependency Policy

### 2.1 Deterministic Dependencies

- Direct dependencies and devDependencies are pinned to exact versions in `/package.json`.
- Dependency versions must be exact semver specifiers (`x.y.z`, with optional prerelease/build metadata).
- Tags, ranges, git URLs, and protocol aliases are rejected, except for two pinned TypeScript development aliases.
- `@typescript/native` can alias an exact `typescript` release. `typescript` can alias an exact `@typescript/typescript6` release.
- This exception supports the TypeScript 7 CLI alongside the compiler API required by Next.js and ESLint. Other alias names and targets remain rejected.
- `packageManager` is pinned to an exact npm version and CI installs that exact npm version before dependency installation.
- `package-lock.json` is required and must use `lockfileVersion >= 3`.
- GitHub Actions are pinned to full commit SHAs with same-line version comments so Dependabot can update the SHA and human-readable version together.
- Packages that declare npm lifecycle install scripts are rejected unless the exact lockfile path and version are allowlisted in `/scripts/validate-dependency-policy.mjs`.
- Dependabot version updates are enabled for GitHub Actions and npm with a 7-day cooldown.

### 2.2 Local Install Policy

`/.npmrc` enforces:

- `save-exact=true`
- `engine-strict=true`
- `min-release-age=7`
- `audit=false`
- `fund=false`

`ignore-scripts=true` is intentionally not set globally. This app depends on reviewed native/binary packages such as `esbuild`, `sharp`, `workerd`, and `wrangler`, where install scripts perform platform binary selection or validation. New install scripts must be reviewed and allowlisted by exact lockfile path and version instead.

### 2.3 CI Enforcement

CI workflow `/.github/workflows/security-and-quality.yml` enforces:

- `npm run validate:deps`
- configured npm release-age policy
- `npm ci` (no floating installs)
- `npm run validate:prod-env`
- `npm run typecheck`
- `npm run lint`
- `npm test`
- A production Worker build and runtime check with gated apps disabled
- Playwright checks of enabled production DAO endpoints and host routing with a local upstream
- Chromium scenarios tagged `@enabled-apps` for DAO, Teams, Treasury, YBC and yETH Recovery in a separate development build. This job uses fixture wallets, publication failures and stale data without production credentials.

The production build generates and checks Next.js route types. This catches
framework type changes that a fresh checkout's standalone typecheck cannot detect.
The build does not deploy the application.

Deployment workflows apply the same dependency policy before building or deploying workers.

### 2.4 Release-Age Override Path

The default policy rejects package versions published less than 7 days ago. For an urgent security fix that cannot wait for the age window:

1. Manually verify the advisory, upstream release, changelog, and package provenance.
2. Update the dependency and lockfile with the age gate disabled only for the local command:

```bash
env npm_config_min_release_age=0 npm install <package>@<version> --save-exact
```

Use `--save-dev` as well when the override is for a development dependency.

3. Add `.github/npm-release-age-overrides.json` in the same PR:

```json
{
  "overrides": [
    {
      "package": "<package>",
      "version": "<version>",
      "expires": "YYYY-MM-DD",
      "reason": "Urgent fix for <advisory or incident>",
      "reference": "https://..."
    }
  ]
}
```

Rules:

- `expires` must be within 14 days and is checked in UTC.
- The override must reference a package/version present in `package-lock.json`.
- CI disables the npm release-age gate only while a non-expired override exists.
- npm does not currently provide per-package release-age exclusions, so this override disables the age gate for the install run; reviewers must treat the lockfile diff as part of the exception review.
- Remove the override once the package version is older than 7 days or the emergency is resolved.

### 2.5 Zod and Undici security updates (2026-10-30)

The application uses Zod 4.6.6 to address
[GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5).
Bounded DAO collection tests verify rejection before element parsing begins.
The regenerated DAO JSON Schema hoists shared definitions and uses `oneOf` for distinct event types.
These output changes preserve the accepted feed contract.
This patch does not add limits to schemas with unbounded collections or to HTTP response bodies.

The Undici override pins every installed copy to 7.30.1, which includes the
[October security fixes](https://github.com/nodejs/undici/releases/tag/v7.30.1).
Both versions meet the seven-day release-age policy. The install-script allowlist is unchanged.

The completed wallet migration removed `@coinbase/cdp-sdk` and `@reown/appkit-wallet` from the lockfile.
Their historical Zod findings no longer apply to the installed dependency graph.

### 2.6 DAO immutable attachment boundary

DAO proposal content uses one authenticated-manifest model. The onchain
`bytes32` is the SHA-256 digest of the exact fixed-order canonical content JSON,
including its required final LF; the content
CID is its CIDv1/raw/SHA-256/Base32 representation. Each asset digest names and
authenticates one independent raw block. A `./assets/...` target is an exact
relative manifest attachment lookup, never a child path under the content CID.
A direct `ipfs://` target accepts one exact canonical raw asset CID with no
path, slash, query, or fragment and must match one unique manifest digest.
Duplicate normalized paths or digests fail. Both target forms resolve only to
`https://ipfs.io/ipfs/<assetCid>` with no suffix.

The manifest permits at most 16 assets, 512 UTF-8 path bytes, 127 UTF-8 media
type bytes, 2,097,152 bytes per asset, and 33,554,432 aggregate declared bytes.
Image metadata permits at most 8,192 px per dimension and 33,554,432 pixels.
The 2 MiB per-asset limit keeps each attachment in one raw block for the
intended block-exchange and pinning paths. The browser renders cards only and
makes no asset request until the user opens one. A card is accepted only for a
sole image token in a top-level body paragraph after the summary; nested or
mixed image contexts fail. It never renders SVG inline.

### 2.7 Build and transport compatibility overrides

These overrides pin patches for [glob](https://github.com/advisories/GHSA-qxr8-q827-836c),
[minimatch](https://github.com/advisories/GHSA-3924-r96c-gp9w),
[Terser](https://github.com/advisories/GHSA-6jpm-p5cq-9q44) and
[ws](https://github.com/advisories/GHSA-37g9-w4hg-h9qr). Recheck the resolved versions
when updating a parent and remove overrides when the parent includes the fix.

| Parent | Installed child |
| --- | --- |
| `@opennextjs/cloudflare@1.20.16` | `glob@14.0.7` |
| `@node-minify/core@9.0.2` | `glob@14.0.7` |
| `eslint@10.12.0` | `minimatch@11.0.10` |
| `@eslint/config-array@0.23.5` | `minimatch@11.0.10` |
| `@typescript-eslint/typescript-estree@8.70.1` | `minimatch@11.0.10` |
| `glob@14.0.7` | `minimatch@11.0.10` |
| `@node-minify/terser@9.0.1` | `terser@5.51.4` |
| `viem@2.57.7` | `ws@8.23.1` |
| `miniflare@5.20261104.0-beta` | `ws@8.23.1` |

WalletConnect stays on ws 7.5.14. ESLint resolves [cross-spawn](https://github.com/advisories/GHSA-w3gc-668g-rf8f) 7.1.2 through its existing range.

Upgrade glob and minimatch together. Minimatch 11 uses Matcher objects where older glob releases expect regular expressions.
Glob 14 supports that representation. ESLint and its parser use the retained matching APIs.
The legacy React, import, and accessibility plugins retain their callable minimatch 3 dependency.
Do not replace those copies with a global minimatch 11 override.

Glob 14 provides CommonJS and ESM module APIs but removes its CLI.
The app's build tools use module APIs and need no CLI replacement.
Tests cover OpenNext manifest discovery, cache Path objects, real minification, hostile filenames, cancellation, lint discovery, and parser boundaries.
The cancellation tests check that filesystem reads stop after rejection.
The pattern test checks the default preprocessing limit in a process with bounded time and memory.

All selected releases meet the seven-day rule. The Node 26 toolchain meets their engine requirements.
No direct dependency, install-script exception, or release-age exception is added.
When an accepted parent upgrade provides compatible patched children, remove its override and rerun the compatibility tests and Worker build.

### 2.8 Picomatch repeated extglob guard

[GHSA-fc5q-39xc-vjpf](https://github.com/advisories/GHSA-fc5q-39xc-vjpf) has no
published fix as of 18 November 2026. Picomatch is used by the wallet
dependency tree and by build and test tools. Some tools bundle their own copies.

The root `postinstall` hook patches the locked picomatch 2.3.2 and 4.0.7
parsers and the copies embedded in Next.js, Playwright, and dotenvx. The guard
checks the original and patched file hashes. A changed version or unexpected
file stops the install for review. Production-only installs patch all present
copies and can omit the development-only ones.

The patched parser rejects repeated extglob operators `+(…)` and `*(…)` before
it compiles a regular expression. Use standard globs such as `**/*.ts` or
braces such as `*.{ts,tsx}` for repository file selection.

Run `npm ci` with scripts enabled. Both build commands run
`npm run check:picomatch` to verify the installed guard. Registry audits do not verify these local
patches. When an upstream fix is available, update all
standalone and bundled copies, rerun the full checks, then remove the guard.

## 3. Production Runtime Invariants

Validation script: `/scripts/validate-prod-env.mjs`

Runtime mode contract:

- `NEXT_PUBLIC_RUNTIME_MODE` is the canonical runtime selector (`development`, `preview`, `production`).
- If unset, runtime mode falls back to deployment markers (`VERCEL_ENV`, `CF_PAGES_ENV`, `DEPLOYMENT_ENV`) and then `NODE_ENV`.

Production invariants (enforced when runtime mode resolves to `production`):

- The production validation script requires an explicit `NEXT_PUBLIC_RUNTIME_MODE` of `production` or its alias `prod`. Deployment markers cannot override a missing or invalid value.
- Wallet and protocol initialization each validate the production flags, even if an earlier check failed.
- `NEXT_PUBLIC_USE_MOCKS` must be `false`
- `NEXT_PUBLIC_E2E` must be `false`
- `NEXT_PUBLIC_WC_PROJECT_ID` is required
- `NEXT_PUBLIC_GLOBAL_DATA_URL` is required
- `NEXT_PUBLIC_RPC_URLS` is required and must include at least one URL
- `NEXT_PUBLIC_TEAMS_DATA_URL` is required when `NEXT_PUBLIC_ENABLE_TEAMS=true`
- `NEXT_PUBLIC_YBC_DATA_URL` is required when `NEXT_PUBLIC_ENABLE_YBC=true`

Feature gating in production:

- Production reads `NEXT_PUBLIC_ENABLE_DAO` from the repository variable and defaults to `false`.
  Enabling DAO exposes live routes. Mocks, E2E and review controls stay disabled in production.
  Content publication requires separate server configuration.
- `NEXT_PUBLIC_ENABLE_TEAMS=true` is required to expose Teams route/host.
- `NEXT_PUBLIC_ENABLE_YBC=true` is required to expose YBC route/host.
- `NEXT_PUBLIC_ENABLE_YETH=true` is required to expose yETH route/host.
- `NEXT_PUBLIC_ENABLE_DEBUG_UI=true` is required to expose `/debug/ui`.
- Teams/YBC production flags are whole-app exposure gates for this launch. Do not add
  separate write-only flags or per-app mock/live switches unless the rollout model
  changes materially. `NEXT_PUBLIC_USE_MOCKS` must stay globally disabled in production.
- `yeth.yearn.fi` host routing always rewrites to `/yeth`; when yETH is disabled, the route gate returns 404 instead of falling through to launcher content.

Canonical discoverability metadata:

- `metadataBase`, `rel=canonical`, and OG URLs come from the production app registry and always use the app's `*.yearn.fi` origin.
- Request host headers do not influence canonical metadata.
- Only approved public production hosts publish sitemap entries. stYFI and veYFI are currently approved; Teams, YBC, and yETH remain excluded until their rollout decisions change.
- Approved hosts publish a concise, host-specific `/llms.txt` generated from the same registry. It contains stable descriptions and canonical links only, avoiding live protocol values that could become stale.
- Non-public, preview, local, and not-yet-approved hosts receive `X-Robots-Tag: noindex, nofollow`.
- The six exact governance beta hosts under `dao-ops.com` remain noncanonical,
  noindex, and absent from sitemap and `llms.txt`. Cloudflare Access must protect
  every path with the approved reusable GitHub organization/team policy. Use
  exact self-hosted applications, not a wildcard. Do not add public bypasses or
  protect `app.dao-ops.com`, shared paths, public `*.yearn.fi`, or unrelated
  hosts. Custom domains and robots metadata are not authentication boundaries.
- `robots.txt` leaves Next.js JavaScript and CSS assets crawlable while excluding API and debug routes.

## 4. Transaction Safety Controls

Mainnet-only write protections:

- All write preparations enforce `chainId === 1`.
- Non-mainnet writes fail fast before signing.

Pre-simulation protections:

- Every on-chain write path performs contract simulation before wallet signing.
- Submitted writes reuse simulation requests to prevent accidental chain drift.
- Predictable reverts are caught pre-signature and flow through normalized tx error handling.

## 5. Blacklist Policy Enforcement

`OnchainStyfiClient` now resolves `isBlacklisted` from `STAKING_MIDDLEWARE` on-chain using function-signature fallback probes:

- `isBlacklisted(address)`
- `is_blacklisted(address)`
- `blacklisted(address)`
- `blocked(address)`

Behavior:

- If a known probe resolves, UI uses `clear` or `blocked`.
- If no probe resolves, fallback is explicit: `unknown`.
- `unknown` is treated as a silent, non-blocking state in UI (no blacklist-status warning copy).
- Only explicit `blocked` status applies blacklist action restrictions.

## 6. Browser Security Headers

### 6.1 CSP and Nonce

Middleware sets a nonce per request and injects CSP with nonce-based script policy.

- App surfaces (`/styfi`, `/veyfi`, `/yeth`, including host-rewritten equivalents) enforce nonce-based script policy.
- Non-app routes use a static-compatible script policy (`'unsafe-inline'`) to avoid global dynamic rendering requirements.
- Theme bootstrap is served as a same-origin external script (`/yearn-theme-init.js`) instead of inline script markup.
- `HEAD` requests preserve original path semantics on shared hosts and apply host-prefix rewrites only for mapped app hosts, keeping `HEAD` and `GET` status behavior aligned.

### 6.2 Additional Browser Hardening

Enforced headers include:

- `Strict-Transport-Security`
- `X-Content-Type-Options`
- `Referrer-Policy`
- `X-Frame-Options` (`DENY`) by default for non-governance surfaces
- `X-Robots-Tag` (`noindex, nofollow`) for non-production runtime modes and non-public hosts
- `Permissions-Policy`
- `Cross-Origin-Opener-Policy`
- `Cross-Origin-Resource-Policy`
- `Origin-Agent-Cluster`

Policy is tuned to remain wallet-compatible (`same-origin-allow-popups`, broad `connect-src`/`frame-src` wallet domains).

### 6.3 Safe App Compatibility Controls

To support Safe custom app embedding while preserving clickjacking protections, the app uses a scoped policy:

- Non-governance routes keep strict anti-framing controls:
  - `X-Frame-Options: DENY`
  - CSP `frame-ancestors 'none'`
- Governance app requests (`/styfi`, `/veyfi`, `/yeth`, including mapped governance hosts) allow iframe embedding only from Safe origins via CSP `frame-ancestors` allowlist:
  - `https://app.safe.global`
  - `https://*.safe.global`
  - `https://gnosis-safe.io`
  - `https://*.gnosis-safe.io`
- `/manifest.json` provides the Safe app metadata at the site root.
- `public/_headers` sets CORS headers for this file in Cloudflare Static Assets. Cloudflare serves the file before the Next.js Worker runs.
- `next.config.ts` keeps the same CORS policy for the Next.js server. Next.js headers alone do not cover Cloudflare asset responses.
- `npm run validate:worker-runtime` checks the built manifest through the local Cloudflare runtime, including both reported hosts and the public icon.

Safe fetches the manifest from its own origin before it opens the app. Missing CORS headers cause the custom-app form to reject valid metadata.
This failure occurs before the wallet connector runs. The CORS exception covers only `/manifest.json` and does not change API access or iframe permissions.

After deployment, add `https://dao.yearn.fi` and `https://styfi.yearn.fi` through Safe's custom-app form.
Both manifests must return HTTP 200 and `Access-Control-Allow-Origin: *` to requests from `https://app.safe.global`.
A Next.js development-server test does not verify this Cloudflare behavior.

Security rationale:

- A global removal of framing protections would materially increase clickjacking exposure.
- Keeping `DENY`/`'none'` as defaults preserves defense-in-depth for all non-Safe traffic.
- The Safe exception is constrained to governance app surfaces and a narrow origin allowlist, minimizing blast radius while enabling Safe compatibility.

### 6.4 Middleware Convention Decision

- Next.js 16 emits a deprecation warning recommending the `proxy` convention.
- This repository intentionally keeps the `middleware.ts` convention for now so routing and header logic stay centralized in the current deployment path.
- The warning is expected and currently treated as non-blocking.

## 7. Accepted Risk: Unsigned Off-Chain Global Data

Current accepted risk:

- Global stats (`NEXT_PUBLIC_GLOBAL_DATA_URL`) are schema-validated but not cryptographically signed.

Current impact boundary:

- These payloads drive display-only global stats and inventory previews.
- Transaction arguments and signing flows are sourced from wallet-connected chain reads and explicit user actions, not from remote JSON.

Mitigations in place:

- Zod validation with null-safe fallback behavior.
- Same-origin API proxying for fetch isolation.
- On-chain reads used for account-critical values where available.

Future hardening (recommended):

- Publish signed payloads with key rotation policy.
- Verify signatures in API routes before payload admission.
- Add freshness/rollback guards (timestamp + monotonic version checks).


## Bounded requests and route policies

The shared feed transport sends credentials only on same-origin browser requests
so protected beta APIs receive the Access session. Server requests omit credentials.
The transport does not follow redirects.
Configure direct feed URLs. An HTTP error or oversized response triggers best-effort
cancellation without waiting for the upstream stream to close.
One 10-second deadline covers each fetch and its response body.
The global feed limit is 1 MiB. The legacy yETH feed limit is 64 KiB.
The same limits apply to the API proxies and direct client reads.
Timeout responses use HTTP 504 and no-store. Existing upstream status and cache headers retain their previous behavior.

All registered application paths use nonce-based script policies, including Teams and Pulse.
The same policy applies on shared hosts and dedicated app hosts.
Teams supports Safe iframe embedding on both URL forms. Pulse denies embedding.

The quality workflow grants only contents-read permission and does not persist checkout credentials.
