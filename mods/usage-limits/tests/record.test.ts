// [PL_LIM_P3] [SP_LIM_05_01] [SP_LIM_05_04] TurnEnd: which turns leave a record of the mod, what a cut does to the one
// that stands; the end of a record by the host's own continuation; extra usage and a turn the person interrupted.

import { expect, test } from 'claude-code/testing'
import { agentClear, agentStop, hostContinued, type Process, reminder, turnEnd, turnStarted } from '../hooks/record'
import { delivery, withoutDelivered } from '../hooks/stages'
import { parseState, stateText } from '../hooks/state'
import { RESUME_HEAD } from '../hooks/texts'
import type { StopRecord } from '../hooks/types'
import { five, HOUR, MIN, Session, T0, week } from './fixtures'

const headless: Process = { interactive: false, host: 'h:1', autoContinue: true }
const terminal: Process = { ...headless, interactive: true }
const RESET = T0 + HOUR
const ASKED = { done: null, left: 'tests', next: 'run them', agents: [] }

/** A session whose agent got STOP in the turn that runs. */
const asked = (): Session => {
  const s = new Session().measure(T0, five(97, RESET))
  expect(s.tell(T0)).toEqual(['STOP five'])
  return s
}
const end = (s: Session, reason: string, now = T0 + MIN, process = headless, startedAt = T0, before = s.limits): StopRecord | null => {
  s.state = turnEnd(s.state, { reason, limits: s.limits, before, startedAt, process, now }).state
  return s.state.record
}

test('TurnEnd: a request left without an answer gives `silent`, after a reload too; an answer or an interrupted turn gives none', () => {
  expect(end(asked(), 'answer')).toMatchObject({ by: 'mod', why: 'silent', cut: false, resetsAt: RESET, remindOnly: false, host: 'h:1' })
  const reloaded = asked()
  reloaded.state = parseState(stateText(reloaded.state))!.state
  expect(end(reloaded, 'answer')?.why).toBe('silent')
  const cleared = asked()
  cleared.state = agentClear(cleared.state)
  expect(end(cleared, 'answer')).toBeNull()
  expect(end(asked(), 'aborted')).toBeNull()
})

test('TurnEnd: the person wrote mid-turn (no more signals) — the request still wants its answer', () => {
  const s = asked()
  s.state = { ...s.state, request: { ...s.state.request!, quiet: true } }
  expect(end(s, 'answer')?.why).toBe('silent')
})

test('TurnEnd: the window reset between STOP and the end with no result between — `silent` with the past reset, the request goes', () => {
  const s = asked().measure(RESET + MIN, five(1, RESET + 5 * HOUR))
  expect(end(s, 'answer', RESET + MIN)).toMatchObject({ why: 'silent', resetsAt: RESET, remindOnly: false })
  expect(s.state.request).toBeNull()
})

test('TurnEnd: the weekly window came to `stop` after STOP for the 5-hour one — one record, with the weekly reset', () => {
  const s = asked().measure(T0 + MIN, five(97, RESET), week(99, T0 + 60 * HOUR))
  expect(end(s, 'answer')).toMatchObject({ seq: 1, why: 'silent', resetsAt: T0 + 60 * HOUR, remindOnly: true })
})

test('TurnEnd: a cut in a non-interactive process is the mod’s to continue; in the terminal the agent’s record only reminds', () => {
  const cut = new Session().measure(T0, five(100, RESET))
  const unknown = new Session().measure(T0, five(100, RESET))
  expect(end(unknown, 'error', T0 + MIN, { ...headless, interactive: null })?.remindOnly).toBe(true)
  expect(end(cut, 'error')).toMatchObject({ by: 'mod', why: 'cut', cut: true, resetsAt: RESET, remindOnly: false })
  const soft = asked()
  soft.state = agentStop(soft.state, ASKED, terminal, T0).state
  soft.measure(T0 + MIN, five(100, RESET))
  expect(end(soft, 'answer', T0 + MIN, terminal)).toMatchObject({ by: 'agent', cut: false, remindOnly: false })
  const own = asked()
  own.state = agentStop(own.state, ASKED, terminal, T0).state
  own.measure(T0 + MIN, five(100, RESET))
  expect(end(own, 'error', T0 + MIN, terminal)).toMatchObject({ seq: 1, by: 'agent', left: 'tests', cut: true, remindOnly: true })
})

test('TurnEnd: a record whose reset has passed, cut in the next window, takes that window’s reset', () => {
  const s = asked()
  s.state = agentStop(s.state, ASKED, headless, T0).state
  end(s, 'answer')
  const later = RESET + 4 * HOUR
  s.measure(later, five(100, RESET + 5 * HOUR))
  expect(end(s, 'error', later)).toMatchObject({ seq: 1, by: 'agent', cut: true, resetsAt: RESET + 5 * HOUR, remindOnly: false })
})

test('Extra usage: turns go on at 100 % — one STOP and at most one `silent` record in the window', () => {
  const s = new Session()
  const told: string[] = []
  for (let i = 0; i < 4; i++) {
    const at = T0 + i * 5 * MIN
    s.state = withoutDelivered(s.state) // the person's prompt
    s.measure(at, five(100, RESET))
    told.push(...s.tell(at))
    end(s, 'answer', at)
    if (i === 1) s.state = agentClear(s.state)
  }
  expect([told, s.state.record, s.state.lastSeq]).toEqual([['STOP five'], null, 1])
})

test('The host went on by itself after the reset: the mod’s record goes, the agent’s stays', () => {
  const cut = new Session().measure(T0, five(100, RESET))
  end(cut, 'error', T0, terminal)
  expect(hostContinued(cut.state, RESET - MIN).record).not.toBeNull()
  expect(hostContinued(cut.state, RESET + MIN).record).toBeNull()
  const own = asked()
  own.state = agentStop(own.state, ASKED, terminal, T0).state
  own.measure(T0 + MIN, five(100, RESET))
  end(own, 'error', T0 + MIN, terminal)
  expect(hostContinued(own.state, RESET + MIN).record?.by).toBe('agent')
})

test('REMIND: only after the reset, or with none named; three times; a cut under the record starts the count anew', () => {
  const s = asked()
  s.state = agentStop(s.state, ASKED, headless, T0).state
  expect(reminder(s.state, RESET - MIN)).toBeNull()
  expect(reminder({ ...s.state, record: { ...s.state.record!, resetsAt: null } }, T0)?.text.includes('has reset since')).toBe(false)
  const later = RESET + MIN
  s.measure(later)
  for (let i = 0; i < 3; i++) {
    const r = reminder(s.state, later)!
    expect(r.text).toContain(', which has reset since.')
    s.state = r.mark(s.state)
  }
  expect(reminder(s.state, later)).toBeNull()
  s.measure(later, five(100, RESET + 5 * HOUR))
  expect(end(s, 'error', later, { ...headless, host: 'h:2' })).toMatchObject({ seq: 1, reminded: 0, host: 'h:2', cut: true })
})

test('RESUME that starts a turn takes off its own record and the CLEAR still owed; a later record stays', () => {
  const s = asked()
  s.state = agentStop(s.state, ASKED, headless, T0).state
  s.close().measure(RESET + MIN)
  const turn = { text: RESUME_HEAD, person: false }
  expect(turnStarted(s.state, { ...turn, sent: 7 }).state.record).not.toBeNull()
  const { state } = turnStarted(s.state, { ...turn, sent: 1 })
  expect([state.record, delivery(state, s.limits, RESET + MIN)]).toEqual([null, null])
})

test('TurnEnd: a cut whose window reset while the turn ended is a cut, though the host names it no more; a later error is none', () => {
  const cut = new Session().measure(T0, five(100, RESET))
  const before = cut.limits
  cut.measure(RESET + MIN, five(1, RESET + 5 * HOUR))
  expect(end(cut, 'error', RESET + MIN, headless, T0, before)).toMatchObject({ why: 'cut', resetsAt: RESET, remindOnly: false })
  const stale = new Session().measure(T0, five(100, RESET)) // no answer since: the last measurement stands
  expect(end(stale, 'error', RESET + 5 * HOUR, headless, RESET + 4 * HOUR)).toBeNull()
})
