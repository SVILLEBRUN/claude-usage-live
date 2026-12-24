// Traduit la réponse `get_usage` du CLI Claude. Tout y est optionnel : le format peut changer.

export type Limit = { percent: number; resetsAt: number | null }
export type Credits = {
  spent: number
  limit: number | null
  currency: string
  percent: number | null
}
export type Usage = { fiveHour: Limit | null; weekly: Limit | null; credits: Credits | null }

type Json = Record<string, unknown>

const asObject = (value: unknown): Json | null =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Json) : null
const asNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null
const clamp = (percent: number): number => Math.min(100, Math.max(0, percent))

function parseLimit(value: unknown): Limit | null {
  const raw = asObject(value)
  const percent = asNumber(raw?.utilization)
  if (!raw || percent === null) return null
  const resetsAt = typeof raw.resets_at === 'string' ? Date.parse(raw.resets_at) : NaN
  return { percent: clamp(percent), resetsAt: Number.isNaN(resetsAt) ? null : resetsAt }
}

/** Claude compte en centimes : 838 avec 2 décimales vaut 8,38. */
function toMajor(minor: unknown, decimals: unknown): number | null {
  const amount = asNumber(minor)
  return amount === null ? null : amount / 10 ** (asNumber(decimals) ?? 2)
}

function toCredits(
  spent: number | null,
  limit: number | null,
  currency: unknown,
  reported: number | null
): Credits | null {
  if (spent === null) return null
  const capped = limit !== null && limit > 0
  return {
    spent,
    limit: capped ? limit : null,
    currency: typeof currency === 'string' && currency ? currency : 'USD',
    percent: capped ? clamp(reported ?? (spent / limit) * 100) : null
  }
}

function parseCredits(limits: Json): Credits | null {
  const spend = asObject(limits.spend)
  if (spend?.enabled === true) {
    const used = asObject(spend.used)
    const cap = asObject(spend.limit) ?? asObject(asObject(spend.cap)?.money)
    const credits = toCredits(
      toMajor(used?.amount_minor, used?.exponent),
      toMajor(cap?.amount_minor, cap?.exponent),
      used?.currency,
      asNumber(spend.percent)
    )
    if (credits) return credits
  }
  const extra = asObject(limits.extra_usage)
  if (extra?.is_enabled !== true) return null
  return toCredits(
    toMajor(extra.used_credits, extra.decimal_places),
    toMajor(extra.monthly_limit, extra.decimal_places),
    extra.currency,
    null
  )
}

/** Vrai quand Claude répond sans abonnement : compte déconnecté, ou connecté par clé API. */
export function isSignedOut(response: unknown): boolean {
  const raw = asObject(response)
  return raw?.rate_limits_available === false && raw.subscription_type === null
}

/** Null quand la réponse ne contient aucune limite lisible. */
export function parseUsage(response: unknown): Usage | null {
  const limits = asObject(asObject(response)?.rate_limits)
  if (!limits) return null
  const usage = {
    fiveHour: parseLimit(limits.five_hour),
    weekly: parseLimit(limits.seven_day),
    credits: parseCredits(limits)
  }
  return usage.fiveHour || usage.weekly || usage.credits ? usage : null
}
