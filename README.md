# AEGIS // GitHub Monitor

**Live command deck:** https://githubmonitor-seven.vercel.app/

A hyper-visual steampunk/futurist GitHub operations command deck for the SouthPaw302 ecosystem.

## What it does

- Live repository telemetry
- GitHub Actions workflow stream
- Success/failure/running distribution graphs
- 24-hour workflow activity graph
- Repository operational-volume graph
- Open pull-request chamber
- Artifact vault
- Deployment sampling
- Optional self-hosted runner pressure display
- Guarded workflow controls for rerun, rerun-failed, and cancel
- Automatic 30-second browser refresh
- GitHub Actions CI and telemetry snapshot jobs

## Stack

- Next.js App Router
- React + TypeScript
- Recharts
- GitHub REST API
- GitHub Actions
- Vercel-ready deployment

## Environment

Create these as server-side environment variables:

```bash
MONITOR_OWNER=SouthPaw302
MONITOR_GITHUB_TOKEN=github_pat_...
MONITOR_REPOS=SouthPaw302/AIVideoEdit,SouthPaw302/GitHub-Monitor-
MONITOR_MUTATIONS_ENABLED=false
```

`MONITOR_GITHUB_TOKEN` is optional for public repositories, but authenticated mode increases rate limits and enables runner telemetry. Never expose the token to the browser.

Workflow mutation buttons are fail-closed. They only operate when `MONITOR_MUTATIONS_ENABLED=true` and a token with the required Actions permissions is available.

If `MONITOR_REPOS` is omitted, the backend monitors the most recently pushed non-archived repositories owned by `MONITOR_OWNER`. Authenticated mode samples up to 10 repositories; public fallback samples 2 to protect GitHub API quota.

## Development

```bash
npm install
npm run typecheck
npm run dev
```

Open http://localhost:3000.

## Architecture

Browser → `/api/monitor` → server-side GitHub adapter → GitHub REST API.

Operator controls → `/api/action` → owner-scope validation → mutation safety gate → GitHub Actions API.

The browser never receives the GitHub token.

## Security posture

- Server-only credentials
- Owner-scope allowlist on workflow mutations
- Mutating controls disabled by default
- No token persistence in browser storage
- No automatic merge or branch-write controls
- Read-only telemetry continues to work without mutation permissions


## GitHub operator authentication

AEGIS uses GitHub OAuth for **operator identity** while keeping the Actions-capable API credential server-side.

Create a GitHub OAuth App with:

- Homepage URL: `https://githubmonitor-seven.vercel.app/`
- Authorization callback URL: `https://githubmonitor-seven.vercel.app/api/auth/callback/github`

Configure:

```bash
AUTH_GITHUB_ID=<oauth client id>
AUTH_GITHUB_SECRET=<oauth client secret>
AUTH_SECRET=<strong random Auth.js secret>
MONITOR_AUTHORIZED_USERS=SouthPaw302
```

The login requests only `read:user user:email`. Workflow rerun/cancel still uses the server-side `MONITOR_GITHUB_TOKEN`, requires `MONITOR_MUTATIONS_ENABLED=true`, and now also requires an authorized GitHub operator session.

Generate the Auth.js secret with `npx auth secret`.


## Interface architecture

The production UI is organized into five operating surfaces:

1. **Bridge** — situational awareness: health, live/fault attention queue, trend, fleet plates.
2. **Actions** — workflow operations with searchable runs, on-demand job/step inspection, and guarded mutation controls.
3. **Repositories** — repo-level state, last push, branch, PR/deployment/run counts, and workload graph.
4. **Evidence** — artifacts, deployments, and pull-request proof records.
5. **Runners** — runner pressure, backend capabilities, authentication state, and operator console.

Responsive behavior is deliberate rather than a compressed desktop layout:
- Desktop: sticky left mechanical mode rail.
- Tablet: compact horizontal mode selector.
- Phone: fixed thumb-friendly bottom dock, single-column priority layout, large touch targets.
- Reduced-motion users get animations disabled automatically.

Visual design follows high-performance HMI principles underneath the steampunk/futurist styling: muted default palette, sparse alarm colors, obvious hierarchy, and drill-down for detail instead of showing every datum at once.


## Local incident intelligence

The **Intelligence** view is intentionally read-only. It enriches recent failed workflow runs with deterministic GitHub job/step evidence and then sends only that failure text into a browser Web Worker.

The worker uses Transformers.js `4.3.0` with `onnx-community/all-MiniLM-L6-v2-ONNX`:

- WebGPU + fp16 is attempted first.
- WASM + q8 is the fallback runtime.
- If the model cannot load, deterministic keyword/workflow grouping still returns a result.
- Embeddings and clustering execute in the browser; they do not authorize GitHub actions.
- The model is lazy-loaded only when the operator opens Intelligence and requests analysis.
- Browser caching is enabled so subsequent analyses can reuse downloaded model/runtime files.

GitHub workflow data remains the source of truth. Local ML can group and prioritize failures, but cannot mutate repository state.

## Public telemetry bridge v1

The existing owner command deck is retained (GitHub OAuth + authorized username list,
server-side mutation flag). Anonymous dashboard samples only public repositories and
never calls the token-backed owner API. Sign in for full repository and run inspection,
including permitted private records. The operator must confirm rerun/cancel actions;
the server verifies the same-origin JSON request, OAuth identity, policy and current run
state before forwarding the request. No automatically executed recovery commands.

`GET /api/public-telemetry` is a credential-free, read-only integration for a separate
admin panel. It returns `schema: "aegis.public-telemetry.v1"`, `observedAt` (UTC ISO),
`stale` (partial observation), `refreshAfterSeconds` (600), `coverage` (requested,
observed and failedJobDetails), `repositories` and `runs`.
Set `MONITOR_PUBLIC_REPOS` to a comma-separated list of at most three exact public owner
repositories; otherwise it discovers three recently pushed public owner repositories.
Each repository is independently verified public before any workflow calls, and private
or internal repositories are excluded, even if owner-side private monitoring is enabled.
Repository objects expose `name` (owner/name), `url`, `state`
(running/queued/failure/completed/unknown), `active`, `queued`, `failed`, `completed`,
and `latestRunAt`. Run objects expose `id`, `repository`, `workflow`, `status`,
`conclusion`, `createdAt`, `updatedAt`, `url`, and `failedJobs` (name and conclusion).
Only two failed runs are enriched per refresh. Raw logs, actor identity, branch, commit,
deployment and artifact metadata are excluded from this feed. Counts apply to the 14
most recent sampled runs per repo; they are not full account totals. 503 means unavailable
with retry delay, never zero failures. Public fetches use only anonymous GitHub requests;
a ten-minute in-memory cache and in-flight coalescing conserve quota. GitHub limits may
be shared across hosts; serverless caches can be cold.

Owner API `/api/monitor` and `/api/run` use a separate authorization and cache boundary.
The public dashboard shows unavailable owner-only metrics as sampled/locked information.
Operator secrets must stay in server environment configuration, never in QFC or a browser.
A QFC panel should perform server-side reads from the public feed and link to this
dashboard for its own GitHub operator sign-in; do not proxy cookies or tokens.

### Incident expert

The advisory engine selects a conservative category and next check from verified failed
job/step labels, abstaining on ambiguity or absent evidence. Existing optional MiniLM
browser embeddings still group incidents locally, without sending raw logs into the
model. Grouping scores are not calibrated probabilities or root-cause proofs.
Optional Copilot CLI expert review is a human-authorized handoff, not a dependency:
from a separately authenticated and approved GitHub CLI environment, retrieve the exact
job with `gh run view --repo OWNER/REPO --job JOB_ID --log-failed`. Review/redact
sensitive output before supplying it to a configured Copilot session, check its source
claims against GitHub, and manually confirm any proposed mutation. Copilot execution,
billing and live authentication are not qualified by this update.
No new provider, training claim, API key or paid service is required.

Regression: run `npm test` on Node 22+; run `npm run typecheck` and `npm run build`.
