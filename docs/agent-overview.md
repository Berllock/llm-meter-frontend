# Agent overview

The dashboard presents one summary per reported agent using the existing usage collection and quota responses. It introduces no endpoint, archive format, native integration, account request or polling service.

## Composition

`UsageDashboard` owns one `useUsage` observer and one `useQuota` observer. `AgentOverview` and the detailed `QuotaPanel` receive the same quota query result; the detail panel no longer owns a second observer. Existing provider/source-generation cache keys, cancellation, refresh deadlines and browser/desktop background policies remain unchanged. Calendar changes affect usage only.

`buildAgentSummaries` in `features/overview/model/agentOverview.ts` is a pure join over validated responses. Known agents are selected from the union of usage coverage, per-provider failures and quota rows, in stable agent order. Explicit agent selection shows only that agent, including loading/unavailable states. A quota-only agent can still appear while usage is unavailable. No source is inferred to be configured merely because its name is supported.

`AgentOverview` renders the joined model with two independent sections: selected-period observations and reported account quota. The existing aggregate metrics, source failures, quota details, saved history and charts remain available below/around the summary. Extra quota entries expand through a native disclosure; all entries contribute to the headline alert condition even while collapsed.

## Period observations

Codex and Antigravity subtotals use input plus output. Cached input is already included and is not added again. Unknown components/overflow keep the subtotal unknown. Kiro session credits retain exact decimal aggregation through the existing `sumCredits`; they are never converted to tokens or currency. Compact display has an exact value in its title.

Each agent uses its own coverage/failure evidence. Another source's pending sessions/failure does not mark a healthy agent partial. Pending coverage remains source-wide uncertainty, not a percentage of token coverage or proof the pending usage belongs to the selected dates. An inspected empty period, a missing/failed source, unreported metrics and actual observed zero are distinct states.

Failed/disabled/old collection responses keep supported previous amounts explicitly historical. Collection age uses the query's last-success timestamp with the existing five-minute/one-minute future-clock observation bounds. It does not use row dates: fetching a past calendar period successfully is not automatically stale data. The five-second dashboard clock ages the view even when polling is paused. New source failures remove that source's current amounts rather than retaining its earlier healthy amount in a fresh partial envelope.

## Account quota

Plans come only from the quota response (Kiro's reported plan title or the percentage snapshot's plan field). Manual Codex plan selection does not alter the summary's provider-reported entitlement, and unknown plans remain unidentified.

Percentage windows retain their own scope, duration, used/remaining percentages, reset instant and source timestamp. `windowState` determines age/expiry; a failed refresh or unavailable runtime makes retained quota unverified. Current remaining values and actionable forecasts are suppressed for old, expired or unverified evidence. Windows are never added together, and period consumption is never divided by or subtracted from their allowance.

Kiro credit pools retain exact used/limit/remaining strings separately. `creditObservationState` extracts the established credit freshness/UTC renewal/expiry rules for both overview and existing `creditIsRecent` consumers. A date-only boundary is not promoted to an exact reset instant; a reached renewal/expiry date or zero days until bonus expiry leaves current remaining unknown. Zero/nonpositive allowances do not establish a usable current balance or exhausted allowance. Overages remain explicit and do not imply a spending cap. Pools are not summed.

Quota freshness can be mixed: a recent window can coexist with an old or expired one. The summary identifies this rather than applying the root snapshot timestamp to all entries. Omitted unsupported buckets remain explicit. A reported percentage/credit observation does not establish authenticated account identity or complete account-wide coverage.

## Forecasts and risk

Headline conditions reuse `quotaAlerts`: reported proximity, future Codex exhaustion before reset, and reported exhaustion. The highest eligible condition is displayed; otherwise the label distinguishes no alert from recent observations and unknown risk. Stale/unverified entries cannot contribute an actionable condition, and hidden extra entries are not dropped from this decision. A no-alert label is not a safety guarantee about future consumption or unsupported windows.

`forecastView` centralizes presentation guards/messages for both overview and `QuotaForecastDetails`: insufficient/unverified/discontinuous/flat evidence, stale or elapsed resets, an elapsed projection, reset-first scenarios and valid future estimates stay distinct. An elapsed projection never becomes confirmed exhaustion. Kiro/Antigravity predictions and API bills are not inferred. The underlying backend calculator and notification policy are unchanged.

## Validation and scope

- 158 frontend tests passed, including new model/component coverage for unit arithmetic, empty versus zero, unknown metrics, per-agent coverage/failures, stale retained data, period-date independence, mixed quota freshness, date-only pools, selected-agent isolation and hidden-window risk.
- All 24 distinct browser scenarios were validated: the 22 existing regressions passed, and both overview cases passed on the final focused run after correcting an assertion to inspect the full number rather than a rounded compact label. New cases exercise provider selection, exact credits, multiple windows/pools, reported-plan independence, shared refresh counts, calendar/quota separation, mobile overflow, transport failures and clock aging while paused.
- Lint, TypeScript/UI build and desktop compilation passed. Desktop/mobile screenshots used synthetic data and were visually checked.
- Complete synthetic Electron/Java integration passed with overview assertions for native-format period amounts, elapsed quota, forecasts, Kiro credits, Antigravity percentages, filtering and the existing background/history/notification/relaunch/cleanup flows. All automated native roots and external quota clients remained synthetic.

The backend implementation is unchanged; its bundle was prepared for integration, without claiming a new backend test run. Real account values, credentials and sources were not queried/modified for this frontend feature. Generated Markdown notes remain local; no commit or push was performed.
