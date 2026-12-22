import type { OrcaWorkerApi } from 'orca/worker'
import { readClaudeUsage } from './claude-cli'
import { startUsageBar } from './usage-bar'

let stop: (() => void) | undefined

export default function activate(orca: OrcaWorkerApi): void {
  stop = startUsageBar(orca, {
    read: () => readClaudeUsage(),
    now: Date.now,
    later: (run, ms) => {
      const timer = setTimeout(run, ms)
      return () => clearTimeout(timer)
    }
  })
}

export function deactivate(): void {
  stop?.()
}
