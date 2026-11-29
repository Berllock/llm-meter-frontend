import { agents, addTokens, summarizeUsage, sumCredits } from '../../usage/model/usage'
import type { Agent, DailyUsageCollection } from '../../usage/model/usage'
import { windowState } from '../../quota/model/quota'
import type { ProviderQuota, QuotaWindow, CreditAllowance } from '../../quota/model/quota'
import { creditObservationState, creditUnits, quotaAlerts, alertRank } from '../../quota/model/alerts'
import type { QuotaAlertKind } from '../../quota/model/alerts'

export type Observation<T> = Readonly<{ data?: T; pending: boolean; failed: boolean; enabled: boolean; updatedAt?: number }>
export type UsageState = 'loading' | 'unavailable' | 'failed' | 'observed' | 'partial' | 'empty' | 'stale'
export type QuotaState = 'loading' | 'unavailable' | 'failed' | 'observed' | 'partial' | 'stale' | 'expired' | 'unverified'
export type EvidenceState = 'recent' | 'stale' | 'expired' | 'unverified'
export type UsageSummary = Readonly<{ state: UsageState; partial: boolean; tokens: number | null; credits: string | null; explanation: string; collectedAt?: number }>
export type QuotaEntry = Readonly<{ key: string; state: EvidenceState } & (
  { kind: 'percentage'; window: QuotaWindow } | { kind: 'credits'; allowance: CreditAllowance })>
export type QuotaSummary = Readonly<{ state: QuotaState; plan: string | null; entries: readonly QuotaEntry[];
  risk: QuotaAlertKind | 'NONE' | 'UNKNOWN'; renewalDate?: string | null; observedAt?: string; excluded: boolean; overages: boolean }>
export type AgentSummary = Readonly<{ agent: Agent; usage: UsageSummary; quota: QuotaSummary }>

function usageSummary(agent: Agent, query: Observation<DailyUsageCollection>, now: number): UsageSummary {
  const empty = { partial: false, tokens: null, credits: null }
  if (!query.data) return { ...empty, state: query.enabled && query.pending && !query.failed ? 'loading' : 'unavailable',
    explanation: query.enabled && query.pending && !query.failed ? 'Loading period observations.' : 'No usage collection is available.' }
  const source = query.data.coverage.find(item => item.provider === agent)
  const failure = query.data.failures?.some(item => item.provider === agent)
  const age = now - (query.updatedAt ?? 0)
  const stale = !query.enabled || query.failed || age < -60_000 || age > 300_000 || !query.updatedAt
  if (failure) return { ...empty, state: stale ? 'stale' : 'failed', collectedAt: query.updatedAt,
    explanation: stale ? 'The previous collection reported a source failure; current availability is unknown.' : 'This source failed collection. Its usage is unavailable, not zero.' }
  if (!source) return { ...empty, state: 'unavailable', explanation: 'This agent is not included in the usage collection.' }
  const rows = query.data.usage.filter(row => row.provider === agent)
  const partial = source.pendingSessions > 0
  const totals = summarizeUsage(rows)
  const tokens = agent === 'KIRO' || source.tokenCountsAvailable === false ? null : addTokens([totals.inputTokens, totals.outputTokens])
  const credits = agent === 'KIRO' ? sumCredits(rows.map(row => row.credits)) : null
  const state = stale ? 'stale' : partial ? 'partial' : rows.length ? 'observed' : 'empty'
  return { state, tokens, credits, partial, collectedAt: query.updatedAt,
    explanation: stale ? 'Previous collection; current source availability is unverified.'
      : partial ? 'Source sessions are pending. Observations in this period may be incomplete.'
        : !rows.length ? 'No usage recorded in this period. This does not establish zero account use.'
          : (agent === 'KIRO' ? credits : tokens) === null ? 'Some metrics are unreported; no complete period subtotal can be shown.'
            : agent === 'KIRO' ? 'Recorded session credits, separate from the account balance.' : 'Observed input + output; cached input is already included.' }
}

function quotaSummary(agent: Agent, query: Observation<ProviderQuota[]>, now: number): QuotaSummary {
  const empty = { plan: null, entries: [], risk: 'UNKNOWN' as const, excluded: false, overages: false }
  if (!query.data) return { ...empty, state: query.enabled && query.pending && !query.failed ? 'loading' : 'unavailable' }
  const row = query.data.find(item => item.provider === agent)
  if (!row || row.status !== 'OBSERVED' || !row.snapshot) return { ...empty,
    state: query.failed || !query.enabled ? 'unverified' : row?.status === 'ERROR' ? 'failed' : 'unavailable' }
  const snapshot = row.snapshot
  const current = query.enabled && !query.failed
  const entries: QuotaEntry[] = snapshot.creditQuota
    ? snapshot.creditQuota.allowances.map((allowance, index) => ({ kind: 'credits', allowance, key: `${allowance.kind}:${index}`,
      state: current ? creditObservationState(snapshot.creditQuota!, allowance, snapshot.observedAt, now) : 'unverified' }))
    : snapshot.windows.map(window => ({ kind: 'percentage', window, key: JSON.stringify([window.limitId, window.name]), state: current ? windowState(window, now) : 'unverified' }))
  const recent = entries.filter(entry => entry.state === 'recent')
  const state: QuotaState = !current ? 'unverified' : recent.length === entries.length && entries.length ? 'observed'
    : recent.length ? 'partial' : entries.length && entries.every(entry => entry.state === 'expired') ? 'expired' : 'stale'
  const alerts = current ? quotaAlerts([row], now).sort((a, b) => alertRank[b.kind] - alertRank[a.kind]) : []
  const usable = recent.some(entry => entry.kind === 'percentage' || creditUnits(entry.allowance.limit) > 0n)
  return { state, plan: snapshot.creditQuota?.planName ?? snapshot.planType, entries,
    risk: alerts[0]?.kind ?? (usable ? 'NONE' : 'UNKNOWN'), renewalDate: snapshot.creditQuota?.renewalDate,
    observedAt: snapshot.observedAt, excluded: (snapshot.excludedWindows ?? 0) > 0, overages: snapshot.creditQuota?.overagesEnabled ?? false }
}

/** Joins independent validated responses; calendar consumption never becomes an account allowance or balance. */
export function buildAgentSummaries(usage: Observation<DailyUsageCollection>, quota: Observation<ProviderQuota[]>, now: number, selected?: Agent): AgentSummary[] {
  const included = new Set([...(usage.data?.coverage.map(row => row.provider) ?? []), ...(usage.data?.failures?.map(row => row.provider) ?? []), ...(quota.data?.map(row => row.provider) ?? [])])
  return agents.filter(agent => selected ? agent === selected : included.has(agent)).map(agent => ({ agent,
    usage: usageSummary(agent, usage, now), quota: quotaSummary(agent, quota, now) }))
}
