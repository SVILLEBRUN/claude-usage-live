import type { OrcaWorkerApi } from 'orca/worker'
import { nextAlerts, type AlertMemory } from './alerts'
import { describeUsage } from './display'
import { isSignedOut, parseUsage, type Usage } from './usage'

// Claude limite ces lectures par compte, et Orca y puise aussi : trop souvent, les deux sont refusés.
// Même rythme que l'indicateur natif d'Orca, l'activité des agents remplaçant le retour sur la fenêtre.
const POLL_MS = 15 * 60_000
/** Le temps restant avance entre deux lectures, même si Claude ne répond pas. */
const TICK_MS = 30_000
/** Délai avant le prochain essai, selon le nombre d'échecs de suite. */
const RETRY_MS = [5, 15, 30, 60].map((minutes) => minutes * 60_000)
/** Écart minimal entre deux lectures déclenchées par l'activité des agents. */
const ACTIVITY_GAP_MS = 5 * 60_000
const MEMORY_KEY = 'alerts'

export type UsageBarDeps = {
  read: () => Promise<unknown>
  now: () => number
  /** Programme `run` et renvoie de quoi l'annuler. */
  later: (run: () => void, ms: number) => () => void
}

export function startUsageBar(orca: OrcaWorkerApi, { read, now, later }: UsageBarDeps): () => void {
  let usage: Usage | null = null
  let readAt: number | null = null
  let startedAt = -Infinity
  let failures = 0
  let signedOut = false
  let stopped = false
  let running: Promise<void> | null = null
  let cancelPoll = (): void => {}
  let cancelTick = (): void => {}
  let cancelActivity: (() => void) | null = null

  const log = (error: unknown): void =>
    orca.log(error instanceof Error ? error.message : String(error))

  async function render(): Promise<void> {
    for (const [id, patch] of Object.entries(describeUsage(usage, readAt, now(), signedOut))) {
      await orca.host.call('statusBar.update', { id, ...patch })
    }
  }

  function tick(): void {
    cancelTick = later(() => {
      tick()
      render().catch(log)
    }, TICK_MS)
  }

  async function sendAlerts(current: Usage): Promise<void> {
    const { value } = await orca.host.call('storage.get', { key: MEMORY_KEY })
    const before = (value ?? {}) as AlertMemory
    const { alerts, memory } = nextAlerts(current, before)
    if (JSON.stringify(memory) !== JSON.stringify(before)) {
      await orca.host.call('storage.set', { key: MEMORY_KEY, value: memory })
    }
    for (const { title, resetsAt } of alerts) {
      const body =
        resetsAt === null
          ? undefined
          : `Remise à zéro ${new Date(resetsAt).toLocaleString('fr-FR', {
              weekday: 'long',
              hour: '2-digit',
              minute: '2-digit'
            })}`
      await orca.host.call('notifications.show', body ? { title, body } : { title })
    }
  }

  async function readOnce(): Promise<void> {
    cancelPoll()
    cancelActivity?.()
    cancelActivity = null
    startedAt = now()
    try {
      const response = await read()
      signedOut = isSignedOut(response)
      if (signedOut) throw new Error('Claude n’est pas connecté à un abonnement')
      const next = parseUsage(response)
      if (!next) throw new Error('Claude n’a renvoyé aucune limite')
      usage = next
      readAt = now()
      failures = 0
    } catch (error) {
      failures++
      log(error)
    }
    if (stopped) return
    const wait = failures === 0 ? POLL_MS : RETRY_MS[Math.min(failures, RETRY_MS.length) - 1]
    cancelPoll = later(() => void refresh(), wait)
    try {
      await render()
      if (usage && failures === 0) await sendAlerts(usage)
    } catch (error) {
      log(error)
    }
  }

  function refresh(): Promise<void> {
    running ??= readOnce().finally(() => {
      running = null
    })
    return running
  }

  orca.commands.register('refresh', () => refresh())
  orca.events.on('agent.status.changed', () => {
    // Après un échec, seul le prochain essai prévu (ou un clic) relit : Claude a pu refuser l'excès de lectures.
    if (stopped || running || cancelActivity || failures > 0) return
    const wait = startedAt + ACTIVITY_GAP_MS - now()
    if (wait <= 0) void refresh()
    else cancelActivity = later(() => void refresh(), wait)
  })
  tick()
  void refresh()

  return () => {
    stopped = true
    cancelPoll()
    cancelTick()
    cancelActivity?.()
  }
}
