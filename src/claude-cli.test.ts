import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { assert, test } from 'orca/testing'
import { readClaudeUsage } from './claude-cli'

/** Un vrai processus qui répond comme le CLI Claude. */
function fakeClaude(body: string): string {
  const file = join(mkdtempSync(join(tmpdir(), 'fake-claude-')), 'claude')
  writeFileSync(file, `#!${process.execPath}\n${body}`)
  chmodSync(file, 0o755)
  return file
}
const ANSWERING = `
const lines = require('node:readline').createInterface({ input: process.stdin })
lines.on('line', (line) => {
  const { request_id, request } = JSON.parse(line)
  console.log('pas du JSON')
  const response = request.subtype === 'get_usage'
    ? { rate_limits: { five_hour: { utilization: 42 } }, args: process.argv.slice(2) } : {}
  console.log(JSON.stringify({ type: 'control_response', response: { subtype: 'success', request_id, response } }))
})
setInterval(() => {}, 1000)`

test('renvoie la réponse get_usage sans attendre la fin du processus', async () => {
  const response = (await readClaudeUsage([fakeClaude(ANSWERING)], 5_000)) as any
  assert.equal(response.rate_limits.five_hour.utilization, 42)
  assert.ok(response.args.includes('--safe-mode'))
  assert.ok(response.args.includes('--no-session-persistence'))
})

test('passe au chemin suivant quand un CLI est introuvable', async () => {
  const response = (await readClaudeUsage(['/nulle/part/claude', fakeClaude(ANSWERING)], 5_000)) as any
  assert.equal(response.rate_limits.five_hour.utilization, 42)
})

test('échoue quand le CLI refuse, se ferme ou ne répond pas', async () => {
  const refusing = ANSWERING.replace("subtype: 'success', request_id, response", "subtype: 'error', request_id, error: 'non connecté'")
  await assert.rejects(readClaudeUsage([fakeClaude(refusing)], 5_000), /non connecté/)
  await assert.rejects(readClaudeUsage([fakeClaude('process.exit(3)')], 5_000), /code 3/)
  await assert.rejects(readClaudeUsage([fakeClaude('setInterval(() => {}, 1000)')], 300), /pas répondu/)
  await assert.rejects(readClaudeUsage(['/nulle/part/claude'], 5_000), /introuvable/)
})

test('rapporte le message d’erreur du CLI quand il se ferme', async () => {
  const outdated = `process.stderr.write("error: unknown option '--safe-mode'\\n", () => process.exit(1))`
  await assert.rejects(readClaudeUsage([fakeClaude(outdated)], 5_000), /code 1.*unknown option '--safe-mode'/)
})
