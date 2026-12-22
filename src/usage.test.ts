import { assert, test } from 'orca/testing'
import { parseUsage } from './usage'
import { PLAN_ONLY, WITH_CREDITS } from './fixtures'

test('lit les limites 5 h et semaine, sans crédits quand ils sont désactivés', () => {
  assert.deepEqual(parseUsage(PLAN_ONLY), {
    fiveHour: { percent: 7, resetsAt: Date.parse('2026-12-22T23:14:00Z') },
    weekly: { percent: 7, resetsAt: Date.parse('2026-12-24T02:00:00Z') },
    credits: null
  })
})

test('lit les crédits dépensés et le plafond en unités de la devise', () => {
  assert.deepEqual(parseUsage(WITH_CREDITS)?.credits, {
    spent: 8.38,
    limit: 30,
    currency: 'EUR',
    percent: 28
  })
})

test('lit les crédits de l’ancien champ extra_usage quand spend est absent', () => {
  const usage = parseUsage({
    rate_limits: {
      five_hour: { utilization: 1, resets_at: null },
      extra_usage: {
        is_enabled: true, monthly_limit: 3000, used_credits: 750,
        // Parfois une fraction, parfois un pourcentage : seuls les montants sont fiables.
        utilization: 0.25, currency: 'EUR', decimal_places: 2
      }
    }
  })
  assert.deepEqual(usage?.credits, { spent: 7.5, limit: 30, currency: 'EUR', percent: 25 })
  assert.deepEqual(usage?.fiveHour, { percent: 1, resetsAt: null })
  assert.equal(usage?.weekly, null)
})

test('garde les crédits sans plafond', () => {
  const usage = parseUsage({
    rate_limits: { spend: { used: { amount_minor: 838, currency: 'EUR', exponent: 2 }, limit: null, percent: 0, enabled: true } }
  })
  assert.deepEqual(usage?.credits, { spent: 8.38, limit: null, currency: 'EUR', percent: null })
})

test('renvoie null quand Claude ne donne aucune limite', () => {
  assert.equal(parseUsage({ rate_limits_available: false, rate_limits: null }), null)
  assert.equal(parseUsage({ rate_limits: {} }), null)
  assert.equal(parseUsage('oups'), null)
})
