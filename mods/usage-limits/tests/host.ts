// A fake host for the tests of the events: one session, files in memory, a clock and timers the test moves.

import type { HostPort } from '../hooks/events'
import type { StateIO } from '../hooks/state'
import { T0 } from './fixtures'

export class FakeHost implements HostPort {
  t = T0
  id = 's'
  windows: unknown = []
  list: { id: string; name: string | null; description: string; working: boolean }[] | null = []
  isIdle = true
  sent: string[] = []
  lines: string[] = []
  debugs: string[] = []
  disk = new Map<string, string>()
  timers = new Set<{ at: number; run: () => void }>()
  onPause: () => void = () => undefined

  now = (): number => this.t
  session = async (): Promise<string> => this.id
  root = async (): Promise<string | null> => '/r'
  usage = async (): Promise<unknown> => this.windows
  agents = async () => this.list
  idle = async (): Promise<boolean> => this.isIdle
  submit = async (text: string): Promise<string | null> => {
    this.sent.push(text)
    return null
  }
  after = (ms: number, run: () => void): (() => void) => {
    const timer = { at: this.t + ms, run }
    this.timers.add(timer)
    return () => void this.timers.delete(timer)
  }
  pause = async (): Promise<void> => {
    this.t += 3000
    this.onPause()
  }
  identity = async (): Promise<string | null> => 'h:1'
  log = (line: string): void => void this.lines.push(line)
  debug = (line: string): void => void this.debugs.push(line)
  files: StateIO = {
    read: async p => this.disk.get(p) ?? null, write: async (p, text) => void this.disk.set(p, text), list: async () => [],
    remove: async p => void this.disk.delete(p), now: () => this.t, debug: line => void this.debugs.push(line),
  }

  /** Moves the clock to `t`, running each timer at its moment. */
  async until(t: number): Promise<void> {
    for (;;) {
      const next = [...this.timers].sort((a, b) => a.at - b.at)[0]
      if (next === undefined || next.at > t) break
      this.t = Math.max(this.t, next.at)
      this.timers.delete(next)
      next.run()
      for (let i = 0; i < 80; i++) await Promise.resolve()
    }
    this.t = t
  }
}
