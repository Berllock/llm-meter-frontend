# Native desktop validation — 2026-11-16

This records a real-source validation of the existing desktop build on Linux. It is a point-in-time observation, not a guarantee about future provider availability or complete account usage. Native quota responses and OS notification display were not simulated.

## Scope and privacy

- Built the current UI, Electron modules and Java bundle using `npm run desktop:prepare`.
- Launched Electron with temporary owner-private app data, explicit native source directories for all three agents and the user's existing quota opt-in/shared-account choices. Original app preferences were checked before/after and remained identical.
- Used the existing authenticated IPC and Java collectors against actual source files and account-quota integrations. Temporary Playwright observers wrapped the original IPC handlers and native notification display method in memory, preserving their arguments, results and real execution.
- Compared rendered metrics with the corresponding collection responses in memory. No real usage amounts, balances, account IDs, credentials, raw sessions, screenshots or response dumps are included in this report or project memory.
- Did not create LLM prompts, fabricate native usage, stub quota responses, probe unauthenticated endpoints or change global settings. Native source files were not written by the validation harness.
- Closed owned application instances, verified their Java children exited and removed temporary app data, including its quota archive/notification receipts. Original user application data was preserved.

## Observed results

| Area | Native result |
| --- | --- |
| Combined usage | HTTP 200, `PARTIAL`, no provider failures; pending source sessions remain explicit |
| Codex usage | HTTP 200, `PARTIAL`; rendered token metrics matched the response |
| Antigravity usage | HTTP 200, `COMPLETE`; rendered token metrics matched the response |
| Kiro usage | HTTP 200, `PARTIAL`; rendered exact credits matched the response |
| Agent selection | Usage coverage/rows and displayed quota providers stayed scoped to the selected agent |
| Background refresh | Both usage and quota queries continued with the Electron window hidden |
| Actual usage updates | Recorded usage changed during automatic polling without fabricated source events |
| Pause | Periodic usage/quota queries stopped after disabling Auto-refresh |
| Calendar/time zone | A historical custom range and `America/Sao_Paulo` reached the backend; returned rows stayed in range/zone and metrics matched |
| Calendar/quota separation | Changing the usage calendar did not initiate another quota collection |
| Codex quota | `OBSERVED`, recent percentage evidence; individual windows returned `ESTIMATED` or `DISCONTINUOUS` according to their evidence |
| Kiro account quota | `OBSERVED`, credit units preserved |
| Antigravity account quota | `UNAVAILABLE`; native connection discovery limitation described below |
| Native notification test | Real Electron notification emitted a `show` event; no failure state was reported |
| Notification preference | Enabled in temporary app data without restarting Java; survived complete app relaunch |
| Repeated current quota | Repeated responses did not produce another notification attempt in the native check |
| Quota history | `READY`; previously saved observation IDs survived Java restart and full app relaunch |
| Renderer/lifecycle | No uncaught renderer error; owned Java processes exited after app closure |

`PARTIAL` with no provider failures reflects pending sessions in this collection contract. It must not be described as complete usage or as a source outage. A discontinuous Codex window is not assigned an invented forecast simply because another window has a valid estimate. Calendar changes do not bypass whole-source validation or establish zero account usage when no rows exist.

The native notification was explicitly labeled as a delivery test and did not claim quota exhaustion. Its `show` event confirms Electron's native display lifecycle; it does not establish that a person saw or read the banner. System policy and future delivery can still differ. The observed Codex data also included an eligible alert condition, and native notification state remained supported/enabled without a storage or delivery error during this run.

## Antigravity quota finding

The live hub matched the expected OS user, `agy` executable, `--hub`, `--app_data_dir=antigravity` and hub-port argument. It did not expose the expected `--csrf_token=` argument. Known separate-value and dashed CSRF spellings were absent as well. The application's exact Java `AntigravityIdeDiscovery` consequently returned no eligible endpoint.

The installed IDE extension is version 1.12.0. This finding is limited to the observed running hub and the discovery interface used by this collector. It does not prove that every instance of that version has the same launch configuration or that no supported authenticated quota interface exists.

With no validated credential-bearing endpoint, `AntigravityIdeQuotaService` correctly returns unavailable rather than sending a tokenless quota request or reusing stale success. This explains why local Antigravity token usage can work while its account quota remains unavailable. Other agents' current quota and all-agent usage stay independent.

The next integration task is to establish the supported connection/authentication metadata for the active Antigravity runtime and add compatibility with synthetic regressions plus another scoped native check. Do not remove endpoint validation, scan ports, read unrelated credential stores or treat transcript tokens as the account quota.

## Validation boundary

This delivery adds the native evidence report; it does not change application behavior. The preceding implementation's 144 frontend tests, 22 browser scenarios and synthetic Electron/Java suite remain separate evidence and were not represented as rerun here. Native validation used the current build, including real filters, background polling, source updates, notification delivery, settings and persistence.

No stage, commit, push or publishing was performed. Project attribution, packaging changes, new forecasting policies and API-price calculations remain outside this validation.
