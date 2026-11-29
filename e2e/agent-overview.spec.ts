import { expect, test } from '@playwright/test'

// Validates provider-scoped period totals, separate quota windows/pools and a single shared quota refresh path.
test('summarizes agents without combining calendar use and account quota', async ({ page }) => {
  const now = Math.floor(Date.now() / 1000) * 1000, observedAt = new Date(now).toISOString()
  const forecast = { status: 'ESTIMATED', source: 'SAVED_HISTORY', sampleCount: 3, sampleFrom: new Date(now - 240_000).toISOString(), sampleTo: observedAt,
    percentagePointsPerHour: 300, projectedExhaustionAt: new Date(now + 720_000).toISOString(), earliestExhaustionAt: new Date(now + 720_000).toISOString(), latestExhaustionAt: null }
  const accounts = [
    { provider: 'CODEX', status: 'OBSERVED', snapshot: { observedAt, collectedAt: observedAt, planType: 'plus', windows: [
      { name: 'primary', usedPercent: 40, windowMinutes: 300, resetAt: new Date(now + 3600_000).toISOString(), observedAt, limitId: 'codex', forecast },
      { name: 'secondary', usedPercent: 90, windowMinutes: 10080, resetAt: new Date(now + 86400_000).toISOString(), observedAt, limitId: 'codex' },
    ] } },
    { provider: 'ANTIGRAVITY', status: 'OBSERVED', snapshot: { observedAt, collectedAt: observedAt, source: 'ANTIGRAVITY_IDE', planType: null, excludedWindows: 1, windows: [
      { name: 'weekly', displayName: 'Synthetic model', usedPercent: 80, windowMinutes: null, resetAt: new Date(now + 7200_000).toISOString(), observedAt, limitId: 'model' },
    ] } },
    { provider: 'KIRO', status: 'OBSERVED', snapshot: { observedAt, collectedAt: observedAt, planType: null, source: 'KIRO_CLI', windows: [], creditQuota: {
      planName: 'Synthetic Free', renewalDate: '2099-12-01', overagesEnabled: true, allowances: [
        { kind: 'SUBSCRIPTION', name: 'Plan credits', used: '42.5', limit: '50', remaining: '7.5', expiresOn: null, daysUntilExpiry: null },
        { kind: 'BONUS', name: 'Bonus credits', used: '1', limit: '5', remaining: '4', expiresOn: null, daysUntilExpiry: 2 },
        { kind: 'ADD_ON', name: 'Add-on credits', used: '0', limit: '2', remaining: '2', expiresOn: '2099-12-20', daysUntilExpiry: null },
      ],
    } } },
  ]
  let quotaCalls = 0
  await page.route('**/api/quota?*', route => {
    quotaCalls++
    const selected = new URL(route.request().url()).searchParams.get('provider')
    return route.fulfill({ json: accounts.filter(row => !selected || row.provider === selected) })
  })
  await page.route('**/api/usage/daily/collection?*', route => {
    const params = new URL(route.request().url()).searchParams, selected = params.get('provider')
    const usage = [
      { provider: 'CODEX', date: params.get('to'), zone: params.get('zone'), inputTokens: 1000, outputTokens: 200, cachedTokens: 800 },
      { provider: 'ANTIGRAVITY', date: params.get('to'), zone: params.get('zone'), inputTokens: 200, outputTokens: 50, cachedTokens: 100 },
      { provider: 'KIRO', date: params.get('to'), zone: params.get('zone'), inputTokens: null, outputTokens: null, cachedTokens: null, credits: '1.234567890123456789' },
    ].filter(row => !selected || row.provider === selected)
    const coverage = usage.map(row => ({ provider: row.provider, observedSessions: 1, pendingSessions: row.provider === 'CODEX' ? 1 : 0,
      tokenCountsAvailable: row.provider !== 'KIRO' }))
    return route.fulfill({ json: { from: params.get('from'), to: params.get('to'), zone: params.get('zone'), status: coverage.some(row => row.pendingSessions) ? 'PARTIAL' : 'COMPLETE', usage, coverage } })
  })
  await page.goto('/')
  await page.getByRole('checkbox', { name: /^Auto-refresh/ }).uncheck()
  const overview = page.getByRole('region', { name: 'Agent overview', exact: true })
  await expect(overview.getByRole('article')).toHaveCount(3)
  const codex = overview.getByRole('article', { name: 'CODEX summary' })
  await expect(codex.locator('.agent-period-value')).toHaveAttribute('title', '1,200')
  await expect(codex).toContainText('Partial observations')
  await expect(codex).toContainText('60% last reported remaining')
  await expect(codex).toContainText('10% last reported remaining')
  await expect(codex).toContainText('May run out before reset')
  const ide = overview.getByRole('article', { name: 'ANTIGRAVITY summary' })
  await expect(ide).toContainText('Recorded observations')
  await expect(ide).not.toContainText('Partial observations')
  await expect(ide).toContainText('Reported plan: Not identified')
  await expect(ide).toContainText('Duration not reported')
  await expect(ide).toContainText('Unsupported buckets were omitted')
  const kiro = overview.getByRole('article', { name: 'KIRO summary' })
  await expect(kiro.locator('.agent-period-value')).toHaveAttribute('title', '1.234567890123456789')
  await expect(kiro).toContainText('7.5 credits last reported remaining')
  await expect(kiro).toContainText('4 credits last reported remaining')
  await expect(kiro).toContainText('UTC date; exact time unknown')
  await kiro.getByText('Show 1 additional credit pool for KIRO').click()
  await expect(kiro).toContainText('2 credits last reported remaining')
  await expect(kiro).not.toContainText('observed tokens')
  await page.getByLabel('Configured Codex plan').selectOption('pro')
  await expect(codex).toContainText('Reported plan: plus')
  await overview.screenshot({ path: 'test-results/agent-overview.png' })
  const initialCalls = quotaCalls
  await page.getByRole('button', { name: 'Refresh quota', exact: true }).click()
  await expect.poll(() => quotaCalls).toBe(initialCalls + 1)
  await page.getByLabel('Start date').fill('2026-10-01')
  await page.getByLabel('End date').fill('2026-10-02')
  const filtered = page.waitForResponse(response => response.url().includes('/api/usage/daily/collection?') && response.url().includes('from=2026-10-01'))
  await page.getByRole('button', { name: 'Apply filters' }).click()
  await filtered
  await expect(page.getByRole('region', { name: 'Selected period observations' }).locator('.metric-value').first()).toHaveAttribute('title', '1,450')
  expect(quotaCalls).toBe(initialCalls + 1)
  await page.getByLabel('Agent', { exact: true }).selectOption('KIRO')
  await expect(overview.getByRole('article')).toHaveCount(1)
  await expect(overview.getByRole('article', { name: 'KIRO summary' })).toBeVisible()
  await expect(overview.getByRole('article', { name: 'CODEX summary' })).toHaveCount(0)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(kiro).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await overview.screenshot({ path: 'test-results/agent-overview-mobile.png' })
})

// Validates independent failure handling, retained historical values and clock-driven expiry while polling is paused.
test('keeps usage and quota freshness independent in the agent summary', async ({ page }) => {
  const now = Date.parse(new Date().toISOString().slice(0, 10) + 'T15:00:00Z')
  await page.clock.install({ time: new Date(now) })
  const observedAt = new Date(now).toISOString()
  let usageFails = false, quotaFails = false, sourceFails = false
  await page.route('**/api/usage/daily/collection?*', route => {
    if (usageFails) return route.fulfill({ status: 503 })
    const p = new URL(route.request().url()).searchParams
    return route.fulfill({ json: { from: p.get('from'), to: p.get('to'), zone: p.get('zone'), status: sourceFails ? 'FAILED' : 'COMPLETE',
      usage: sourceFails ? [] : [{ provider: 'CODEX', date: p.get('to'), zone: p.get('zone'), inputTokens: 100, outputTokens: 20, cachedTokens: 80 }],
      coverage: sourceFails ? [] : [{ provider: 'CODEX', observedSessions: 1, pendingSessions: 0 }],
      ...(sourceFails ? { failures: [{ provider: 'CODEX', reason: 'READ_FAILURE' }] } : {}) } })
  })
  await page.route('**/api/quota?*', route => quotaFails ? route.fulfill({ status: 503 }) : route.fulfill({ json: [{ provider: 'CODEX', status: 'OBSERVED', snapshot: {
    observedAt, collectedAt: observedAt, planType: 'plus', windows: [{ name: 'primary', usedPercent: 85, windowMinutes: 300, resetAt: new Date(now + 3600_000).toISOString(), observedAt, limitId: 'codex' }],
  } }] }))
  await page.goto('/')
  await page.getByRole('checkbox', { name: /^Auto-refresh/ }).uncheck()
  const card = page.getByRole('article', { name: 'CODEX summary' })
  const usage = card.getByRole('region', { name: 'CODEX period usage' })
  const quota = card.getByRole('region', { name: 'CODEX account quota' })
  await expect(usage).toContainText('Recorded observations')
  await expect(quota).toContainText('15% last reported remaining')
  usageFails = true
  await page.getByRole('button', { name: 'Refresh usage' }).click()
  await expect(usage).toContainText('Previous collection')
  await expect(usage).toContainText('120 observed tokens')
  await expect(quota).toContainText('Recent quota observation')
  usageFails = false
  await page.getByRole('button', { name: 'Refresh usage' }).click()
  await expect(usage).toContainText('Recorded observations')
  quotaFails = true
  await page.getByRole('button', { name: 'Refresh quota', exact: true }).click()
  await expect(quota).toContainText('Current remaining quota unknown')
  await expect(usage).toContainText('Recorded observations')
  await expect(card).toContainText('Risk cannot be established')
  quotaFails = false
  await page.getByRole('button', { name: 'Refresh quota', exact: true }).click()
  await expect(quota).toContainText('15% last reported remaining')
  await page.clock.fastForward(360_000)
  await expect(usage).toContainText('Previous collection')
  await expect(quota).toContainText('Current remaining quota unknown')
  await expect(card).toContainText('Risk cannot be established')
  await page.getByRole('button', { name: 'Refresh usage' }).click()
  await expect(usage).toContainText('Recorded observations')
  await expect(quota).toContainText('Current remaining quota unknown')
  sourceFails = true
  await page.getByRole('button', { name: 'Refresh usage' }).click()
  await expect(usage).toContainText('Source failed')
  await expect(usage).not.toContainText('120 observed tokens')
})
