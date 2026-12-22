import type { Usage } from './usage'

export type Alert = { title: string; percent: number; resetsAt: number | null }
type Seen = { level: number; resetsAt: number | null }
/** Dernier seuil annoncé pour chaque limite ; conservé dans le stockage du plugin. */
export type AlertMemory = { fiveHour?: Seen; weekly?: Seen; credits?: Seen }

const LEVELS = [100, 90, 80]
/** L'heure de remise à zéro varie de quelques secondes d'une lecture à l'autre. */
const NEW_WINDOW_MS = 10 * 60_000

const LIMITS = [
  { key: 'fiveHour', near: 'ta limite 5 h', reached: 'limite 5 h atteinte' },
  { key: 'weekly', near: 'ta limite hebdomadaire', reached: 'limite hebdomadaire atteinte' },
  { key: 'credits', near: 'tes crédits d’utilisation', reached: 'crédits d’utilisation épuisés' }
] as const

export function nextAlerts(
  usage: Usage,
  memory: AlertMemory
): { alerts: Alert[]; memory: AlertMemory } {
  const alerts: Alert[] = []
  const next: AlertMemory = { ...memory }
  for (const { key, near, reached } of LIMITS) {
    const limit = usage[key]
    if (!limit || limit.percent === null) continue
    const percent = limit.percent
    const resetsAt = 'resetsAt' in limit ? limit.resetsAt : null
    const level = LEVELS.find((threshold) => percent >= threshold) ?? 0
    const seen = memory[key]
    const sameWindow =
      seen !== undefined &&
      seen.resetsAt !== null &&
      resetsAt !== null &&
      Math.abs(resetsAt - seen.resetsAt) < NEW_WINDOW_MS
    // Les crédits n'ont pas d'heure de remise à zéro : une baisse suffit à réarmer.
    const known = !seen ? 0 : sameWindow ? seen.level : resetsAt === null ? Math.min(seen.level, level) : 0
    if (level > known) {
      const title = level === 100 ? `Claude : ${reached}` : `Claude : ${level} % de ${near}`
      alerts.push({ title, percent, resetsAt })
    }
    next[key] = { level: Math.max(known, level), resetsAt }
  }
  return { alerts, memory: next }
}
