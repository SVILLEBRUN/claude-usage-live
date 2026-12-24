import { assert, mockHost, mountWorker, test } from 'orca/testing'
import { startUsageBar } from './usage-bar'
import { NOW, SIGNED_OUT, WITH_CREDITS } from './fixtures'

type Read = () => Promise<unknown>
const MIN = 60_000
async function start(read: Read, storage: Record<string, any> = {}) {
  const clock = { now: NOW, timers: [] as { ms: number; run: () => void }[] }
  const host = mockHost({ storage, results: { 'notifications.show': { delivered: true } } })
  let reads = 0
  const worker = await mountWorker(
    {
      default: (orca: any) =>
        startUsageBar(orca, {
          read: () => (reads++, read()),
          now: () => clock.now,
          later: (run, ms) => {
            const timer = { ms, run }
            clock.timers.push(timer)
            return () => void (clock.timers = clock.timers.filter((other) => other !== timer))
          }
        })
    } as any,
    { host }
  )
  const settle = () => new Promise((done) => setTimeout(done, 20))
  await settle()
  return {
    clock, host, worker, settle,
    reads: () => reads,
    last: (id: string) => host.callsOf('statusBar.update').map((c: any) => c.params ?? c).filter((p: any) => p.id === id).at(-1),
    titles: () => host.callsOf('notifications.show').map((c: any) => (c.params ?? c).title),
    async elapse(ms: number) {
      clock.now += ms
      const due = clock.timers.filter((timer) => timer.ms <= ms)
      clock.timers = clock.timers.filter((timer) => timer.ms > ms)
      for (const timer of due) timer.run()
      await settle()
    }
  }
}
const status = (state: 'working' | 'done') => ({ workspaceId: null, paneKey: 'p1', state, receivedAt: NOW })

test('affiche les trois indicateurs et alerte au démarrage', async () => {
  const bar = await start(async () => WITH_CREDITS)
  assert.match(bar.last('five-hour').text, /12 %/)
  assert.equal(bar.last('weekly').tone, 'warning')
  assert.match(bar.last('credits').text, /8,38 € \/ 30,00 €/)
  assert.deepEqual(bar.titles(), ['Claude : 80 % de ta limite hebdomadaire'])
  assert.deepEqual(bar.worker.refusals, [])
})

test('relit Claude toutes les 15 min, pas plus, pour ne pas épuiser le quota partagé avec Orca', async () => {
  const bar = await start(async () => WITH_CREDITS)
  await bar.elapse(14 * MIN)
  assert.equal(bar.reads(), 1)
  await bar.elapse(15 * MIN)
  await bar.elapse(15 * MIN)
  assert.equal(bar.reads(), 3)
})

test('ne répète pas une alerte déjà envoyée avant un redémarrage', async () => {
  const first = await start(async () => WITH_CREDITS)
  assert.equal(first.titles().length, 1)
  const second = await start(async () => WITH_CREDITS, first.host.data().storage as any)
  assert.deepEqual(second.titles(), [])
})

test('relit dès qu’un agent change d’état, au plus une fois toutes les 5 min', async () => {
  const bar = await start(async () => WITH_CREDITS)
  await bar.elapse(6 * MIN)
  await bar.worker.emit('agent.status.changed', status('done'))
  await bar.settle()
  assert.equal(bar.reads(), 2)
  await bar.worker.emit('agent.status.changed', status('working'))
  await bar.worker.emit('agent.status.changed', status('done'))
  await bar.settle()
  assert.equal(bar.reads(), 2)
  await bar.elapse(5 * MIN)
  assert.equal(bar.reads(), 3)
})

test('relit tout de suite au clic', async () => {
  const bar = await start(async () => WITH_CREDITS)
  await bar.worker.command('refresh')
  assert.equal(bar.reads(), 2)
})

test('garde la dernière lecture en cas d’échec, la signale, et espace les essais', async () => {
  let fail = false
  const bar = await start(async () => {
    if (fail) throw new Error('hors ligne')
    return WITH_CREDITS
  })
  fail = true
  await bar.elapse(15 * MIN)
  assert.equal(bar.reads(), 2)
  assert.match(bar.last('five-hour').text, /12 %/)
  for (const [index, minutes] of [5, 15, 30, 60, 60].entries()) {
    await bar.elapse(minutes * MIN - 1)
    assert.equal(bar.reads(), index + 2)
    await bar.elapse(minutes * MIN)
    assert.equal(bar.reads(), index + 3)
  }
  assert.equal(bar.last('five-hour').icon, 'warning')
  assert.ok(bar.worker.logs.some((line) => line.includes('hors ligne')))
})

test('n’accélère pas les essais avec l’activité des agents après un échec, mais relit au clic', async () => {
  let fail = true
  const bar = await start(async () => {
    if (fail) throw new Error('trop de lectures')
    return WITH_CREDITS
  })
  bar.clock.now += 10 * MIN
  await bar.worker.emit('agent.status.changed', status('done'))
  await bar.settle()
  assert.equal(bar.reads(), 1)
  fail = false
  await bar.worker.command('refresh')
  assert.equal(bar.reads(), 2)
  bar.clock.now += 6 * MIN
  await bar.worker.emit('agent.status.changed', status('done'))
  await bar.settle()
  assert.equal(bar.reads(), 3)
})

test('fait avancer le temps restant même quand Claude ne répond pas', async () => {
  let hang = false
  const bar = await start(() => (hang ? new Promise(() => {}) : Promise.resolve(WITH_CREDITS)))
  assert.match(bar.last('five-hour').text, /1 h 21/)
  hang = true
  await bar.elapse(60_000)
  await bar.elapse(60_000)
  assert.match(bar.last('five-hour').text, /1 h 19/)
})

test('ne laisse aucun minuteur après la désactivation', async () => {
  let stop: (() => void) | undefined
  const timers = new Set<unknown>()
  await mountWorker({
    default: (orca: any) => {
      stop = startUsageBar(orca, {
        read: async () => WITH_CREDITS,
        now: () => NOW,
        later: (run) => (timers.add(run), () => void timers.delete(run))
      })
    }
  } as any)
  await new Promise((done) => setTimeout(done, 20))
  assert.ok(timers.size > 0)
  stop?.()
  assert.equal(timers.size, 0)
})

test('dit que Claude n’est pas connecté, puis affiche les limites après connexion', async () => {
  let answer: unknown = SIGNED_OUT
  const bar = await start(async () => answer)
  assert.equal(bar.last('five-hour').text, 'Claude : non connecté')
  answer = WITH_CREDITS
  await bar.elapse(5 * MIN)
  assert.match(bar.last('five-hour').text, /12 %/)
})

test('ne parle pas de connexion quand la réponse est seulement illisible', async () => {
  const bar = await start(async () => ({ rate_limits: {} }))
  assert.equal(bar.last('five-hour').text, 'Claude : usage indisponible')
})
