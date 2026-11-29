import { buildAgentSummaries } from '../model/agentOverview'
import type { Observation, QuotaEntry, QuotaSummary, UsageState, QuotaState } from '../model/agentOverview'
import type { Agent, DailyUsageCollection } from '../../usage/model/usage'
import { formatTokens, formatCredits } from '../../usage/model/usage'
import type { ProviderQuota } from '../../quota/model/quota'
import { creditUnits } from '../../quota/model/alerts'
import { forecastView } from '../../quota/model/forecastView'

const usageLabels: Record<UsageState, string> = { loading: 'Loading usage', unavailable: 'Usage unavailable', failed: 'Source failed', observed: 'Recorded observations',
  partial: 'Partial observations', empty: 'No recorded observations', stale: 'Previous collection' }
const quotaLabels: Record<QuotaState, string> = { loading: 'Loading quota', unavailable: 'Quota unavailable', failed: 'Quota source failed', observed: 'Recent quota observation',
  partial: 'Some quota windows unverified', stale: 'Old or unverified observation', expired: 'Recorded boundary reached', unverified: 'Current quota unverified' }
const evidenceLabels = { recent: 'Recent report', stale: 'Old or unverified report', expired: 'Recorded boundary reached', unverified: 'Current quota unverified' }
const riskLabels = { NEAR_LIMIT: 'Near a reported limit', EXHAUSTION_FORECAST: 'May run out before reset', EXHAUSTED: 'Reported allowance exhausted',
  NONE: 'No alert from recent observations', UNKNOWN: 'Risk cannot be established' }
const dateTime = (value: string | number) => new Date(value).toLocaleString()
const percentage = (value: number) => value.toLocaleString(undefined, { maximumFractionDigits: 2 }) + '%'

function QuotaItem({ entry, summary, agent, now }: { entry: QuotaEntry; summary: QuotaSummary; agent: Agent; now: number }) {
  const recent = entry.state === 'recent'
  if (entry.kind === 'percentage') {
    const window = entry.window
    return <li className="agent-quota-item">
      <strong>{window.displayName ?? window.limitId ?? 'Unspecified scope'} · {window.name}</strong>
      <span className={`agent-state ${recent ? '' : 'uncertain'}`}>{evidenceLabels[entry.state]}</span>
      <p className="agent-remaining">{recent ? `${percentage(100 - window.usedPercent)} last reported remaining` : 'Current remaining quota unknown'}</p>
      <p>{percentage(window.usedPercent)} used at observation · {window.windowMinutes === null ? 'Duration not reported' : `${window.windowMinutes} minute window`}</p>
      <p>Reset: {dateTime(window.resetAt)}</p>
      <p>{agent === 'CODEX' ? forecastView(window, recent, now).message : 'Forecast not available for this agent.'}</p>
      <p className="agent-observed-at">Observed {dateTime(window.observedAt)}</p>
    </li>
  }
  const pool = entry.allowance
  const positive = creditUnits(pool.limit) > 0n
  return <li className="agent-quota-item">
    <strong>{pool.name} · {pool.kind.toLowerCase().replace('_', ' ')}</strong>
    <span className={`agent-state ${recent ? '' : 'uncertain'}`}>{evidenceLabels[entry.state]}</span>
    <p className="agent-remaining">{recent && positive ? `${pool.remaining} credits last reported remaining` : 'Current remaining credits unknown'}</p>
    <p>{pool.used} used / {pool.limit} credits at query time</p>
    {!positive && <p>No positive credit allowance reported.</p>}
    {pool.kind === 'SUBSCRIPTION' && <p>Renewal: {summary.renewalDate ?? 'Not reported'}{summary.renewalDate ? ' · UTC date; exact time unknown' : ''}</p>}
    {pool.expiresOn && <p>Expiry: {pool.expiresOn} · UTC date; exact time unknown</p>}
    {pool.daysUntilExpiry !== null && <p>{pool.daysUntilExpiry} days until expiry reported; exact time unknown</p>}
    <p>Forecast not available for this agent.</p>
    {summary.observedAt && <p className="agent-observed-at">Queried {dateTime(summary.observedAt)}</p>}
  </li>
}

export function AgentOverview({ usage, quota, now, selected }: { usage: Observation<DailyUsageCollection>; quota: Observation<ProviderQuota[]>; now: number; selected?: Agent }) {
  const summaries = buildAgentSummaries(usage, quota, now, selected)
  const loading = !summaries.length && (usage.enabled && usage.pending || quota.enabled && quota.pending)
  return <section className="agent-overview" aria-label="Agent overview">
    <div className="agent-overview-heading"><div><p className="eyebrow">CONSUMPTION AND ACCOUNT LIMITS</p><h2>Agent overview</h2></div><a className="button" href="#plan-limits">View quota details</a></div>
    <p className="agent-overview-note">Period observations and account quota are independent. Quota follows its reported reset windows, not the calendar filter. Values are last reports, not a live balance.</p>
    {loading && <p>Loading agent observations…</p>}
    {!summaries.length && !loading && <p>Agent observations are unavailable. Refresh usage or quota to inspect configured sources.</p>}
    <div className="agent-overview-grid">{summaries.map(({ agent, usage: observed, quota: account }) => <article className="agent-summary" aria-label={`${agent} summary`} key={agent}>
      <header><h3>{agent}</h3><span className={`agent-risk ${account.risk === 'NONE' ? 'neutral' : account.risk === 'UNKNOWN' ? 'uncertain' : 'warning'}`}>{riskLabels[account.risk]}</span></header>
      <section aria-label={`${agent} period usage`} className="agent-summary-period">
        <h4>Selected period observations</h4>
        <span className={`agent-state ${observed.state === 'observed' ? '' : 'uncertain'}`}>{usageLabels[observed.state]}</span>
        <p className="agent-period-value" title={agent === 'KIRO' ? observed.credits ?? 'Unavailable' : formatTokens(observed.tokens)}>
          {agent === 'KIRO' ? formatCredits(observed.credits) : formatTokens(observed.tokens, true)} <span>{agent === 'KIRO' ? 'recorded credits' : 'observed tokens'}</span>
        </p>
        <p>{observed.explanation}</p>
        {observed.state === 'stale' && observed.partial && <p>The previous observations were partial.</p>}
        {!!observed.collectedAt && <p className="agent-observed-at">Last collection {dateTime(observed.collectedAt)}</p>}
      </section>
      <section className="agent-summary-quota" aria-label={`${agent} account quota`}>
        <h4>Reported account quota</h4>
        <p>Reported plan: <strong>{account.plan ?? 'Not identified'}</strong></p>
        <span className={`agent-state ${account.state === 'observed' ? '' : 'uncertain'}`}>{quotaLabels[account.state]}</span>
        {!account.entries.length && <p>{account.state === 'loading' ? 'Waiting for quota observations.' : account.state === 'failed' ? 'Quota could not be read safely. Period observations remain independent.' : 'No supported quota observation is available for this agent.'}</p>}
        <ul className="agent-quota-list">{account.entries.slice(0, 2).map(entry => <QuotaItem key={entry.key} entry={entry} summary={account} agent={agent} now={now} />)}</ul>
        {account.entries.length > 2 && <details className="agent-extra-windows"><summary>Show {account.entries.length - 2} additional {account.entries[0].kind === 'credits' ? 'credit pool' : 'quota window'}{account.entries.length > 3 ? 's' : ''} for {agent}</summary>
          <ul className="agent-quota-list">{account.entries.slice(2).map(entry => <QuotaItem key={entry.key} entry={entry} summary={account} agent={agent} now={now} />)}</ul>
        </details>}
        {account.excluded && <p>Unsupported buckets were omitted; these observations cover supported quota only.</p>}
        {account.overages && <p>Overages are enabled. Included credits do not establish a spending cap.</p>}
      </section>
    </article>)}</div>
  </section>
}
