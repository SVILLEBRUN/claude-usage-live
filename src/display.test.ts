import { assert, test } from 'orca/testing'
import { describeUsage } from './display'
import { parseUsage } from './usage'
import { NOW, PLAN_ONLY, WITH_CREDITS } from './fixtures'

const show = (raw: unknown, readAt = NOW) => describeUsage(parseUsage(raw), readAt, NOW)
const limit = (percent: number) =>
  show({ rate_limits: { five_hour: { utilization: percent, resets_at: null } } })['five-hour']

test('affiche barre, pourcentage et temps restant', () => {
  const items = show(PLAN_ONLY)
  assert.equal(items['five-hour'].text, '5h ▰▱▱▱▱▱▱▱ 7 % · 3 h 14')
  assert.equal(items.weekly.text, 'Sem. ▰▱▱▱▱▱▱▱ 7 % · 1 j 6 h')
  assert.equal(items.credits.visible, false)
})

test('affiche les crédits dépensés sur le plafond', () => {
  const items = show(WITH_CREDITS)
  assert.equal(items.weekly.text, 'Sem. ▰▰▰▰▰▰▰▱ 87 % · 10 h 51')
  assert.equal(items.weekly.tone, 'warning')
  assert.equal(items.credits.text, 'Crédits ▰▰▱▱▱▱▱▱ 28 % · 8,38 € / 30,00 €')
  assert.equal(items.credits.visible, true)
})

test('affiche seulement la dépense quand les crédits sont sans plafond', () => {
  const items = show({
    rate_limits: { spend: { used: { amount_minor: 838, currency: 'EUR', exponent: 2 }, enabled: true } }
  })
  assert.equal(items.credits.text, 'Crédits 8,38 €')
  assert.equal(items.credits.tone, 'neutral')
})

test('passe au jaune à 80 % et au rouge à 90 %', () => {
  assert.equal(limit(79).tone, 'success')
  assert.equal(limit(80).tone, 'warning')
  assert.equal(limit(89).tone, 'warning')
  assert.equal(limit(90).tone, 'danger')
})

test('ne montre une barre vide qu’à 0 % et pleine qu’à 100 %', () => {
  assert.equal(limit(0).text, '5h ▱▱▱▱▱▱▱▱ 0 %')
  assert.equal(limit(1).text, '5h ▰▱▱▱▱▱▱▱ 1 %')
  assert.equal(limit(99).text, '5h ▰▰▰▰▰▰▰▱ 99 %')
  assert.equal(limit(100).text, '5h ▰▰▰▰▰▰▰▰ 100 %')
})

test('masque une limite absente', () => {
  assert.equal(limit(5).visible, true)
  assert.equal(show({ rate_limits: { five_hour: { utilization: 5 } } }).weekly.visible, false)
})

test('signale une lecture de plus de 20 min au lieu de la faire passer pour du direct', () => {
  const fresh = show(PLAN_ONLY, NOW - 17 * 60_000)['five-hour']
  assert.equal(fresh.icon, 'gauge')
  const stale = show(PLAN_ONLY, NOW - 22 * 60_000)['five-hour']
  assert.equal(stale.icon, 'warning')
  assert.match(stale.tooltip ?? '', /22 min/)
})

test('dit que l’usage est indisponible tant que rien n’a été lu', () => {
  const items = describeUsage(null, null, NOW)
  assert.equal(items['five-hour'].text, 'Claude : usage indisponible')
  assert.equal(items['five-hour'].visible, true)
  assert.equal(items.weekly.visible, false)
  assert.equal(items.credits.visible, false)
})
