import type { QuotaWindow } from '../model/quota'
import { forecastView } from '../model/forecastView'
const time = (value: string) => new Date(value).toLocaleString()

export function QuotaForecastDetails({ window, recent, now }: { window: QuotaWindow; recent: boolean; now: number }) {
  const forecast = window.forecast
  const view = forecastView(window, recent, now)
  if (!recent || !forecast) return <p className="quota-note">{view.message}</p>
  const source = forecast.source === 'SAVED_HISTORY'
    ? 'Forecast evidence: saved quota observations matched to the recorded account, plan and reset window.'
    : forecast.source === 'NATIVE_LOGS' ? 'Forecast evidence: native session logs.' : null
  if (!view.actionable) return <div className="quota-note"><p>{view.message}</p>{source && <p>{source}</p>}</div>
  return <div className="quota-forecast" aria-label={`${window.name} quota forecast`}>
    <strong>Recent-pace scenario</strong>
    {source && <p className="quota-note">{source}</p>}
    <p>{view.message}</p>
    <p>{forecast.percentagePointsPerHour!.toLocaleString(undefined, { maximumFractionDigits: 2 })} percentage points/hour · {forecast.sampleCount} distinct observations · Sampled {time(forecast.sampleFrom!)} to {time(forecast.sampleTo!)}</p>
    {forecast.earliestExhaustionAt && <p>Fastest observed interval scenario: {time(forecast.earliestExhaustionAt)}.</p>}
    <p>{forecast.latestExhaustionAt ? `Slowest observed interval scenario: ${time(forecast.latestExhaustionAt)}.` : 'At the slowest observed pace, exhaustion is not projected before reset.'}</p>
    <p className="quota-note">Assumes recent consumption continues. Interval scenarios show observed variation, not a statistical confidence interval or a guarantee. The projection uses the reported account plan.</p>
  </div>
}
