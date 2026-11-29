import { expect, it } from 'vitest'
import { buildAgentSummaries } from './agentOverview'
import type { Observation } from './agentOverview'
import type { DailyUsageCollection } from '../../usage/model/usage'
import type { ProviderQuota } from '../../quota/model/quota'
import { percentageQuota, creditQuota, estimatedForecast, quotaNow } from '../../../test/quota'

const period = { from: '2026-11-01', to: '2026-11-16', zone: 'UTC' }
const row = { provider: 'CODEX', date: '2026-11-01', zone: 'UTC', inputTokens: 100, outputTokens: 20, cachedTokens: 80 }
const collection: DailyUsageCollection = { ...period, status: 'COMPLETE', usage: [row], coverage: [{ provider: 'CODEX', observedSessions: 1, pendingSessions: 0 }] }
const observation = <T,>(data: T): Observation<T> => ({ data, enabled: true, failed: false, pending: false, updatedAt: quotaNow })
const quota = observation([percentageQuota()])

// Validates source totals include input/output once, while calendar consumption never changes provider quota percentages.
it('separates recorded period consumption from account quota', () => {
  const result = buildAgentSummaries(observation(collection), quota, quotaNow)[0]
  expect(result.usage.tokens).toBe(120)
  expect(result.usage.state).toBe('observed')
  expect(result.quota.entries[0]).toMatchObject({ kind: 'percentage', window: { usedPercent: 85 } })
  expect(result.quota.risk).toBe('NEAR_LIMIT')
  const changed = buildAgentSummaries(observation({ ...collection, usage: [{ ...row, inputTokens: 200 }] }), quota, quotaNow)[0]
  expect(changed.usage.tokens).toBe(220)
  expect(changed.quota).toEqual(result.quota)
})
// Validates another provider's failure/pending state does not relabel healthy source observations or suppress independent quota.
it('isolates each agent coverage and failure state', () => {
  const partial: DailyUsageCollection = { ...collection, status: 'PARTIAL', usage: [{ ...row, provider: 'ANTIGRAVITY' }],
    coverage: [{ provider: 'ANTIGRAVITY', observedSessions: 1, pendingSessions: 0 }], failures: [{ provider: 'CODEX', reason: 'READ_FAILURE' }] }
  const result = buildAgentSummaries(observation(partial), quota, quotaNow)
  expect(result[0].usage).toMatchObject({ state: 'failed', tokens: null })
  expect(result[0].quota.state).toBe('observed')
  expect(result[1].usage).toMatchObject({ state: 'observed', tokens: 120 })
  expect(result[1].quota.state).toBe('unavailable')
})
// Validates an inspected empty source differs from observed zero and incomplete component metrics.
it('does not replace absent or unknown observations with zero', () => {
  const empty = { ...collection, usage: [], coverage: [{ provider: 'CODEX', observedSessions: 0, pendingSessions: 0 }] }
  expect(buildAgentSummaries(observation(empty), quota, quotaNow)[0].usage).toMatchObject({ state: 'empty', tokens: null })
  expect(buildAgentSummaries(observation({ ...collection, usage: [{ ...row, inputTokens: 0, outputTokens: 0 }] }), quota, quotaNow)[0].usage.tokens).toBe(0)
  expect(buildAgentSummaries(observation({ ...collection, usage: [{ ...row, inputTokens: null }] }), quota, quotaNow)[0].usage.tokens).toBeNull()
})
// Validates pending sessions remain source-wide uncertainty, independently of whether the selected period contains rows.
it('labels partial source observations without inventing pending usage', () => {
  const pending: DailyUsageCollection = { ...collection, status: 'PARTIAL', usage: [], coverage: [{ provider: 'CODEX', observedSessions: 0, pendingSessions: 1 }] }
  expect(buildAgentSummaries(observation(pending), quota, quotaNow)[0].usage).toMatchObject({ state: 'partial', partial: true, tokens: null })
})
// Validates failed refreshes retain only explicitly historical consumption and cannot expose current quota risk.
it('marks retained data unverified when transport or runtime fails', () => {
  const usage = { ...observation(collection), failed: true }
  const account = { ...quota, failed: true }
  const result = buildAgentSummaries(usage, account, quotaNow)[0]
  expect(result.usage).toMatchObject({ state: 'stale', tokens: 120 })
  expect(result.quota).toMatchObject({ state: 'unverified', risk: 'UNKNOWN' })
  expect(result.quota.entries.every(entry => entry.state === 'unverified')).toBe(true)
  expect(buildAgentSummaries(observation(collection), { ...quota, enabled: false }, quotaNow)[0].quota.risk).toBe('UNKNOWN')
})
// Validates historical calendar dates are not stale merely because they are old, while collection age and future clocks stay explicit.
it('ages collection evidence rather than selected usage dates', () => {
  expect(buildAgentSummaries(observation(collection), quota, quotaNow)[0].usage.state).toBe('observed')
  expect(buildAgentSummaries(observation(collection), quota, quotaNow + 300_001)[0].usage.state).toBe('stale')
  expect(buildAgentSummaries({ ...observation(collection), updatedAt: quotaNow + 60_001 }, quota, quotaNow)[0].usage.state).toBe('stale')
})
// Validates old/expired windows remain distinct and only recent usable windows contribute risk.
it('preserves mixed quota freshness and reset boundaries', () => {
  const original = percentageQuota()
  const recent = original.snapshot!.windows[0]
  const mixed = { ...original, snapshot: { ...original.snapshot!, windows: [recent, { ...recent, name: 'secondary', observedAt: new Date(quotaNow - 300_001).toISOString(), usedPercent: 100 }] } }
  const result = buildAgentSummaries(observation(collection), observation([mixed]), quotaNow)[0].quota
  expect(result.state).toBe('partial')
  expect(result.risk).toBe('NEAR_LIMIT')
  expect(result.entries.map(entry => entry.state)).toEqual(['recent', 'stale'])
  expect(buildAgentSummaries(observation(collection), quota, quotaNow + 3600_000)[0].quota).toMatchObject({ state: 'expired', risk: 'UNKNOWN' })
})
// Validates forecast risk is conditional and an elapsed projection cannot become reported exhaustion.
it('uses only actionable Codex forecast risk', () => {
  const account = observation([percentageQuota({ usedPercent: 40, forecast: estimatedForecast })])
  expect(buildAgentSummaries(observation(collection), account, quotaNow)[0].quota.risk).toBe('EXHAUSTION_FORECAST')
  const elapsed = observation([percentageQuota({ usedPercent: 99, forecast: { ...estimatedForecast, percentagePointsPerHour: 60,
    projectedExhaustionAt: new Date(quotaNow + 60_000).toISOString(), earliestExhaustionAt: new Date(quotaNow + 60_000).toISOString() } })])
  expect(buildAgentSummaries(observation(collection), elapsed, quotaNow + 120_000)[0].quota.risk).toBe('NEAR_LIMIT')
})
// Validates session credits retain exact precision, while account pools/date precision and zero allowances remain independent.
it('preserves exact credits without combining account pools', () => {
  const data: DailyUsageCollection = { ...period, status: 'COMPLETE', coverage: [{ provider: 'KIRO', observedSessions: 2, pendingSessions: 0, tokenCountsAvailable: false }],
    usage: [{ ...row, provider: 'KIRO', inputTokens: null, outputTokens: null, cachedTokens: null, credits: '0.100000000000000001' },
      { ...row, date: '2026-11-02', provider: 'KIRO', inputTokens: null, outputTokens: null, cachedTokens: null, credits: '0.200000000000000002' }] }
  const base = creditQuota()
  const account: ProviderQuota = { ...base, snapshot: { ...base.snapshot!, creditQuota: { ...base.snapshot!.creditQuota!, allowances: [
    ...base.snapshot!.creditQuota!.allowances, { kind: 'BONUS', name: 'Bonus', used: '1', limit: '5', remaining: '4', expiresOn: null, daysUntilExpiry: 0 },
  ] } } }
  const result = buildAgentSummaries(observation(data), observation([account]), quotaNow)[0]
  expect(result.usage).toMatchObject({ credits: '0.300000000000000003', tokens: null })
  expect(result.quota.entries).toHaveLength(2)
  expect(result.quota.entries.map(entry => entry.state)).toEqual(['recent', 'expired'])
  expect(result.quota.state).toBe('partial')
  const zero = buildAgentSummaries(observation(data), observation([creditQuota({ used: '0', limit: '0', remaining: '0' })]), quotaNow)[0]
  expect(zero.quota.risk).toBe('UNKNOWN')
})
// Validates only known reported agents appear and explicit selection cannot leak another agent's cached observations.
it('joins available agents and isolates selected loading data', () => {
  const missing: Observation<DailyUsageCollection> = { enabled: true, pending: true, failed: false }
  const account = observation([{ ...percentageQuota(), provider: 'ANTIGRAVITY' as const }])
  expect(buildAgentSummaries(missing, account, quotaNow).map(row => row.agent)).toEqual(['ANTIGRAVITY'])
  const selected = buildAgentSummaries(missing, account, quotaNow, 'CODEX')
  expect(selected).toHaveLength(1)
  expect(selected[0].usage.state).toBe('loading')
  expect(selected[0].quota).toMatchObject({ state: 'unavailable', plan: null })
  expect(buildAgentSummaries(missing, { enabled: true, pending: true, failed: false }, quotaNow)).toEqual([])
})
