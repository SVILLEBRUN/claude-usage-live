// Demande l'usage en direct au CLI Claude (`get_usage`), avec la connexion qu'il gère lui-même.
// Aucun prompt n'est envoyé, donc aucun token n'est consommé.
import { spawn } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'

const ARGS = [
  '-p',
  '--safe-mode', // ni hooks, ni plugins, ni serveurs MCP
  '--no-session-persistence',
  '--verbose',
  '--input-format',
  'stream-json',
  '--output-format',
  'stream-json'
]
const USAGE_ID = 'usage'

export const CLAUDE_COMMANDS = [
  join(homedir(), '.local/bin/claude'),
  '/opt/homebrew/bin/claude',
  '/usr/local/bin/claude',
  'claude'
]

/**
 * Dossier de configuration du compte Claude sélectionné dans Orca. Orca ne le transmet pas aux plugins,
 * mais le tient à jour dans ce fichier interne : absent sans compte géré, vide pour le compte par défaut.
 */
async function selectedConfigDir(orcaData: string | undefined): Promise<string | null> {
  if (!orcaData) return null
  try {
    return (await readFile(join(orcaData, 'claude-profiles/selected-host'), 'utf8')).trim() || null
  } catch {
    return null
  }
}

function readFrom(command: string, timeoutMs: number, configDir: string | null): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, ARGS, {
      cwd: tmpdir(),
      env: configDir ? { ...process.env, CLAUDE_CONFIG_DIR: configDir } : process.env,
      stdio: ['pipe', 'pipe', 'pipe']
    })
    let stderr = ''
    child.stderr.on('data', (chunk) => {
      stderr = `${stderr}${chunk}`.slice(-300)
    })
    const finish = (settle: () => void): void => {
      clearTimeout(timer)
      child.kill()
      settle()
    }
    const timer = setTimeout(
      () => finish(() => reject(new Error('Claude n’a pas répondu à temps'))),
      timeoutMs
    )
    child.on('error', (error) => finish(() => reject(error)))
    child.on('close', (code) =>
      finish(() => {
        const detail = stderr.trim()
        reject(
          new Error(`Claude s’est fermé sans répondre (code ${code})${detail ? ` : ${detail}` : ''}`)
        )
      })
    )
    child.stdin.on('error', () => {}) // le processus peut se fermer avant d'avoir tout lu
    createInterface({ input: child.stdout }).on('line', (line) => {
      let message: any
      try {
        message = JSON.parse(line)
      } catch {
        return
      }
      const answer = message?.type === 'control_response' ? message.response : null
      if (answer?.request_id !== USAGE_ID) return
      finish(() =>
        answer.subtype === 'success'
          ? resolve(answer.response)
          : reject(new Error(String(answer.error ?? 'Claude a refusé la demande')))
      )
    })
    for (const [request_id, subtype] of [['init', 'initialize'], [USAGE_ID, 'get_usage']]) {
      child.stdin.write(
        `${JSON.stringify({ type: 'control_request', request_id, request: { subtype } })}\n`
      )
    }
  })
}

export async function readClaudeUsage(
  commands: readonly string[] = CLAUDE_COMMANDS,
  timeoutMs = 20_000,
  orcaData = process.env.ORCA_USER_DATA_PATH
): Promise<unknown> {
  const configDir = await selectedConfigDir(orcaData)
  for (const command of commands) {
    try {
      return await readFrom(command, timeoutMs, configDir)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
  }
  throw new Error('CLI Claude introuvable')
}
