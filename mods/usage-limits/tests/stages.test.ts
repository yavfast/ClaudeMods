// [PL_LIM_P2] [SP_LIM_05_01] [SP_LIM_05_02] StageMove and Delivery over sequences of measurements, and the invariant:
// CAREFUL and STOP at most once per window, CLEAR only after one of them.

import { expect, test } from 'claude-code/testing'
import { delivery, stageMove } from '../hooks/stages'
import { five, HOUR, MIN, Session, T0, week } from './fixtures'

/** Two measurements 20 min apart that end at `percent` at T0 with a pace of `perHour`. */
const paced = (percent: number, perHour: number, reset: number): Session =>
  new Session().measure(T0 - 20 * MIN, five(percent - perHour / 3, reset)).measure(T0, five(percent, reset))

test('StageMove: a reset before the exhaustion keeps `normal`; the reserve of the pace opens the request', () => {
  expect(new Session().measure(T0, five(97, T0 + 5 * MIN)).stage('five_hour')).toBe('normal') // 98.6 % at the reset
  const s = paced(95, 36, T0 + HOUR) // the reserve is 6 %
  expect([s.stage('five_hour'), s.opened, s.state.request?.resetsAt]).toEqual(['stop', 1, T0 + HOUR])
})

test('Delivery: STOP that came before CAREFUL was told takes its place', () => {
  const s = paced(95, 36, T0 + HOUR)
  expect(s.tell(T0)).toEqual(['STOP five'])
  expect(s.state.windows[0]).toMatchObject({ toldCareful: true, toldStop: true, owesClear: true })
  expect(s.state.request).toMatchObject({ delivered: true, closed: false })
  expect(s.tell(T0)).toEqual([])
})

test('Delivery: a new window after CAREFUL gives CLEAR, and again after its own STOP', () => {
  const first = T0 + 30 * MIN
  const s = paced(80, 60, first)
  expect(s.tell(T0)).toEqual(['CAREFUL five'])
  const second = first + 5 * HOUR
  s.measure(first + MIN, five(1, second))
  expect([s.stage('five_hour'), ...s.tell(first + MIN)]).toEqual(['normal', 'CLEAR five'])
  s.measure(first + HOUR, five(100, second))
  expect(s.tell(first + HOUR)).toEqual(['STOP five'])
  // the reset comes within the same turn: the request stays for that turn's end, CLEAR takes it off
  s.measure(second + MIN, five(1, second + 5 * HOUR))
  expect(s.state.request?.resetsAt).toBe(second)
  expect(s.tell(second + MIN)).toEqual(['CLEAR five'])
  expect(s.state.request).toBeNull()
})

test('Delivery: a window that reset in idle with no windows left — the request goes, CLEAR waits for the prompt', () => {
  const reset = T0 + HOUR
  const s = paced(95, 36, reset)
  s.tell(T0)
  s.close().measure(reset + MIN)
  expect([s.stage('five_hour'), s.state.request]).toEqual(['normal', null])
  expect(s.tell(reset + MIN)).toEqual(['CLEAR five'])
})

test('Delivery: both windows on `stop`, the 5-hour one resets mid-turn — no CLEAR, the one request stays', () => {
  const reset = T0 + HOUR
  const weekly = T0 + 60 * HOUR
  const s = new Session().measure(T0, five(100, reset), week(100, weekly))
  expect(s.tell(T0)).toEqual(['STOP week'])
  expect([s.opened, s.state.request?.kind]).toEqual([1, 'seven_day'])
  s.measure(reset + MIN, five(1, reset + 5 * HOUR), week(100, weekly))
  expect(s.tell(reset + MIN)).toEqual([])
  expect(s.state.request).toMatchObject({ kind: 'seven_day', delivered: true })
})

test('StageMove: a delivered request passes to the weekly window that comes to `stop` later; a closed one is replaced', () => {
  const reset = T0 + HOUR
  const weekly = T0 + 60 * HOUR
  const s = new Session().measure(T0, five(100, reset))
  s.tell(T0)
  s.measure(T0 + MIN, five(100, reset), week(100, weekly))
  expect([s.opened, s.state.request?.kind, s.state.request?.delivered]).toEqual([1, 'seven_day', true])
  const t = new Session().measure(T0, five(100, reset))
  t.tell(T0)
  t.close().measure(T0 + MIN, five(100, reset), week(100, weekly))
  expect([t.opened, t.state.request?.kind, t.state.request?.delivered]).toEqual([2, 'seven_day', false])
})

test('Invariant: thresholds crossed back and forth — CAREFUL and STOP once per window, CLEAR only after one of them', () => {
  const reset = T0 + 4 * HOUR
  const s = new Session()
  const told: string[] = []
  // the percent never falls within a window; a pause brings the pace, and with it the stage, down again
  const steps: [at: number, percent: number][] = [
    [0, 20], [20, 40], [50, 40], [80, 40], [90, 55], [100, 90], [130, 90], [145, 95], [150, 98],
  ]
  for (const [at, percent] of steps) told.push(...s.measure(T0 + at * MIN, five(percent, reset)).tell(T0 + at * MIN))
  told.push(...s.measure(reset + MIN, five(0, reset + 5 * HOUR)).tell(reset + MIN))
  expect(s.moves.map(m => m.to)).toEqual(['careful', 'normal', 'careful', 'stop', 'normal', 'careful', 'stop', 'normal'])
  expect(told).toEqual(['CAREFUL five', 'CLEAR five', 'STOP five', 'CLEAR five'])
  expect(s.opened).toBe(1)
})

test('Delivery: a second STOP wants its own answer, and each STOP names a window not told of yet', () => {
  const s = new Session().measure(T0, five(100, T0 + 4 * HOUR))
  s.tell(T0)
  s.state = { ...s.state, request: { ...s.state.request!, answered: true, quiet: true } } // the agent: op "clear"
  s.measure(T0 + MIN, five(100, T0 + 4 * HOUR), week(99, T0 + 2 * HOUR))
  expect(s.tell(T0 + MIN)).toEqual(['STOP week'])
  expect(s.state.request).toMatchObject({ delivered: true, answered: false, quiet: false })
  expect(s.tell(T0 + MIN)).toEqual([])
})

test('Delivery: a mark that comes after the window moved on — the new window owes CLEAR, a new request stays', () => {
  const reset = T0 + HOUR
  const next = reset + 5 * HOUR
  const s = paced(95, 36, reset)
  const stop = delivery(s.state, s.limits, T0)!
  s.measure(reset + MIN, five(1, next))
  s.state = stop.mark(s.state)
  expect(s.state.windows[0]).toMatchObject({ resetsAt: next, toldStop: false, owesClear: true })
  const t = paced(80, 60, reset)
  t.tell(T0)
  t.measure(reset + MIN, five(1, next))
  const clear = delivery(t.state, t.limits, reset + MIN)!
  t.measure(reset + HOUR, five(100, next))
  t.state = clear.mark(t.state)
  expect(t.state.request).toMatchObject({ resetsAt: next, delivered: false })
})

test('CAREFUL waits while the forecast of the moment lasts to the reset; the stage goes back only at CLEAR_END', () => {
  const s = paced(80, 36, T0 + HOUR)
  s.measure(T0 + 25 * MIN, five(85, T0 + HOUR)) // 92 % at the reset
  expect([s.stage('five_hour'), s.tell(T0 + 25 * MIN)]).toEqual(['careful', []])
})

test('StageMove: a reset time that drifts within the window moves no stage', () => {
  const s = new Session().measure(T0, five(100, T0 + 10 * MIN))
  const moves = s.moves.length
  for (const m of [11, 12, 13]) s.measure(T0 + m * MIN, five(100, T0 + 15 * MIN))
  expect([s.moves.length - moves, s.opened]).toEqual([0, 1])
  expect(stageMove(s.state, s.limits, T0 + 13 * MIN).opened).toBe(false)
})
