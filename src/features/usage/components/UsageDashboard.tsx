import { useDesktopBackend } from '../../../desktop/useDesktopBackend'
import { useEffect, useState } from 'react'
import { Activity, ArrowDownLeft, ArrowUpRight, CircleHelp, Database, HardDrive, Layers3, LayoutDashboard, RefreshCw, ShieldCheck, Zap } from 'lucide-react'
import { UsageApiError } from '../api/usage'
import { useUsage } from '../hooks/useUsage'
import { presetPeriod } from '../model/dates'
import type { Preset } from '../model/dates'
import { addTokens, dailyPoints, formatTokens, summarizeUsage, sumCredits, formatCredits } from '../model/usage'
import type { Agent, UsagePeriod } from '../model/usage'
import { UsageChart } from './UsageChart'
import { UsageFilters } from './UsageFilters'
import { QuotaPanel } from '../../quota/components/QuotaPanel'
import { useQuota } from '../../quota/hooks/useQuota'
import { AgentOverview } from '../../overview/components/AgentOverview'
import { QuotaNotificationToggle } from '../../quota/components/QuotaNotificationToggle'
import { QuotaHistoryPanel } from '../../quota/components/QuotaHistoryPanel'
import { IdeQuotaToggle } from '../../quota/components/IdeQuotaToggle'
import { ModelUsageTable } from './ModelUsageTable'
import { UsageTable } from './UsageTable'
import { UsageSourceFailures } from './UsageSourceFailures'

const initialZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'

export function UsageDashboard() {
  const [selection, setSelection] = useState<{ preset: Preset | 'custom'; period: UsagePeriod }>({ preset: '7d', period: presetPeriod('7d', initialZone) })
  const [agent, setAgent] = useState<Agent | ''>('')
  const creditOnly = agent === 'KIRO'
  const [autoRefresh, setAutoRefresh] = useState(true)
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const tick = () => setNow(new Date())
    const timer = window.setInterval(tick, 5_000)
    window.addEventListener('focus', tick)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', tick) }
  }, [])
  const period = selection.preset === 'custom' ? selection.period : presetPeriod(selection.preset, selection.period.zone, now)
  const desktop = useDesktopBackend()
  const available = desktop.state.phase === 'ready'
  const query = useUsage({ ...period, ...(agent ? { provider: agent } : {}) }, autoRefresh, { enabled: available, generation: desktop.state.generation, refreshInBackground: !!desktop.bridge })
  const quotaQuery = useQuota(agent || undefined, autoRefresh, { enabled: available, generation: desktop.state.generation, refreshInBackground: !!desktop.bridge })
  const rows = query.data?.usage ?? []
  const coverage = query.data?.coverage ?? []
  const pendingSessions = coverage.reduce((sum, item) => sum + item.pendingSessions, 0)
  const observedSessions = coverage.reduce((sum, item) => sum + item.observedSessions, 0)
  const failures = query.data?.failures ?? []
  const allFailed = query.data?.status === 'FAILED'
  const incomplete = query.data !== undefined && query.data.status !== 'COMPLETE'
  const unavailableAgents = coverage.filter(item => item.tokenCountsAvailable === false).map(item => item.provider)
  const tokenRows = rows.filter(row => !unavailableAgents.includes(row.provider))
  const totals = summarizeUsage(tokenRows)
  const points = dailyPoints(tokenRows)
  const creditTotal = sumCredits(rows.filter(row => row.provider === 'KIRO').map(row => row.credits))
  const creditPending = coverage.some(item => item.pendingSessions > 0 && item.tokenCountsAvailable === false)
  const hasData = query.data !== undefined
  const pending = desktop.state.phase === 'starting' || (available && query.isPending)
  const stale = (query.isError || !available) && hasData
  const status = !available ? (desktop.state.phase === 'starting' ? 'Starting service' : 'Service unavailable') : query.isError ? (query.error instanceof UsageApiError && query.error.status === null ? 'Service unavailable' : 'Collection unavailable') : pending ? 'Connecting' : allFailed ? 'Collection unavailable' : incomplete ? 'Collection incomplete' : 'API connected'
  const cards = [
    { name: unavailableAgents.length || failures.length ? 'Known token subtotal' : 'Observed tokens', value: addTokens([totals.inputTokens, totals.outputTokens]), note: failures.length ? 'Excludes failed sources and unavailable token counts' : unavailableAgents.length ? 'Excludes agents without token counts' : 'Input + output · cache already included', icon: Zap, featured: true },
    { name: 'Observed input tokens', value: totals.inputTokens, note: 'Prompts and context sent to a model', icon: ArrowUpRight },
    { name: 'Observed output tokens', value: totals.outputTokens, note: 'Tokens generated in responses', icon: ArrowDownLeft },
    { name: 'Observed cached input', value: totals.cachedTokens, note: 'A subset of input, never added twice', icon: Layers3 },
  ]
  const providers = [...new Set(coverage.map(row => row.provider))]
  const recordedDays = new Set(rows.map(row => row.date)).size
  return <div className="app-shell">
    <a className="skip-link" href="#main">Skip to usage overview</a>
    <aside className="sidebar">
      <a className="brand" href="#main" aria-label="LLM Meter home"><span className="brand-icon"><Activity size={22} /></span><span>llm<span className="brand-light">meter</span><small>PERSONAL WORKSPACE</small></span></a>
      <div className="nav-label">WORKSPACE</div>
      <nav aria-label="Main navigation"><a className="nav-item current" href="#main" aria-current="page"><LayoutDashboard size={18} />Overview<span className="nav-dot" /></a>{!creditOnly && <a className="nav-item" href="#activity"><Activity size={18} />Daily activity</a>}<a className="nav-item" href="#records"><Database size={18} />Daily records</a></nav>
      <div className="sidebar-spacer" />
      <a className="nav-item about-link" href="#about"><CircleHelp size={18} />About your data</a>
      <div className="local-card"><HardDrive size={18} /><strong>Local by design</strong><p>Your usage comes from session files on this device.</p><span><i />Personal workspace</span></div>
      <div className="sidebar-footer"><span className="avatar">P</span><div>Personal<small>LLM Meter · v0.1</small></div></div>
    </aside>
    <main id="main" className="main-content">
      <header className="topbar"><span className="breadcrumb">Workspace <span>/</span> <strong>Overview</strong></span><span className="local-label"><ShieldCheck size={14} /> LOCAL SESSION DATA</span></header>
      <div className="content">
        <div className="page-heading"><div><p className="eyebrow">A LITTLE CLARITY FOR YOUR AI WORK</p><h1>Your usage, in view<span>.</span></h1><p>{creditOnly ? 'Understand the credits recorded by your Kiro sessions.' : 'Understand the tokens behind your conversations.'}</p></div>
          <div className="heading-actions"><span className={`connection ${query.isError || allFailed ? 'offline' : pending ? 'waiting' : ''}`} role="status"><i />{status}</span>
            <button className="button refresh" onClick={() => void query.refetch()} disabled={!available || query.isFetching} aria-label="Refresh usage"><RefreshCw size={16} className={query.isFetching ? 'spinning' : ''} />Refresh</button>
          </div>
        </div>
        {desktop.bridge && <div className="desktop-toolbar" role="status"><span>{desktop.state.message}</span><div>
          <button className="button" onClick={() => void desktop.bridge?.chooseSessionsFolder()} disabled={desktop.state.phase === 'starting'}>Choose sessions folder</button>
          <button className="button" onClick={() => void desktop.bridge?.chooseSessionsFolder('ANTIGRAVITY')} disabled={desktop.state.phase === 'starting'}>Choose Antigravity brain folder</button>
          <button className="button" onClick={() => void desktop.bridge?.chooseSessionsFolder('KIRO')} disabled={desktop.state.phase === 'starting'}>Choose Kiro CLI sessions folder</button>
          <IdeQuotaToggle label="Read Kiro account credits" enabled={!!desktop.state.kiroAccountQuotaEnabled} busy={desktop.state.phase === 'starting'}
            onChange={async enabled => { await desktop.bridge?.setKiroAccountQuotaEnabled(enabled) }} />
          <IdeQuotaToggle enabled={!!desktop.state.antigravityIdeQuotaEnabled} busy={desktop.state.phase === 'starting'}
            onChange={async enabled => { await desktop.bridge?.setAntigravityIdeQuotaEnabled(enabled) }} />
          {desktop.state.antigravityIdeQuotaEnabled && <IdeQuotaToggle label="IDE windows share one account" enabled={!!desktop.state.antigravityIdeSharedAccount} busy={desktop.state.phase === 'starting'}
            onChange={async enabled => { await desktop.bridge?.setAntigravityIdeSharedAccount(enabled) }} />}
          <button className="button" onClick={() => void desktop.bridge?.restartBackend()} disabled={desktop.state.phase === 'starting'}>Restart service</button>
        </div></div>}
        <div className="agent-filter"><label className="field"><span>Agent</span><select aria-label="Agent" value={agent} onChange={event => setAgent(event.target.value as Agent | '')}><option value="">All configured agents</option><option value="CODEX">Codex</option><option value="ANTIGRAVITY">Antigravity</option><option value="KIRO">Kiro</option></select></label></div>
        <UsageFilters key={`${period.from}|${period.to}|${period.zone}`} period={period} preset={selection.preset}
          onPreset={preset => setSelection({ preset, period: presetPeriod(preset, period.zone) })}
          onApply={next => setSelection({ preset: 'custom', period: next })} />
        <div className="collection-meta"><span>{allFailed ? 'No sources collected' : hasData ? `${recordedDays} recorded ${recordedDays === 1 ? 'day' : 'days'}${providers.length ? ' · ' + providers.join(', ') : ''}` : 'Waiting for a successful collection'}{stale && <strong className="stale-tag">STALE DATA</strong>}</span>
          <label className="auto-refresh"><input type="checkbox" checked={autoRefresh} onChange={event => setAutoRefresh(event.target.checked)} /><span className="toggle" aria-hidden="true" />{desktop.bridge ? 'Auto-refresh · 5s, including background' : 'Auto-refresh · 5s'}</label>
        </div>
        {available && query.isError && <div className="error-banner" role="alert"><div><strong>{stale && !allFailed ? 'Live collection paused. Showing the last successful result.' : 'Usage is unavailable right now.'}</strong><p>{query.error.message}</p></div><button className="button" onClick={() => void query.refetch()} disabled={!available || query.isFetching}>Retry collection</button></div>}
        <UsageSourceFailures failures={failures} allFailed={allFailed} stale={stale} busy={!available || query.isFetching} onRetry={() => void query.refetch()} />
        {hasData && <section className={`coverage-banner ${incomplete ? 'incomplete' : ''}`} aria-label="Collection coverage" aria-live="polite">
          <strong>{allFailed ? 'Source coverage is unavailable.' : pendingSessions > 0 ? `Collection incomplete: ${pendingSessions} ${pendingSessions === 1 ? 'session is' : 'sessions are'} pending ${creditPending ? 'usage records' : 'token counts'}.` : failures.length ? 'Collection incomplete: source coverage is unavailable for failed agents.' : 'No pending sessions in this collection.'}{stale ? ' Last collection response; current coverage is unknown.' : ''}</strong>
          {!allFailed && <p>{observedSessions} {observedSessions === 1 ? 'session has' : 'sessions have'} recorded counters{failures.length ? ' among successfully collected sources' : ''}. These counts describe the selected agents’ sources, not a percentage of usage or coverage of this date range. Pending usage may fall outside or inside the selected period.</p>}
          {incomplete && !allFailed && <p>Values below include only recorded observations. Pending sessions and unavailable sources are not counted as zero and are checked again on collection.</p>}
        </section>}
        {!creditOnly && hasData && unavailableAgents.length > 0 && <section className="coverage-banner" aria-label="Unavailable token counts">
          <strong>Exact token counts are unavailable for {unavailableAgents.join(', ')}.</strong>
          <p>Token cards and the chart show only supported agents. This subtotal excludes those agents and is not a combined token total. Kiro reports credits separately; credits and context percentages are not converted into tokens.</p>
        </section>}
        <AgentOverview selected={agent || undefined} now={now.getTime()}
          usage={{ data: query.data, pending: query.isPending, failed: query.isError, enabled: available, updatedAt: query.dataUpdatedAt }}
          quota={{ data: quotaQuery.data, pending: quotaQuery.isPending, failed: quotaQuery.isError, enabled: available }} />
        {!creditOnly && <section className="metric-grid" aria-label="Selected period observations" aria-busy={pending}>
          {cards.map(card => <article key={card.name} className={`metric-card ${card.featured ? 'featured' : ''}`}><div className="metric-label">{card.name}<card.icon size={17} aria-hidden="true" /></div>
            <div className={`metric-value ${pending ? 'skeleton metric-skeleton' : ''}`} title={formatTokens(card.value)}>{pending ? <span className="sr-only">Loading {card.name}</span> : formatTokens(card.value, true)}</div><p>{card.note}</p>
          </article>)}
        </section>}
        {(creditOnly || coverage.some(item => item.provider === 'KIRO') || failures.some(item => item.provider === 'KIRO')) && <section className="metric-grid" aria-label="Kiro credit observations" aria-busy={pending}><article className={`metric-card ${creditOnly ? 'featured' : ''}`}><div className="metric-label">Observed Kiro credits</div><div className={`metric-value ${pending ? 'skeleton metric-skeleton' : ''}`} title={creditTotal ?? 'Unavailable'}>{pending ? <span className="sr-only">Loading recorded credits</span> : formatCredits(creditTotal)}</div><p>Recorded credits · separate from tokens and currency</p></article></section>}
        {hasData && !allFailed && !rows.length && <div className="empty-banner"><Database size={20} /><div><strong>{incomplete ? 'No observations available for this period yet' : 'No recorded usage in this period'}</strong><p>{incomplete ? 'Coverage is incomplete. Pending sessions or unavailable sources may contain usage for this period.' : 'Try another date range. An empty result does not establish zero account-wide usage.'}</p></div></div>}
        {desktop.bridge?.getQuotaNotifications && <QuotaNotificationToggle bridge={desktop.bridge} />}
        <QuotaPanel provider={agent || undefined} query={quotaQuery} enabled={available} now={now} />
        <QuotaHistoryPanel provider={agent || undefined} autoRefresh={autoRefresh} runtime={{ enabled: available, generation: desktop.state.generation, refreshInBackground: !!desktop.bridge }} />
        {!creditOnly && (query.data?.modelUsage?.length ?? 0) > 0 && <ModelUsageTable rows={query.data!.modelUsage!} />}
        {!creditOnly && !allFailed && <UsageChart points={points} pending={pending} />}
        {hasData && rows.length > 0 && <UsageTable rows={rows} creditOnly={creditOnly} />}
        <section id="about" className="data-note"><ShieldCheck size={20} aria-hidden="true" /><div><h2>A clear view, with honest limits.</h2><p>Usage reflects locally recorded events in the selected time zone, not a complete account-wide total. Pending sessions can make coverage incomplete. A dash means unavailable, not zero. {creditOnly ? 'Credits reflect recorded session consumption, not your remaining balance or a currency amount.' : 'Cached tokens are part of input usage. Account quota is reported separately; API cost calculations require confirmed billing context.'}</p></div></section>
        <footer className="page-footer"><span>LLM Meter Personal <span className="footer-dot">·</span> Built for your own workflow</span><span>{query.dataUpdatedAt > 0 ? `${allFailed ? 'Last failed collection' : failures.length ? 'Last partial collection' : 'Last successful collection'} ${new Date(query.dataUpdatedAt).toLocaleTimeString('en-US')}${stale ? ' · stale' : ''}` : 'No successful collection yet'}</span></footer>
      </div>
    </main>
  </div>
}
