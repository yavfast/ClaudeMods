// [PL_LIM_P2] [SP_LIM_05_01] Forecast: enough, runs out by the last stretch, a stretch too short, the start of the week.

import { expect, test } from 'claude-code/testing'
import { forecast, measure, NO_LIMITS } from '../hooks/windows'
import type { LimitWindow } from '../hooks/types'
import { five, HOUR, MIN, T0 } from './fixtures'

const window = (kind: LimitWindow['kind'], percent: number, left: number): LimitWindow => ({ kind, percent, resetsAt: T0 + left })

test('Forecast: 40 % in 3 h with 2 h to go lasts', () => {
  const f = forecast(window('five_hour', 40, 2 * HOUR), [], T0)
  expect([f.known, f.runsOut, Math.round(f.end)]).toEqual([true, false, 67])
})

test('Forecast: the last stretch, not the average, says it runs out; a stretch under PACE_MIN_MS gives the average', () => {
  const reset = T0 + 2 * HOUR
  const at = (first: number, percent: number) => measure(measure(NO_LIMITS, [five(percent, reset)], T0 - first), [five(60, reset)], T0)
  const long = at(20 * MIN, 50)
  const f = forecast(long.windows[0]!, long.samples, T0)
  expect([f.runsOut, Math.round(f.end), f.exhaustAt]).toEqual([true, 120, T0 + 80 * MIN])
  const short = at(5 * MIN, 50)
  expect(Math.round(forecast(short.windows[0]!, short.samples, T0).end)).toBe(100) // 60 % in 3 h → 20 %/h
})

test('Forecast: the week needs a day behind it, or half of it used', () => {
  const left = 168 * HOUR - 12 * HOUR
  expect(forecast(window('seven_day', 15, left), [], T0).known).toBe(false)
  expect(forecast(window('seven_day', 55, left), [], T0).known).toBe(true)
})
