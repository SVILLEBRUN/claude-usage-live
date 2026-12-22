import { assert, test } from 'orca/testing'
import { nextAlerts, type AlertMemory } from './alerts'
import type { Usage } from './usage'

const RESET = Date.parse('2026-12-22T23:00:00Z')
const at = (percent: number, resetsAt: number | null = RESET): Usage => ({
  fiveHour: { percent, resetsAt }, weekly: null, credits: null
})
function run(...readings: Usage[]): string[][] {
  let memory: AlertMemory = {}
  return readings.map((usage) => {
    const next = nextAlerts(usage, memory)
    memory = next.memory
    return next.alerts.map((alert) => alert.title)
  })
}

test('alerte une seule fois par seuil franchi', () => {
  assert.deepEqual(run(at(79), at(80), at(85), at(91), at(95), at(100), at(100)), [
    [], ['Claude : 80 % de ta limite 5 h'], [], ['Claude : 90 % de ta limite 5 h'], [],
    ['Claude : limite 5 h atteinte'], []
  ])
})

test('n’envoie que le seuil le plus haut quand plusieurs sont franchis d’un coup', () => {
  assert.deepEqual(run(at(95)), [['Claude : 90 % de ta limite 5 h']])
})

test('réarme les alertes à la fenêtre suivante, pas pour un petit décalage d’heure', () => {
  assert.deepEqual(run(at(85), at(85, RESET + 2_000), at(85, RESET + 5 * 3_600_000)), [
    ['Claude : 80 % de ta limite 5 h'], [], ['Claude : 80 % de ta limite 5 h']
  ])
})

test('alerte aussi pour la semaine et les crédits', () => {
  const usage: Usage = {
    fiveHour: null,
    weekly: { percent: 87, resetsAt: RESET },
    credits: { spent: 28, limit: 30, currency: 'EUR', percent: 93 }
  }
  assert.deepEqual(run(usage, usage), [
    ['Claude : 80 % de ta limite hebdomadaire', 'Claude : 90 % de tes crédits d’utilisation'], []
  ])
})

test('réarme les crédits quand leur usage redescend', () => {
  const credits = (percent: number): Usage => ({
    fiveHour: null, weekly: null, credits: { spent: 0, limit: 30, currency: 'EUR', percent }
  })
  assert.deepEqual(run(credits(85), credits(2), credits(85)).map((titles) => titles.length), [1, 0, 1])
})
