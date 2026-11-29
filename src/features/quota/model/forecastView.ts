import type { ForecastStatus, QuotaWindow } from './quota'

export const forecastReasons: Partial<Record<ForecastStatus, string>> = {
  INSUFFICIENT_DATA: 'Not enough comparable history. At least 3 distinct observations spanning 2 minutes are required.',
  UNVERIFIED_CONTEXT: 'Account, reported plan or quota scope is not identified in these logs.',
  STALE: 'The last observation is too old or its clock cannot be verified.',
  RESET_PASSED: 'The recorded reset has passed. A new window observation is required.',
  DISCONTINUOUS: 'Counter or observation timing changed; a continuous recent pace cannot be established.',
  NO_GROWTH: 'No increase was recorded in the sampled period. Future consumption cannot be projected.',
  EXHAUSTED: 'The last observation reports this allowance exhausted.',
}
export function forecastView(window: QuotaWindow, recent: boolean, now: number): { actionable: boolean; message: string } {
  const forecast = window.forecast
  if (!recent) return { actionable: false, message: 'Forecast unavailable: current quota is unverified.' }
  if (!forecast) return { actionable: false, message: 'No forecast evidence is available in this response.' }
  if (forecast.status !== 'ESTIMATED' && forecast.status !== 'RESET_FIRST') return { actionable: false, message: `Forecast: ${forecastReasons[forecast.status]}` }
  if (forecast.projectedExhaustionAt && Date.parse(forecast.projectedExhaustionAt) <= now) return {
    actionable: false, message: 'The projection time has passed. A newer observation is needed; exhaustion is not confirmed.',
  }
  return { actionable: true, message: forecast.status === 'RESET_FIRST'
    ? 'At the recorded average pace, reset arrives before exhaustion.'
    : `Projected exhaustion: ${new Date(forecast.projectedExhaustionAt!).toLocaleString()}` }
}
