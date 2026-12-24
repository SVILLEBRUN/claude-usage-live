import type { Credits, Limit, Usage } from './usage'

export type ItemId = 'five-hour' | 'weekly' | 'credits'
export type ItemPatch = {
  text?: string
  icon?: 'gauge' | 'warning'
  tone?: 'neutral' | 'success' | 'warning' | 'danger'
  tooltip?: string
  visible: boolean
}

// Mêmes seuils que le panneau d'usage d'Orca.
export const WARNING_PERCENT = 80
export const DANGER_PERCENT = 90
export const STALE_AFTER_MS = 20 * 60_000

const CELLS = 8
const HIDDEN: ItemPatch = { visible: false }

function bar(percent: number): string {
  const rounded = Math.round((percent / 100) * CELLS)
  // Vide seulement à 0 %, pleine seulement à 100 %.
  const filled = percent <= 0 ? 0 : percent >= 100 ? CELLS : Math.min(CELLS - 1, Math.max(1, rounded))
  return '▰'.repeat(filled) + '▱'.repeat(CELLS - filled)
}

function tone(percent: number): 'success' | 'warning' | 'danger' {
  if (percent >= DANGER_PERCENT) return 'danger'
  return percent >= WARNING_PERCENT ? 'warning' : 'success'
}

function duration(ms: number): string {
  const minutes = Math.max(0, Math.floor(ms / 60_000))
  const hours = Math.floor(minutes / 60)
  if (hours >= 24) return `${Math.floor(hours / 24)} j ${hours % 24} h`
  return hours > 0 ? `${hours} h ${String(minutes % 60).padStart(2, '0')}` : `${minutes} min`
}

/** Arrondi vers le bas, pour ne jamais annoncer un seuil avant qu'il soit atteint. */
const percentText = (percent: number): string => `${Math.floor(percent)} %`

function money(amount: number, currency: string): string {
  try {
    return new Intl.NumberFormat('fr-FR', { style: 'currency', currency })
      .format(amount)
      .replace(/\s/g, ' ')
  } catch {
    return `${amount.toFixed(2)} ${currency}`
  }
}

function describeLimit(label: string, name: string, limit: Limit | null, now: number): ItemPatch {
  if (!limit) return HIDDEN
  const { percent, resetsAt } = limit
  const left = resetsAt !== null && resetsAt > now ? duration(resetsAt - now) : null
  return {
    text: `${label} ${bar(percent)} ${percentText(percent)}${left ? ` · ${left}` : ''}`,
    tone: tone(percent),
    tooltip: `${name} : ${percentText(percent)} utilisés${left ? `, remise à zéro dans ${left}` : ''}`,
    visible: true
  }
}

function describeCredits(credits: Credits | null): ItemPatch {
  if (!credits) return HIDDEN
  const spent = money(credits.spent, credits.currency)
  if (credits.limit === null || credits.percent === null) {
    return {
      text: `Crédits ${spent}`,
      tone: 'neutral',
      tooltip: `Crédits d’utilisation : ${spent} dépensés, sans plafond`,
      visible: true
    }
  }
  const limit = money(credits.limit, credits.currency)
  return {
    text: `Crédits ${bar(credits.percent)} ${percentText(credits.percent)} · ${spent} / ${limit}`,
    tone: tone(credits.percent),
    tooltip: `Crédits d’utilisation : ${spent} dépensés sur ${limit}`,
    visible: true
  }
}

export function describeUsage(
  usage: Usage | null,
  readAt: number | null,
  now: number,
  signedOut = false
): Record<ItemId, ItemPatch> {
  if (!usage || readAt === null) {
    return {
      'five-hour': {
        text: signedOut ? 'Claude : non connecté' : 'Claude : usage indisponible',
        icon: 'warning',
        tone: 'neutral',
        tooltip: signedOut
          ? 'Connecte Claude Code à un abonnement Claude, puis clique pour réessayer.'
          : 'Claude n’a pas encore donné tes limites. Clique pour réessayer.',
        visible: true
      },
      weekly: HIDDEN,
      credits: HIDDEN
    }
  }
  const age = now - readAt
  const stale = age > STALE_AFTER_MS
  const note = stale
    ? ` · Lecture d’il y a ${duration(age)}, clique pour réessayer`
    : ' · Clique pour actualiser'
  const finish = (item: ItemPatch): ItemPatch =>
    item.visible
      ? { ...item, icon: stale ? 'warning' : 'gauge', tooltip: `${item.tooltip}${note}` }
      : item
  return {
    'five-hour': finish(describeLimit('5h', 'Limite Claude sur 5 h', usage.fiveHour, now)),
    weekly: finish(describeLimit('Sem.', 'Limite Claude hebdomadaire', usage.weekly, now)),
    credits: finish(describeCredits(usage.credits))
  }
}
