# LLM Meter Personal — Frontend

A local usage dashboard built with React, TypeScript, Vite, and TanStack Query.
The backend remains the sibling Java/Spring Boot project `../llm-meter-personal`.
The Electron desktop shell starts and stops its own Java backend. The browser
workflow remains available. Linux x64 portable releases bundle Java and require no
Java, Maven, or Node installation to run. See [distribution instructions](docs/distribution.md).

## Run the desktop application

Development prerequisites: Node.js 22.12+, npm, Java 21, and Maven available in the
terminal. Linux has been validated; macOS remains unverified and the preparation
script currently rejects Windows. Keep the frontend and backend sibling folders.

```sh
npm ci
npm run desktop
```

This builds the executable backend JAR, React assets, and Electron sources, then
opens the application. No separate Spring or Vite server is required. Close any
existing desktop window before launching updated code: the single-instance guard
otherwise focuses the already-running application. The first
Electron launch can download its runtime. After preparing, `npm run desktop:start`
reopens the existing build; rerun `npm run desktop` after source changes.

Desktop startup discovers existing default sources at `~/.codex/sessions` and
`~/.gemini/antigravity/brain`, plus Kiro CLI at `~/.kiro/sessions`. Use **Choose sessions folder** for Codex and
**Choose Antigravity brain folder** for Antigravity and **Choose Kiro CLI sessions folder** for Kiro; each source is saved separately
in Electron's user-data settings. Existing Codex-only settings remain readable.
**Restart service** recovers from startup or process failures. No usage history is
persisted by this setting. Invalid source contents produce an explicit per-agent failure while healthy sources remain visible. Valid identified
sessions without counters are reported as pending alongside proven observations.

Java binds to loopback on an OS-selected free port, independent of an IDE backend
on 8080. Readiness is published only after Spring is ready. Main-process requests
carry a random per-launch token; port and token stay outside the renderer. Closing
the application terminates only its owned Java process, escalating after five
seconds if needed. Abrupt process kills/system crashes are not covered by graceful
shutdown; there is no tray/background service in this milestone.

The renderer is sandboxed and context-isolated, with no Node access. A narrow
preload bridge supports usage reads, cancellation, state, restart, and native folder
selection; IPC accepts only the application top-level frame. Production assets use
relative paths and a local content security policy. Browser mode uses its existing
same-origin HTTP transport.

Optional development overrides:

- `LLM_METER_JAVA`: Java executable path, for example an installed Java 21 binary.
- `JAVA_HOME`: runtime installation used when no explicit executable is configured.
- `LLM_METER_BACKEND_PROJECT`: backend project path for preparation.
- `LLM_METER_SESSIONS_DIRECTORY`: initial Codex source override (not automatically saved).
- `LLM_METER_ANTIGRAVITY_BRAIN_DIRECTORY`: initial Antigravity brain source override.
- `LLM_METER_KIRO_SESSIONS_DIRECTORY`: initial Kiro CLI sessions source override.
- `LLM_METER_USER_DATA_DIR`: isolated settings directory, also supported by packaged builds.
  Java and source overrides above apply only to development; packaged builds use
  the included runtime and the normal saved source selection.

Preparation resolves `java.home` from the backend directory and writes an ignored,
machine-local runtime locator beside the JAR. This supports project-based version
managers such as asdf when Java later starts from a temporary working directory.
Moving/removing that runtime requires preparing again or setting the Java override.
The JAR and locator under `resources/backend/` are generated artifacts, not installers.

## Run in a browser

Use Node.js 22.12+ (Node 24 LTS recommended) and npm.

1. Start the backend with exactly one configured Codex source. For example, from
   `../llm-meter-personal`:

   ```sh
   mvn spring-boot:run -Dspring-boot.run.arguments="--server.address=127.0.0.1 --llm-meter.codex.sessions-directory=/home/berllock/.codex/sessions"
   ```

   Alternatively, keep your existing IDE Spring configuration running.
   Change the example path for your own computer. Do not configure `session-file`
   and `sessions-directory` together.

2. From this frontend directory:

   ```sh
   npm ci
   npm run dev
   ```

3. Open **http://127.0.0.1:5173**.

Vite forwards `/api` to `http://127.0.0.1:8080` in development and preview. To use
another backend port, copy `.env.example` to `.env.local`, set
`LLM_METER_API_TARGET`, and restart Vite. The value configures the local proxy;
it is not a frontend secret. No backend CORS changes are required for this setup.
`npm run preview` previews the production build at `http://127.0.0.1:4173`.
The desktop bridge bypasses these Vite proxies; its backend has its own private port.

## First milestone

- Agent selection: all configured agents, Codex, Antigravity, or Kiro. Cards, chart,
  table, and coverage use the same query scope; caches stay isolated by agent.
- Inclusive period and time-zone filters; Today, 7-day, and 30-day presets.
- Presets follow the selected local day across midnight, checked every minute
  and when the window regains focus. Custom date ranges remain fixed.
- Period totals for input, output, cached input, and input plus output.
- Daily chart with metric selection and keyboard-accessible value details.
- Provider/day records with exact counts and an explicit unavailable state.
- Five-second polling, pause, and manual refresh. Desktop polling continues while
  minimized or hidden; browser polling pauses in background.
- Loading, empty, per-agent failure, all-source failure, and stale-data states. Previous data is
  clearly marked stale after a refresh error, never relabeled as a current result.
- Responsive layout, native form controls, reduced-motion support, and no external
  fonts, analytics, or demo data in the running application.

## Data contract and limits

The UI consumes `GET /api/usage/daily/collection?from=YYYY-MM-DD&to=YYYY-MM-DD&zone=...`.
Optional `provider=CODEX`, `provider=ANTIGRAVITY`, or `provider=KIRO` selects an agent before backend
collection. Without it, normalized observations from all configured agents are
combined in the dashboard. Antigravity input is normalized to include cached reads;
see the backend [integration contract](../llm-meter-personal/docs/antigravity-integration.md).
Selecting **Kiro** uses a credit-only view: the credit card, date filters, coverage,
and daily credit records remain visible; token cards, chart controls and token
columns are hidden. Loading, failure and empty states keep this layout.

Kiro's native format exposes recorded credits rather than exact tokens. Optional
`credits` values are decimal strings and are displayed separately. Coverage declares
`tokenCountsAvailable`; unsupported token sources are excluded from an explicitly
labeled known token subtotal. Their credits/context percentages are never converted
to tokens. See [Kiro integration](../llm-meter-personal/docs/kiro-integration.md).
The response echoes the period and includes `usage`, `coverage` per provider, and
`status` (`COMPLETE`, `PARTIAL`, or `FAILED`), plus optional per-agent `failures`.
Legacy array and cumulative endpoints remain strict and are not used by the dashboard.
It validates responses before display. Missing or null metrics never become zero;
empty coverage does not prove zero account-wide usage. Cached input is already a
subset of input and is not added to observed total tokens. Multiple providers are
aggregated by day without inventing missing day buckets. Raw error payloads are
not displayed.

Counters outside JavaScript's safe integer range are rejected rather than rounded.
Unrepresentable sums remain unavailable. Quota, remaining allowance, model attribution
and cost estimates are never fabricated from the local session subtotal. Usage timing reflects local
recorded observations, subject to the backend's coverage and attribution rules.

Each request rediscovers the configured files and reads their bytes to validate
content. A bounded in-memory backend cache reuses unchanged parsed observations;
it does not persist history or eliminate disk reads. Polling is deliberately
limited to five seconds and has no overlapping retry loop. Browser polling pauses
in background; desktop polling continues while minimized or hidden and can be
paused with Auto-refresh. This keeps collecting from files while you use another
application, at the cost of continued source reads while the desktop is open.
Local requests use `networkMode: 'always'` so they can work without an internet
connection. Changing filters cancels obsolete requests; each request has a 15-second
timeout. Future file watching, incremental collection, and server push should be
based on measured collection cost and correct handling of writes in progress.

Build the portable Linux release with `npm run desktop:dist`; verify it with
`npm run test:packaged`. Build requirements and generated artifact paths are
documented in [docs/distribution.md](docs/distribution.md).

## Layout

```text
desktop/                       Electron main, preload, settings, Java lifecycle
shared/                        Renderer/main bridge types
scripts/                       Backend preparation and real desktop verification
src/
  desktop/                     Optional bridge adapter and readiness state
  app/                         Application composition and query provider
  features/usage/
    api/                       HTTP transport and runtime contract validation
    model/                     Date, metric, and aggregation rules
    hooks/                     Query lifecycle and refresh policy
    components/                Dashboard, filters, chart, and records
  test/                        Shared test setup
  styles.css                   Responsive visual system
e2e/                           Browser scenarios with synthetic API responses
```

The React UI never reads local files or imports Electron/Node APIs. Its optional
transport bridge preserves reusable domain and presentation code. CSS and the
chart are native browser code; icons come from Lucide.

## Validation

```sh
npm run check          # Lint, unit/component/lifecycle tests, UI and desktop builds
npx playwright install chromium
npm run test:e2e       # Real-browser interactions with explicitly synthetic data
npm run desktop:prepare
npm run test:desktop   # Real Electron + Java, synthetic sessions, desktop display required
```

Each test has a short English comment describing its intent. Browser tests cover
filters, unknown/empty data, failure recovery, stale results, polling/pause,
responsive layout, and visual checkpoints. Screenshots and browser traces are
ignored under `test-results/`; no real session data belongs in fixtures.

## Next milestones

1. Validate provider formats and strengthen multi-agent source workflows.
2. Define reliable project/session attribution across agents before adding project
   filters; do not infer ownership from a folder basename alone.
3. Define durable history and model/cost/quota capabilities only where supported
   by validated source data.
4. Improve the dashboard around these workflows. Distribution polish is deferred
   until core integrations and product features are ready.

There is no database or new historical store. Calendar coverage still depends on
available session observations. Collection validates the entire source before date
filtering. Valid identified sessions without counters stay pending; malformed data,
unsafe attribution, conflicting copies, and other hard failures mark that agent as
unavailable. The dashboard keeps healthy sources visible; legacy endpoints still
return 503 for unsafe data.
Coverage counts unique source sessions, not files, token percentages, or sessions
within the selected date range. Pending usage cannot yet be attributed to a date.
`COMPLETE` means no pending sessions or failed sources in this snapshot, not complete billing
or account-wide usage; unknown metrics remain unavailable.

The UI labels values as observations and warns about partial coverage, including
pending-only periods without invented zeros. Each collection rechecks pending files.
Per-agent failures remove that agent from fresh values and coverage, with a named
error and known-subtotal labeling. If every source fails, `FAILED` explicitly means
usage is unknown. Request/transport failures retain the previous collection
response in memory, explicitly marked stale/current coverage unknown. This cache
is scoped to the same
period and source generation and does not survive an application restart. Token
metric controls apply to the chart and its observed-token summary; cards/table
retain all metrics. Full backend contract: `../llm-meter-personal/docs/usage-coverage.md`.

## Project memory

The local ignored `.context` link points to this project's shared Obsidian memory.
Read `AGENTS.md` and that context at the next working session. Code and tests are
the implementation source of truth; only operational state and inbox observations
are captured automatically in the vault.

## Codex models and plan windows

The dashboard now shows a reconciled Codex token breakdown by recorded turn model, including unidentified increments. Other agents keep their existing measurements, including Kiro credits. Model metadata does not establish subscription token capacity or API billing.

An independent `/api/quota` query displays Codex's latest recorded plan windows: percentage used/remaining, duration, reset and observation time. Expired, stale or failed observations explicitly leave current quota unknown. Unconfigured or unsupported quota sources show unavailable quota. Polling follows the existing automatic-refresh control; manual quota refresh is independent of the calendar.

Configure the Codex plan as reported, Plus or Pro. This choice persists locally and flags disagreement with the recorded plan. It does not simulate upgrade capacity. Recent-pace forecasting uses comparable Codex source observations, with sampled evidence, fastest/slowest interval scenarios and explicit insufficient/stale outcomes. When native history is sparse, eligible saved observations can support the calculation across service restarts. Forecasts identify their origin as native logs or saved quota observations. Other-plan capacity comparisons and token pricing remain later work requiring verified comparable evidence.

Desktop quota calls use the restricted preload bridge and owned authenticated Java service. `npm run desktop` rebuilds the backend and interface for development. Restart an already running backend/frontend after updating the code.

## Antigravity IDE quota

With the Antigravity VS Code extension running, enable **Read Antigravity IDE quota** in the desktop toolbar. The choice persists in LLM Meter settings and restarts its local service. It is off by default and does not change IDE/global configuration. The Agent filter scopes the existing token view and quota query independently.

The panel shows supported percentage buckets, reset, model/bucket labels and query time. Unknown duration and omitted unsupported units remain explicit. Queries are limited to one attempt per minute; provider-side updates may lag. No plan label, token allowance, cost or Antigravity forecast is inferred. For multiple IDE windows using one account, enable **IDE windows share one account**. Otherwise keep one hub active or use an explicit development process selector. The policy chooses one connection and never adds percentages together.

This Linux integration is verified against the Google Antigravity VS Code extension 1.11.0 local hub protocol; future updates may require adaptation. See backend `docs/antigravity-integration.md` for bounds, configuration, architecture and test isolation.


## Kiro account credit quota

Enable **Read Kiro account credits** in the desktop toolbar. This opt-in is saved separately from the session folders and restarts the local Java service. An installed Kiro CLI must already be signed in; LLM Meter does not initiate login. The verified Linux default is `~/.local/bin/kiro-cli`. For a different installation in desktop development, set `LLM_METER_KIRO_CLI_EXECUTABLE` to an absolute path before starting the app; packaged mode ignores this override.

The plan-limit panel shows reported plan-credit usage, allowance, remaining credits and billing renewal date. Bonus and add-on pools stay separate, with reported expiry information. These are account observations; the calendar-filtered Kiro card remains the local session-credit subtotal. Credits are never converted into tokens or an API bill. The signed-in account is not automatically matched to historical session files.

Queries are limited to one attempt per minute. The dashboard preserves the query timestamp and marks stale, failed or expired observations as unknown rather than assuming an automatic refill. The progress bar and proximity warning use reported credit limits. The CLI supplies a renewal date, not an exact reset time. No Kiro forecast or upgrade simulation is included.

This integration uses the installed Kiro CLI 3.1.0 ACP account extension and can require adaptation after a CLI update. Browser development enables the backend through `llm-meter.kiro.account-quota-enabled=true` and an optional absolute `llm-meter.kiro.cli-executable`. See backend `docs/kiro-account-quota.md` for the protocol, precision limits, configuration and test isolation.

## Persistent quota observations

The desktop now saves successful quota observations under its persistent app-data `quota-history` folder. Open **Saved quota observations** to review recorded plan windows, credit balances and renewal/expiry dates after restarting the app, including when a live quota source is currently unavailable. The panel follows the Agent filter and loads only when opened.

Records retain source/query time and first-save time. Repeated polls of the same source observation are deduplicated; derived forecasts are not archived. Window resets and credit pools remain separate. Saved records describe account/cycle evidence per observation. Codex can identify an account from recorded session metadata; Kiro and Antigravity currently remain unverified. The history panel displays historical values, never a current balance. Comparable saved Codex evidence can separately support the live response's recent-pace scenario, subject to the checks below.

Each provider file is bounded to 5,000 observations and 16 MiB, with a 30-day view/retention policy based on first-save time; size limits can remove older records sooner. History starts with successful quota queries after this update. It does not reconstruct every earlier log event or replace daily usage reconstruction from native files.

Browser/Spring mode enables persistence through an explicit absolute `llm-meter.quota.history-directory`. The API is `/api/quota/history?provider=CODEX&limit=20`. Desktop uses narrow authenticated IPC and its own app-data path. Read/write failures remain separate from live quota; corrupt files are preserved for recovery. See backend `docs/quota-history.md` for schema, scope, bounds and validation.


## Recorded quota comparison context

Expand a saved observation to see whether its recorded account, plan and reset window are identified. Matching Codex contexts show a count of distinct source timestamps among the loaded records. Account, plan, scope, duration or reset changes stay in separate groups. This identifies recorded metadata, not the account currently signed into a client, and does not calculate a new forecast.

Kiro/Antigravity entries explain missing account/plan evidence and date-only or unidentified credit cycles. Subscription display names, configured plans, folders and shared-IDE preferences do not establish account identity. Legacy version-1 records remain unverified with their original IDs/times; the next successful write preserves them in version 2. Raw account IDs and private account fingerprints are not exposed through the history API. See backend `docs/quota-comparability.md` for the evidence policy, migration and privacy contract.

## Forecasts from saved Codex observations

The current quota response first uses native session-log forecasts. If native evidence is insufficient and the current recorded account/plan/window is identified, the backend can supplement it with saved observations from the same configured source. It requires at least three distinct per-window source timestamps over two minutes, recent evidence, nondecreasing usage and gaps no longer than ten minutes within a 30-minute lookback. A changed, unidentified or missing intervening window stops comparison; native compatibility boundaries cannot be bypassed. Polling or changes to another window cannot inflate sample counts.

Forecast origin is explicit. Saved evidence does not authenticate the current sign-in, replace a failed live query or turn an expired window into a new balance. Native rejection/valid-estimate outcomes take precedence, and archive errors leave native quota intact. Forecasts are recalculated rather than saved. Browser persistence remains opt-in, while desktop uses its established app-data archive. No Kiro/Antigravity forecast or API price is inferred. See backend `docs/archived-quota-forecasting.md` for classes, selection rules, arithmetic, limitations and validation.

## Quota alerts

The **Quota attention needed** panel highlights recent reported usage at 80% or more, reported exhaustion and eligible Codex projections before reset. Kiro uses exact credits per allowance; Antigravity uses its supported percentage buckets. Zero allowances, failed refreshes, old observations and elapsed reset/expiry metadata do not produce new consumption alerts.

Desktop **Quota desktop notifications** is optional and off by default. It follows the Agent filter and successful quota queries while the app is open, including background Auto-refresh. Changing the preference does not restart Java. The OS controls delivery; dashboard alerts remain available when notifications are disabled or unsupported. Notifications contain generic agent/condition text and open the existing window when clicked.

Delivery receipts persist under app-data `quota-notifications.json`, using only hashed condition keys, urgency and expiry. Repeated polling/relaunch does not repeat a reserved condition; a higher urgency or new reported context can notify again. Simultaneous conditions produce at most one notification per agent per response. Storage/delivery errors pause system notifications independently of current quota. See [quota-alerts.md](docs/quota-alerts.md) for thresholds, suppression limits, privacy, lifecycle and tests.

Native usage, filters, background updates, OS notification display and restart persistence were checked on Linux on November 16, 2026. Antigravity discovery now accepts both the legacy CSRF launch argument and the documented `ANTIGRAVITY_SERVER_CSRF_TOKEN` variable of a verified same-user hub. Linux quota reading, rendered percentages, query throttling and restart persistence were verified against a selected native hub on November 18, 2026. Credentials remain in memory; unstable or ambiguous connections are rejected. With multiple IDE windows, enable **IDE windows share one account** only when they use the same account, or keep only the intended hub active.

## Agent overview

The dashboard now joins usage and quota responses into one summary per reported agent. **Selected period observations** shows input + output tokens for supported token sources, or exact recorded credits for Kiro. Cached input is already included. Empty periods and unknown metrics remain distinct from actual observed zeros; partial and failed sources are labeled per agent rather than copied from the global collection state.

**Reported account quota** shows the provider's plan label when available, remaining percentages per reset window or remaining credits per separate pool, and observation/renewal/expiry metadata. Manual Codex plan selection does not relabel reported quota. Credit renewal/expiry dates retain UTC date-only precision. Windows and pools are never summed, and calendar usage is never subtracted from the account balance. Additional windows/pools can be expanded; all reported entries still contribute to the headline alert condition.

Usage collection freshness and quota freshness are independent. Previous consumption stays explicitly historical after failed/old collections; failed, old or expired quota cannot show current remaining values or actionable projections. Collections age after five minutes using the fetch timestamp, not dates in the selected usage period. The existing five-second UI clock ages summaries even when polling is paused. Codex forecasts reuse the existing presentation guards; Kiro/Antigravity forecasts and API bills are not inferred.

The summary and detailed quota panel share one `useQuota` observer owned by the dashboard. Agent/source generation changes still isolate query data, calendar changes affect usage only, and the overview adds no HTTP endpoint, storage or polling loop. Browser and desktop modes use the same pure summary model and presentation.
