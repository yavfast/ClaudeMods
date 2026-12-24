// [PL_SESS_P24] [SP_SESS_02_35] The plan's limits: the host's list parsed, the moment of the measurement by the host's
// events, the views at a moment in both languages, the pairs of the header, and the one timer of an idle page.

import { expect, test } from 'claude-code/testing'
import { alternative } from '../hooks/draw/alt'
import { THEME } from '../hooks/draw/theme'
import type { TreeNode } from '../hooks/notation/validate'
import { LIMIT_CLOCK_MS, LIMIT_STALE_MS } from '../hooks/session/constants'
import { renderSection, type SessionDraw } from '../hooks/session/expand'
import { LABELS } from '../hooks/session/labels'
import { checkLayout } from '../hooks/session/layout'
import { afterList, afterRequest, armLimits, atLoad, limitsDue, limitViews, parseLimits, type LimitsMemory } from '../hooks/session/limits'
import { emptyState, type PlanLimits } from '../hooks/session/types'
import { sessionDraw } from '../hooks/session/viewdata'

const HOUR = 3_600_000
const DAY = 24 * HOUR
/** Local time, as the page shows it: the test holds in any time zone. */
const NOW = new Date(2026, 11, 24, 15, 0).getTime()
const RESET = new Date(2026, 11, 24, 17, 30).getTime()
const WEEK = new Date(2026, 11, 28, 9, 0).getTime()
const time = (at: number): string => `${String(new Date(at).getHours()).padStart(2, '0')}:${String(new Date(at).getMinutes()).padStart(2, '0')}`
const iso = (at: number): string => new Date(at).toISOString()

const limits = (five: number, seven: number, at = NOW): PlanLimits => ({
  windows: [{ kind: 'five_hour', percent: five, resetsAt: RESET }, { kind: 'seven_day', percent: seven, resetsAt: WEEK }], at,
})

test('the host\'s list: two known kinds in the page\'s order, the last record of a kind, anything malformed left out [SP_SESS_02_35]', () => {
  expect(parseLimits([
    { kind: 'seven_day', percentUsed: 30, resetsAt: 'x' }, { kind: 'spend_limit', percentUsed: 5 }, { kind: 'five_hour', percentUsed: 10 }, null, 7,
    { kind: 'five_hour', percentUsed: 40.5, resetsAt: iso(RESET) },
  ])).toEqual([{ kind: 'five_hour', percent: 40.5, resetsAt: RESET }, { kind: 'seven_day', percent: 30, resetsAt: null }])
  expect(parseLimits(['40', Number.NaN, -1].map(percentUsed => ({ kind: 'five_hour', percentUsed })))).toEqual([])
  expect([parseLimits(undefined), parseLimits([])]).toEqual([[], []])
})

test('the moment of the measurement: any request renews it, a list of the host keeps it, an empty list ends it [SP_SESS_02_35]', () => {
  const list = [{ kind: 'five_hour', percentUsed: 41, resetsAt: iso(RESET) }]
  const first = afterList(null, list, 100)
  expect(first).toEqual({ windows: [{ kind: 'five_hour', percent: 41, resetsAt: RESET }], at: 100 })
  expect([afterRequest(first, 300)?.at, afterRequest(null, 300)]).toEqual([300, null])
  // A window that reset leaves the host's list with no answer (limit-probe reset1): the other one is no fresher for it.
  const week = [{ kind: 'seven_day', percentUsed: 30, resetsAt: iso(WEEK) }]
  expect(afterList(first, week, 400)).toEqual({ windows: [{ kind: 'seven_day', percent: 30, resetsAt: WEEK }], at: 100 })
  expect(afterList(first, [], 500)).toBe(null)
  // The module's load: the main agent's last request on disk dates the numbers; an event that came first wins; no list, no limits.
  expect([atLoad(null, list, 50, 600)?.at, atLoad(null, list, null, 600)?.at, atLoad(null, [], 50, 600)]).toEqual([50, 600, null])
  expect(atLoad(first, [], 50, 600)).toBe(first)
})

test('the views of the windows at a moment, in both languages [SP_SESS_02_35]', () => {
  const uk = (l: PlanLimits, now = NOW) => limitViews(l, now, LABELS.uk, time)
  const en = (l: PlanLimits, now = NOW) => limitViews(l, now, LABELS.en, time).map(w => `${w.label}: ${w.text}`)
  expect(uk(limits(40, 92.7))).toEqual([
    { kind: 'five_hour', label: '5 год', percent: 40, until: '17:30', text: '40 % · до 17:30', reset: false, tone: 'normal', at: NOW, stale: false },
    { kind: 'seven_day', label: 'тиждень', percent: 92, until: '28.12', text: '92 % · до 28.12', reset: false, tone: 'warn', at: NOW, stale: false },
  ])
  expect(en(limits(99.6, 100))).toEqual(['5 h: 99 % · until 17:30', 'week: 100 % · until Dec 28'])
  expect(uk(limits(89.9, 90)).map(w => w.tone)).toEqual(['normal', 'warn'])
  // The window reset with no answer since: the old percent is gone, in the data of a layout too.
  expect(uk(limits(95, 30), RESET)[0]).toMatchObject({ percent: null, until: null, text: 'вікно скинулося', reset: true, tone: 'normal', stale: false })
  expect(en(limits(95, 30, RESET - 60_000), RESET)).toEqual(['5 h: window reset', 'week: 30 % · until Dec 28'])
  // An old measurement: its time once, in the last pair that holds a percent; past a day — its date.
  expect(uk(limits(40, 30, NOW - LIMIT_STALE_MS)).map(w => [w.text, w.stale])).toEqual([['40 % · до 17:30', true], ['30 % · до 28.12 · станом на 14:45', true]])
  expect(en(limits(40, 30, NOW - LIMIT_STALE_MS + 1))).toEqual(['5 h: 40 % · until 17:30', 'week: 30 % · until Dec 28'])
  expect(en(limits(40, 30, NOW - 2 * DAY))[1]).toBe('week: 30 % · until Dec 28 · as of Dec 22')
  expect(en({ windows: [{ kind: 'five_hour', percent: 40, resetsAt: NOW + HOUR }, { kind: 'seven_day', percent: 30, resetsAt: NOW - 1 }], at: NOW - HOUR }))
    .toEqual(['5 h: 40 % · until 16:00 · as of 14:00', 'week: window reset'])
  expect(uk({ windows: [{ kind: 'five_hour', percent: 40, resetsAt: null }], at: NOW }).map(w => [w.until, w.text])).toEqual([[null, '40 %']])
  // A day ahead exactly: the clock time, as the timer of that moment draws it.
  expect([0, 1].map(ms => uk({ windows: [{ kind: 'seven_day', percent: 1, resetsAt: NOW + DAY + ms }], at: NOW })[0]!.until)).toEqual(['15:00', '25.12'])
  expect(limitViews(null, NOW, LABELS.uk, time)).toEqual([])
})

test('the header: a pair per window after the context, a warning by its tone, the same pairs in the text alternative; none in presentation, with no data or with no cost row [SP_SESS_01_14]', () => {
  const layout = (source: string): TreeNode => checkLayout(`root = Page([x])\nx = Section("x", body)\nbody = ${source}`).sections[0]!.tree!.args.body as TreeNode
  const state = emptyState()
  state.measure.context = { tokens: 314_000, window: 1_000_000, at: 1 }
  const view = (l: PlanLimits | null, mode: 'working' | 'presentation' = 'working'): SessionDraw => sessionDraw(state, null, mode, 'uk', NOW, THEME, null, l)
  const svg = (v: SessionDraw, source = 'TaskHeader()', width = 1200): string => {
    const drawn = renderSection('x', layout(source), v, width)
    if (drawn.kind !== 'svg') throw new Error(drawn.error)
    return drawn.svg
  }
  const texts = (s: string): string[] => [...s.matchAll(/<text[^>]*>([^<]*)</g)].map(m => m[1]!)
  const drawn = svg(view(limits(40, 92)))
  const pairs = texts(drawn)
  const from = pairs.indexOf('контекст')
  expect(pairs.slice(from, from + 7)).toEqual(['контекст', '314 тис. · 31 %', '5 год', '40 % · до 17:30', 'тиждень', '92 % · до 28.12', 'виклики'])
  const fill = (text: string): string | undefined => new RegExp(`<text[^>]* fill="([^"]+)"[^>]*>${text}`).exec(drawn)?.[1]
  expect([fill('92 %') === THEME.tones.warn, fill('40 %') === THEME.tones.warn]).toEqual([true, false])
  for (const none of [svg(view(null)), svg(view(limits(40, 92)), 'TaskHeader(true, false)'), svg(view(limits(40, 92), 'presentation'))]) {
    expect(texts(none).some(t => t === '5 год' || t === 'тиждень')).toBe(false)
  }
  // A narrow drawing: the pairs go to the next lines whole.
  const narrow = svg(view(limits(40, 92)), 'TaskHeader()', 300)
  expect(texts(narrow)).toContain('92 % · до 28.12')
  // A layout of the project takes the same text by a path.
  expect(texts(svg(view(limits(40, 92)), 'Table(["w", "used"], _template($/limits, r))\nr = [$label, $text]')).filter(t => t.includes('%'))).toEqual(['40 % · до 17:30', '92 % · до 28.12'])
  expect(alternative(layout('TaskHeader()'), view(limits(40, 92)))).toContain('5 год 40 % · до 17:30')
})

test('the idle timer: one in force by its moment, an earlier moment and a lost timer set a new one, a replaced one does nothing, a day at most, a refusal leaves none [SP_SESS_02_35]', () => {
  let now = NOW
  const timers: { ms: number; fire: () => void }[] = []
  const debug: string[] = []
  let refuse = false
  const io = {
    after: (ms: number, fire: () => void): void => {
      if (refuse) throw new Error('no timer')
      timers.push({ ms, fire })
    },
    host: { now: () => now, debug: (line: string) => debug.push(line) },
  } as unknown as Parameters<typeof armLimits>[0]
  let due = 0
  const mem: LimitsMemory = { limits: null, limitsDueAt: null, markDue: () => void due++ }
  armLimits(io, mem)
  expect([timers.length, limitsDue(null, now)]).toEqual([0, null])
  mem.limits = limits(40, 30)
  armLimits(io, mem)
  expect(timers.map(t => t.ms)).toEqual([LIMIT_STALE_MS])
  // A later answer moves the moment away: the timer in force stays, fires early and sets the next one.
  now += 300_000
  mem.limits = limits(41, 30, now)
  armLimits(io, mem)
  expect(timers.length).toBe(1)
  now = NOW + LIMIT_STALE_MS
  timers[0]!.fire()
  expect([due, timers.length, mem.limitsDueAt]).toEqual([1, 2, NOW + 300_000 + LIMIT_STALE_MS])
  // A window that resets sooner: a new timer; the replaced one does nothing.
  mem.limits = { windows: [{ kind: 'five_hour', percent: 41, resetsAt: now + 60_000 }], at: now }
  armLimits(io, mem)
  expect(timers[2]!.ms).toBe(60_000)
  timers[1]!.fire()
  expect([due, timers.length]).toEqual([1, 3])
  // Overdue: the timer was lost, the next data set one again.
  now += 120_000
  armLimits(io, mem)
  expect([timers.length, timers[3]!.ms]).toEqual([4, LIMIT_STALE_MS - 120_000])
  // Only a far reset ahead: a day at most; every moment past: none.
  mem.limits = { windows: [{ kind: 'seven_day', percent: 1, resetsAt: now + 30 * DAY }], at: now - 2 * DAY }
  mem.limitsDueAt = null
  armLimits(io, mem)
  expect(timers[4]!.ms).toBe(LIMIT_CLOCK_MS)
  expect(limitsDue({ windows: [{ kind: 'five_hour', percent: 1, resetsAt: now - 1 }], at: now - 2 * DAY }, now)).toBe(null)
  refuse = true
  mem.limitsDueAt = null
  armLimits(io, mem)
  expect([mem.limitsDueAt, debug.length]).toEqual([null, 1])
})
