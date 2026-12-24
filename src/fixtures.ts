// Forme réelle de la réponse `get_usage` du CLI Claude (2.1.356), réduite aux champs lus.
export const NOW = Date.parse('2026-12-22T20:00:00Z')

export const PLAN_ONLY = {
  rate_limits_available: true,
  rate_limits: {
    five_hour: { utilization: 7, resets_at: '2026-12-22T23:14:00+00:00' },
    seven_day: { utilization: 7, resets_at: '2026-12-24T02:00:00+00:00' },
    extra_usage: { is_enabled: false, monthly_limit: null, used_credits: null, utilization: null },
    spend: {
      used: { amount_minor: 0, currency: 'USD', exponent: 2 },
      limit: null,
      percent: 0,
      enabled: false
    }
  }
}

export const WITH_CREDITS = {
  rate_limits_available: true,
  rate_limits: {
    five_hour: { utilization: 12, resets_at: '2026-12-22T21:21:00+00:00' },
    seven_day: { utilization: 87, resets_at: '2026-12-23T06:51:00+00:00' },
    spend: {
      used: { amount_minor: 838, currency: 'EUR', exponent: 2 },
      limit: { amount_minor: 3000, currency: 'EUR', exponent: 2 },
      percent: 28,
      enabled: true
    }
  }
}

export const SIGNED_OUT = {
  subscription_type: null,
  rate_limits_available: false,
  rate_limits: null
}
