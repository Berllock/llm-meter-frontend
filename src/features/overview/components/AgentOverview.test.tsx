import { render, screen, within } from '@testing-library/react'
import { expect, it } from 'vitest'
import { AgentOverview } from './AgentOverview'
import type { Observation } from '../model/agentOverview'
import type { DailyUsageCollection } from '../../usage/model/usage'
import { percentageQuota, creditQuota, estimatedForecast, quotaNow } from '../../../test/quota'

const usage: Observation<DailyUsageCollection> = { enabled: true, pending: false, failed: false, updatedAt: quotaNow,
  data: { from: '2026-11-16', to: '2026-11-16', zone: 'UTC', status: 'COMPLETE', coverage: [{ provider: 'CODEX', observedSessions: 1, pendingSessions: 0 }],
    usage: [{ provider: 'CODEX', date: '2026-11-16', zone: 'UTC', inputTokens: 100, outputTokens: 20, cachedTokens: 80 }] } }
// Validates the two scopes, reported plan and separate window remaining percentages are visible without a combined quota.
it('presents period usage independently of reported windows', () => {
  render(<AgentOverview usage={usage} quota={{ enabled: true, pending: false, failed: false, data: [percentageQuota({ usedPercent: 40, forecast: estimatedForecast })] }} now={quotaNow} />)
  const card = screen.getByRole('article', { name: 'CODEX summary' })
  expect(within(card).getByRole('region', { name: 'CODEX period usage' })).toHaveTextContent('120 observed tokens')
  expect(within(card).getByRole('region', { name: 'CODEX account quota' })).toHaveTextContent('60% last reported remaining')
  expect(card).toHaveTextContent('Reported plan: plus')
  expect(card).toHaveTextContent('May run out before reset')
})
// Validates transport failure keeps period amounts historical but removes actionable remaining values and projections.
it('suppresses current quota values when a retained response fails refresh', () => {
  const data = [percentageQuota({ usedPercent: 40, forecast: estimatedForecast })]
  render(<AgentOverview usage={{ ...usage, failed: true }} quota={{ enabled: true, pending: false, failed: true, data }} now={quotaNow} />)
  const card = screen.getByRole('article', { name: 'CODEX summary' })
  expect(card).toHaveTextContent('Previous collection')
  expect(card).toHaveTextContent('120 observed tokens')
  expect(card).toHaveTextContent('Current remaining quota unknown')
  expect(card).not.toHaveTextContent('Projected exhaustion:')
  expect(card).not.toHaveTextContent('60% last reported remaining')
})
// Validates credit units, exact per-pool quantities and date-only renewal precision remain separate from period totals.
it('shows credit balance precision without a token conversion', () => {
  render(<AgentOverview usage={usage} quota={{ enabled: true, pending: false, failed: false, data: [creditQuota()] }} selected="KIRO" now={quotaNow} />)
  const card = screen.getByRole('article', { name: 'KIRO summary' })
  expect(card).toHaveTextContent('7.5 credits last reported remaining')
  expect(card).toHaveTextContent('UTC date; exact time unknown')
  expect(card).toHaveTextContent('Forecast not available for this agent.')
  expect(card).not.toHaveTextContent('observed tokens')
  expect(screen.queryByRole('article', { name: 'CODEX summary' })).toBeNull()
})
// Validates collapsed extra windows still influence the visible risk summary rather than hiding an exhausted allowance.
it('includes additional windows in the headline risk', () => {
  const base = percentageQuota({ usedPercent: 20 })
  const window = base.snapshot!.windows[0]
  const account = { ...base, snapshot: { ...base.snapshot!, windows: [window, { ...window, name: 'secondary' }, { ...window, limitId: 'other-model', usedPercent: 100 }] } }
  render(<AgentOverview usage={usage} quota={{ enabled: true, pending: false, failed: false, data: [account] }} now={quotaNow} />)
  const card = screen.getByRole('article', { name: 'CODEX summary' })
  expect(card).toHaveTextContent('Reported allowance exhausted')
  const disclosure = within(card).getByText('Show 1 additional quota window for CODEX')
  expect(disclosure.closest('details')).not.toHaveAttribute('open')
})
