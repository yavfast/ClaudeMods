import type { SessionMessage } from 'claude-code'
import { PASSED_ADVICE } from '../hooks/capabilities'
import { expect, test } from 'claude-code/testing'
import { SKILL_FRAME, SUMMARIZED_OF } from '../hooks/rows'
import { applyEdits, describeEdit, dropOwnCalls, fingerprint, indexRefusal, indexRows, listRows, MAX_BLOCK_INDEXES, prepare, producedRows, readView, ROW_WINDOW, snapshotOf, STALE_INDEXES, type QueuedEdit, type ViewIO } from '../hooks/edits'
import { EMPTY_QUEUE, type HandoffRequest, type Queue } from '../hooks/queue'
import type { Read } from '../hooks/store'
import type { AliasRegistry } from '../hooks/aliases'
import {
  blockReport,
  TAGS_STOP,
  READY_HEAD,
  readyReplacements,
  calibrate,
  calibrateBeforeApply,
  chainOf,
  closeStage,
  MAX_DEPTH,
  recallScope,
  TASK_CARD,
  CALIB_MAX,
  CALIB_MIN,
  CALIB_TOKENS,
  estimate,
  headerSize,
  carrierRow,
  detectOptimize,
  distinctive,
  GUIDE_NAME,
  START_REQUEST,
  START_REQUEST_MAX,
  withGuideOpened,
  TRAILER_ECHO,
  introFor,
  withIntroduced,
  LIST_HINT,
  markBefore,
  markClose,
  markIndex,
  markLabels,
  measure,
  MESSAGES_ROW,
  OPTIMIZE_MARK,
  adviceFor,
  adviseWaiting,
  endWaiting,
  waitingAdvice,
  WAIT_MOVED,
  relocateMark,
  relocateStageMarks,
  SKILL,
  STAGE_ADVICE,
  startOf,
  tagCallIO,
  telemetry,
  telemetryText,
  contextList,
  listAliases,
  listLabels,
  type BlockIO,
  type ClosedBlock,
  type ListIO,
  type DetectIO,
  type RowMark,
  type UsageInfo,
} from '../hooks/stages'
import { contextTag, EMPTY_REGISTRY, parseRegistry, rebindTags, tagLabels, type Tag, type TagIO, type TagRegistry } from '../hooks/tags'
import { MAX_NOTES } from '../hooks/notes'
import { apiOf, prompt, reg, reply, result, use as callRow, missingRead, okRead, unreadableRead } from './row-fixtures'
import { parseTrailers } from '../hooks/trailers'
import { TOOLS } from '../hooks/tools'

const think = (): SessionMessage => ({ role: 'assistant', text: '', toolUses: [] })
// every call here reads its own file: the block reports count reproducible pairs by path
const use = (id: string, tool = 'Read'): SessionMessage => callRow(id, tool, undefined, { file_path: `/f/${id}` })
const TAG_TOOL = 'mcp__context-editor__context_tag'

// #0..#12: a prompt, four pairs with text between, the call of context_tag at #12 (callId "tc")
function rows(): SessionMessage[] {
  return [
    prompt('task'),
    use('a'),
    result('a', 'x'.repeat(5000)),
    reply('plan'),
    use('b', 'Grep'),
    result('b'),
    reply('step'),
    use('c'),
    result('c'),
    reply('found'),
    use('d'),
    result('d'),
    use('tc', TAG_TOOL),
  ]
}

const mark = (r: readonly SessionMessage[], i: number): RowMark => ({ anchor: fingerprint(r[i]!), hint: i })

const USAGE: UsageInfo = {
  context: {
    tokens: 90_000,
    window: 200_000,
    breakdown: {
      categories: [
        { name: 'System prompt', tokens: 20_000, kind: 'used' },
        { name: MESSAGES_ROW, tokens: 12_000, kind: 'used' },
        { name: 'Free space', tokens: 100_000, kind: 'free' },
      ],
      totalTokens: 82_000,
      rawMaxTokens: 200_000,
      autoCompactThreshold: 160_000,
    },
  },
}

// A host for context_tag with its close reports: the registry and queue in
// memory, BlockReport over the same rows.
function harness(start: TagRegistry, list: SessionMessage[] = rows(), over: Partial<TagIO> = {}) {
  const log = { tags: start, queue: { ...EMPTY_QUEUE } as Queue, replaces: 0, listed: undefined as string | undefined, writes: 0 }
  const block: BlockIO = {
    key: async () => 'K',
    rows: async () => list,
    readTags: async () => okRead(log.tags),
    media: async () => new Map(),
    usage: async () => USAGE,
    setListed: key => void (log.listed = key),
  }
  const io: TagIO = {
    rows: async () => list,
    readTags: async () => okRead(log.tags),
    writeTags: async r => {
      log.tags = r
      log.writes++
    },
    readQueue: async () => okRead(log.queue),
    writeQueue: async q => void (log.queue = q),
    replace: async () => (log.replaces++, { queued: 0, freed: '' }),
    report: (b, replaced, waiting) => blockReport(block, b, replaced, waiting),
    ...over,
  }
  return { io, log, block }
}


async function tagCall(io: TagIO, tags: unknown[], indexError?: string, callId = 'tc') {
  const out = await contextTag(io, { tags }, undefined, undefined, indexError, callId)
  if ('deny' in out) throw new Error(out.deny)
  return out.result
}

// ---- [SP_CTX_01_18] RowMark functions

test('MarkBefore skips thinking-only rows; MarkIndex and StartOf treat null as the head and a lost mark as the head', async () => {
  const r = [prompt('p'), use('a'), result('a'), think(), use('b')]
  expect(distinctive(think())).toBe(false)
  expect(markBefore(r, 4)).toEqual(mark(r, 2))
  expect(markBefore(r, 0)).toBe(null)
  expect(markIndex(r, null)).toBe(-1)
  expect(startOf(r, null)).toBe(0)
  expect(markIndex(r, { anchor: 'user||gone', hint: 1 })).toBe('lost')
  expect(startOf(r, { anchor: 'user||gone', hint: 1 })).toBe(0)
  expect(startOf(r, mark(r, 2))).toBe(3)
  expect(carrierRow(r, 'b')).toBe(4)
  expect(carrierRow(r, 'zz')).toBe(5)
})

test('parseRegistry reads stage, lastClosed and introduced and refuses a bad one', async () => {
  const good = reg({ stage: { name: 'A', after: null, openedTurn: 1 }, lastClosed: { after: { anchor: 'user||t', hint: 0 }, end: null, turn: 1 }, introduced: true })
  expect(parseRegistry(JSON.stringify(good)).state).toBe('ok')
  for (const bad of [
    { stage: { name: '', after: null, openedTurn: 0 } },
    { stage: { name: 'x'.repeat(81), after: null, openedTurn: 0 } },
    { stage: { name: 'A', openedTurn: 0 } },
    { stage: { name: 'A', after: { anchor: 'assistant||', hint: 0 }, openedTurn: 0 } },
    { lastClosed: { after: null, end: { anchor: 'user||t', hint: -1 }, turn: 0 } },
    { lastClosed: { after: null, turn: 0 } },
    { introduced: 'yes' },
  ]) {
    const out = parseRegistry(JSON.stringify({ ...reg(), ...bad }))
    expect(out.state).toBe('unreadable')
  }
})

// ---- [SP_CTX_02_11] context_tag open / close

test('context_tag — відкриття без index: the call at #8, a result at #7: stage.after = #7; "its block starts at #8"', async () => {
  const list = [prompt('p'), use('a'), result('a'), reply('s'), use('b'), result('b'), use('c'), result('c'), use('op', TAG_TOOL), reply('x')]
  const { io, log } = harness(reg({ turn: 3 }), list)
  const text = await tagCall(io, [{ op: 'open', stage: 'A' }], undefined, 'op')
  expect(log.tags.stage).toEqual({ name: 'A', after: mark(list, 7), openedTurn: 3 })
  expect(text).toContain('Stage "A" opened; its block starts at #8.')
})

test('context_tag — рядок виклику ще не записано / межа не на thinking', async () => {
  const list = [prompt('p'), use('a'), result('a'), reply('s'), use('b'), result('b'), result('b2'), think(), use('c'), reply('end')]
  const missing = harness(reg(), list)
  await tagCall(missing.io, [{ op: 'open', stage: 'A' }], undefined, 'not-yet')
  expect(missing.log.tags.stage!.after).toEqual(mark(list, 9))
  const thinking = harness(reg(), list)
  await tagCall(thinking.io, [{ op: 'open', stage: 'A' }], undefined, 'c')
  expect(thinking.log.tags.stage!.after).toEqual(mark(list, 6))
})

test('context_tag — відкриття з index: index 4 gives after #3, index 0 the head', async () => {
  const four = harness(reg())
  await tagCall(four.io, [{ op: 'open', stage: 'A', index: 4 }])
  expect(four.log.tags.stage!.after).toEqual(mark(rows(), 3))
  const zero = harness(reg())
  await tagCall(zero.io, [{ op: 'open', stage: 'A', index: 0 }])
  expect(zero.log.tags.stage!.after).toBe(null)
})

test('context_tag — закриття: a stage after #3, the close call at #12: block #4..#11 with telemetry and STAGE_ADVICE; replacements once', async () => {
  const r = rows()
  const { io, log } = harness(reg({ turn: 5, stage: { name: 'A', after: mark(r, 3), openedTurn: 2 } }))
  const text = await tagCall(io, [{ op: 'close' }])
  expect(log.tags.stage).toBeUndefined()
  expect(log.tags.lastClosed).toEqual({ name: 'A', after: mark(r, 3), end: mark(r, 11), turn: 5 })
  expect(log.replaces).toBe(1)
  expect(text).toContain('Stage "A" closed: rows #4..#11, ~')
  // [SP_CTX_02_29] no review or disposable in the block; its Read/Grep/Glob pairs are counted
  expect(text).toContain('Candidates in the block: reproducible pairs (~) 3.')
  expect(text).toContain('Context: conversation ~12k tokens; fixed part (system prompt, tools, skills, memory) ~70k; window 200k; auto-compaction in ~78k')
  expect(text).toContain('Last block "A" #4..#11')
  expect(text).toContain(STAGE_ADVICE)
  // the report lists the block's indexes: listedKey renewed
  expect(log.listed).toBe('K')
})

test('context_tag — закриття читає розмову один раз (CF-21): the stale check, the requests, the replacements and the report share one snapshot; the API form is read once', async () => {
  const r = rows()
  const reads = { messages: 0, boundary: 0, api: 0 }
  const view: ViewIO = {
    hostId: async () => 'h:1',
    messages: async () => (reads.messages++, r),
    storage: async () => ({ sessionId: 's', dir: '/s' }),
    readBoundary: async () => (reads.boundary++, undefined),
    own: () => undefined,
  }
  // the ports register.ts binds for a context_tag call: one snapshot (tagCallIO)
  const snap = snapshotOf({ view: () => readView(view), api: async () => (reads.api++, []) })
  const log = { tags: reg({ turn: 5, stage: { name: 'A', after: mark(r, 3), openedTurn: 2 } }), queue: { ...EMPTY_QUEUE } as Queue, listed: undefined as string | undefined, queued: 0 }
  const io = tagCallIO(
    snap,
    {
      readTags: async () => okRead(log.tags),
      writeTags: async t => void (log.tags = t),
      readQueue: async () => okRead(log.queue),
      writeQueue: async q => void (log.queue = q),
    },
    work => (log.queued++, work()),
    () => ({ readTags: async () => okRead(log.tags), usage: async () => USAGE, setListed: key => void (log.listed = key) }),
  )
  const stale = indexRefusal('s|', await snap.key())
  const text = await tagCall(io, [{ op: 'close' }], stale)
  expect(log.queued).toBe(1)
  expect(text).toContain('Stage "A" closed: rows #4..#11')
  expect(log.listed).toBe('s|')
  expect(reads).toEqual({ messages: 1, boundary: 1, api: 1 })
})

test('context_tag — open при відкритому етапі: A closes with its report, B opens at the same mark as the end of A', async () => {
  const r = rows()
  const { io, log } = harness(reg({ stage: { name: 'A', after: mark(r, 3), openedTurn: 0 } }))
  const text = await tagCall(io, [{ op: 'open', stage: 'B' }])
  expect(log.tags.lastClosed!.name).toBe('A')
  expect(log.tags.stage!.name).toBe('B')
  expect(log.tags.stage!.after).toEqual(log.tags.lastClosed!.end)
  expect(text).toContain('Stage "A" closed: rows #4..#11')
  expect(text).toContain('Stage "B" opened; its block starts at #12.')
  expect(log.replaces).toBe(1)
})

test('context_tag — закриття без етапу: NO_STAGE; open with index + close in one call closes the block from index', async () => {
  const none = harness(reg())
  const refused = await tagCall(none.io, [{ op: 'close' }])
  expect(refused).toContain('(NO_STAGE)')
  expect(none.log.writes).toBe(0)
  expect(none.log.replaces).toBe(0)
  const both = harness(reg())
  const text = await tagCall(both.io, [{ op: 'open', stage: 'late', index: 4 }, { op: 'close' }])
  expect(both.log.tags.lastClosed).toEqual({ name: 'late', after: mark(rows(), 3), end: mark(rows(), 11), turn: 0 })
  expect(both.log.tags.stage).toBeUndefined()
  expect(text).toContain('Stage "late" closed: rows #4..#11')
})

test('context_tag — порожній блок: close right after open gives "no rows in it." without STAGE_ADVICE; BlockReport does not renew listedKey', async () => {
  const { io, log } = harness(reg())
  const text = await tagCall(io, [{ op: 'open', stage: 'A' }, { op: 'close' }])
  expect(text).toContain('Stage "A" closed: no rows in it.')
  expect(text).not.toContain(STAGE_ADVICE)
  expect(log.listed).toBeUndefined()
})

test('context_tag — REPORT_FAILED: the stage is closed and written; the result says the report failed', async () => {
  const r = rows()
  const { io, log } = harness(reg({ stage: { name: 'A', after: mark(r, 3), openedTurn: 0 } }), r, {
    report: async () => {
      throw new Error('api down')
    },
  })
  const text = await tagCall(io, [{ op: 'close' }])
  expect(log.tags.lastClosed!.name).toBe('A')
  expect(text).toContain('Stage "A" closed; its report failed: api down; call context_list')
})

// [SP_CTX_02_29] [SP_CTX_02_03] CloseStage narrows the block (NarrowSpan)
test('CloseStage — блок із цілих пар: calls of the same response before the close with no results yet end no block; a result whose call stays before the block starts none; a collapse by the block bounds is queued as written with the region; a block with no whole row is empty; a region opened in the same call starts right after the closed block', async () => {
  // 0 go, 1 plan, 2..3 the pair a, 4 done, 5..6 calls of the closing response (no results yet), 7 the close
  const r: SessionMessage[] = [prompt('go'), reply('plan'), callRow('a'), result('a'), reply('done'), callRow('x', 'Bash'), callRow('y', 'mcp__visual__session_view'), callRow('close', 'mcp__context-editor__context_tag')]
  const open = (after: number) => reg({ stage: { name: 'A', after: markBefore(r, after), openedTurn: 0 } })
  const bounds = (b: ClosedBlock) => [startOf(r, b.after), markIndex(r, b.end)]
  const closed = closeStage(open(1), r, 7)!
  expect(bounds(closed.block)).toEqual([1, 4])
  expect(closed.block.name).toBe('A')
  // the bounds the report names are the bounds PrepareEdits takes
  const out = prepare(r, [{ op: 'collapse', from_index: 1, to_index: 4, summary: 'S' }])
  expect(out.errors).toEqual([])
  expect(out.notes).toEqual([])
  // the block as it stood before: its end parted the calls x and y from their results
  expect(prepare(r, [{ op: 'collapse', from_index: 1, to_index: 6, summary: 'S' }]).notes.length).toBe(1)
  // the stage was opened beside the call a: its block starts after the result of a
  expect(bounds(closeStage(open(3), r, 7)!.block)).toEqual([4, 4])
  // whole pairs: the block as it was
  const whole = r.slice(0, 5)
  const plain = closeStage(reg({ stage: { name: 'A', after: markBefore(whole, 1), openedTurn: 0 } }), whole, 5)!.block
  expect([plain.after, plain.end]).toEqual([markBefore(whole, 1), markBefore(whole, 5)])
  // no whole row in the block (the open calls alone): an empty block, its end is its start
  const none = closeStage(open(5), r, 7)!.block
  expect([none.after, none.end]).toEqual([markBefore(r, 5), markBefore(r, 5)])
  // close and open in one call: the calls x and y, left out of A, start B (their results will stand in it)
  const tagged = (list: SessionMessage[], after: number) => harness(reg({ stage: { name: 'A', after: markBefore(list, after), openedTurn: 0 } }), list)
  let h = tagged(r, 1)
  let text = await tagCall(h.io, [{ op: 'close' }, { op: 'open', stage: 'B' }], undefined, 'close')
  expect(text).toContain('Stage "A" closed: rows #1..#4')
  expect(text).toContain('Stage "B" opened; its block starts at #5.')
  // an open that closes A itself does the same
  h = tagged(r, 1)
  text = await tagCall(h.io, [{ op: 'open', stage: 'B' }], undefined, 'close')
  expect(h.log.tags.lastClosed).toEqual(expect.objectContaining({ name: 'A', end: markBefore(r, 5) }))
  expect(text).toContain('Stage "B" opened; its block starts at #5.')
  // an index wins; whole pairs up to the call: the next region starts at the call, as before
  h = tagged(r, 1)
  expect(await tagCall(h.io, [{ op: 'close' }, { op: 'open', stage: 'B', index: 6 }], undefined, 'close')).toContain('Stage "B" opened; its block starts at #6.')
  // a region with a start of its own ends the rule: the one nested in it starts at the call's row, not before its parent
  h = tagged(r, 1)
  text = await tagCall(h.io, [{ op: 'open', stage: 'P', index: 6 }, { op: 'open', stage: 'Q', nested: true }], undefined, 'close')
  expect(text).toContain('Stage "P" opened; its block starts at #6.')
  expect(text).toContain('Stage "Q" opened inside "P"; its block starts at #7.')
  // a block narrowed to empty: the region opened in the same call starts at that block's start
  h = tagged(r, 5)
  text = await tagCall(h.io, [{ op: 'close' }, { op: 'open', stage: 'B' }], undefined, 'close')
  expect(text).toContain('no rows in it.')
  expect(text).toContain('Stage "B" opened; its block starts at #5.')
  const plainRows = [...whole, callRow('close', 'mcp__context-editor__context_tag')]
  h = tagged(plainRows, 1)
  expect(await tagCall(h.io, [{ op: 'close' }, { op: 'open', stage: 'B' }], undefined, 'close')).toContain('Stage "B" opened; its block starts at #5.')
  // an empty block
  const empty = closeStage(open(7), r, 7)!.block
  expect([empty.after, empty.end]).toEqual([markBefore(r, 7), markBefore(r, 7)])
})

test('context_tag — закриття без звіту: io.report absent: the stage closes and the result says only "Stage \"A\" closed."', async () => {
  const r = rows()
  const { io, log } = harness(reg({ stage: { name: 'A', after: mark(r, 3), openedTurn: 0 } }), r, { report: undefined })
  const text = await tagCall(io, [{ op: 'close' }])
  expect(log.tags.lastClosed!.name).toBe('A')
  expect(log.replaces).toBe(1)
  expect(text.split('\n')).toEqual(['Tagged 0, removed 0; 0 tag(s) in the registry.', 'Stage "A" closed.'])
})

test('context_tag — заміни не поставлено: io.replace rejects: the stage closes, the report comes without replacements', async () => {
  const r = rows()
  const got: unknown[] = []
  const { io, log } = harness(reg({ stage: { name: 'A', after: mark(r, 3), openedTurn: 0 } }), r, {
    replace: async () => {
      throw new Error('queue unreadable')
    },
    report: async (b, replaced) => (got.push(replaced), `Stage "${b.name}" closed: report`),
  })
  const text = await tagCall(io, [{ op: 'close' }])
  expect(log.tags.lastClosed!.name).toBe('A')
  expect(got).toEqual([undefined])
  expect(text).toContain('Stage "A" closed: report')
  // two closes in one call: only the last report gets the replacements
  const two = harness(reg({ stage: { name: 'A', after: mark(r, 3), openedTurn: 0 } }), r, {
    report: async (_b, replaced) => (got.push(replaced), 'r'),
  })
  got.length = 0
  await tagCall(two.io, [{ op: 'open', stage: 'B' }, { op: 'close' }])
  expect(two.log.replaces).toBe(1)
  expect(got).toEqual([undefined, { queued: 0, freed: '' }])
})

test('context_tag — stage errors: STAGE_FIELDS, STAGE_NAME_REQUIRED, TARGET_NOT_FOUND, INDEXES_STALE, BAD_OP', async () => {
  const cases: [unknown, string, string?][] = [
    [{ op: 'open', stage: 'A', kind: 'pin' }, 'STAGE_FIELDS'],
    [{ op: 'close', stage: 'A' }, 'STAGE_FIELDS'],
    [{ op: 'open' }, 'STAGE_NAME_REQUIRED'],
    [{ op: 'open', stage: '   ' }, 'STAGE_NAME_REQUIRED'],
    [{ op: 'open', stage: 'x'.repeat(81) }, 'STAGE_NAME_REQUIRED'],
    [{ op: 'open', stage: 'A', index: 99 }, 'TARGET_NOT_FOUND'],
    [{ op: 'open', stage: 'A', index: 4 }, 'INDEXES_STALE', STALE_INDEXES],
    [{ op: 'start', stage: 'A' }, 'BAD_OP'],
  ]
  for (const [request, code, stale] of cases) {
    const { io, log } = harness(reg())
    const text = await tagCall(io, [request], stale)
    expect(text).toContain(`(${code})`)
    expect(log.tags.stage).toBeUndefined()
  }
})

test('context_tag — DENIED_REGISTRY_WRITE: no stage opened or closed, no replacement queued', async () => {
  const r = rows()
  const { io, log } = harness(reg({ stage: { name: 'A', after: mark(r, 3), openedTurn: 0 } }), r, {
    writeTags: async () => {
      throw new Error('disk full')
    },
  })
  const out = await contextTag(io, { tags: [{ op: 'close' }] }, undefined, undefined, undefined, 'tc')
  expect('code' in out && out.code).toBe('DENIED_REGISTRY_WRITE')
  expect(log.replaces).toBe(0)
})

test('context_tag — загублена межа: stage.after becomes null; a lost lastClosed.end stays as it was', async () => {
  const gone: RowMark = { anchor: 'user||gone', hint: 3 }
  const { io, log } = harness(reg({ stage: { name: 'A', after: gone, openedTurn: 0 }, lastClosed: { name: 'Z', after: gone, end: gone, turn: 0 } }))
  await tagCall(io, [{ op: 'add', kind: 'pin', tool_use_id: 'a' }])
  expect(log.tags.stage!.after).toBe(null)
  expect(log.tags.lastClosed!.after).toBe(null)
  expect(log.tags.lastClosed!.end).toEqual(gone)
})

test('no more than one open stage after any request (05_02)', async () => {
  const { io, log } = harness(reg())
  await tagCall(io, [{ op: 'open', stage: 'A' }, { op: 'open', stage: 'B' }, { op: 'open', stage: 'C', index: 2 }])
  expect(log.tags.stage!.name).toBe('C')
  expect(log.tags.lastClosed!.name).toBe('B')
})

// ---- [SP_FOLD_02_05] [SP_FOLD_01_04] regions: tasks and nested stages

const names = (r: TagRegistry) => chainOf(r).map(s => `${s.kind === 'task' ? 'task' : 'stage'}:${s.name}`)

test('Області — завдання й етапи: open task, open stage twice: the second stage closes the first; the task stays open', async () => {
  const { io, log } = harness(reg())
  const text = await tagCall(io, [{ op: 'open', task: 'T' }, { op: 'open', stage: 'A' }, { op: 'open', stage: 'B' }])
  expect(names(log.tags)).toEqual(['task:T', 'stage:B'])
  // the task starts after the prompt of its turn (row #0: HEAD_ROW), its stages at the call
  expect(log.tags.outer).toEqual([{ name: 'T', after: mark(rows(), 0), openedTurn: 0, kind: 'task' }])
  expect(log.tags.lastClosed!.name).toBe('A')
  expect(log.tags.lastClosed!.kind).toBeUndefined()
  expect(text).toContain('Task "T" opened; its block starts at #1.')
  expect(text).toContain('Stage "A" opened inside "T"; its block starts at #12.')
  expect(text).toContain('Stage "B" opened inside "T"')
  // a task opened over a chain closes the whole chain: one block, the outermost
  await tagCall(io, [{ op: 'open', task: 'U' }])
  expect(names(log.tags)).toEqual(['task:U'])
  expect(log.tags.outer).toBeUndefined()
  expect(log.tags.lastClosed).toEqual(expect.objectContaining({ name: 'T', kind: 'task' }))
})

// Two turns: the task's first turn (#0..#3), then the next request (#4) and,
// before the carrier, the rows `between`.
function twoTurns(between: SessionMessage[] = []): SessionMessage[] {
  return [prompt('task one'), use('a'), result('a'), reply('done'), prompt('next request'), ...between, use('tc', TAG_TOOL)]
}

test('Межі завдання від запиту: open task takes the prompt of its turn; a task closed by a later turn before it worked ends before that prompt', async () => {
  const task = (r: SessionMessage[]): Partial<TagRegistry> => ({ stage: { name: 'T', after: mark(r, 0), openedTurn: 0, kind: 'task' } })
  // open task: the old task ends before the request, the new one starts at it
  let r = twoTurns()
  let h = harness(reg(task(r)), r)
  let text = await tagCall(h.io, [{ op: 'open', task: 'U' }])
  expect(h.log.tags.lastClosed).toEqual(expect.objectContaining({ name: 'T', end: mark(r, 3) }))
  expect(h.log.tags.stage).toEqual(expect.objectContaining({ name: 'U', after: mark(r, 3) }))
  expect(text).toContain('Task "T" closed: rows #1..#3')
  expect(text).toContain('Task "U" opened; its block starts at #4.')
  // the turn worked: that work is the open task's; the next task starts at the call, as close + open does
  r = twoTurns([use('w'), result('w')])
  h = harness(reg(task(r)), r)
  await tagCall(h.io, [{ op: 'open', task: 'U' }])
  expect(h.log.tags.lastClosed!.end).toEqual(mark(r, 6))
  expect(startOf(r, h.log.tags.stage!.after)).toBe(7)
  // nothing open: the request and the work since it are the new task's
  h = harness(reg(), r)
  expect(await tagCall(h.io, [{ op: 'open', task: 'U' }])).toContain('Task "U" opened; its block starts at #4.')
  // close task before the turn worked (the mod's own calls are no work): ends before the prompt
  for (const between of [[], [use('l', 'mcp__context-editor__context_list'), result('l')]]) {
    r = twoTurns(between)
    for (const request of [{ op: 'close', task: true }, { op: 'close' }]) {
      h = harness(reg(task(r)), r)
      await tagCall(h.io, [request])
      expect(h.log.tags.lastClosed!.end).toEqual(mark(r, 3))
    }
  }
  // close task after the turn worked: the turn's work is the task's, the block ends before the call
  r = twoTurns([use('w'), result('w')])
  h = harness(reg(task(r)), r)
  await tagCall(h.io, [{ op: 'close', task: true }])
  expect(h.log.tags.lastClosed!.end).toEqual(mark(r, 6))
  // the same call opens the next task: it starts after the closed block, never inside it
  h = harness(reg(task(r)), r)
  text = await tagCall(h.io, [{ op: 'close', task: true }, { op: 'open', task: 'U' }])
  expect(h.log.tags.lastClosed!.end).toEqual(mark(r, 6))
  expect(text).toContain('Task "U" opened; its block starts at #7.')
  // close + open before the turn worked: ends before the prompt, the new task starts at it
  r = twoTurns()
  h = harness(reg(task(r)), r)
  text = await tagCall(h.io, [{ op: 'close', task: true }, { op: 'open', task: 'U' }])
  expect(h.log.tags.lastClosed!.end).toEqual(mark(r, 3))
  expect(text).toContain('Task "U" opened; its block starts at #4.')
  // a stage inside the task ends before the call: only a task follows the request
  h = harness(reg({ outer: [{ name: 'T', after: mark(r, 0), openedTurn: 0, kind: 'task' }], stage: { name: 'S', after: mark(r, 1), openedTurn: 0 } }), r)
  await tagCall(h.io, [{ op: 'close' }])
  expect(h.log.tags.lastClosed).toEqual(expect.objectContaining({ name: 'S', end: mark(r, 4) }))
  // a task opened in this turn (after its prompt): it ends before the call, the next task starts there
  r = twoTurns([use('w'), result('w')])
  h = harness(reg({ stage: { name: 'T', after: mark(r, 4), openedTurn: 1, kind: 'task' } }), r)
  text = await tagCall(h.io, [{ op: 'open', task: 'U' }])
  expect(h.log.tags.lastClosed!.end).toEqual(mark(r, 6))
  expect(text).toContain('Task "U" opened; its block starts at #7.')
  // an index wins over the prompt; a close after it in the same call follows the close rule
  r = twoTurns()
  h = harness(reg(), r)
  expect(await tagCall(h.io, [{ op: 'open', task: 'U', index: 2 }])).toContain('Task "U" opened; its block starts at #2.')
  h = harness(reg(), r)
  expect(await tagCall(h.io, [{ op: 'open', task: 'X', index: 1 }, { op: 'close' }])).toContain('Task "X" closed: rows #1..#3')
  // the call's row not written yet (carrier = len(rows)): the same bounds
  h = harness(reg(task(r)), r)
  expect(await tagCall(h.io, [{ op: 'open', task: 'U' }], undefined, 'unwritten')).toContain('Task "U" opened; its block starts at #4.')
})

test('Межі завдання від запиту — закриті блоки й запит людини: no bound goes behind a closed block; the mod\'s prompts and the host\'s rows are no request; fallbacks', async () => {
  // a block an earlier call of this turn closed after work: the next task starts after it, not at the request
  let r = twoTurns([use('w'), result('w')])
  let h = harness(reg({ lastClosed: { name: 'A', after: mark(r, 3), end: mark(r, 6), turn: 1, kind: 'task' } }), r)
  expect(await tagCall(h.io, [{ op: 'open', task: 'B' }])).toContain('Task "B" opened; its block starts at #7.')
  // the same for a block that ends at the request
  r = twoTurns()
  h = harness(reg({ lastClosed: { name: 'A', after: mark(r, 3), end: mark(r, 4), turn: 1, kind: 'task' } }), r)
  expect(await tagCall(h.io, [{ op: 'open', task: 'B' }])).toContain('Task "B" opened; its block starts at #5.')
  // an inner stage closed first runs to the call: its task never ends before it, in one call or two
  const chain = (rr: SessionMessage[]): Partial<TagRegistry> => ({ outer: [{ name: 'T', after: mark(rr, 0), openedTurn: 0, kind: 'task' }], stage: { name: 'S', after: mark(rr, 1), openedTurn: 0 } })
  h = harness(reg(chain(r)), r)
  await tagCall(h.io, [{ op: 'close' }, { op: 'close', task: true }])
  expect(h.log.tags.lastClosed).toEqual(expect.objectContaining({ name: 'T', end: mark(r, 4) }))
  h = harness(reg(chain(r)), r)
  await tagCall(h.io, [{ op: 'close' }])
  await tagCall(h.io, [{ op: 'close', task: true }])
  expect(h.log.tags.lastClosed).toEqual(expect.objectContaining({ name: 'T', end: mark(r, 4) }))
  // the person's request carried WaitingAdvice; the agent compressed, the apply added the mod's rows and its resume prompt
  r = [
    prompt('old'), use('a'), result('a'), reply('A done'),
    prompt('now do B'), reply('compressed'),
    prompt('<command-name>/compact</command-name>\n<command-message>compact</command-message>\n<command-args>context-editor: apply queued edits (run automatically by the mod for context edits the agent queued, not by the person)</command-args>'),
    prompt('<local-command-stdout>Compacted </local-command-stdout>'),
    prompt('The context-editor plugin sent a message:\nContinue the task from where you stopped.'),
    use('tc', TAG_TOOL),
  ]
  h = harness(reg({ stage: { name: 'A', after: mark(r, 0), openedTurn: 0, kind: 'task' } }), r)
  const text = await tagCall(h.io, [{ op: 'open', task: 'B' }])
  expect(text).toContain('Task "A" closed: rows #1..#3')
  expect(text).toContain('Task "B" opened; its block starts at #4.')
  // no request of the person before the call (a task notification only): the task starts at the call
  r = [prompt('<task-notification>\n<status>completed</status>\n</task-notification>'), reply('noted'), use('tc', TAG_TOOL)]
  h = harness(reg(), r)
  expect(await tagCall(h.io, [{ op: 'open', task: 'U' }])).toContain('Task "U" opened; its block starts at #2.')
  // a request of media alone at #0: no distinctive row before #1, so not the head (HEAD_ROW): the call
  r = [prompt('', 'h0'), use('a'), result('a'), use('tc', TAG_TOOL)]
  h = harness(reg(), r)
  expect(await tagCall(h.io, [{ op: 'open', task: 'U' }])).toContain('Task "U" opened; its block starts at #3.')
})

test('Області — вкладення: open stage + nested: the chain grows by one; on an empty chain it is one region', async () => {
  const empty = harness(reg())
  await tagCall(empty.io, [{ op: 'open', stage: 'A', nested: true }])
  expect(names(empty.log.tags)).toEqual(['stage:A'])
  const { io, log } = harness(reg())
  const text = await tagCall(io, [{ op: 'open', stage: 'A' }, { op: 'open', stage: 'B', nested: true }, { op: 'open', stage: 'C', nested: true, index: 12 }])
  expect(names(log.tags)).toEqual(['stage:A', 'stage:B', 'stage:C'])
  expect(log.tags.lastClosed).toBeUndefined()
  expect(text).toContain('Stage "C" opened inside "B"; its block starts at #12.')
  // close: the deepest region only
  await tagCall(io, [{ op: 'close' }])
  expect(names(log.tags)).toEqual(['stage:A', 'stage:B'])
  expect(log.tags.lastClosed!.name).toBe('C')
  // a plain stage replaces the deepest stage on its level
  await tagCall(io, [{ op: 'open', stage: 'D' }])
  expect(names(log.tags)).toEqual(['stage:A', 'stage:D'])
  expect(log.tags.lastClosed!.name).toBe('B')
})

test('Області — закриття завдання: close + task with two open stages: the chain is empty, lastClosed is the task, its report with TASK_CARD', async () => {
  const r = rows()
  const { io, log } = harness(
    reg({ outer: [{ name: 'T', after: mark(r, 0), openedTurn: 0, kind: 'task' }, { name: 'A', after: mark(r, 3), openedTurn: 0 }], stage: { name: 'B', after: mark(r, 6), openedTurn: 0 } }),
    r,
  )
  const text = await tagCall(io, [{ op: 'close', task: true }])
  expect(chainOf(log.tags)).toEqual([])
  expect(log.tags.outer).toBeUndefined()
  expect(log.tags.lastClosed).toEqual({ name: 'T', after: mark(r, 0), end: mark(r, 11), turn: 0, kind: 'task' })
  expect(text).toContain('Task "T" closed: rows #1..#11')
  expect(text).toContain(TASK_CARD)
  expect(text).toContain('Last block "T" (task) #1..#11')
  // one block per request: a single report
  expect(text.split(' closed: ').length).toBe(2)
  // a stage's close report has no card advice
  const stage = harness(reg({ stage: { name: 'S', after: mark(r, 3), openedTurn: 0 } }), r)
  expect(await tagCall(stage.io, [{ op: 'close' }])).not.toContain(TASK_CARD)
})

test('Області — відмови: the ninth region DEPTH_FULL; close task without a task NO_TASK; stage and task together, nested without stage STAGE_FIELDS; a start before the region around it REGION_BOUNDS', async () => {
  const r = rows()
  const deep = Array.from({ length: MAX_DEPTH }, (_, i) => ({ name: `S${i}`, after: mark(r, 3), openedTurn: 0 }))
  const full = harness(reg({ outer: deep.slice(0, -1), stage: deep.at(-1)! }), r)
  expect(await tagCall(full.io, [{ op: 'open', stage: 'X', nested: true }])).toContain('(DEPTH_FULL)')
  expect(chainOf(full.log.tags).length).toBe(MAX_DEPTH)
  // on the same level the deepest stage is replaced: no refusal
  expect(await tagCall(full.io, [{ op: 'open', stage: 'Y' }])).not.toContain('DEPTH_FULL')
  const cases: [Partial<TagRegistry>, unknown, string][] = [
    [{ stage: { name: 'A', after: null, openedTurn: 0 } }, { op: 'close', task: true }, 'NO_TASK'],
    [{}, { op: 'open', stage: 'A', task: 'T' }, 'STAGE_FIELDS'],
    [{}, { op: 'open', task: 'T', nested: true }, 'STAGE_FIELDS'],
    [{}, { op: 'open', stage: 'A', nested: 'yes' }, 'STAGE_FIELDS'],
    [{ stage: { name: 'A', after: null, openedTurn: 0 } }, { op: 'close', task: 'yes' }, 'STAGE_FIELDS'],
    [{}, { op: 'open', task: '' }, 'STAGE_NAME_REQUIRED'],
    [{ stage: { name: 'A', after: mark(r, 6), openedTurn: 0 } }, { op: 'open', stage: 'B', nested: true, index: 4 }, 'REGION_BOUNDS'],
    [{ outer: [{ name: 'T', after: mark(r, 6), openedTurn: 0, kind: 'task' }], stage: { name: 'A', after: mark(r, 8), openedTurn: 0 } }, { op: 'open', stage: 'B', index: 2 }, 'REGION_BOUNDS'],
  ]
  for (const [start, request, code] of cases) {
    const { io, log } = harness(reg(start), r)
    const text = await tagCall(io, [request])
    expect(text).toContain(`(${code})`)
    expect(log.writes).toBe(0)
  }
  // the block the agent did not open starts before the task: the open is
  // refused, and the close after it is skipped rather than closing the task
  const task = { name: 'T', after: mark(r, 6), openedTurn: 0, kind: 'task' as const }
  const old = harness(reg({ stage: task }), r)
  const both = await tagCall(old.io, [{ op: 'open', stage: 'X', index: 3 }, { op: 'close' }])
  expect(both).toContain('(REGION_BOUNDS)')
  expect(both).toContain('(OPEN_REFUSED)')
  expect(old.log.writes).toBe(0)
  // an accepted open clears it: the close after it closes that open
  const fine = harness(reg({ stage: task }), r)
  const ok = await tagCall(fine.io, [{ op: 'open', stage: 'X', index: 3 }, { op: 'open', stage: 'Y', index: 8 }, { op: 'close' }])
  expect(ok).not.toContain('(OPEN_REFUSED)')
  expect(fine.log.tags.lastClosed!.name).toBe('Y')
  expect(fine.log.tags.stage).toEqual(task)
})

test('Завдання лише зовнішнє (05_02): after any sequence of opens and closes only the first region may be a task; the chain stays within MAX_DEPTH', async () => {
  const ops: unknown[] = [
    { op: 'open', stage: 'A' },
    { op: 'open', task: 'T' },
    { op: 'open', stage: 'B', nested: true },
    { op: 'open', task: 'U' },
    { op: 'open', stage: 'C' },
    { op: 'open', stage: 'D', nested: true },
    { op: 'close' },
    { op: 'open', stage: 'E', nested: true },
    { op: 'close', task: true },
    { op: 'open', stage: 'F', nested: true },
    { op: 'open', task: 'V' },
  ]
  const { io, log } = harness(reg())
  for (const op of ops) {
    await tagCall(io, [op])
    const chain = chainOf(log.tags)
    expect(chain.slice(1).every(s => s.kind === undefined)).toBe(true)
    expect(chain.length <= MAX_DEPTH).toBe(true)
    expect(log.tags.outer === undefined || log.tags.outer.length > 0).toBe(true)
  }
  expect(names(log.tags)).toEqual(['task:V'])
})

test('MarkDue — глибина: closing the depth-2 region marks a depth-2 recall at once (after = 1); close + task with open inner regions passes 0 (05_04)', async () => {
  const r = rows()
  const seen: number[] = []
  const two = reg({ outer: [{ name: 'T', after: mark(r, 0), openedTurn: 0, kind: 'task' }], stage: { name: 'A', after: mark(r, 3), openedTurn: 0 } })
  const h = harness(two, r, { markDue: async after => void seen.push(after) })
  await tagCall(h.io, [{ op: 'close' }])
  await tagCall(h.io, [{ op: 'close' }])
  expect(seen).toEqual([1, 0])
  const all = harness(two, r, { markDue: async after => void seen.push(after) })
  seen.length = 0
  // a batch: a nested open, then the task with all inside it closes: the shortest chain left
  await tagCall(all.io, [{ op: 'open', stage: 'B', nested: true }, { op: 'close' }, { op: 'close', task: true }])
  expect(seen).toEqual([0])
  // an open over a stage on the same level closes it: after = the length left
  const same = harness(two, r, { markDue: async after => void seen.push(after) })
  seen.length = 0
  await tagCall(same.io, [{ op: 'open', stage: 'C' }])
  expect(seen).toEqual([1])
  // a nested open closes nothing: no MarkDue
  seen.length = 0
  await tagCall(same.io, [{ op: 'open', stage: 'D', nested: true }])
  expect(seen).toEqual([])
})

test('recallScope: the depth and the deepest name of the chain; none: 0 and ""; unreadable: turn 0', async () => {
  expect(recallScope(okRead(reg({ turn: 4 })))).toEqual({ depth: 0, scope: '', turn: 4 })
  expect(recallScope(okRead(reg({ turn: 4, outer: [{ name: 'T', after: null, openedTurn: 0, kind: 'task' }], stage: { name: 'A', after: null, openedTurn: 1 } })))).toEqual({ depth: 2, scope: 'A', turn: 4 })
  expect(recallScope(unreadableRead())).toEqual({ depth: 0, scope: '', turn: 0 })
})

test('Реєстр чинного мода читається (05_02): without outer and kind, with one stage or none; outer without stage goes; a task deeper than the first reads as a stage; a bad outer is unreadable', async () => {
  const stage = { name: 'A', after: null, openedTurn: 0 }
  const read = (v: object) => parseRegistry(JSON.stringify({ ...EMPTY_REGISTRY, ...v }))
  const one = read({ stage })
  expect(one.state === 'ok' && one.value.stage).toEqual(stage)
  expect(one.state === 'ok' && one.value.outer).toBeUndefined()
  const none = read({})
  expect(none.state === 'ok' && chainOf(none.value)).toEqual([])
  // a mod before phase 5 closed the stage and left outer
  const left = read({ outer: [{ name: 'T', after: null, openedTurn: 0, kind: 'task' }] })
  expect(left.state).toBe('ok')
  expect(left.state === 'ok' && 'outer' in left.value).toBe(false)
  const garbage = read({ outer: 'x' })
  expect(garbage.state).toBe('ok')
  const deeper = read({ outer: [{ ...stage, name: 'S' }, { name: 'T', after: null, openedTurn: 0, kind: 'task' }], stage: { ...stage, kind: 'task' } })
  expect(deeper.state === 'ok' && chainOf(deeper.value).map(s => s.kind)).toEqual([undefined, undefined, undefined])
  const plain = read({ stage: { ...stage, kind: 'stage' }, lastClosed: { name: 'B', after: null, end: null, turn: 0, kind: 'stage' } })
  expect(plain.state === 'ok' && plain.value.stage).toEqual(stage)
  expect(plain.state === 'ok' && plain.value.lastClosed).toEqual({ name: 'B', after: null, end: null, turn: 0 })
  for (const bad of [
    { stage, outer: 'x' },
    { stage, outer: Array.from({ length: MAX_DEPTH }, () => stage) },
    { stage, outer: [{ name: '' }] },
    { stage: { ...stage, kind: 'phase' } },
    { lastClosed: { name: 'B', after: null, end: null, turn: 0, kind: 'phase' } },
  ])
    expect(read(bad).state).toBe('unreadable')
})

test('Ланцюжок у переліку: marks [task ▶ T] and [stage ▶ S]; the header names the chain outer to inner, one region as before', async () => {
  const r = rows()
  const chain = reg({ turn: 3, outer: [{ name: 'T', after: mark(r, 0), openedTurn: 1, kind: 'task' }], stage: { name: 'S', after: mark(r, 6), openedTurn: 2 } })
  const labels = markLabels(r, chain)
  expect(labels.get(1)).toEqual(['[task ▶ T]'])
  expect(labels.get(7)).toEqual(['[stage ▶ S]'])
  const head = telemetryText(await telemetry(r, chain, async () => USAGE))
  expect(head).toContain('Open regions, outer to inner: task "T" open from #1 (opened 2 turn(s) ago), ')
  expect(head).toContain(' ▸ stage "S" open from #7 (opened 1 turn(s) ago), ')
  const task = telemetryText(await telemetry(r, reg({ turn: 3, stage: { name: 'T', after: mark(r, 0), openedTurn: 1, kind: 'task' } }), async () => USAGE))
  expect(task).toContain('Task "T" open from #1 (opened 2 turn(s) ago)')
  const one = telemetryText(await telemetry(r, reg({ turn: 3, stage: { name: 'S', after: mark(r, 6), openedTurn: 2 } }), async () => USAGE))
  expect(one).toContain('Stage "S" open from #7 (opened 1 turn(s) ago)')
})

test('RelocateStageMarks — ланцюжок: the start of every open region moves after an apply', async () => {
  const before = rows()
  const chain = reg({ outer: [{ name: 'T', after: mark(before, 3), openedTurn: 0, kind: 'task' }], stage: { name: 'S', after: mark(before, 9), openedTurn: 0 } })
  const after = [...before.slice(0, 1), ...before.slice(3)]
  const out = relocateStageMarks(chain, before, after, [{ op: 'drop', tool_use_id: 'a' }], [])
  expect(out.outer).toEqual([{ name: 'T', after: mark(after, 1), openedTurn: 0, kind: 'task' }])
  expect(out.stage!.after).toEqual(mark(after, 7))
})

// ---- [SP_CTX_02_11] [SP_CTX_DEC_37] the block that waited for compression

test('context_tag — блок, що чекав: the first open reports it with indexes and WAIT_MOVED before the open; waiting ends; the replacements queued once', async () => {
  const r = rows()
  const waited: ClosedBlock = { name: 'A', after: mark(r, 3), end: mark(r, 8), turn: 1 }
  const { io, log } = harness(reg({ turn: 2, lastClosed: waited, waiting: 'advised' }))
  const text = await tagCall(io, [{ op: 'open', stage: 'B' }])
  expect(log.tags.waiting).toBeUndefined()
  expect(log.tags.lastClosed).toEqual(waited)
  expect(log.tags.stage!.name).toBe('B')
  expect(text).toContain(`You marked stage "A" with ${OPTIMIZE_MARK}; it waited for compression until this call: rows #4..#8,`)
  expect(text).toContain(WAIT_MOVED + ' ' + STAGE_ADVICE)
  expect(text.indexOf('You marked stage "A"')).toBeLessThan(text.indexOf('Stage "B" opened'))
  expect(log.replaces).toBe(1)
  expect(log.listed).toBe('K')
})

test('context_tag — блок, що чекав, і закриття: a close reports the waited block, then the closed stage; the replacements go with the close', async () => {
  const r = rows()
  const waited: ClosedBlock = { name: 'A', after: null, end: mark(r, 3), turn: 1 }
  const { io, log } = harness(reg({ turn: 2, lastClosed: waited, waiting: 'marked', stage: { name: 'B', after: mark(r, 3), openedTurn: 2 } }), r, {
    replace: async () => (log.replaces++, { queued: 2, freed: '~9 tokens' }),
  })
  const text = await tagCall(io, [{ op: 'close' }])
  expect(log.tags.waiting).toBeUndefined()
  expect(log.tags.lastClosed!.name).toBe('B')
  const waitedPart = text.slice(text.indexOf('You marked'), text.indexOf('Stage "B" closed'))
  expect(waitedPart).not.toContain('Replacements from your disposable tags queued')
  expect(text.slice(text.indexOf('Stage "B" closed'))).toContain('Replacements from your disposable tags queued: 2 (~9 tokens freed when this turn ends).')
  expect(log.replaces).toBe(1)
})

test('context_tag — очікування не зняте: a rejected close (NO_STAGE), an add or a failed write keep the block waiting', async () => {
  const waited: ClosedBlock = { name: 'A', after: null, end: null, turn: 1 }
  const start = reg({ turn: 2, lastClosed: waited, waiting: 'marked' })
  const rejected = harness(start)
  const text = await tagCall(rejected.io, [{ op: 'close' }, { op: 'add', kind: 'pin', tool_use_id: 'a' }])
  expect(text).toContain('NO_STAGE')
  expect(rejected.log.tags.waiting).toBe('marked')
  expect(text).not.toContain('You marked')
  expect(rejected.log.replaces).toBe(0)
  const failing = harness(start, rows(), {
    writeTags: async () => {
      throw new Error('disk full')
    },
  })
  const out = await contextTag(failing.io, { tags: [{ op: 'open', stage: 'B' }] }, undefined, undefined, undefined, 'tc')
  expect('code' in out && out.code).toBe('DENIED_REGISTRY_WRITE')
  expect(failing.log.tags.waiting).toBe('marked')
  expect(failing.log.replaces).toBe(0)
})

test('TagRegistry.waiting: marked or advised with lastClosed; another value or none without lastClosed is unreadable', async () => {
  const block: ClosedBlock = { name: 'A', after: null, end: null, turn: 0 }
  expect(parseRegistry(JSON.stringify(reg({ lastClosed: block, waiting: 'marked' }))).state).toBe('ok')
  expect(parseRegistry(JSON.stringify(reg({ lastClosed: block, waiting: 'advised' }))).state).toBe('ok')
  expect(parseRegistry(JSON.stringify({ ...reg({ lastClosed: block }), waiting: 'yes' })).state).toBe('unreadable')
  expect(parseRegistry(JSON.stringify({ ...reg(), waiting: 'marked' })).state).toBe('unreadable')
})

// ---- [SP_CTX_02_29] BlockReport

function blockIO(list: SessionMessage[], tags: TagRegistry, listed: { key?: string } = {}): BlockIO {
  return {
    key: async () => 'K',
    rows: async () => list,
    readTags: async () => okRead(tags),
    media: async () => new Map([['u:c', [{ mediaType: 'image/png', bytes: 2048 }]]]),
    usage: async () => USAGE,
    setListed: key => void (listed.key = key),
  }
}

test('BlockReport — межа індексів: 25 active reviews with reason big in the block name 20 indexes, then "+5 more"; media of the block counted', async () => {
  const list = [prompt('p'), ...Array.from({ length: 25 }, (_, i) => [use(`r${i}`), result(`r${i}`)]).flat(), use('c'), result('c')]
  const reviews: Tag[] = Array.from({ length: 25 }, (_, i) => ({ kind: 'review', reason: 'big', target: { tool_use_id: `r${i}` }, created_turn: 0 }))
  const tags = reg({ tags: [...reviews, { kind: 'disposable', target: { tool_use_id: 'c' }, note: 'n', created_turn: 0 }] })
  const block: ClosedBlock = { name: 'A', after: mark(list, 0), end: mark(list, list.length - 1), turn: 0 }
  const text = await blockReport(blockIO(list, tags), block, { queued: 1, freed: '~3 tokens' })
  const line = text.split('\n').find(l => l.startsWith('Candidates in the block'))!
  expect(line.match(/#\d+/g)!.length).toBe(MAX_BLOCK_INDEXES + 1)
  expect(line).toContain('Candidates in the block: big #1, #3, ')
  expect(line).toContain('+5 more')
  expect(line).toContain('disposable #51')
  expect(text).toContain('1 media (~2KB)')
  expect(text).toContain('Replacements from your disposable tags queued: 1 (~3 tokens freed when this turn ends).')
})

// [SP_CTX_02_13] [SP_CTX_DEC_16] tag replacements alone do not resume the session: the report says so
test('BlockReport — заміни з тегів без продовження: resumes false adds TAGS_STOP after the line; resumes true or unknown adds nothing', async () => {
  const list = [prompt('p'), use('c'), result('c')]
  const tags = reg({ tags: [{ kind: 'disposable', target: { tool_use_id: 'c' }, note: 'n', created_turn: 0 }] })
  const block: ClosedBlock = { name: 'A', after: mark(list, 0), end: mark(list, list.length - 1), turn: 0 }
  const stops = await blockReport(blockIO(list, tags), block, { queued: 1, freed: '~3 tokens', resumes: false })
  expect(stops).toContain(`Replacements from your disposable tags queued: 1 (~3 tokens freed when this turn ends). ${TAGS_STOP}`)
  for (const resumes of [true, undefined]) expect(await blockReport(blockIO(list, tags), block, { queued: 1, freed: '~3 tokens', resumes })).not.toContain(TAGS_STOP)
})

test('BlockReport — без рядків: a lost end says its end row is gone, not "no rows in it."; listedKey stays', async () => {
  const listed: { key?: string } = {}
  const text = await blockReport(blockIO(rows(), reg(), listed), { name: 'A', after: mark(rows(), 3), end: { anchor: 'user||gone', hint: 9 }, turn: 0 })
  expect(text).toContain('Stage "A" closed: its end row is gone; call context_list.')
  expect(text).not.toContain('no rows in it')
  expect(text).not.toContain(STAGE_ADVICE)
  expect(listed.key).toBeUndefined()
})

// ---- [SP_CTX_02_66] ReadyReplacements

test('ReadyReplacements — блок із застарілим читанням: the close report names each outdated or duplicate Read with its ready text, alias and relative path', async () => {
  const list = [prompt('p'), use('a'), result('a'), use('b'), result('b'), use('c'), result('c'), use('d', 'Grep'), result('d')]
  const tags = reg({
    tags: [
      { kind: 'review', reason: 'superseded', target: { tool_use_id: 'a' }, created_turn: 0 },
      { kind: 'review', reason: 'stale', target: { tool_use_id: 'b' }, created_turn: 0 },
      { kind: 'review', reason: 'duplicate', target: { tool_use_id: 'c' }, created_turn: 0 },
      { kind: 'review', reason: 'duplicate', target: { tool_use_id: 'd' }, created_turn: 0 },
    ],
  })
  const io: BlockIO = { ...blockIO(list, tags), readAliases: async () => ({ state: 'ok', value: { next: 46, map: { c45: 'a' } } }), cwd: async () => '/f' }
  const text = await blockReport(io, { name: 'A', after: mark(list, 0), end: mark(list, list.length - 1), turn: 0 })
  const line = text.split('\n').find(l => l.startsWith('Ready replacements'))!
  expect(line).toBe(
    `${READY_HEAD}#1 c45 "Outdated: a was read again later and its content had changed."; #3 b "Outdated: you changed b later."; #5 c "Duplicate: a later read repeated this read of c.".`,
  )
})

test('ReadyReplacements — нічого готового: a big review, a compressed result or a pair outside the block gives no line', async () => {
  const list = [prompt('p'), use('a'), result('a'), use('b'), { role: 'user', text: '', toolUses: [], toolResults: [{ tool_use_id: 'b', text: `${SUMMARIZED_OF}Read b`, isError: false }] } as SessionMessage, use('c'), result('c')]
  const tags = reg({
    tags: [
      { kind: 'review', reason: 'big', target: { tool_use_id: 'a' }, created_turn: 0 },
      { kind: 'review', reason: 'stale', target: { tool_use_id: 'b' }, created_turn: 0 },
      { kind: 'review', reason: 'stale', target: { tool_use_id: 'c' }, created_turn: 0 },
    ],
  })
  expect(readyReplacements(list, tags, 0, 5, indexRows(list), new Map())).toBe('')
  expect(readyReplacements(list, tags, 0, 6, indexRows(list), new Map())).toContain('#5 c "Outdated: you changed /f/c later."')
})

test('ReadyReplacements — 30 застарілих читань: 20 entries, then "+10 more"', async () => {
  const list = [prompt('p'), ...Array.from({ length: 30 }, (_, i) => [use(`r${i}`), result(`r${i}`)]).flat()]
  const tags = reg({ tags: Array.from({ length: 30 }, (_, i): Tag => ({ kind: 'review', reason: 'superseded', target: { tool_use_id: `r${i}` }, created_turn: 0 })) })
  const line = readyReplacements(list, tags, 0, list.length - 1, indexRows(list), new Map())
  expect(line.match(/Outdated:/g)!.length).toBe(MAX_BLOCK_INDEXES)
  expect(line.endsWith('; +10 more.')).toBe(true)
})

// ---- [SP_CTX_02_28] Telemetry

test('Telemetry — рядок Messages / без рядка Messages / ще невідомо / збій / автокомпактизація вимкнена', async () => {
  const r = rows()
  const text = async (u: () => Promise<UsageInfo>) => telemetryText(await telemetry(r, reg(), u))
  expect(await text(async () => USAGE)).toContain('Context: conversation ~12k tokens; fixed part (system prompt, tools, skills, memory) ~70k; window 200k; auto-compaction in ~78k')
  const noRow: UsageInfo = { context: { ...USAGE.context, breakdown: { ...USAGE.context.breakdown!, categories: [{ name: 'Other', tokens: 5, kind: 'used' }] } } }
  expect(await text(async () => noRow)).toContain('Context: last request ~90k tokens, the fixed part (system prompt, tools, skills, memory) included; window 200k; auto-compaction in ~78k')
  expect(await text(async () => ({ context: { tokens: 900, window: 200_000 } }))).toContain('Context: last request ~900 tokens, the fixed part (system prompt, tools, skills, memory) included; window 200k')
  expect(await text(async () => ({ context: { window: 200_000 } }))).toContain('Context: size unknown yet (no model response since the session start or the last compaction); window 200k')
  const failed = await text(async () => {
    throw new Error('no usage')
  })
  expect(failed).toContain('Context: size unavailable (no usage)')
  expect(failed).toContain('No open stage')
  const off: UsageInfo = { context: { ...USAGE.context, breakdown: { ...USAGE.context.breakdown!, autoCompactThreshold: undefined } } }
  expect(await text(async () => off)).toContain('; auto-compaction off')
})

test('Telemetry — stage, blocks and candidates', async () => {
  const r = rows()
  const gone: RowMark = { anchor: 'user||gone', hint: 3 }
  const stage = { name: 'S', after: mark(r, 9), openedTurn: 1 }
  const tags: Tag[] = [
    { kind: 'review', target: { tool_use_id: 'a' }, created_turn: 0 },
    { kind: 'review', target: { tool_use_id: 'b' }, ttl_turns: 9, created_turn: 0 },
    { kind: 'review', target: { tool_use_id: 'c' }, created_turn: 0 },
    { kind: 'disposable', target: { tool_use_id: 'gone' }, note: 'n', created_turn: 0 },
  ]
  const t = async (extra: Partial<TagRegistry>) => telemetryText(await telemetry(r, reg({ turn: 4, tags, ...extra }), async () => USAGE))
  const open = await t({ stage })
  expect(open).toContain('Stage "S" open from #10 (opened 3 turn(s) ago), ~')
  // tags without a reason were written before phase 15: the group "no reason"
  expect(open).toContain('Candidates: review 2 (no reason 2: #1, #7); disposable 0')
  expect(await t({ stage: { ...stage, after: gone } })).toContain('Stage "S" open from #0 (opened 3 turn(s) ago), ~')
  expect(await t({ stage: { ...stage, after: gone } })).toContain('; its start row is gone, so it runs from #0')
  expect(await t({ lastClosed: { name: 'A', after: mark(r, 3), end: mark(r, 9), turn: 0 } })).toContain('Last block "A" #4..#9 (~')
  expect(await t({ lastClosed: { after: mark(r, 3), end: null, turn: 0 } })).toContain('Last block (no stage): it is empty')
  expect(await t({ lastClosed: { name: 'A', after: mark(r, 9), end: mark(r, 3), turn: 0 } })).toContain('Last block "A": it is empty')
  const lostEnd = await t({ lastClosed: { name: 'A', after: mark(r, 3), end: gone, turn: 0 } })
  expect(lostEnd).toContain('Last block "A" from #4: its end row is gone')
  expect(lostEnd).not.toContain('it is empty')
  expect(await t({ lastClosed: { name: 'A', after: gone, end: mark(r, 9), turn: 0 } })).toContain('Last block "A" #0..#9 (~1272 tokens (approx.)); its start row is gone, so it runs from #0')
})

// ---- [SP_CTX_02_01] the listing's marks

test('context_list — останній закритий блок, позначки етапу: [stage ▶], [block ▶ A] .. [block end]; unnamed; lost end; lost start', async () => {
  const r = rows()
  const list = (extra: Partial<TagRegistry>) => listRows(r, 0, 20, new Map(), markLabels(r, reg(extra)))
  const line = (text: string, i: number) => text.split('\n').find(l => l.startsWith(`#${i} `) || l.startsWith(`#${i}!`))!
  const named = list({ lastClosed: { name: 'A', after: mark(r, 3), end: mark(r, 9), turn: 0 }, stage: { name: 'S', after: mark(r, 9), openedTurn: 0 } })
  expect(line(named, 4)).toContain('[block ▶ A]')
  expect(line(named, 9)).toContain('[block end]')
  expect(line(named, 10)).toContain('[stage ▶ S]')
  const unnamed = list({ lastClosed: { after: mark(r, 3), end: mark(r, 9), turn: 0 } })
  expect(line(unnamed, 4)).toContain('[block ▶]')
  const gone: RowMark = { anchor: 'user||gone', hint: 9 }
  const lostEnd = list({ lastClosed: { name: 'A', after: mark(r, 3), end: gone, turn: 0 } })
  expect(line(lostEnd, 4)).toContain('[block ▶ A]')
  const rowLines = (text: string) => text.split('\n').filter(l => l.startsWith('#')).join('\n')
  expect(rowLines(lostEnd)).not.toContain('[block end]')
  const lostStart = list({ lastClosed: { name: 'A', after: gone, end: mark(r, 9), turn: 0 }, stage: { name: 'S', after: gone, openedTurn: 0 } })
  expect(line(lostStart, 0)).toContain('[stage ▶ S]')
  expect(line(lostStart, 0)).toContain('[block ▶ A]')
  expect(line(lostStart, 9)).toContain('[block end]')
  const empty = list({ lastClosed: { name: 'A', after: mark(r, 3), end: null, turn: 0 } })
  expect(rowLines(empty)).not.toContain('[block')
  // marks come before the tags of the row
  const both = markLabels(r, reg({ stage: { name: 'S', after: mark(r, 0), openedTurn: 0 } }))
  for (const [i, l] of tagLabels(r, reg({ tags: [{ kind: 'pin', target: { tool_use_id: 'a' }, created_turn: 0 }] }))) both.set(i, [...(both.get(i) ?? []), ...l])
  expect(line(listRows(r, 0, 5, new Map(), both), 1)).toContain('[stage ▶ S] [pin]')
})

test('context_list — лише телеметрія / порожня розмова: count 0 gives the header and the telemetry, no rows, no next page', async () => {
  const r = rows()
  const text = listRows(r, 0, 0, new Map(), new Map(), new Map(), 'Context: X')
  expect(text.split('\n')).toEqual([expect.stringContaining('13 rows'), 'Context: X'])
  expect(text).not.toContain('Next page')
  expect(listRows([], 0, 5, new Map(), new Map(), new Map(), 'Context: X')).toBe('0 rows.\nContext: X')
  expect(listRows(r, 0, 4, new Map(), new Map(), new Map(), 'Context: X').split('\n')[1]).toBe('Context: X')
})

// ---- [SP_CTX_02_29] WaitingAdvice

test('WaitingAdvice — без індексів: the block name, move on or leave it, ListHint, STAGE_ADVICE; no optimization turn', async () => {
  const a: ClosedBlock = { name: 'A', after: null, end: { anchor: 'user|r:a|', hint: 7 }, turn: 2 }
  const text = waitingAdvice(a)
  expect(text.startsWith(`context-editor: you ended your previous answer with ${OPTIMIZE_MARK}; stage "A" waits for compression.`)).toBe(true)
  expect(text).toContain('If this prompt moves on to the next stage, compress the block in this turn: edits apply when it ends.')
  expect(text).toContain('If it continues that stage, leave the block as it is; opening the next stage with context_tag reports it again.')
  expect(text).toContain(LIST_HINT)
  expect(text).toContain(STAGE_ADVICE)
  expect(text).not.toContain('optimization turn')
  expect(/#\d/.test(text)).toBe(false)
  expect(waitingAdvice({ ...a, name: undefined })).toContain('the last block (no stage) waits for compression.')
  expect(text).not.toContain(TASK_CARD)
  const task = waitingAdvice({ ...a, name: 'T', kind: 'task' })
  expect(task).toContain('task "T" waits for compression.')
  expect(task.endsWith(STAGE_ADVICE + ' ' + TASK_CARD)).toBe(true)
})

test('WaitingAdvice — лише при waiting = marked: adviceFor; AdviseWaiting marked → advised; endWaiting', async () => {
  const block: ClosedBlock = { name: 'A', after: null, end: null, turn: 1 }
  expect(adviceFor(okRead(reg({ lastClosed: block, waiting: 'marked' })))).toBe(waitingAdvice(block))
  expect(adviceFor(okRead(reg({ lastClosed: block, waiting: 'advised' })))).toBeUndefined()
  expect(adviceFor(okRead(reg({ lastClosed: block })))).toBeUndefined()
  expect(adviceFor(unreadableRead('x'))).toBeUndefined()
  expect(adviseWaiting(okRead(reg({ lastClosed: block, waiting: 'marked' })))!.waiting).toBe('advised')
  expect(adviseWaiting(okRead(reg({ lastClosed: block, waiting: 'advised' })))).toBeUndefined()
  const ended = endWaiting(reg({ lastClosed: block, waiting: 'advised' }))!
  expect(ended.block).toEqual(block)
  expect(ended.registry.waiting).toBeUndefined()
  expect(ended.registry.lastClosed).toEqual(block)
  expect(endWaiting(reg({ lastClosed: block }))).toBeUndefined()
})

// ---- [SP_CTX_02_27] SessionIntro

test('SessionIntro — Intro: START_REQUEST until the skill is opened; `first` for the first prompt and after another compaction', async () => {
  expect(introFor(okRead({ ...EMPTY_REGISTRY }))).toEqual({ text: START_REQUEST, first: true })
  expect(introFor(missingRead({ ...EMPTY_REGISTRY }))).toEqual({ text: START_REQUEST, first: true })
  expect(introFor(okRead({ ...EMPTY_REGISTRY, introduced: true }))).toEqual({ text: START_REQUEST, first: false })
  expect(introFor(okRead({ ...EMPTY_REGISTRY, introduced: true, reintroduce: true }))).toEqual({ text: START_REQUEST, first: true })
  expect(introFor(okRead({ ...EMPTY_REGISTRY, introduced: true, guideOpened: true }))).toEqual({ first: false })
  expect(introFor(unreadableRead('x'))).toBeUndefined()
  expect(withIntroduced(okRead({ ...EMPTY_REGISTRY, introduced: true, reintroduce: true }))).toEqual({ ...EMPTY_REGISTRY, introduced: true })
  expect(withIntroduced(okRead({ ...EMPTY_REGISTRY, introduced: true }))).toBeUndefined()
  // [SP_CTX_02_86] the flag: written once, a missing registry made with defaults
  expect(withGuideOpened(missingRead({ ...EMPTY_REGISTRY }))).toEqual({ ...EMPTY_REGISTRY, guideOpened: true })
  expect(withGuideOpened(okRead({ ...EMPTY_REGISTRY, guideOpened: true }))).toBeUndefined()
  expect(withGuideOpened(unreadableRead('x'))).toBeUndefined()
})

test('SessionIntro — START_REQUEST: within its limit; names the skill, the order and the suggestion line', async () => {
  expect(START_REQUEST.length <= START_REQUEST_MAX).toBe(true)
  expect(GUIDE_NAME).toBe(`context-editor:${SKILL}`)
  expect(START_REQUEST).toContain(`open the skill ${GUIDE_NAME} before your first other tool call`)
  expect(START_REQUEST).toContain('tell the person in your reply why and what would make you')
  expect(START_REQUEST).toContain('[context-editor: suggestion]')
})

// ---- [SP_CTX_02_30] DetectOptimize

const HANDOFF: HandoffRequest = { mode: 'transcript', resume: true, resumePrompt: 'go', by: 'agent', state: 'queued', at: 0 }

function longRows(): SessionMessage[] {
  return [prompt('p'), ...Array.from({ length: 10 }, (_, i) => [use(`p${i}`), result(`p${i}`)]).flat()]
}

function detectHarness(tags: Read<TagRegistry>, queue: Read<Queue> = okRead({ ...EMPTY_QUEUE }), over: Partial<DetectIO> = {}) {
  const log = { tags, queue, statuses: [] as string[], toasts: [] as string[], order: [] as string[] }
  const list = longRows()
  const io: DetectIO = {
    ready: async () => true,
    readQueue: async () => log.queue,
    changeQueue: async change => {
      const next = await change(log.queue)
      if (!next) return false
      log.queue = okRead(next)
      log.order.push(next.optimize ? 'optimize' : 'queue')
      return true
    },
    changeTags: async change => {
      const next = await change(log.tags)
      if (!next) return false
      log.tags = okRead(next)
      log.order.push('tags')
      return true
    },
    rows: async () => list,
    status: text => void log.statuses.push(text),
    toast: text => void log.toasts.push(text),
    now: () => 5000,
    ...over,
  }
  return { io, log, list }
}

const answer = `Done.\n\n${OPTIMIZE_MARK}`
const regOf = (h: { log: { tags: Read<TagRegistry> } }) => (h.log.tags.state === 'unreadable' ? undefined : h.log.tags.value)
const queueOf = (h: { log: { queue: Read<Queue> } }) => (h.log.queue.state === 'unreadable' ? undefined : h.log.queue.value)

test('DetectOptimize — мітка з відкритим етапом: the stage closes at the end of the turn (#20) and waits; the queue is not written', async () => {
  const h = detectHarness(okRead(reg({ turn: 6, stage: { name: 'S', after: null, openedTurn: 2 } })))
  expect(await detectOptimize(h.io, { aborted: false, answer })).toBe('waiting')
  expect(regOf(h)!.lastClosed).toEqual({ name: 'S', after: null, end: mark(h.list, 20), turn: 6 })
  expect(regOf(h)!.waiting).toBe('marked')
  expect(regOf(h)!.stage).toBeUndefined()
  // мітка не ставить замін і не пише черги ([SP_CTX_DEC_37])
  expect(queueOf(h)!.optimize).toBe(false)
  expect(h.log.order).toEqual(['tags'])
})

test('DetectOptimize — мітка в ланцюжку: only the deepest region closes and waits; the task around it stays open; MarkDue with the length left', async () => {
  const seen: number[] = []
  const start = reg({ turn: 6, outer: [{ name: 'T', after: null, openedTurn: 1, kind: 'task' }], stage: { name: 'S', after: null, openedTurn: 2 } })
  const h = detectHarness(okRead(start), undefined, { markDue: async after => void seen.push(after) })
  expect(await detectOptimize(h.io, { aborted: false, answer })).toBe('waiting')
  expect(regOf(h)!.lastClosed).toEqual({ name: 'S', after: null, end: mark(h.list, 20), turn: 6 })
  expect(regOf(h)!.stage).toEqual({ name: 'T', after: null, openedTurn: 1, kind: 'task' })
  expect(regOf(h)!.outer).toBeUndefined()
  expect(seen).toEqual([1])
  // the task alone: it closes as a task block
  const t = detectHarness(okRead(reg({ turn: 7, stage: { name: 'T', after: null, openedTurn: 1, kind: 'task' } })), undefined, { markDue: async after => void seen.push(after) })
  await detectOptimize(t.io, { aborted: false, answer })
  expect(regOf(t)!.lastClosed).toEqual({ name: 'T', after: null, end: mark(t.list, 20), turn: 7, kind: 'task' })
  expect(seen).toEqual([1, 0])
  // a second mark while the stage's block waits: the task around it holds the
  // block, so the block grows and the task stays open
  const list = longRows()
  const waited = { name: 'S', after: mark(list, 4), end: mark(list, 8), turn: 6 }
  const again = detectHarness(okRead(reg({ turn: 7, lastClosed: waited, waiting: 'advised', stage: { name: 'T', after: mark(list, 2), openedTurn: 1, kind: 'task' } })))
  expect(await detectOptimize(again.io, { aborted: false, answer })).toBe('waiting')
  expect(regOf(again)!.lastClosed).toEqual({ name: 'S', after: mark(list, 4), end: mark(list, 20), turn: 7 })
  expect(regOf(again)!.stage).toEqual({ name: 'T', after: mark(list, 2), openedTurn: 1, kind: 'task' })
})

test('DetectOptimize — друга мітка зливає блоки: the waiting start, the new end; its name without a stage, unnamed over a stage', async () => {
  const list = longRows()
  const waited = { name: 'A', after: mark(list, 4), end: mark(list, 8), turn: 2 }
  const plain = detectHarness(okRead(reg({ turn: 3, lastClosed: waited, waiting: 'advised' })))
  expect(await detectOptimize(plain.io, { aborted: false, answer })).toBe('waiting')
  expect(regOf(plain)!.lastClosed).toEqual({ name: 'A', after: mark(list, 4), end: mark(list, 20), turn: 3 })
  expect(regOf(plain)!.waiting).toBe('marked')
  const staged = detectHarness(okRead(reg({ turn: 3, lastClosed: waited, waiting: 'marked', stage: { name: 'B', after: mark(list, 10), openedTurn: 3 } })))
  await detectOptimize(staged.io, { aborted: false, answer })
  expect(regOf(staged)!.lastClosed).toEqual({ after: mark(list, 4), end: mark(list, 20), turn: 3 })
  expect(regOf(staged)!.stage).toBeUndefined()
  expect(regOf(staged)!.waiting).toBe('marked')
})

test('DetectOptimize — без етапу / перший блок: an unnamed block from the previous end (#8) or from the head', async () => {
  const list = longRows()
  const after8 = detectHarness(okRead(reg({ turn: 3, lastClosed: { name: 'A', after: null, end: mark(list, 8), turn: 1 } })))
  await detectOptimize(after8.io, { aborted: false, answer })
  expect(regOf(after8)!.lastClosed).toEqual({ after: mark(list, 8), end: mark(list, 20), turn: 3 })
  const first = detectHarness(missingRead(reg()))
  await detectOptimize(first.io, { aborted: false, answer })
  expect(regOf(first)!.lastClosed).toEqual({ after: null, end: mark(list, 20), turn: 0 })
})

test('DetectOptimize — закрито інструментом у цьому ході: lastClosed and the new stage stay; that block waits', async () => {
  const list = longRows()
  const start = reg({ turn: 4, lastClosed: { name: 'A', after: null, end: mark(list, 8), turn: 4 }, stage: { name: 'B', after: mark(list, 8), openedTurn: 4 } })
  const h = detectHarness(okRead(start))
  expect(await detectOptimize(h.io, { aborted: false, answer })).toBe('waiting')
  expect(regOf(h)!.lastClosed).toEqual(start.lastClosed)
  expect(regOf(h)!.stage).toEqual(start.stage)
  expect(regOf(h)!.waiting).toBe('marked')
  expect(queueOf(h)!.optimize).toBe(false)
})

test('DetectOptimize — the mark only as the last line, verbatim', async () => {
  const hasOptimizeMark = (a: string) => parseTrailers(a).signals.some(s => s.kind === 'optimize')
  expect(hasOptimizeMark('text\n\n  [context-editor: optimize]  \n\n')).toBe(true)
  for (const no of [
    'x\n[context-editor:optimize]',
    'x\n[Context-Editor: optimize]',
    'put [context-editor: optimize] on the last line\nmore',
    'x\nsee [context-editor: optimize]',
    '',
  ])
    expect(hasOptimizeMark(no)).toBe(false)
  const h = detectHarness(okRead(reg()))
  expect(await detectOptimize(h.io, { aborted: false, answer: 'put [context-editor: optimize] on the last line\nok' })).toBe('none')
  expect(h.log.order).toEqual([])
})

test('DetectOptimize — ігнорується: handoff / unreadable queue / aborted / no storage; status lines', async () => {
  const handoff = detectHarness(okRead(reg()), okRead({ ...EMPTY_QUEUE, handoff: HANDOFF }))
  expect(await detectOptimize(handoff.io, { aborted: false, answer })).toBe('handoff')
  expect(handoff.log.statuses).toEqual(['context-editor: optimization mark ignored: a handoff is pending'])
  expect(handoff.log.order).toEqual([])
  const unread = detectHarness(okRead(reg()), unreadableRead('x'))
  expect(await detectOptimize(unread.io, { aborted: false, answer })).toBe('queue-unreadable')
  expect(unread.log.statuses).toEqual(['context-editor: optimization mark ignored: the queue is unreadable'])
  const aborted = detectHarness(okRead(reg()))
  expect(await detectOptimize(aborted.io, { aborted: true, answer })).toBe('none')
  expect(aborted.log.order).toEqual([])
  const down = detectHarness(okRead(reg()), undefined, { ready: async () => false })
  expect(await detectOptimize(down.io, { aborted: false, answer })).toBe('no-storage')
  expect(down.log.statuses).toEqual(['context-editor: optimization mark ignored: storage unavailable'])
})

test('DetectOptimize — MARK_REGISTRY_UNREADABLE: unreadable or unwritable registry: no block, nothing waits', async () => {
  const unread = detectHarness(unreadableRead('x'))
  expect(await detectOptimize(unread.io, { aborted: false, answer })).toBe('registry-unreadable')
  expect(queueOf(unread)!.optimize).toBe(false)
  expect(unread.log.statuses[0]).toContain('the tag registry is unreadable')
  const unwritten = detectHarness(okRead(reg()), undefined, {
    changeTags: async () => {
      throw new Error('disk full')
    },
  })
  expect(await detectOptimize(unwritten.io, { aborted: false, answer })).toBe('registry-unreadable')
  expect(unwritten.log.statuses).toEqual(['context-editor: optimization mark ignored: disk full'])
})

test('DetectOptimize — запобіжник петлі: after the /compact compression prompt the mark is ignored; the flag goes down in all three cases', async () => {
  // the mark itself: in-optimization; no mark, or an aborted turn: none
  for (const [ans, aborted, expected] of [
    [answer, false, 'in-optimization'],
    ['no mark', false, 'none'],
    [answer, true, 'none'],
  ] as [string, boolean, string][]) {
    const h = detectHarness(okRead(reg({ stage: { name: 'S', after: null, openedTurn: 0 } })), okRead({ ...EMPTY_QUEUE, optimizePrompted: true }))
    const out = await detectOptimize(h.io, { aborted, answer: ans })
    expect(out).toBe(expected)
    expect(h.log.statuses).toEqual([])
    expect(queueOf(h)!.optimizePrompted).toBe(false)
    expect(queueOf(h)!.optimize).toBe(false)
    expect(regOf(h)!.stage!.name).toBe('S')
    expect(regOf(h)!.lastClosed).toBeUndefined()
  }
})

// ---- [SP_FOLD_02_06] the trailers at the end of the turn

const T_OPEN = { name: 'T', after: null, openedTurn: 1, kind: 'task' as const }
const CLOSE = '[context-editor: close]'
const noteOf = (text: string) => `[context-editor: note ${text}]`
// the rows of a turn whose last row is the final answer (#21)
const answered = (text: string) => [...longRows(), reply(text)]

test('Вставки — `optimize` і `close` разом: the region closes and waits; `close` does not run; MarkDue once', async () => {
  const seen: number[] = []
  const h = detectHarness(okRead(reg({ turn: 6, outer: [T_OPEN], stage: { name: 'S', after: null, openedTurn: 2 } })), undefined, { markDue: async after => void seen.push(after) })
  expect(await detectOptimize(h.io, { aborted: false, answer: `Done.\n${CLOSE}\n${OPTIMIZE_MARK}` })).toBe('waiting')
  expect(regOf(h)!.lastClosed).toEqual({ name: 'S', after: null, end: mark(h.list, 20), turn: 6 })
  expect(regOf(h)!.waiting).toBe('marked')
  expect(regOf(h)!.stage).toEqual(T_OPEN)
  expect(seen).toEqual([1])
  expect(h.log.statuses).toEqual([])
})

test('Вставки — два `close`: of a chain of three one region is left; the block is the outer one closed, to the end of the turn; nothing waits', async () => {
  const seen: number[] = []
  const list = longRows()
  const start = reg({ turn: 6, outer: [T_OPEN, { name: 'S1', after: mark(list, 2), openedTurn: 2 }], stage: { name: 'S2', after: mark(list, 6), openedTurn: 3 } })
  const h = detectHarness(okRead(start), undefined, { markDue: async after => void seen.push(after) })
  expect(await detectOptimize(h.io, { aborted: false, answer: `Done.\n${CLOSE}\n${CLOSE}` })).toBe('trailers')
  expect(regOf(h)!.stage).toEqual(T_OPEN)
  expect(regOf(h)!.outer).toBeUndefined()
  expect(regOf(h)!.lastClosed).toEqual({ name: 'S1', after: mark(list, 2), end: mark(h.list, 20), turn: 6 })
  expect(regOf(h)!.waiting).toBeUndefined()
  expect(seen).toEqual([1])
  // more closes than regions: the whole chain closes, the task as a task block
  const all = detectHarness(okRead(start), undefined, { markDue: async after => void seen.push(after) })
  await detectOptimize(all.io, { aborted: false, answer: [CLOSE, CLOSE, CLOSE, CLOSE].join('\n') })
  expect(chainOf(regOf(all)!)).toEqual([])
  expect(regOf(all)!.lastClosed).toEqual({ name: 'T', after: null, end: mark(all.list, 20), turn: 6, kind: 'task' })
  expect(seen).toEqual([1, 0])
})

test('Вставки — `close` при блоці, що чекає: the wait ends as when the tool closes; the new block does not wait; nothing is queued', async () => {
  const list = longRows()
  const waited = { name: 'A', after: null, end: mark(list, 4), turn: 4 }
  const h = detectHarness(okRead(reg({ turn: 6, lastClosed: waited, waiting: 'marked', stage: { name: 'B', after: mark(list, 4), openedTurn: 5 } })))
  expect(await detectOptimize(h.io, { aborted: false, answer: `ok\n${CLOSE}` })).toBe('trailers')
  expect(regOf(h)!.lastClosed).toEqual({ name: 'B', after: mark(list, 4), end: mark(h.list, 20), turn: 6 })
  expect(regOf(h)!.waiting).toBeUndefined()
  expect(h.log.order).toEqual(['tags'])
})

test('Вставки — нотатка на рядку відповіді: the note targets the row of the final answer; the region stays open', async () => {
  const list = answered(`Done.\n${noteOf('the fix is in parse.py:78')}`)
  const h = detectHarness(okRead(reg({ turn: 6, nextNote: 3, stage: { name: 'S', after: null, openedTurn: 2 } })), undefined, { rows: async () => list })
  expect(await detectOptimize(h.io, { aborted: false, answer: `Done.\n${noteOf('the fix is in parse.py:78')}` })).toBe('trailers')
  expect(regOf(h)!.notes).toEqual([{ id: 'n3', target: { anchor: fingerprint(list[21]!), hint: 21 }, text: 'the fix is in parse.py:78', createdTurn: 6 }])
  expect(regOf(h)!.nextNote).toBe(4)
  expect(regOf(h)!.stage!.name).toBe('S')
  expect(h.log.statuses).toEqual([])
})

test('Вставки — нерозпізнане й невдала нотатка: status lines for the person in one line; the other signals run', async () => {
  const full = Array.from({ length: MAX_NOTES }, (_, i) => ({ id: `n${i + 1}`, target: { tool_use_id: 'p0' }, text: 'x', createdTurn: 0 }))
  const answer = `Done.\n[context-editor: foo]\n${noteOf('keep this')}\n${CLOSE}`
  const h = detectHarness(okRead(reg({ turn: 6, notes: full, nextNote: MAX_NOTES + 1, stage: { name: 'S', after: null, openedTurn: 2 } })), undefined, { rows: async () => answered(answer) })
  expect(await detectOptimize(h.io, { aborted: false, answer })).toBe('trailers')
  expect(h.log.statuses.length).toBe(1)
  expect(h.log.statuses[0]!.startsWith('context-editor: trailer ignored: [context-editor: foo]; trailer note not saved: the registry is full')).toBe(true)
  expect(h.log.statuses[0]).toContain('(NOTES_FULL)')
  expect(h.log.statuses[0]).not.toContain('remove notes')
  expect(regOf(h)!.notes.length).toBe(MAX_NOTES)
  // the close ran
  expect(regOf(h)!.stage).toBeUndefined()
  expect(regOf(h)!.lastClosed!.name).toBe('S')
  // the answer is not among the rows: the note is not saved, said so
  const lost = detectHarness(okRead(reg({ turn: 6 })))
  expect(await detectOptimize(lost.io, { aborted: false, answer: `x\n${noteOf('n')}` })).toBe('trailers')
  expect(lost.log.statuses).toEqual(['context-editor: trailer note not saved: the row of the answer was not found'])
  expect(lost.log.order).toEqual([])
  // only unknown lines: the status, nothing else
  const odd = detectHarness(okRead(reg({ turn: 6 })))
  expect(await detectOptimize(odd.io, { aborted: false, answer: 'x\n[context-editor: Optimize]' })).toBe('none')
  expect(odd.log.statuses).toEqual(['context-editor: trailer ignored: [context-editor: Optimize]'])
  expect(odd.log.order).toEqual([])
})

test('Вставки — відмови: no storage / unreadable registry name every signal left; a mark ignored for a handoff still saves the note', async () => {
  const both = `x\n${noteOf('n')}\n${CLOSE}`
  const down = detectHarness(okRead(reg()), undefined, { ready: async () => false })
  expect(await detectOptimize(down.io, { aborted: false, answer: both })).toBe('no-storage')
  expect(down.log.statuses).toEqual(['context-editor: trailer close ignored: storage unavailable; trailer note not saved: storage unavailable'])
  const unread = detectHarness(unreadableRead('x'))
  expect(await detectOptimize(unread.io, { aborted: false, answer: both })).toBe('registry-unreadable')
  expect(unread.log.statuses).toEqual(['context-editor: trailer close ignored: the tag registry is unreadable; trailer note not saved: the tag registry is unreadable'])
  const text = `x\n${noteOf('n')}\n${OPTIMIZE_MARK}`
  const handoff = detectHarness(okRead(reg({ turn: 6, stage: { name: 'S', after: null, openedTurn: 2 } })), okRead({ ...EMPTY_QUEUE, handoff: HANDOFF }), { rows: async () => answered(text) })
  expect(await detectOptimize(handoff.io, { aborted: false, answer: text })).toBe('handoff')
  expect(handoff.log.statuses).toEqual(['context-editor: optimization mark ignored: a handoff is pending'])
  expect(regOf(handoff)!.notes.map(n => n.text)).toEqual(['n'])
  expect(regOf(handoff)!.stage!.name).toBe('S')
})

test('MarkDue — без області: `optimize` without an open region marks the recalls of depth 0 due; `close` changes nothing', async () => {
  const seen: number[] = []
  const opt = detectHarness(okRead(reg({ turn: 6 })), undefined, { markDue: async after => void seen.push(after) })
  expect(await detectOptimize(opt.io, { aborted: false, answer: `x\n${OPTIMIZE_MARK}` })).toBe('waiting')
  expect(seen).toEqual([0])
  const close = detectHarness(okRead(reg({ turn: 6 })), undefined, { markDue: async after => void seen.push(after) })
  expect(await detectOptimize(close.io, { aborted: false, answer: `x\n${CLOSE}` })).toBe('trailers')
  expect(seen).toEqual([0])
  expect(close.log.order).toEqual([])
  expect(close.log.statuses).toEqual([])
})

test('Вставки — межові випадки: CRLF, aborted, failed write or read, unreadable queue, close while a block waits without a region, a long unknown line', async () => {
  const S = { name: 'S', after: null, openedTurn: 2 }
  // CRLF line ends read as LF
  const crlf = `Done.\r\n${noteOf('n')}\r\n${CLOSE}\r\n`
  const c = detectHarness(okRead(reg({ turn: 6, stage: S })), undefined, { rows: async () => answered(crlf) })
  expect(await detectOptimize(c.io, { aborted: false, answer: crlf })).toBe('trailers')
  expect(regOf(c)!.stage).toBeUndefined()
  expect(regOf(c)!.notes.map(n => n.text)).toEqual(['n'])
  // an aborted turn runs no trailer, says nothing
  const both = `x\n${noteOf('n')}\n${CLOSE}`
  const ab = detectHarness(okRead(reg({ turn: 6, stage: S })), undefined, { rows: async () => answered(both) })
  expect(await detectOptimize(ab.io, { aborted: true, answer: both })).toBe('none')
  expect(regOf(ab)!.stage!.name).toBe('S')
  expect(ab.log.order).toEqual([])
  expect(ab.log.statuses).toEqual([])
  // the registry write fails: every signal left is named with the error
  const wr = detectHarness(okRead(reg({ turn: 6, stage: S })), undefined, { rows: async () => answered(both), changeTags: async () => { throw new Error('disk full') } })
  expect(await detectOptimize(wr.io, { aborted: false, answer: both })).toBe('registry-unreadable')
  expect(wr.log.statuses).toEqual(['context-editor: trailer close ignored: disk full; trailer note not saved: disk full'])
  // the read of the conversation fails: the same status line, not silence
  const rd = detectHarness(okRead(reg({ turn: 6, stage: S })), undefined, { rows: async () => { throw new Error('no rows') } })
  expect(await detectOptimize(rd.io, { aborted: false, answer: both })).toBe('registry-unreadable')
  expect(rd.log.statuses).toEqual(['context-editor: trailer close ignored: no rows; trailer note not saved: no rows'])
  expect(regOf(rd)!.stage!.name).toBe('S')
  // an unreadable queue stops the mark, not the note of the same answer
  const text = `x\n${noteOf('n')}\n${OPTIMIZE_MARK}`
  const q = detectHarness(okRead(reg({ turn: 6, stage: S })), unreadableRead('x'), { rows: async () => answered(text) })
  expect(await detectOptimize(q.io, { aborted: false, answer: text })).toBe('queue-unreadable')
  expect(q.log.statuses).toEqual(['context-editor: optimization mark ignored: the queue is unreadable'])
  expect(regOf(q)!.notes.map(n => n.text)).toEqual(['n'])
  expect(regOf(q)!.stage!.name).toBe('S')
  // `close` with no open region while a block waits: nothing closes, the wait stays
  const list = longRows()
  const waited = { name: 'A', after: null, end: mark(list, 4), turn: 4 }
  const w = detectHarness(okRead(reg({ turn: 6, lastClosed: waited, waiting: 'marked' })))
  expect(await detectOptimize(w.io, { aborted: false, answer: `ok\n${CLOSE}` })).toBe('trailers')
  expect(regOf(w)!.waiting).toBe('marked')
  expect(regOf(w)!.lastClosed).toEqual(waited)
  expect(w.log.order).toEqual([])
  // a long unknown line is cut in the person's status line; a full registry's reason has no advice for the agent
  const long = `x\n[context-editor: ${'y'.repeat(200)}]`
  const l = detectHarness(okRead(reg({ turn: 6 })))
  expect(await detectOptimize(l.io, { aborted: false, answer: long })).toBe('none')
  expect(l.log.statuses[0]).toBe(`context-editor: trailer ignored: [context-editor: ${'y'.repeat(TRAILER_ECHO - 17)}…`)
})

test('Вставки не запускають застосування (05_02): a turn with trailers only leaves the empty queue as it was', async () => {
  const answer = `Done.\n${noteOf('n')}\n${CLOSE}`
  const h = detectHarness(okRead(reg({ turn: 6, stage: { name: 'S', after: null, openedTurn: 2 } })), undefined, { rows: async () => answered(answer) })
  expect(await detectOptimize(h.io, { aborted: false, answer })).toBe('trailers')
  expect(queueOf(h)).toEqual({ ...EMPTY_QUEUE })
  expect(h.log.order).toEqual(['tags'])
})

test('Вставка в ході оптимізації після /compact (05_04): not run; the region stays open; no status', async () => {
  const answer = `Done.\n${noteOf('n')}\n${CLOSE}`
  const h = detectHarness(okRead(reg({ stage: { name: 'S', after: null, openedTurn: 0 } })), okRead({ ...EMPTY_QUEUE, optimizePrompted: true }), { rows: async () => answered(answer) })
  expect(await detectOptimize(h.io, { aborted: false, answer })).toBe('in-optimization')
  expect(regOf(h)!.stage!.name).toBe('S')
  expect(regOf(h)!.notes).toEqual([])
  expect(h.log.statuses).toEqual([])
})

test('markClose: a lost stage start becomes null; a lost lastClosed.end stays as the next block start', async () => {
  const list = longRows()
  const gone: RowMark = { anchor: 'user||gone', hint: 2 }
  const out = markClose(reg({ turn: 1, lastClosed: { after: gone, end: gone, turn: 0 } }), list)
  expect(out.lastClosed).toEqual({ after: gone, end: mark(list, 20), turn: 1 })
  const staged = markClose(reg({ turn: 1, stage: { name: 'S', after: gone, openedTurn: 0 } }), list)
  expect(staged.lastClosed).toEqual({ name: 'S', after: null, end: mark(list, 20), turn: 1 })
  // [SP_FOLD_01_04] an inner region whose start is lost starts with the region
  // around it, never at the head before it: the block, the marks, the header
  const task = { name: 'T', after: mark(list, 4), openedTurn: 0, kind: 'task' as const }
  const chained = reg({ turn: 1, outer: [task], stage: { name: 'S', after: gone, openedTurn: 0 } })
  expect(markClose(chained, list).lastClosed).toEqual({ name: 'S', after: mark(list, 4), end: mark(list, 20), turn: 1 })
  expect(markLabels(list, chained).get(5)).toEqual(['[task ▶ T]', '[stage ▶ S]'])
  expect(markLabels(list, chained).get(0)).toBeUndefined()
  const head = telemetryText(await telemetry(list, chained, async () => USAGE))
  expect(head).toContain('stage "S" open from #5 (opened 1 turn(s) ago)')
  expect(head).toContain('its start row is gone, so it runs from #5')
  // [SP_CTX_02_03] BlockBounds: a region that starts on the result of a call left before it (#6, the result of p2) gives a block from the row after
  const beside = reg({ turn: 1, stage: { name: 'S', after: mark(list, 5), openedTurn: 0 } })
  expect(markClose(beside, list).lastClosed).toEqual({ name: 'S', after: mark(list, 6), end: mark(list, 20), turn: 1 })
})

// ---- [SP_CTX_02_14] RelocateMark (RebindTags of the stage marks)

// An apply as HandleCompaction runs it: ApplyEdits, DropOwnCalls, Produced.
function apply(before: SessionMessage[], raw: unknown[]) {
  const edits = prepare(before, raw).queued
  const applied = applyEdits(before, edits, '/s/1.json')
  const after = dropOwnCalls(applied.rows)
  const produced = producedRows(after, applied.made)
  const names = new Set(applied.report.applied)
  const done = edits.filter(e => names.has(describeEdit(e)))
  return { after, produced, done, edits }
}
const relocate = (before: SessionMessage[], r: TagRegistry, x: ReturnType<typeof apply>, carried: string[] = []) =>
  relocateStageMarks(rebindTags(r, before, x.after, x.done, x.edits), before, x.after, x.done, x.produced, carried)

test('RelocateMark — межу вже загублено: a mark not found in the rows before the apply, or the head (null), stays null after it', async () => {
  const before = [prompt('p'), use('a'), result('a', 'x'.repeat(100)), reply('s'), reply('t')]
  const x = apply(before, [{ op: 'summarize', tool_use_id: 'a', summary: 'A' }])
  expect(relocateMark({ anchor: 'assistant||gone', hint: 3 }, before, x.after, x.done, x.produced, new Set([1, 2]))).toBe(null)
  expect(relocateMark(null, before, x.after, x.done, x.produced, new Set([1, 2]))).toBe(null)
  // the same lost mark through relocateStageMarks: stage.after becomes the head
  const out = relocate(before, reg({ stage: { name: 'S', after: { anchor: 'assistant||gone', hint: 3 }, openedTurn: 0 } }), x)
  expect(out.stage!.after).toBe(null)
})

test('RebindTags — межа після перегляду: after the context_list result (#7); DropOwnCalls drops #6, #7: the mark goes to #5 with its new index', async () => {
  const before = [prompt('p'), use('a'), result('a', 'x'.repeat(100)), reply('s'), reply('t'), reply('text'), use('l', 'mcp__context-editor__context_list'), result('l'), reply('next')]
  const x = apply(before, [{ op: 'summarize', tool_use_id: 'a', summary: 'A' }])
  const out = relocate(before, reg({ stage: { name: 'S', after: mark(before, 7), openedTurn: 0 } }), x)
  expect(out.stage!.after).toEqual({ anchor: fingerprint(before[5]!), hint: 5 })
  expect(out.stage!.after).toEqual(mark(x.after, 5))
})

test('RebindTags — межа на переписаному рядку / на згорнутому діапазоні: the mark goes to the made row (report.produced)', async () => {
  const before = rows()
  const rw = apply(before, [{ op: 'rewrite', index: 9, text: 'found it' }])
  const out = relocate(before, reg({ lastClosed: { name: 'A', after: mark(before, 3), end: mark(before, 9), turn: 0 } }), rw)
  expect(out.lastClosed!.end).toEqual(mark(rw.after, 9))
  expect(rw.after[9]!.text).toContain('rewrite call replaced the text of this row')
  const co = apply(before, [{ op: 'collapse', from_index: 4, to_index: 7 + 1, summary: 'S' }])
  const moved = relocate(before, reg({ stage: { name: 'S', after: mark(before, 6), openedTurn: 0 } }), co)
  // the carrier's result row
  expect(moved.stage!.after).toEqual(mark(co.after, 5))
  expect(co.after[5]!.toolResults![0]!.text).toContain(') with your own note')
})

test('RebindTags — закриття, стискання і новий етап: the result row of the last pair of A (#11), summarized: both marks on the FreshId result row', async () => {
  const before = rows()
  const x = apply(before, [{ op: 'summarize', tool_use_id: 'd', summary: 'D' }])
  const out = relocate(before, reg({ lastClosed: { name: 'A', after: mark(before, 3), end: mark(before, 11), turn: 0 }, stage: { name: 'B', after: mark(before, 11), openedTurn: 0 } }), x)
  expect(out.lastClosed!.end).toEqual(mark(x.after, 11))
  expect(out.stage!.after).toEqual(mark(x.after, 11))
  expect(x.after[11]!.toolResults![0]!.tool_use_id).toContain('d_ce')
})

test('RebindTags — найпізніший створений рядок / спільний рядок результатів: the mark on the made row with the largest index', async () => {
  const par: SessionMessage = { role: 'assistant', text: '', toolUses: [{ tool_use_id: 'a', tool: 'Read', input: {} }, { tool_use_id: 'b', tool: 'Read', input: {} }] }
  const before = [prompt('p'), par, result('a'), reply('mid'), result('b'), reply('end')]
  const x = apply(before, [
    { op: 'summarize', tool_use_id: 'a', summary: 'A' },
    { op: 'summarize', tool_use_id: 'b', summary: 'B' },
  ])
  expect(x.produced.map(p => p.index).sort()).toEqual([2, 4])
  const out = relocate(before, reg({ lastClosed: { after: null, end: mark(before, 1), turn: 0 } }), x)
  expect(out.lastClosed!.end).toEqual(mark(x.after, 4))
  const shared: SessionMessage = { role: 'user', text: '', toolUses: [], toolResults: [{ tool_use_id: 'a', text: 'A0', isError: false }, { tool_use_id: 'b', text: 'B0', isError: false }] }
  const before2 = [prompt('p'), par, shared, reply('end')]
  const y = apply(before2, [
    { op: 'summarize', tool_use_id: 'a', summary: 'A' },
    { op: 'summarize', tool_use_id: 'b', summary: 'B' },
  ])
  expect(y.produced.length).toBe(2)
  const out2 = relocate(before2, reg({ lastClosed: { after: null, end: mark(before2, 2), turn: 0 } }), y)
  expect(out2.lastClosed!.end).toEqual(mark(y.after, 2))
})

test('RebindTags — межа на прибраній парі / без попередників / на перезібраному рядку', async () => {
  const before = rows()
  const x = apply(before, [{ op: 'drop', tool_use_id: 'c' }])
  const out = relocate(before, reg({ stage: { name: 'S', after: mark(before, 8), openedTurn: 0 } }), x)
  expect(out.stage!.after).toEqual(mark(x.after, 6))
  const first = [use('x'), result('x'), reply('a'), reply('b')]
  const y = apply(first, [{ op: 'drop', tool_use_id: 'x' }])
  expect(relocate(first, reg({ stage: { name: 'S', after: mark(first, 1), openedTurn: 0 } }), y).stage!.after).toBe(null)
  // a row rebuilt with the same content keeps the mark, with its new index
  const withHandle = [prompt('p'), { ...reply('kept'), handle: 'h' }, use('a'), result('a', 'x'.repeat(100))]
  const z = apply(withHandle, [{ op: 'summarize', tool_use_id: 'a', summary: 'A' }])
  expect(z.after[1]!.handle).toBeUndefined()
  expect(relocate(withHandle, reg({ stage: { name: 'S', after: mark(withHandle, 1), openedTurn: 0 } }), z).stage!.after).toEqual(mark(z.after, 1))
})

test('RebindTags — засів з CarryNote: a mark on a result row the seed extended moves to the nearest earlier unchanged row', async () => {
  const before = rows()
  const seeded = before.map(r => (r.toolResults?.[0]?.tool_use_id === 'c' ? { ...r, toolResults: [{ tool_use_id: 'c', text: 'out c\n\n[context-editor] media carried as files', isError: false }] } : r))
  const x = { after: seeded, produced: [], done: [] as QueuedEdit[], edits: [] as QueuedEdit[] }
  const out = relocate(before, reg({ stage: { name: 'S', after: mark(before, 8), openedTurn: 0 } }), x, ['c'])
  expect(out.stage!.after).toEqual(mark(seeded, 7))
})

test('Межі етапів — розрізняльні рядки (05_02): every mark after an apply is null or names a distinctive row', async () => {
  const before = [prompt('p'), use('a'), result('a'), think(), use('b'), result('b'), reply('x')]
  const x = apply(before, [{ op: 'summarize', tool_use_id: 'b', summary: 'B' }])
  const out = relocate(before, reg({ stage: { name: 'S', after: mark(before, 5), openedTurn: 0 }, lastClosed: { after: mark(before, 2), end: mark(before, 5), turn: 0 } }), x)
  for (const m of [out.stage!.after, out.lastClosed!.after, out.lastClosed!.end]) {
    expect(m === null || !/^[a-z]+\|\|$/.test(m.anchor)).toBe(true)
  }
})

// [SP_CTX_02_28] live verify of phase 14, D2
test('Telemetry — щойно після компактизації: tokens still the request before it, but no API usage in the live window: size unknown yet, not a stale Messages row', async () => {
  const stale: UsageInfo = { context: { ...USAGE.context, breakdown: { ...USAGE.context.breakdown!, apiUsage: null, categories: [{ name: MESSAGES_ROW, tokens: 15, kind: 'used' }] } } }
  const text = telemetryText(await telemetry(rows(), reg(), async () => stale))
  expect(text).toContain('Context: size unknown yet (no model response since the session start or the last compaction); window 200k')
  expect(text).not.toContain('~15')
  const live: UsageInfo = { context: { ...USAGE.context, breakdown: { ...USAGE.context.breakdown!, apiUsage: { input_tokens: 1 } } } }
  expect(telemetryText(await telemetry(rows(), reg(), async () => live))).toContain('Context: conversation ~12k tokens')
})

// [SP_CTX_02_28] live re-verify of phase 14, D2: after the host's /compact the
// breakdown overestimates the fixed part and clamps the Messages row
test('Telemetry — розбивка більша за запит: the whole request, not a clamped Messages row', async () => {
  const clamped: UsageInfo = { context: { ...USAGE.context, tokens: 36_979, breakdown: { ...USAGE.context.breakdown!, totalTokens: 43_062, categories: [{ name: MESSAGES_ROW, tokens: 15, kind: 'used' }] } } }
  const text = telemetryText(await telemetry(rows(), reg(), async () => clamped))
  expect(text).toContain('Context: last request ~37k tokens, the fixed part (system prompt, tools, skills, memory) included')
  expect(text).not.toContain('conversation ~')
})

// [SP_CTX_02_28] review round 36, W2: rows estimated after the last response
// push the total above the request; the fixed part still fits, so it stays
test('Telemetry — сума трохи більша за запит: the Messages row stays the measure while the fixed part fits in the request', async () => {
  const ahead: UsageInfo = { context: { ...USAGE.context, tokens: 57_471, breakdown: { ...USAGE.context.breakdown!, totalTokens: 60_000, categories: [{ name: MESSAGES_ROW, tokens: 17_000, kind: 'used' }] } } }
  expect(telemetryText(await telemetry(rows(), reg(), async () => ahead))).toContain('Context: conversation ~17k tokens')
})

// [SP_CTX_01_12] phase 15: the listing flags reproducible pairs with `~`, and the advice names it
test('STAGE_ADVICE names the reproducible pairs by the `~` flag', async () => {
  expect(STAGE_ADVICE).toContain('Reproducible pairs (~: Read, Grep, Glob) can shrink to a pointer')
})

// ---- [SP_CTX_02_34] Calibrate and Estimate (phase 17)

const big = (chars: number): SessionMessage[] => [prompt('p'), reply('x'.repeat(chars - 1))]
const messagesUsage = (conversation: number): UsageInfo => ({
  context: { tokens: conversation + 40_000, window: 1_000_000, breakdown: { categories: [{ name: MESSAGES_ROW, tokens: conversation, kind: 'used' }], totalTokens: conversation + 40_000, rawMaxTokens: 1_000_000, autoCompactThreshold: 900_000 } },
})

test('Calibrate — калібрування: messages 268 000, 482 400 chars of the API form: ratio 1.8, written', async () => {
  const saved: number[] = []
  const r = await calibrate(482_400, { measure: 'messages', conversation: 268_000 }, {}, async v => void saved.push(v))
  expect(r).toBe(1.8)
  expect(saved).toEqual([1.8])
  // through the telemetry, from the API form it reads
  const rows = big(482_400)
  const t = await telemetry(rows, reg(), async () => messagesUsage(268_000), async change => void saved.push(change(reg()).charsPerToken!), undefined, async () => apiOf(rows))
  expect(t.chars).toBe(482_400)
  expect(t.ratio).toBe(1.8)
  expect(saved.length).toBe(2)
})

test('Calibrate — без калібрування: request / too small / within 5 % of the stored one / no API chars: the stored ratio; nothing written', async () => {
  const saved: number[] = []
  const save = async (v: number) => void saved.push(v)
  expect(await calibrate(482_400, { measure: 'request' }, { charsPerToken: 2.5 }, save)).toBe(2.5)
  expect(await calibrate(3000, { measure: 'messages', conversation: CALIB_TOKENS - 1 }, { charsPerToken: 2.5 }, save)).toBe(2.5)
  expect(await calibrate(482_400, { measure: 'messages', conversation: 268_000 }, { charsPerToken: 1.75 }, save)).toBe(1.8)
  expect(await calibrate(undefined, { measure: 'messages', conversation: 268_000 }, { charsPerToken: 2.5 }, save)).toBe(2.5)
  expect(saved).toEqual([])
  expect(await calibrate(100, { measure: 'unknown' }, {}, save)).toBeUndefined()
})

test('Calibrate — межі: 0.5 and 12 chars per token are held to 1.0 and 8.0', async () => {
  expect(await calibrate(20_000, { measure: 'messages', conversation: 40_000 }, {})).toBe(CALIB_MIN)
  expect(await calibrate(480_000, { measure: 'messages', conversation: 40_000 }, {})).toBe(CALIB_MAX)
})

// [SP_CTX_02_34] session d5614704 (2026-10-12): the rows held ~186k chars, the
// host's attachments (CLAUDE.md copies, listings, hook context) ~250k more,
// the Messages row ~206k tokens: by the rows the ratio fell to CALIB_MIN and
// every estimate came out ~3× too high
test('Calibrate — вкладення хоста: the API form\'s chars with the attachments the rows lack, over the Messages row with the fixed part\'s rows that lie in the messages', async () => {
  const rows = [prompt('p'), reply('x'.repeat(186_000))]
  const api = apiOf(rows, i => (i === 0 ? ['<system-reminder>' + 'm'.repeat(249_983)] : []))
  const usage = (attached: { name: string; tokens: number }[]): (() => Promise<UsageInfo>) => async () => {
    const u = messagesUsage(206_000)
    const b = u.context.breakdown!
    return { context: { ...u.context, breakdown: { ...b, categories: [...b.categories, ...attached.map(a => ({ ...a, kind: 'used' }))] } } }
  }
  const plain = await telemetry(rows, reg(), usage([]), undefined, undefined, async () => api)
  expect(plain.chars).toBe(436_001)
  expect(plain.ratio).toBe(436_001 / 206_000)
  // the rows alone would have held the ratio at CALIB_MIN
  expect(186_001 / 206_000).toBeLessThan(CALIB_MIN)
  // memory files and the skill listing lie in the first user message, the breakdown counts them in the fixed part
  const t = await telemetry(rows, reg(), usage([{ name: 'Memory files', tokens: 5_000 }, { name: 'Skills', tokens: 10_000 }, { name: 'System tools', tokens: 20_000 }]), undefined, undefined, async () => api)
  expect(t.attached).toBe(15_000)
  expect(t.ratio).toBe(436_001 / 221_000)
  // the header names the attached rows apart from the fixed part (40k − 15k), one line
  expect(telemetryText(t).split('\n')[0]).toBe('Context: conversation ~206k tokens; fixed part (system prompt, tools) ~25k; attached in the first message (memory, skills, MCP instructions, agents) ~15k; window 1000k; auto-compaction in ~654k')
})

test('Calibrate — без API-подання: no form, a failed read or a form at its window (4096 or 4095 messages): the stored ratio stays, nothing is written', async () => {
  const rows = big(482_400)
  const saved: number[] = []
  const update = async (change: (r: TagRegistry) => TagRegistry) => void saved.push(change(reg()).charsPerToken!)
  const failed = async (): Promise<unknown[]> => {
    throw new Error('no api')
  }
  const full = async () => Array.from({ length: ROW_WINDOW }, () => ({ role: 'user', content: 'x'.repeat(200) }))
  // the host trims a cut window to open on a user message: 4095 messages are cut too (ApiCut, as CollectMedia)
  const trimmed = async () => Array.from({ length: ROW_WINDOW - 1 }, () => ({ role: 'user', content: 'x'.repeat(200) }))
  for (const api of [undefined, failed, full, trimmed]) {
    const t = await telemetry(rows, reg({ charsPerToken: 2.5 }), async () => messagesUsage(268_000), update, undefined, api)
    expect(t.chars).toBeUndefined()
    expect(t.ratio).toBe(2.5)
  }
  expect((await telemetry(rows, reg(), async () => messagesUsage(268_000), update)).ratio).toBeUndefined()
  expect(saved).toEqual([])
})

// [SP_CTX_02_34] [SP_CTX_DEC_30] A after the live check of phase 29: CALIB_TOKENS stays 20 000
test('Calibrate — мала розмова: messages 6 000 (below CALIB_TOKENS): the stored ratio, nothing written; messages 20 000, 50 000 API chars: ratio 2.5, written', async () => {
  expect(CALIB_TOKENS).toBe(20_000)
  const saved: number[] = []
  const save = async (v: number) => void saved.push(v)
  expect(await calibrate(15_000, { measure: 'messages', conversation: 6_000 }, { charsPerToken: 3 }, save)).toBe(3)
  expect(saved).toEqual([])
  expect(await calibrate(50_000, { measure: 'messages', conversation: 20_000 }, {}, save)).toBe(2.5)
  expect(saved).toEqual([2.5])
})

test('Measure — the size parts of one usage read, as the telemetry shows them', async () => {
  expect(measure(USAGE)).toEqual({ measure: 'messages', conversation: 12_000, fixed: 70_000, window: 200_000, autoCompactLeft: 78_000, autoCompactOff: false })
  expect(measure({ context: { tokens: 50_000, window: 200_000 } })).toEqual({ measure: 'request', request: 50_000, window: 200_000, autoCompactOff: false })
  expect(measure({ context: { window: 200_000 } }).measure).toBe('unknown')
})

// A host for CalibrateBeforeApply: the registry in memory, every read counted.
function calibrateHost(over: { usage?: () => Promise<UsageInfo>; api?: () => Promise<readonly unknown[]>; tags?: Read<TagRegistry> } = {}) {
  const log = { writes: [] as number[], api: 0 }
  const tags = over.tags ?? missingRead(reg())
  const io = {
    usage: over.usage ?? (async () => messagesUsage(30_000)),
    api: async () => (log.api++, over.api ? over.api() : [{ role: 'user', content: 'x'.repeat(75_000) }]),
    readTags: async () => tags,
    updateTags: async (change: (r: TagRegistry) => TagRegistry) => void log.writes.push(change(tags.state === 'unreadable' ? reg() : tags.value).charsPerToken!),
  }
  return { io, log }
}

test('CalibrateBeforeApply — калібрування: no stored ratio, Messages 30 000, 75 000 API chars: 2.5 written on the registry chain; no rows read (the port has none)', async () => {
  const { io, log } = calibrateHost({ tags: okRead(reg()) })
  expect(await calibrateBeforeApply(io)).toBe(2.5)
  expect(log.writes).toEqual([2.5])
  expect(Object.keys(io).sort()).toEqual(['api', 'readTags', 'updateTags', 'usage'])
})

test('CalibrateBeforeApply — без калібрування: usage throws / no Messages row / the form at its window / an unreadable or missing registry: no throw, nothing written', async () => {
  const cut = async () => Array.from({ length: ROW_WINDOW - 1 }, () => ({ role: 'user', content: 'x'.repeat(200) }))
  const cases = [
    calibrateHost({ tags: okRead(reg()), usage: async () => Promise.reject(new Error('no usage')) }),
    calibrateHost({ tags: okRead(reg()), usage: async () => ({ context: { tokens: 50_000, window: 200_000 } }) }),
    calibrateHost({ tags: okRead(reg()), api: cut }),
    calibrateHost({ tags: unreadableRead('bad') as Read<TagRegistry> }),
    calibrateHost(),
  ]
  for (const { io, log } of cases) {
    await calibrateBeforeApply(io)
    expect(log.writes).toEqual([])
  }
  // a stored ratio stays the answer where no new one is measured
  const kept = calibrateHost({ tags: okRead(reg({ charsPerToken: 3 })), api: cut })
  expect(await calibrateBeforeApply(kept.io)).toBe(3)
})

// [SP_CTX_02_28] phase 30 (CF-34): a full registry is named to the agent
test('Telemetry — повний реєстр: 1000 tags give the Tags line after the notes; 999 tags none; 10 heavy tags the line with 10 tags', async () => {
  const tag = (i: number, note = 'n'): Tag => ({ kind: 'disposable', target: { tool_use_id: `t${i}` }, note, created_turn: 0 })
  const lineOf = async (r: TagRegistry) => telemetryText(await telemetry(rows(), r, async () => USAGE)).split('\n').find(l => l.startsWith('Tags:'))
  const full = await telemetry(rows(), reg({ tags: Array.from({ length: 1000 }, (_, i) => tag(i)) }), async () => USAGE)
  expect(full.tagsFull?.tags).toBe(1000)
  expect(await lineOf(reg({ tags: Array.from({ length: 1000 }, (_, i) => tag(i)) }))).toBe(`Tags: the registry is full (1000 tags, ${full.tagsFull!.kb} KB): automatic review tags have stopped; remove tags you no longer need with context_tag "remove"`)
  expect(await lineOf(reg({ tags: Array.from({ length: 999 }, (_, i) => tag(i)) }))).toBeUndefined()
  const heavy = await lineOf(reg({ tags: Array.from({ length: 10 }, (_, i) => tag(i, 'x'.repeat(320_000))) }))
  expect(heavy?.startsWith('Tags: the registry is full (10 tags, ')).toBe(true)
  // the line comes after the notes line
  const text = telemetryText(await telemetry(rows(), reg({ tags: Array.from({ length: 1000 }, (_, i) => tag(i)), notes: [{ id: 'n1', target: { tool_use_id: 'a' }, text: 'x', createdTurn: 0 }], nextNote: 2 }), async () => USAGE)).split('\n')
  expect(text.findIndex(l => l.startsWith('Tags:'))).toBe(text.findIndex(l => l.startsWith('Notes:')) + 1)
})

test('Estimate — форми: 9000 chars, ratio 1.8 / none', async () => {
  expect(estimate(9000, 1.8)).toBe('~5000 tokens')
  expect(estimate(9000)).toBe('~2250 tokens (approx.)')
})

test('context_list — один розмір: the header names the telemetry\'s tokens only; without telemetry an Estimate', async () => {
  const r = big(482_400)
  const t = await telemetry(r, reg(), async () => messagesUsage(268_000))
  const head = listRows(r, 0, 5, new Map(), new Map(), new Map(), telemetryText(t), [], headerSize(t, 482_400)).split('\n')[0]!
  expect(head).toContain('2 rows, ~268k tokens, 0 media')
  expect(head).not.toContain('chars (~')
  expect(headerSize({ measure: 'unknown' }, 9000)).toBe('~2250 tokens (approx.)')
  expect(headerSize({ measure: 'unknown', ratio: 1.8 }, 9000)).toBe('~5000 tokens (calibrated estimate)')
})

test('Telemetry — кандидати з рядками: active reviews by reason, each with the first row of its target', async () => {
  const r = rows()
  const tags: Tag[] = [
    { kind: 'review', reason: 'big', target: { tool_use_id: 'c' }, created_turn: 0 },
    { kind: 'review', reason: 'stale', target: { tool_use_id: 'a' }, created_turn: 0 },
    { kind: 'review', reason: 'big', target: mark(r, 9), created_turn: 0 },
  ]
  expect(telemetryText(await telemetry(r, reg({ tags }), async () => USAGE))).toContain('Candidates: review 3 (big 2: #7, #9; stale 1: #1); disposable 0')
})

test('Калібрування без телеметрії (05_04): estimates chars/4 marked approx.; a stored ratio stays in use', async () => {
  const r = rows()
  const plain = await telemetry(r, reg({ stage: { name: 'S', after: null, openedTurn: 0 } }), async () => ({ context: { window: 1000 } }))
  expect(telemetryText(plain)).toContain('tokens (approx.)')
  const stored = await telemetry(r, reg({ charsPerToken: 2, stage: { name: 'S', after: null, openedTurn: 0 } }), async () => ({ context: { window: 1000 } }))
  expect(stored.ratio).toBe(2)
  expect(telemetryText(stored)).not.toContain('approx.')
  const parsed = parseRegistry(JSON.stringify(reg({ charsPerToken: 1.8 })))
  expect(parsed.state === 'ok' && parsed.value.charsPerToken).toBe(1.8)
  expect(parseRegistry(JSON.stringify(reg({ charsPerToken: 9 }))).state).toBe('unreadable')
})

// ---- [SP_CTX_02_28] review round 39: the measured change of the last apply

test('Telemetry — виміряне звільнення: after the first response the line shows request before − now once and lastApply goes; before it, nothing', async () => {
  const r = rows()
  let state = reg({ lastApply: { at: 5, tokensBefore: 574_000 } })
  const update = async (change: (g: TagRegistry) => TagRegistry) => void (state = change(state))
  const after: UsageInfo = { context: { tokens: 261_000, window: 1_000_000 } }
  const text = telemetryText(await telemetry(r, state, async () => after, update))
  expect(text).toContain('Last apply: ~313k tokens freed (measured: request before it − request now; net of the rows added since)')
  expect(state.lastApply).toBeUndefined()
  expect(telemetryText(await telemetry(r, state, async () => after, update))).not.toContain('Last apply')
  // no response since the apply yet: unknown, the field stays
  let waiting = reg({ lastApply: { at: 5, tokensBefore: 574_000 } })
  const t = await telemetry(r, waiting, async () => ({ context: { window: 1000 } }), async change => void (waiting = change(waiting)))
  expect(telemetryText(t)).not.toContain('Last apply')
  expect(waiting.lastApply).toEqual({ at: 5, tokensBefore: 574_000 })
  expect(parseRegistry(JSON.stringify(reg({ lastApply: { at: 1, tokensBefore: 2 } }))).state).toBe('ok')
  expect(parseRegistry(JSON.stringify({ ...reg(), lastApply: { at: 1 } })).state).toBe('unreadable')
})

test('BlockReport — one ratio: the block size uses the calibration the same report\'s telemetry made', async () => {
  const list = [prompt('p'), reply('x'.repeat(90_000)), use('a'), result('a'), use('tc', TAG_TOOL)]
  const io: BlockIO = {
    key: async () => 'K',
    rows: async () => list,
    readTags: async () => okRead(reg()),
    media: async () => new Map(),
    usage: async () => messagesUsage(30_000),
    // [SP_CTX_02_34] the calibration's chars come from the API form
    api: async () => apiOf(list),
    setListed: () => undefined,
  }
  const text = await blockReport(io, { name: 'A', after: mark(list, 0), end: mark(list, 3), turn: 0 })
  expect(text).toContain('rows #1..#3, ~')
  expect(text.split('\n')[0]).not.toContain('approx.')
})

test('context_list — a thinking-only row shows as (thinking)', async () => {
  expect(listRows([prompt('p'), think(), reply('x')], 0, 5)).toContain('#1 assistant 0c: (thinking)')
})

// [SP_CTX_02_28] review round 40
test('Telemetry — a negative measured change (more rows added than freed) is not shown; lastApply goes anyway', async () => {
  let state = reg({ lastApply: { at: 5, tokensBefore: 200_000 } })
  const t = await telemetry(rows(), state, async () => ({ context: { tokens: 210_000, window: 1_000_000 } }), async change => void (state = change(state)))
  expect(t.measuredFreed).toBeUndefined()
  expect(telemetryText(t)).not.toContain('Last apply')
  expect(state.lastApply).toBeUndefined()
})

test('Telemetry — гонка з новим застосуванням: a newer apply set another lastApply before the update: it stays; the same request size as before: no change measured, lastApply stays', async () => {
  // the update sees a registry where a newer apply already set lastApply
  let state = reg({ lastApply: { at: 9, tokensBefore: 300_000 } })
  const seen = reg({ lastApply: { at: 5, tokensBefore: 200_000 } })
  const t = await telemetry(rows(), seen, async () => ({ context: { tokens: 150_000, window: 1_000_000 } }), async change => void (state = change(state)))
  expect(t.measuredFreed).toBe(50_000)
  expect(state.lastApply).toEqual({ at: 9, tokensBefore: 300_000 })
  // the same apply: it goes
  state = reg({ lastApply: { at: 5, tokensBefore: 200_000 } })
  await telemetry(rows(), seen, async () => ({ context: { tokens: 150_000, window: 1_000_000 } }), async change => void (state = change(state)))
  expect(state.lastApply).toBeUndefined()
  // tokensNow === tokensBefore: no response since the apply; no update at all
  let updates = 0
  const same = await telemetry(rows(), seen, async () => ({ context: { tokens: 200_000, window: 1_000_000 } }), async change => void (updates++, (state = change(state))))
  expect(same.measuredFreed).toBeUndefined()
  expect(telemetryText(same)).not.toContain('Last apply')
  expect(updates).toBe(0)
  // a failing update never fails the telemetry
  const failing = await telemetry(rows(), seen, async () => ({ context: { tokens: 150_000, window: 1_000_000 } }), async () => {
    throw new Error('disk full')
  })
  expect(failing.measuredFreed).toBe(50_000)
})

// ---- phase 15: telemetry and the close report by reason, journal, state slot

test('Telemetry — кандидати: big #12, stale #5, a tag without reason #7, an agent review whose ttl has not passed, a disposable whose target is gone', async () => {
  const r = [prompt('p'), ...Array.from({ length: 7 }, (_, i) => [use(`r${i}`), result(`r${i}`)]).flat()]
  const tags: Tag[] = [
    { kind: 'review', reason: 'big', target: { tool_use_id: 'r5' }, created_turn: 0 },
    { kind: 'review', reason: 'stale', target: { tool_use_id: 'r2' }, created_turn: 0 },
    { kind: 'review', target: mark(r, 7), created_turn: 0 },
    { kind: 'review', reason: 'agent', target: { tool_use_id: 'r6' }, ttl_turns: 5, created_turn: 0 },
    { kind: 'disposable', target: { tool_use_id: 'gone' }, note: 'n', created_turn: 0 },
  ]
  const text = telemetryText(await telemetry(r, reg({ tags, turn: 1 }), async () => USAGE))
  expect(text).toContain('Candidates: review 3 (big 1: #11; stale 1: #5; no reason 1: #7); disposable 0')
})

test('Telemetry — журнал: none or zero entries give no Effect line; 2 applications, 3 rereads (1 of archives); an unreadable journal says why', async () => {
  const r = rows()
  const none = telemetryText(await telemetry(r, reg(), async () => USAGE))
  expect(none).not.toContain('Effect')
  expect(telemetryText(await telemetry(r, reg(), async () => USAGE, undefined, { applications: 0, rereads: 0, archiveRereads: 0 }))).not.toContain('Effect')
  const some = telemetryText(await telemetry(r, reg(), async () => USAGE, undefined, { applications: 2, rereads: 3, archiveRereads: 1 }))
  expect(some).toContain('Effect: 2 application(s); 3 reread(s) of compressed content (1 of archives)')
  expect(some).not.toContain('freed')
  expect(telemetryText(await telemetry(r, reg(), async () => USAGE, undefined, { unreadable: 'not JSON' }))).toContain('Effect: journal unreadable (not JSON)')
})

test('Telemetry — слот стану: the state tag found / not found / absent', async () => {
  const r = rows()
  const at = (target: RowMark) => reg({ tags: [{ kind: 'state', target, created_turn: 0 }] })
  expect(telemetryText(await telemetry(r, at(mark(r, 3)), async () => USAGE))).toContain('State slot: #3')
  expect(telemetryText(await telemetry(r, at({ anchor: 'assistant||gone', hint: 3 }), async () => USAGE))).toContain('State slot: its row is no longer in the conversation')
  expect(telemetryText(await telemetry(r, reg(), async () => USAGE))).not.toContain('State slot')
})

test('BlockReport — кандидати блоку за причинами: reasons in order, "no reason" for an old tag, disposables, the reproducible pairs of the block', async () => {
  const r = rows()
  const tags: Tag[] = [
    { kind: 'review', reason: 'search', target: { tool_use_id: 'b' }, created_turn: 0 },
    { kind: 'review', reason: 'big', target: { tool_use_id: 'a' }, created_turn: 0 },
    { kind: 'review', target: { tool_use_id: 'c' }, created_turn: 0 },
    { kind: 'disposable', target: mark(r, 6), note: 'n', created_turn: 0 },
  ]
  const text = await blockReport(blockIO(r, reg({ tags })), { name: 'A', after: null, end: mark(r, 11), turn: 0 })
  // pairs a, c, d (Read) and b (Grep) lie in #0..#11
  expect(text).toContain('Candidates in the block: big #1; search #4; no reason #7; disposable #6; reproducible pairs (~) 4.')
  // the telemetry of the report carries the journal when the port gives one
  const withJournal = await blockReport({ ...blockIO(r, reg({ tags })), journal: async () => ({ applications: 1, rereads: 0, archiveRereads: 0 }) }, { name: 'A', after: null, end: mark(r, 11), turn: 0 })
  expect(withJournal).toContain('Effect: 1 application(s); 0 reread(s) of compressed content (0 of archives)')
})

test('BlockReport — a collapse carrier is no reproducible pair (phase 27)', async () => {
  const r: SessionMessage[] = [
    prompt('p'),
    { role: 'assistant', text: '', toolUses: [{ tool_use_id: 'k', tool: 'Read', input: { collapsed: 'Read a.txt' } }] },
    result('k', '[context-editor] you read these 2 rows (Read a.txt), then collapsed them into your note: s'),
    callRow('a', 'Read', undefined, { file_path: '/a' }),
    result('a', 'x'),
    reply('done'),
  ]
  const text = await blockReport(blockIO(r, reg()), { name: 'A', after: null, end: mark(r, 5), turn: 0 })
  expect(text).toContain('reproducible pairs (~) 1.')
})

// ---- [SP_CTX_02_01] contextList ([PL_AUD_CTX_P10], CF-19)

// A host for context_list: the registry and the alias registry as read, the
// listed key and the IO calls in order.
function listHarness(over: Partial<ListIO> = {}, list: SessionMessage[] = rows(), tags: Read<TagRegistry> = okRead(reg()), aliases: Read<AliasRegistry> = okRead({ next: 2, map: { c1: 'a' } })) {
  const log = { listed: undefined as string | undefined, calls: [] as string[], updates: 0 }
  const io: ListIO = {
    view: async () => (log.calls.push('view'), { rows: list, key: 'K1' }),
    api: async () => (log.calls.push('api'), []),
    storage: async () => (log.calls.push('storage'), '/s'),
    readTags: async dir => (log.calls.push(`tags ${dir}`), tags),
    readAliases: async dir => (log.calls.push(`aliases ${dir}`), aliases),
    usage: async () => USAGE,
    updateTags: () => async () => void log.updates++,
    journal: async dir => (log.calls.push(`journal ${dir}`), undefined),
    dueLines: async () => (log.calls.push('due'), ['DUE']),
    setListed: key => void (log.listed = key),
    ...over,
  }
  return { io, log }
}

test('contextList — незіставлене медіа: the header names the rows where prompt media no row could be tied to may lie, with rows or without', async () => {
  const command = '<command-name>/x</command-name>'
  const list = [prompt(command), reply('A')]
  const api = [{ role: 'user', content: [{ type: 'text', text: command }, { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'eA==' } }] }, { role: 'assistant', content: [{ type: 'text', text: 'A' }] }]
  const line = 'Prompt media the mod could not tie to a row may lie in row #0: a collapse that folds one is refused (name it in "keep", or leave it out of the span).'
  for (const count of [20, 0]) {
    const out = await contextList(listHarness({ api: async () => api }, list).io, { count })
    if (!('result' in out)) throw new Error(out.deny)
    expect(out.result).toContain(line)
  }
  const none = await contextList(listHarness({}, list).io, { count: 20 })
  if (!('result' in none)) throw new Error(none.deny)
  expect(none.result).not.toContain('Prompt media')
})

test('contextList — a page with rows renews listedKey; its aliases, labels and the due reminders go with it', async () => {
  const { io, log } = listHarness({}, rows(), okRead(reg({ tags: [{ kind: 'pin', target: { tool_use_id: 'a' }, created_turn: 0 }] })))
  const out = await contextList(io, { count: 20 })
  if (!('result' in out)) throw new Error(out.deny)
  expect(log.listed).toBe('K1')
  expect(out.result).toContain('id=a (c1)')
  expect(out.result).toContain('[pin]')
  expect(out.result.endsWith('\nDUE')).toBe(true)
  // the telemetry reads the API form again for its Cache line ([SP_CTX_02_38])
  expect(log.calls).toEqual(['view', 'api', 'storage', 'tags /s', 'aliases /s', 'journal /s', 'api', 'due'])
})

test('CurationTexts — "rules": true returns the curation rules in place of the listing; it reads no rows and renews no listedKey', async () => {
  const { io, log } = listHarness({ rules: async () => '# Curation rules\n…' })
  const out = await contextList(io, { rules: true })
  if (!('result' in out)) throw new Error(out.deny)
  expect(out.result).toBe('# Curation rules\n…')
  expect(log.calls).toEqual([])
  expect(log.listed).toBe(undefined)
})

test('CurationTexts — the rules file cannot be read: the mod\'s line with the error, not a refusal', async () => {
  const gone = await contextList(listHarness({ rules: async () => { throw new Error('ENOENT: curation.md') } }).io, { rules: true })
  const none = await contextList(listHarness().io, { rules: true })
  expect(gone).toEqual({ result: 'context-editor: the curation rules could not be read: ENOENT: curation.md' })
  expect(none).toEqual({ result: 'context-editor: the curation rules could not be read: no rules port' })
})

test('CurationTexts — "rules" takes no other parameter and only true (BAD_RULES); a subagent is refused first', async () => {
  const io = listHarness({ rules: async () => 'R' }).io
  const withCount = await contextList(io, { rules: true, count: 0 })
  const withFull = await contextList(io, { rules: true, index: 1, full: true })
  const notTrue = await contextList(io, { rules: 'yes' })
  const sub = await contextList(io, { rules: true, agentId: 'a1' })
  expect(withCount).toEqual({ deny: '"rules": true takes no other parameter (count) (BAD_RULES)' })
  expect(withFull).toEqual({ deny: '"rules": true takes no other parameter (index, full) (BAD_RULES)' })
  expect(notTrue).toEqual({ deny: '"rules" takes only true: it returns the curation rules (BAD_RULES)' })
  expect(sub).toEqual({ deny: 'only the main conversation can be listed and edited.' })
})

test('contextList — рядки хоста: the header line names them (count 0 too), the list follows a page that holds the newest row; the indexes stay', async () => {
  const text = `${SKILL_FRAME}/skills/x`
  const recs = [{ id: 'h1', kind: 'skill' as const, after: 'u', afterKind: 'prompt' as const, afterHead: 'the prompt "p"', text, chars: text.length }]
  const plain = await contextList(listHarness().io, { count: 20 })
  const { io } = listHarness({ hostRows: async () => recs })
  const page = await contextList(io, { count: 20 })
  const head = await contextList(io, { count: 0 })
  const first = await contextList(io, { from: 0, count: 1 })
  if (!('result' in page) || !('result' in head) || !('result' in first) || !('result' in plain)) throw new Error('denied')
  const header = `Host rows: 1 (~${text.length} chars), not in the indexes; drop one with {"op":"drop","host":"<id>"}: h1 skill`
  expect(page.result).toContain(header)
  expect(page.result).toContain(`Host rows (added by the host, not the person's words):\nh1 skill, ${text.length} chars, after the prompt "p": "${text}"`)
  expect(head.result).toContain(header)
  expect(head.result).not.toContain('added by the host')
  expect(first.result).not.toContain('added by the host')
  expect(plain.result).not.toContain('Host rows')
  // the rows' lines are the same as without host rows
  const rowsOf = (t: string) => t.split('\n').filter(l => /^#\d+ /.test(l))
  expect(rowsOf(page.result)).toEqual(rowsOf(plain.result))
})

test('contextList — "count": 0 gives the header alone and does not renew listedKey', async () => {
  const { io, log } = listHarness()
  const out = await contextList(io, { count: 0 })
  if (!('result' in out)) throw new Error(out.deny)
  expect(log.listed).toBe(undefined)
  expect(out.result).not.toContain('#0 ')
  expect(out.result).toContain('Context')
})

test('contextList — "full" shows one row whole: no telemetry, no new listedKey, the reminders still go', async () => {
  const { io, log } = listHarness()
  const out = await contextList(io, { full: true, index: 3 })
  if (!('result' in out)) throw new Error(out.deny)
  expect(out.result.startsWith('Row #3 assistant')).toBe(true)
  expect(log.listed).toBe(undefined)
  expect(log.calls).toEqual(['view', 'api', 'storage', 'tags /s', 'due'])
  expect(out.result.endsWith('\nDUE')).toBe(true)
})

test('contextList — a subagent and a bad "full" are refused before any read of the storage', async () => {
  const sub = listHarness()
  expect(await contextList(sub.io, { agentId: 'x', count: 5 })).toEqual({ deny: 'only the main conversation can be listed and edited.' })
  expect(sub.log.calls).toEqual([])
  const bad = listHarness()
  const out = await contextList(bad.io, { full: true })
  expect('deny' in out && out.deny.includes('BAD_FULL')).toBe(true)
  expect(bad.log.calls).toEqual(['view'])
  expect(bad.log.listed).toBe(undefined)
})

test('contextList — no storage: no labels, aliases or journal, and the page still renews listedKey', async () => {
  const { io, log } = listHarness({ storage: async () => undefined })
  const out = await contextList(io, { count: 5 })
  if (!('result' in out)) throw new Error(out.deny)
  expect(log.calls.some(c => c.startsWith('tags') || c.startsWith('aliases') || c.startsWith('journal'))).toBe(false)
  expect(log.updates).toBe(0)
  expect(log.listed).toBe('K1')
})

test('contextList — a failed telemetry never fails the listing', async () => {
  const { io, log } = listHarness({
    usage: async () => {
      throw new Error('no usage')
    },
    journal: async () => {
      throw new Error('journal down')
    },
  })
  const out = await contextList(io, { count: 5 })
  if (!('result' in out)) throw new Error(out.deny)
  expect(out.result).toContain('Context: size unavailable (journal down)')
  expect(log.listed).toBe('K1')
})

test('listLabels / listAliases — none without storage; an unreadable registry says why', async () => {
  const list = rows()
  expect(listLabels(list, undefined)).toEqual({ labels: new Map(), note: '', reg: undefined, notes: [] })
  const bad = listLabels(list, unreadableRead('bad json'))
  expect(bad.note).toBe('\n(tags, stages and notes not shown: the tag registry cannot be read: bad json)')
  expect(bad.reg).toBe(undefined)
  // stage marks first, then tags, then notes on the same row
  const r = reg({
    stage: { name: 'S', after: null, openedTurn: 0 },
    tags: [{ kind: 'pin', target: { anchor: fingerprint(list[0]!), hint: 0 }, created_turn: 0 }],
    notes: [{ id: 'n1', target: { anchor: fingerprint(list[0]!), hint: 0 }, text: 'remember', createdTurn: 0 }],
  })
  const ok = listLabels(list, okRead(r))
  expect(ok.labels.get(0)).toEqual([...markLabels(list, r).get(0)!, ...tagLabels(list, r).get(0)!, '[n1]'])
  expect(ok.notes.length).toBe(1)
  expect(listAliases(undefined)).toEqual({ aliases: new Map(), note: '' })
  expect(listAliases(unreadableRead('gone')).note).toBe('\n(aliases not shown: the alias registry cannot be read: gone)')
  expect([...listAliases(okRead({ next: 3, map: { c1: 'a', c2: 'b' } })).aliases]).toEqual([
    ['a', 'c1'],
    ['b', 'c2'],
  ])
})

// ---- [SP_CTX_02_54] BlockReport when the host passes over the mod's compaction hook

test('BlockReport — обхід: the report ends with PASSED_ADVICE, without STAGE_ADVICE', async () => {
  const list = [prompt('p'), use('c'), result('c'), reply('r')]
  const block: ClosedBlock = { name: 'A', after: mark(list, 0), end: mark(list, 3), turn: 0 }
  const text = await blockReport({ ...blockIO(list, reg()), passed: () => true }, block)
  expect(text.endsWith(PASSED_ADVICE)).toBe(true)
  expect(text).not.toContain(STAGE_ADVICE)
})

// [SP_CTX_02_58] a tag over the person's words, removed instead of queued: its line in the close report
test('PersonWords — рядок прибраного тегу у звіті закриття: each dropped line is printed after the replacements', async () => {
  const list = [prompt('p'), use('c'), result('c')]
  const block: ClosedBlock = { name: 'A', after: mark(list, 0), end: mark(list, list.length - 1), turn: 0 }
  const text = await blockReport(blockIO(list, reg({ tags: [] })), block, { queued: 0, freed: '~0 tokens', dropped: ["disposable #0..#2 dropped: it covers the person's words"] })
  expect(text).toContain("\ndisposable #0..#2 dropped: it covers the person's words.")
})

// [SP_HELP_02_13] the Deferred line of the listing: read from the queue, priced over the rows
test('contextList — рядок Deferred: the queue\'s deferred batches with their cost; none without a deferred edit or with an unreadable queue', async () => {
  const deferred: Queue = { ...EMPTY_QUEUE, edits: [{ op: 'drop', tool_use_id: 'a', deferred: 'b1' }], deferredSince: { b1: 2 } }
  const { io } = listHarness({ queue: async () => okRead(deferred) })
  const out = await contextList(io, { count: 20 })
  if (!('result' in out)) throw new Error(out.deny)
  expect(out.result).toMatch(/\nDeferred: 1 batch\(es\), 1 edit\(s\), the oldest from turn 2; applying them now would rewrite ~\S+ tokens of cache; they wait for an apply that starts no later, a cold cache in idle, or a handoff\.\n/)
  for (const queue of [async () => okRead({ ...EMPTY_QUEUE, edits: [{ op: 'drop' as const, tool_use_id: 'a' }] }), async () => unreadableRead<Queue>('bad'), undefined]) {
    const plain = await contextList(listHarness(queue ? { queue } : {}).io, { count: 20 })
    expect('result' in plain && plain.result).not.toContain('Deferred:')
  }
})

// [SP_HELP_05_01] CheckErrands — події: AreaClosed gets the names of the regions a close closed
test('AreaClosed — назви: context_tag close of a task with its stage names both; a nested open names none; the trailers name the region; a bare optimize without a region names none; a block the tool closed this turn names nothing new', async () => {
  const r = rows()
  const seen: [number, readonly string[] | undefined][] = []
  const push = async (after: number, closed?: readonly string[]) => void seen.push([after, closed])
  const two = reg({ outer: [{ name: 'T', after: mark(r, 0), openedTurn: 0, kind: 'task' }], stage: { name: 'A', after: mark(r, 3), openedTurn: 0 } })
  const h = harness(two, r, { markDue: push })
  await tagCall(h.io, [{ op: 'close', task: true }])
  expect(seen).toEqual([[0, ['T', 'A']]])
  seen.length = 0
  // a nested open closes nothing: no MarkDue, no names
  const nested = harness(two, r, { markDue: push })
  await tagCall(nested.io, [{ op: 'open', stage: 'B', nested: true }])
  expect(seen).toEqual([])
  const s = detectHarness(okRead(reg({ turn: 6, outer: [T_OPEN], stage: { name: 'S', after: null, openedTurn: 2 } })), undefined, { markDue: push })
  await detectOptimize(s.io, { aborted: false, answer: `Done.\n${CLOSE}` })
  expect(seen).toEqual([[1, ['S']]])
  seen.length = 0
  const bare = detectHarness(okRead(reg({ turn: 6 })), undefined, { markDue: push })
  expect(await detectOptimize(bare.io, { aborted: false, answer: `Done.\n${OPTIMIZE_MARK}` })).toBe('waiting')
  expect(seen).toEqual([[0, []]])
  seen.length = 0
  const closedNow = detectHarness(okRead(reg({ turn: 6, lastClosed: { name: 'S', after: null, end: null, turn: 6 } })), undefined, { markDue: push })
  await detectOptimize(closedNow.io, { aborted: false, answer: `Done.\n${OPTIMIZE_MARK}` })
  expect(seen).toEqual([[0, undefined]])
})
