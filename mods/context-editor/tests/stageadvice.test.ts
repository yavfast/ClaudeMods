import type { SessionMessage } from 'claude-code'
import { expect, test } from 'claude-code/testing'
import { collectMedia, prepare, type QueuedEdit } from '../hooks/edits'
import { answerText, HINT_STEP, newHintMemo, SUGGESTION } from '../hooks/hints'
import type { QueuedDelivery } from '../hooks/deliveries'
import { EMPTY_QUEUE, personRefusal } from '../hooks/queue'
import { COLLAPSED_OPENER, totalChars } from '../hooks/rows'
import { PLAN_TOOL, planStageEnd, stageEndAdvice, stageSpan, type StageAdviceIO } from '../hooks/stageadvice'
import { markBefore, MESSAGES_ROW, type RowMark } from '../hooks/stages'
import { parseRegistry, type TagRegistry } from '../hooks/tags'
import { okRead, prompt, reg, reply, result, use } from './row-fixtures'

// ---- [SP_CTX_02_75] StageEndAdvice

const ok = (text: string, input: Record<string, unknown> = { op: 'stage' }, tool = PLAN_TOOL) => planStageEnd({ tool, input }, { result: text })

test('PlanStageEnd — кінець етапу: done, done with then, started and done, skipped, failed name the stage; any other answer or tool none', async () => {
  expect(ok('session_view: stage ok — design done; progress 20%\nplan: 1 design done')).toBe('design')
  expect(ok('session_view: stage ok — design done; spec running (attempt 1); progress 20%')).toBe('design')
  expect(ok('session_view: stage ok — a-1 started and done; progress 20%')).toBe('a-1')
  expect(ok('session_view: stage ok — a skipped; progress 20%')).toBe('a')
  expect(ok('session_view: stage ok — a failed; progress 20%')).toBe('a')
  for (const text of [
    'session_view: stage ok — a running (attempt 1); progress 40%',
    'session_view: stage ok — a planned (reset; attempts cleared); progress 0%',
    'session_view: stage unchanged — a is already done',
    'session_view: BAD_INPUT: a done',
    'note: session_view: stage ok — a done',
    '',
  ])
    expect(ok(text)).toBeUndefined()
  expect(ok('session_view: stage ok — a done', { op: 'plan' })).toBeUndefined()
  expect(ok('session_view: stage ok — a done', { op: 'stage' }, 'Bash')).toBeUndefined()
  const call = { tool: PLAN_TOOL, input: { op: 'stage' } }
  // the core's text, a hook's own answer in `result`, an error, no text
  expect(planStageEnd(call, { text: 'session_view: stage ok — a done' })).toBe('a')
  expect(planStageEnd(call, { text: 'session_view: stage ok — a done', isError: true })).toBeUndefined()
  expect(planStageEnd(call, { result: { a: 1 } })).toBeUndefined()
})

// A task, `n` finished calls of `size` chars, the answer text and the mark (its result not written yet).
function session(n: number, size = 8_000, before: SessionMessage[] = [prompt('start'), reply('ready')]): SessionMessage[] {
  const rows = [...before, prompt('do the task')]
  for (let i = 0; i < n; i++) rows.push(use(`a${i}`), result(`a${i}`, 'x'.repeat(size)))
  return [...rows, reply('the stage is done'), use('mark', PLAN_TOOL)]
}

test('StageSpan — діапазон: from after the last collapse record or closed block to the last finished call; the turn\'s request is kept', async () => {
  const rows = session(3)
  // 0 start, 1 ready, 2 the request, 3..8 the calls, 9 the text, 10 the mark
  expect(stageSpan(rows, {}, 10)).toEqual({ first: 1, last: 8, keep: 2 })
  // the mark's row not written yet
  expect(stageSpan(rows.slice(0, 9), {}, 9)).toEqual({ first: 1, last: 8, keep: 2 })
  const folded = session(3, 10, [prompt('start'), use('c', 'Read'), result('c', `${COLLAPSED_OPENER} 40 rows`)])
  expect(stageSpan(folded, {}, 10)).toEqual({ first: 3, last: 9, keep: 3 })
  // a close reported its own block; an end no longer there bounds nothing
  const closed = (end: RowMark | null) => ({ lastClosed: { after: null, end, turn: 1 } })
  expect(stageSpan(rows, closed(markBefore(rows, 7)), 10)).toEqual({ first: 7, last: 8 })
  expect(stageSpan(rows, closed({ anchor: 'gone', hint: 5 }), 10)).toEqual({ first: 1, last: 8, keep: 2 })
  // a parallel call without its result, and everything after it, stays out
  const parallel = [...session(2).slice(0, 7), use('p'), use('q'), result('q', 'ok'), use('mark', PLAN_TOOL)]
  expect(stageSpan(parallel, {}, 10)).toEqual({ first: 1, last: 6, keep: 2 })
  expect(stageSpan([prompt('start'), use('mark', PLAN_TOOL)], {}, 1)).toBeUndefined()
  // media alone is no row "keep" takes
  expect(stageSpan([prompt('start', 'h0'), prompt('', 'h1'), use('a'), result('a'), use('mark', PLAN_TOOL)], {}, 4)).toEqual({ first: 1, last: 3 })
})

const takes = (rows: SessionMessage[], s: { first: number; last: number; keep?: number }) =>
  prepare(rows, [{ op: 'collapse', from_index: s.first, to_index: s.last, ...(s.keep !== undefined ? { keep: [s.keep] } : {}), summary: 's' }]).errors

test('StageSpan — закриття в паралельній відповіді: a block that ended on a call without its result: the span starts after that result', async () => {
  const rows = [prompt('start'), use('a', 'Bash'), use('close', 'mcp__context-editor__context_tag'), result('close'), result('a'), use('b'), result('b'), use('mark', PLAN_TOOL)]
  const span = stageSpan(rows, { lastClosed: { after: null, end: markBefore(rows, 2), turn: 1 } }, 7)!
  expect(span).toEqual({ first: 5, last: 6 })
  expect(takes(rows, span)).toEqual([])
})

test('StageSpan — повідомлення людини посеред ходу: the largest part around the result it came with, which the tool does not refuse', async () => {
  const rows = [prompt('start'), use('a'), result('a', 'x'.repeat(50)), use('b'), use('c'), result('b'), result('c'), use('d'), result('d', 'x'.repeat(900)), use('mark', PLAN_TOOL)]
  const delivered: QueuedDelivery[] = [{ uuid: 'u', anchor: ['c'], kind: 'person', origin: 'composer', text: 'also do X', cut: 0, media: 0, at: 1 }]
  const span = stageSpan(rows, {}, 9, delivered)!
  expect(span).toEqual({ first: 7, last: 8 })
  const edit = prepare(rows, [{ op: 'collapse', from_index: span.first, to_index: span.last, summary: 's' }]).queued[0]!
  expect(personRefusal(rows, edit, delivered)).toBeUndefined()
  // the part before it, when that is larger: the parallel call of the same response stays out
  rows[2] = result('a', 'x'.repeat(5_000))
  expect(stageSpan(rows, {}, 9, delivered)).toEqual({ first: 1, last: 2 })
  // thinking alone before the barred call: the range ends at the row before it
  const thought = [...rows.slice(0, 3), reply(''), ...rows.slice(3)]
  const early = stageSpan(thought, {}, 10, delivered)!
  expect(early).toEqual({ first: 1, last: 2 })
  expect(takes(thought, early)).toEqual([])
  // the host's own delivery bars nothing
  expect(stageSpan(rows, {}, 9, [{ ...delivered[0]!, kind: 'task' }])).toEqual({ first: 1, last: 8 })
})

test('StageEndAdvice — незіставлене медіа: no line when a row where prompt media may lie cannot be kept; a person\'s row goes into "keep"; a row outside the span changes nothing', async () => {
  const rows = session(100, 8_000, [prompt('start'), reply('ready'), prompt('<system-reminder>\nnote\n</system-reminder>')])
  const loose = harness(rows)
  // one image no row can be tied to: every user row without results may hold it
  loose.io.api = async () => [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'eA==' } }] }]
  expect(await stageEndAdvice(loose.io, newHintMemo(), 's', 'mark')).toEqual({ outcome: 'unmatched-media' })
  const clean = harness(rows)
  clean.io.api = async () => []
  expect((await stageEndAdvice(clean.io, newHintMemo(), 's', 'mark')).outcome).toBe('hint')
  const image = { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'eA==' } }
  // the media lies before the first call: row #0 is outside the span, row #2 is the turn's request, kept already
  const plain = session(100)
  const outside = harness(plain)
  outside.io.api = async () => [{ role: 'user', content: [image, { type: 'text', text: 'other words' }] }, { role: 'assistant', content: [{ type: 'tool_use', id: 'a0', name: 'Read', input: {} }] }]
  const kept = await stageEndAdvice(outside.io, newHintMemo(), 's', 'mark')
  expect(kept.outcome).toBe('hint')
  expect(kept.line).toContain('"from_index":1,"to_index":202,"keep":[2],')
  // an earlier prompt of the person inside the span: the call keeps it beside the request, and PrepareEdits takes that call
  const earlier = session(100, 8_000, [prompt('start'), reply('ready'), prompt('look at this'), reply('seen')])
  const inside = harness(earlier)
  const lone = [{ role: 'user', content: [image] }]
  inside.io.api = async () => lone
  const around = await stageEndAdvice(inside.io, newHintMemo(), 's', 'mark')
  expect(around.outcome).toBe('hint')
  expect(around.line).toContain('"keep":[2,4],')
  const call = JSON.parse(/context_edit with (\{.*?\}\]\}), then/.exec(around.line!)![1]!) as { edits: unknown[] }
  expect(prepare(earlier, call.edits, undefined, undefined, undefined, [], [], collectMedia(lone, earlier).unmatchedRows).errors).toEqual([])
})

function harness(rows: SessionMessage[], s: { reg?: Partial<TagRegistry>; tokens?: number; window?: number; edits?: QueuedEdit[]; conversation?: number } = {}) {
  const log = { reg: reg(s.reg), listed: [] as string[], rows: 0, usage: 0 }
  const conv = s.conversation ?? Math.round(totalChars(rows) / 4)
  const window = s.window ?? 1_000_000
  const io: StageAdviceIO = {
    readTags: async () => okRead(log.reg),
    readAliases: async () => okRead({ next: 9, map: {} }),
    readQueue: async () => okRead({ ...EMPTY_QUEUE, edits: s.edits ?? [] }),
    rows: async () => {
      log.rows++
      return rows
    },
    request: async () => ({ tokens: s.tokens ?? conv + 40_000, window }),
    usage: async () => {
      log.usage++
      return { context: { tokens: conv + 40_000, window, breakdown: { categories: [{ name: MESSAGES_ROW, tokens: conv, kind: 'used' }], totalTokens: conv + 40_000, rawMaxTokens: window, autoCompactThreshold: window, apiUsage: {} } } }
    },
    changeTags: async change => {
      const next = await change(okRead(log.reg))
      if (!next) return false
      log.reg = next
      return true
    },
    key: async () => 'K',
    setListed: key => void log.listed.push(key),
    deliveries: async () => [],
  }
  return { io, log }
}

test('StageEndAdvice — вигідно: the line names the rows and the verdict, its call is JSON the tool takes, the indexes count as listed', async () => {
  const rows = session(100)
  // the batch the other channels offered last stays their own
  const { io, log } = harness(rows, { reg: { hint: { marks: 1, proposed: 7 } } })
  const out = await stageEndAdvice(io, newHintMemo(), 'spec', 'mark')
  expect(out.outcome).toBe('hint')
  const line = out.line!
  expect(line.startsWith(`${SUGGESTION} stage "spec" of your plan ended: rows #1..#202, not compressed yet (~199k of the ~200k conversation)`)).toBe(true)
  expect(line).toContain('→ worth it now.')
  expect(line).toContain('Call mcp__context-editor__context_edit with {')
  expect(line.includes('\n')).toBe(false)
  const call = JSON.parse(/with (\{.*?\}\]\})/.exec(line)![1]!) as { edits: Record<string, unknown>[] }
  expect(call.edits[0]).toMatchObject({ op: 'collapse', from_index: 1, to_index: 202, keep: [2] })
  const done = prepare(rows, call.edits)
  expect(done.errors).toEqual([])
  expect(done.queued.length).toBe(1)
  expect(log.listed).toEqual(['K'])
  const tokens = log.reg.hint!.tokens
  expect(log.reg.hint).toEqual({ tokens, marks: 9, proposed: 7, boundary: tokens, given: 1 })
  // [SP_CTX_02_85] the end of the line: ending the turn is no stop, a reason to decline, what the agent owes
  expect(line).toContain('that is no stop for the person, the mod applies the edit and resumes the session by itself at once')
  expect(line.endsWith(`That the next stage still needs these rows is a reason to decline. ${answerText(1, false)}`)).toBe(true)
  expect(parseRegistry(JSON.stringify(log.reg)).state).toBe('ok')
})

test('StageEndAdvice — мовчить: a small block, a fold that would not pay, rows with a queued edit; nothing is written', async () => {
  const small = harness(session(5))
  expect(await stageEndAdvice(small.io, newHintMemo(), 's', 'mark')).toEqual({ outcome: 'small-batch' })
  // few requests in a large conversation
  const early = harness(session(2, 40_000), { conversation: 400_000 })
  expect((await stageEndAdvice(early.io, newHintMemo(), 's', 'mark')).outcome).toBe('small-batch')
  const costly = harness(session(4, 60_000), { conversation: 300_000 })
  expect((await stageEndAdvice(costly.io, newHintMemo(), 's', 'mark')).outcome).toBe('not-worth')
  const busy = harness(session(100), { edits: prepare(session(100), [{ op: 'summarize', tool_use_id: 'a3', summary: 's' }]).queued })
  expect((await stageEndAdvice(busy.io, newHintMemo(), 's', 'mark')).outcome).toBe('queued')
  for (const h of [small, early, costly, busy]) {
    expect(h.log.reg.hint).toBeUndefined()
    expect(h.log.listed).toEqual([])
  }
})

test('StageEndAdvice — повтор: a line left is given again only after a step of growth, or once the context shrank', async () => {
  const at = (tokens: number, boundary: number) => harness(session(100), { tokens, reg: { hint: { marks: 1, tokens: boundary, boundary } } })
  const soon = at(240_000 + HINT_STEP - 1, 240_000)
  expect(await stageEndAdvice(soon.io, newHintMemo(), 's', 'mark')).toEqual({ outcome: 'repeated' })
  expect(soon.log.rows).toBe(0)
  expect((await stageEndAdvice(at(240_000 + HINT_STEP, 240_000).io, newHintMemo(), 's', 'mark')).outcome).toBe('hint')
  expect((await stageEndAdvice(at(240_000, 500_000).io, newHintMemo(), 's', 'mark')).outcome).toBe('hint')
})

test('StageEndAdvice — строк і паралельна перевірка: a late check writes nothing and lists nothing; a busy one reads nothing', async () => {
  const late = harness(session(100))
  expect(await stageEndAdvice(late.io, newHintMemo(), 's', 'mark', { expired: true, claimed: false })).toEqual({ outcome: 'expired' })
  expect(late.log.reg.hint).toBeUndefined()
  expect(late.log.listed).toEqual([])
  const busy = harness(session(100))
  expect(await stageEndAdvice(busy.io, { busy: true }, 's', 'mark')).toEqual({ outcome: 'busy' })
  expect(busy.log.rows).toBe(0)
})
