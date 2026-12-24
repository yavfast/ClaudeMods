// The host's list and the steps the tests share: a session that measures and is told at safe moments.

import { delivery, stageMove, type Move } from '../hooks/stages'
import { EMPTY_STATE, type Limits, type SessionState, type Time } from '../hooks/types'
import { measure, NO_LIMITS } from '../hooks/windows'

export const MIN = 60_000
export const HOUR = 60 * MIN
export const T0: Time = Date.UTC(2026, 11, 24, 12, 0)

export const five = (percentUsed: number, resetsAt: Time): unknown => ({ kind: 'five_hour', percentUsed, resetsAt: new Date(resetsAt).toISOString() })
export const week = (percentUsed: number, resetsAt: Time): unknown => ({ kind: 'seven_day', percentUsed, resetsAt: new Date(resetsAt).toISOString() })

export class Session {
  state: SessionState = EMPTY_STATE
  limits: Limits = NO_LIMITS
  moves: Move[] = []
  opened = 0

  measure(now: Time, ...list: unknown[]): this {
    this.limits = measure(this.limits, list, now)
    const step = stageMove(this.state, this.limits, now)
    this.state = step.state
    this.moves.push(...step.moves)
    if (step.opened) this.opened++
    return this
  }

  /** A safe moment: what the agent is told, by the texts' own openings. */
  tell(now: Time): string[] {
    const d = delivery(this.state, this.limits, now)
    if (d === null) return []
    this.state = d.mark(this.state)
    return d.text.split('\n').map(named)
  }

  stage(kind: string): string | undefined {
    return this.state.windows.find(w => w.kind === kind)?.stage
  }

  /** The turn that got the request ends (TurnEnd marks it closed). */
  close(): this {
    if (this.state.request) this.state = { ...this.state, request: { ...this.state.request, closed: true } }
    return this
  }
}

function named(text: string): string {
  const window = text.includes("plan's weekly window") ? 'week' : 'five'
  if (text.includes('Stop softly now')) return `STOP ${window}`
  if (text.includes('at this pace')) return `CAREFUL ${window}`
  if (text.includes('no longer runs out')) return `CLEAR ${window}`
  return text
}
