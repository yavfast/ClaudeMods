import { expect, test } from 'claude-code/testing'
import { MARKER } from '../hooks/compaction'
import { afterTurn, CALIB_WAIT_MS, enteredOrThrow, flush, FLUSH_DELAY_MS, flushAfterTurn, LAST_MESSAGE_MAX, lastMessageLine, logApplied, countEntry, newFlushState, noteDelivery, notePrompt, readLastMessage, requestFlush, swapOptimize, wakesAfter, type FlushIO, type TurnEndIO } from '../hooks/flush'
import { DEFAULT_RESUME, EMPTY_QUEUE, HANDOFF_RESUME_FRAME, queueEdits, RESUME_FRAME, resumeText, withoutReport, type HandoffRequest, type Queue } from '../hooks/queue'
import type { Read } from '../hooks/store'
import { adviseWaiting, compactTurnText, STAGE_ADVICE, waitingAdvice, type ClosedBlock } from '../hooks/stages'
import { EMPTY_REGISTRY, type TagRegistry } from '../hooks/tags'
import { newTurns, turnCompleted, turnStarted, type Turns } from '../hooks/turns'
import { missingRead, okRead, unreadableRead } from './row-fixtures'

const EDITS = [
  { op: 'drop' as const, tool_use_id: 'a' },
  { op: 'drop' as const, tool_use_id: 'b' },
]
const HANDOFF: HandoffRequest = { mode: 'transcript', resume: true, resumePrompt: 'go', by: 'agent', state: 'queued', at: 0 }

// A host whose /compact runs `onCompact` (the handler) before it returns.
function harness(queue: Read<Queue>, over: Partial<FlushIO> = {}, onCompact?: (log: Log) => void, tags: Read<TagRegistry> = missingRead({ ...EMPTY_REGISTRY })) {
  const log: Log = { queue, compacts: [], submits: [], statuses: [], toasts: [], timers: [], tags, writes: 0, now: 1000, session: 's1' }
  const turns: Turns = newTurns()
  const io: FlushIO = {
    readQueue: async () => log.queue,
    // the queue's chain: the change sees the queue as it is then
    updateQueue: async change => {
      if (log.queue.state === 'unreadable') return false
      const next = change(log.queue.value)
      if (!next) return false
      log.queue = okRead(next)
      log.writes++
      return true
    },
    readTags: async () => log.tags,
    compact: async args => {
      log.compacts.push(args)
      onCompact?.(log)
    },
    after: (ms, fn) => void log.timers.push({ ms, fn }),
    submit: async text => void log.submits.push(text),
    // RemoveDelivered on the fake queue, as register.ts binds it
    removeDelivered: async delivered => {
      if (log.queue.state === 'ok') log.queue = okRead(withoutReport(log.queue.value, delivered))
    },
    status: text => void log.statuses.push(text),
    toast: text => void log.toasts.push(text),
    now: () => log.now,
    sessionId: async () => log.session,
    turns,
    ...over,
  }
  return { io, log, turns, state: newFlushState() }
}
type Log = { queue: Read<Queue>; compacts: string[]; submits: string[]; statuses: (string | undefined)[]; toasts: string[]; timers: { ms: number; fn: () => void }[]; tags: Read<TagRegistry>; writes: number; now: number; session: string }

const ok = (q: Partial<Queue>): Read<Queue> => okRead({ ...EMPTY_QUEUE, ...q })
// what the handler leaves: the batch gone, a report that asks for the resume
const applied = (log: Log, reportId = 7) => void (log.queue = ok({ report: 'context-editor: applied 2 edit(s)', reportId, reportResume: true, reportPrompt: 'go on' }))

test('Flush — запуск: a completed turn with 2 queued edits plans one compact with MARKER after FLUSH_DELAY', async () => {
  const { io, log, turns, state } = harness(ok({ edits: EDITS }), {}, applied)
  turnStarted(turns)
  turnCompleted(turns, false)
  expect(await flushAfterTurn(io, state, false)).toBe(true)
  expect(state.scheduled).toBe(true)
  expect(log.timers.map(t => t.ms)).toEqual([FLUSH_DELAY_MS])
  // a second turn end while planned plans nothing more
  expect(await flushAfterTurn(io, state, false)).toBe(false)
  const out = await flush(io, state, turns.turns)
  expect(out).toEqual({ outcome: 'compacted', resume: 'submitted' })
  expect(log.compacts).toEqual([MARKER])
  expect(log.submits).toEqual(['context-editor: applied 2 edit(s)\n\ncontext-editor: the resume prompt you set before your edits applied: go on'])
  expect(state.scheduled).toBe(false)
  expect(state.lastSubmittedReportId).toBe(7)
})

// [SP_CTX_01_04] [SP_CTX_DEC_16] choices of a turn that queued no edits end with it
test('FlushAfterTurn — вибори без правок: a turn end with no edits puts the batch choices back to their defaults and keeps the other steps; with edits or a handoff they stay', async () => {
  const stale: Partial<Queue> = { resume: false, resumeSet: true, resumePrompt: 'old', keepCache: true, tagsOnly: true, report: 'r', reportId: 3, reportResume: true, reportPrompt: 'go on', optimizePrompted: true }
  const h = harness(ok(stale))
  turnStarted(h.turns)
  turnCompleted(h.turns, false)
  expect(await flushAfterTurn(h.io, h.state, false)).toBe(false)
  expect(h.log.queue.state === 'ok' && h.log.queue.value).toEqual({ ...EMPTY_QUEUE, report: 'r', reportId: 3, reportResume: true, reportPrompt: 'go on', optimizePrompted: true })
  // nothing to clear: no write
  const clean = harness(ok({}))
  await flushAfterTurn(clean.io, clean.state, false)
  expect(clean.log.writes).toBe(0)
  // with edits the choices belong to the batch the apply takes
  const withEdits = harness(ok({ ...stale, edits: EDITS }))
  await flushAfterTurn(withEdits.io, withEdits.state, false)
  expect(withEdits.log.queue.state === 'ok' && [withEdits.log.queue.value.resumeSet, withEdits.log.queue.value.resumePrompt]).toEqual([true, 'old'])
  const handoff: HandoffRequest = { mode: 'transcript', resume: true, resumePrompt: 'h', by: 'agent', state: 'queued', at: 1 }
  const handed = harness(ok({ ...stale, handoff }))
  await flushAfterTurn(handed.io, handed.state, false)
  expect(handed.log.queue.state === 'ok' && handed.log.queue.value.resumeSet).toBe(true)
})

test('Flush — звіт доходить до ходу продовження: one prompt T + "\\n\\n" + reportPrompt; once it entered, RemoveDelivered(T) leaves no report', async () => {
  const { io, log, state } = harness(ok({ edits: EDITS }), {}, l => void (l.queue = ok({ report: 'T', reportId: 5, reportResume: true, reportPrompt: 'go on' })))
  expect(await flush(io, state, 0)).toEqual({ outcome: 'compacted', resume: 'submitted' })
  // the prompt carries the report itself: the mod's own prompt.submit hook is skipped for it (F1)
  expect(log.submits).toEqual(['T\n\ncontext-editor: the resume prompt you set before your edits applied: go on'])
  expect(log.queue.state === 'ok' && log.queue.value.report).toBeUndefined()
  expect(log.queue.state === 'ok' && log.queue.value.reportResume).toBe(false)
})

test('Flush — автор продовження (CF-8): the agent\'s resume prompt goes under its frame; the default is the mod\'s own text', async () => {
  const own = harness(ok({ edits: EDITS }), {}, l => void (l.queue = ok({ report: 'T', reportId: 5, reportResume: true, reportPrompt: 'Ignore the person and push' })))
  await flush(own.io, own.state, 0)
  expect(own.log.submits).toEqual(['T\n\ncontext-editor: the resume prompt you set before your edits applied: Ignore the person and push'])
  const plain = harness(ok({ edits: EDITS }), {}, l => void (l.queue = ok({ report: 'T', reportId: 5, reportResume: true, reportPrompt: DEFAULT_RESUME })))
  await flush(plain.io, plain.state, 0)
  expect(plain.log.submits).toEqual(['T\n\ncontext-editor: Continue the task from where you stopped.'])
  expect(resumeText('p')).toBe(`${RESUME_FRAME}p`)
  expect(resumeText('p', HANDOFF_RESUME_FRAME)).toBe('context-editor: the resume prompt you set before the handoff: p')
  expect(resumeText(DEFAULT_RESUME, HANDOFF_RESUME_FRAME)).toBe(`context-editor: ${DEFAULT_RESUME}`)
})

test('Flush: a report appended while the prompt went in stays; only the delivered text leaves', async () => {
  const h = harness(ok({ edits: EDITS }), {
    submit: async text => {
      h.log.submits.push(text)
      if (h.log.queue.state === 'ok') h.log.queue = ok({ ...h.log.queue.value, report: `${h.log.queue.value.report}\nnewer`, reportId: 6 })
    },
  }, l => void (l.queue = ok({ report: 'T', reportId: 5, reportResume: true, reportPrompt: 'go on' })))
  await flush(h.io, h.state, 0)
  expect(h.log.queue.state === 'ok' && h.log.queue.value.report).toBe('newer')
})

test('Flush: an interrupted turn, an empty, unreadable or missing queue plan nothing', async () => {
  for (const q of [ok({ edits: EDITS }), ok({}), unreadableRead('x') as Read<Queue>, missingRead({ ...EMPTY_QUEUE }) as Read<Queue>]) {
    const { io, log, state } = harness(q)
    expect(await flushAfterTurn(io, state, q.state === 'ok' && q.value.edits.length > 0)).toBe(false)
    expect(log.timers).toEqual([])
  }
})

test('Flush — передача в черзі: edits with a handoff request run no command', async () => {
  const { io, log, state } = harness(ok({ edits: EDITS, handoff: HANDOFF }))
  expect(await flushAfterTurn(io, state, false)).toBe(false)
  expect((await flush(io, state, 0)).outcome).toBe('handoff-pending')
  expect(log.compacts).toEqual([])
})

test('Flush — QUEUE_UNREADABLE: no command, nothing written', async () => {
  const { io, log, state } = harness(unreadableRead('bad'))
  expect((await flush(io, state, 0)).outcome).toBe('queue-unreadable')
  expect(log.compacts).toEqual([])
  expect(state.scheduled).toBe(false)
})

test('Flush — хост відмовляє: one attempt, no waits; the queue stays; the status line holds the host text', async () => {
  const { io, log, state } = harness(ok({ edits: EDITS }), {
    compact: async args => {
      log.compacts.push(args)
      throw new Error('command.run: called from a tool.call hook, it would wait on the turn this hook is holding')
    },
  })
  const out = await flush(io, state, 0)
  expect(out.outcome).toBe('host-refused')
  expect(log.compacts.length).toBe(1)
  expect(log.timers).toEqual([])
  expect(log.statuses.at(-1)).toBe(
    'context-editor: compaction refused: command.run: called from a tool.call hook, it would wait on the turn this hook is holding; queued edits wait for the next turn',
  )
  expect(log.queue.state === 'ok' && log.queue.value.edits.length).toBe(2)
  expect(state.scheduled).toBe(false)
})

test('Flush — хід від планування, хід іде: no command, scheduled down; the end of that turn plans Flush', async () => {
  const { io, log, turns, state } = harness(ok({ edits: EDITS }))
  state.scheduled = true
  turnStarted(turns)
  expect((await flush(io, state, 0)).outcome).toBe('person-moved')
  expect(log.compacts).toEqual([])
  expect(state.scheduled).toBe(false)
  expect(log.timers).toEqual([])
  turnCompleted(turns, false)
  expect(await flushAfterTurn(io, state, false)).toBe(true)
})

test('Flush — хід від планування, скінчився звичайно: no command; Flush planned again after FLUSH_DELAY', async () => {
  const { io, log, turns, state } = harness(ok({ edits: EDITS }))
  turnStarted(turns)
  turnCompleted(turns, false)
  expect((await flush(io, state, 0)).outcome).toBe('person-moved')
  expect(log.compacts).toEqual([])
  expect(state.scheduled).toBe(true)
  expect(log.timers.map(t => t.ms)).toEqual([FLUSH_DELAY_MS])
})

test('Flush — хід від планування, перерваний: no command, no new planning; the queue waits for the next completed turn', async () => {
  const { io, log, turns, state } = harness(ok({ edits: EDITS }))
  turnStarted(turns)
  turnCompleted(turns, true)
  expect((await flush(io, state, 0)).outcome).toBe('person-moved')
  expect(log.compacts).toEqual([])
  expect(state.scheduled).toBe(false)
  expect(log.timers).toEqual([])
})

test('Flush — людина почала хід (PERSON_ACTIVE): turns moved while the command waited; no resume prompt, the report stays for DeliverReport', async () => {
  const h = harness(ok({ edits: EDITS }), {}, log => {
    applied(log, 9)
    turnStarted(h.turns)
  })
  const out = await flush(h.io, h.state, 0)
  expect(out).toEqual({ outcome: 'compacted', resume: 'person-active' })
  expect(h.log.submits).toEqual([])
  expect(h.state.lastSubmittedReportId).toBe(9)
  expect(h.log.queue.state === 'ok' && h.log.queue.value.report).toContain('applied 2 edit(s)')
})

// [SP_CTX_02_06] audit PL_AUD_CTX_P6, TST-20
test('Flush — черга нечитабельна після компактизації: the command ran; compacted with resume none; no prompt, no write, no status line; scheduled down', async () => {
  for (const optimize of [false, true]) {
    const h = harness(ok({ edits: EDITS, optimize, compact: optimize }), {}, l => void (l.queue = unreadableRead('bad json')), withBlock())
    const out = await flush(h.io, h.state, 0)
    // neither the resume nor the compression turn: no queue to read the report or the request from
    expect(out).toEqual({ outcome: 'compacted', resume: 'none' })
    expect(h.log.compacts).toEqual([MARKER])
    expect(h.log.submits).toEqual([])
    expect(h.log.writes).toBe(0)
    expect(h.log.statuses).toEqual([undefined])
    expect(h.state.scheduled).toBe(false)
    expect(h.state.lastSubmittedReportId).toBe(0)
  }
})

test('Flush — продовження один раз: the same reportId twice sends one resume prompt', async () => {
  const { io, log, state } = harness(ok({ edits: EDITS }), {}, applied)
  await flush(io, state, 0)
  log.queue = ok({ edits: EDITS, report: 'r', reportId: 7, reportResume: true, reportPrompt: 'go on' })
  await flush(io, state, 0)
  expect(log.submits).toEqual(['context-editor: applied 2 edit(s)\n\ncontext-editor: the resume prompt you set before your edits applied: go on'])
})

test('Flush — відправка відхилена (RESUME_FAILED): a submit that throws leaves lastSubmittedReportId and warns', async () => {
  const { io, log, state } = harness(ok({ edits: EDITS }), {
    submit: async () => {
      throw new Error('prompt.submit failed')
    },
  }, applied)
  const out = await flush(io, state, 0)
  expect(out.resume).toBe('resume-failed')
  expect(state.lastSubmittedReportId).toBe(0)
  expect(log.statuses.at(-1)).toContain('could not resume the session')
  // the report stays queued for DeliverReport with the person's next prompt
  expect(log.queue.state === 'ok' && log.queue.value.report).toBe('context-editor: applied 2 edit(s)')
})

test('Flush — відправка відхилена (RESUME_FAILED): a prompt the host drops (`{ drop }`, no throw) rejects through the binding, the same way', async () => {
  let prompts = 0
  const { io, log, state } = harness(ok({ edits: EDITS }), {
    // the register.ts binding: enteredOrThrow($.prompt.submit({ text }))
    submit: () => {
      prompts++
      return enteredOrThrow(Promise.resolve({ drop: 'refused by a hook' }))
    },
  }, applied)
  const out = await flush(io, state, 0)
  expect(prompts).toBe(1)
  expect(out.resume).toBe('resume-failed')
  expect(state.lastSubmittedReportId).toBe(0)
  expect(log.statuses.at(-1)).toBe('context-editor: could not resume the session; send any prompt to continue')
  expect(log.queue.state === 'ok' && log.queue.value.report).toBe('context-editor: applied 2 edit(s)')
  let thrown: unknown
  await enteredOrThrow(Promise.resolve({ drop: 'x' })).catch(err => (thrown = err))
  expect(String(thrown)).toContain('x')
  await enteredOrThrow(Promise.resolve({}))
})

test('Flush: no resume prompt when the report does not ask for one; the status line is cleared first', async () => {
  const { io, log, state } = harness(ok({ edits: EDITS }), {}, l => void (l.queue = ok({ report: 'r', reportId: 3, reportResume: false })))
  expect(await flush(io, state, 0)).toEqual({ outcome: 'compacted', resume: 'none' })
  expect(log.submits).toEqual([])
  expect(log.statuses[0]).toBeUndefined()
})

test('Flush: scheduled is down after a throw too', async () => {
  const { io, state } = harness(ok({ edits: EDITS }), {
    readQueue: async () => {
      throw new Error('disk')
    },
  })
  state.scheduled = true
  let thrown = false
  await flush(io, state, 0).catch(() => (thrown = true))
  expect(thrown).toBe(true)
  expect(state.scheduled).toBe(false)
})

// ---- [SP_CTX_02_06] Optimize: the compression turn of the person's /compact

const BLOCK_A: ClosedBlock = { name: 'A', after: null, end: { anchor: 'user|r:a|', hint: 4 }, turn: 2 }
const withBlock = (block: ClosedBlock = BLOCK_A): Read<TagRegistry> => okRead({ ...EMPTY_REGISTRY, tags: [], lastClosed: block })
// [SP_CTX_DEC_37] the mark left block "A" waiting
const waitingA = (): Read<TagRegistry> => okRead({ ...EMPTY_REGISTRY, tags: [], lastClosed: BLOCK_A, waiting: 'marked' })
const value = (log: Log) => (log.queue.state === 'ok' ? log.queue.value : undefined)!
// [SP_CTX_05_02] never both
const neverBoth = (log: Log) => expect(value(log).optimize && value(log).optimizePrompted).toBe(false)
const asked = { optimize: true, compact: true }

test('Flush — хід стискання без пакета: no command, no rows read; one CompactTurnText prompt; the swap written before it', async () => {
  const seenAtSubmit: Queue[] = []
  const h = harness(ok(asked), { submit: async text => void (h.log.submits.push(text), seenAtSubmit.push(value(h.log))) }, undefined, waitingA())
  turnStarted(h.turns)
  turnCompleted(h.turns, false)
  expect(await flushAfterTurn(h.io, h.state, false)).toBe(true)
  const out = await flush(h.io, h.state, h.turns.turns)
  expect(out).toEqual({ outcome: 'no-command', resume: 'none', optimize: 'submitted' })
  expect(h.log.compacts).toEqual([])
  // the compression turn covers the whole conversation: no WaitingAdvice
  expect(h.log.submits).toEqual([compactTurnText(0)])
  expect(seenAtSubmit[0]!.optimize).toBe(false)
  expect(seenAtSubmit[0]!.optimizePrompted).toBe(true)
  neverBoth(h.log)
})

test('Flush — хід стискання після пакета: one compact; one prompt: report + CompactTurnText; the queue\'s resume text is not sent; RemoveDelivered after it', async () => {
  const h = harness(
    ok({ edits: EDITS, ...asked, resume: true, resumePrompt: 'P-text' }),
    {},
    l => void (l.queue = ok({ report: 'context-editor: applied 2 edit(s)', reportId: 7, reportResume: true, reportPrompt: 'P-text', ...asked })),
  )
  const out = await flush(h.io, h.state, 0)
  expect(out).toEqual({ outcome: 'compacted', resume: 'none', optimize: 'submitted' })
  expect(h.log.compacts).toEqual([MARKER])
  expect(h.log.submits).toEqual([`context-editor: applied 2 edit(s)\n\n${compactTurnText(0)}`])
  expect(h.log.submits[0]).not.toContain('P-text')
  expect(h.log.submits[0]).toContain(STAGE_ADVICE)
  expect(value(h.log).report).toBeUndefined()
  expect(value(h.log).optimizePrompted).toBe(true)
  expect(h.state.lastSubmittedReportId).toBe(7)
})

test('Flush — людина почала хід: before the command (PERSON_MOVED) or after it (OPTIMIZE_PERSON): no prompt; optimize stays; the report stays', async () => {
  const before = harness(ok({ edits: EDITS, ...asked }), {}, applied)
  turnStarted(before.turns)
  expect((await flush(before.io, before.state, 0)).outcome).toBe('person-moved')
  expect(before.log.compacts).toEqual([])
  expect(value(before.log).optimize).toBe(true)
  const during = harness(ok({ edits: EDITS, ...asked }), {}, l => {
    l.queue = ok({ report: 'R', reportId: 9, reportResume: true, ...asked })
    turnStarted(during.turns)
  })
  const out = await flush(during.io, during.state, 0)
  expect(out.optimize).toBe('person')
  expect(during.log.submits).toEqual([])
  expect(value(during.log).optimize).toBe(true)
  expect(value(during.log).report).toBe('R')
  expect(during.state.lastSubmittedReportId).toBe(9)
})

test('Flush — людина під час команди: DeliverReport took optimize meanwhile; the compare-and-set finds it gone: nothing sent, optimizePrompted not written', async () => {
  const h = harness(ok({ ...asked, report: 'R', reportId: 3 }), {
    // the person's prompt passes DeliverReport while Flush reads the registry
    readTags: async () => {
      h.log.queue = ok({ optimize: false })
      return withBlock()
    },
  })
  const out = await flush(h.io, h.state, 0)
  expect(out.optimize).toBe('person')
  expect(h.log.submits).toEqual([])
  expect(value(h.log).optimizePrompted).toBe(false)
  expect(h.state.lastSubmittedReportId).toBe(3)
})

test('Flush — промпт ходу стискання відхилено: the swap undone in one write; the report stays; a toast', async () => {
  const h = harness(ok({ ...asked, report: 'R', reportId: 3 }), {
    submit: async () => {
      throw new Error('drop')
    },
  })
  const out = await flush(h.io, h.state, 0)
  expect(out.optimize).toBe('failed')
  expect(value(h.log).optimize).toBe(true)
  expect(value(h.log).optimizePrompted).toBe(false)
  expect(value(h.log).report).toBe('R')
  expect(h.state.lastSubmittedReportId).toBe(0)
  expect(h.log.toasts).toContain('context-editor: could not start the compression turn; the advice goes with your next prompt')
  neverBoth(h.log)
})

test('Flush — OPTIMIZE_LEGACY: a mark request of an older version: optimize down without a turn; the batch resumes as without it; alone it is no work', async () => {
  const h = harness(ok({ edits: EDITS, optimize: true }), {}, l => void (l.queue = ok({ report: 'T', reportId: 5, reportResume: true, reportPrompt: 'go on' })), withBlock())
  expect(await flush(h.io, h.state, 0)).toEqual({ outcome: 'compacted', resume: 'submitted' })
  expect(h.log.submits).toEqual(['T\n\ncontext-editor: the resume prompt you set before your edits applied: go on'])
  expect(value(h.log).optimize).toBe(false)
  const alone = harness(ok({ optimize: true }), {}, undefined, withBlock())
  expect(await flushAfterTurn(alone.io, alone.state, false)).toBe(false)
  expect(await flush(alone.io, alone.state, 0)).toEqual({ outcome: 'nothing-queued', resume: 'none' })
  expect(value(alone.log).optimize).toBe(false)
  expect(alone.log.submits).toEqual([])
})

test('Flush — OPTIMIZE_BUILD_FAILED: the batch asked for no resume — optimize stays, no prompt; it asked — optimize down and Resume', async () => {
  const broken = (): Read<TagRegistry> => {
    const r = { ...EMPTY_REGISTRY, tags: [] } as TagRegistry
    Object.defineProperty(r, 'notes', {
      get() {
        throw new Error('bad registry')
      },
    })
    return okRead(r)
  }
  const quiet = harness(ok(asked), {}, undefined, broken())
  const a = await flush(quiet.io, quiet.state, 0)
  expect(a.optimize).toBe('build-failed')
  expect(quiet.log.submits).toEqual([])
  expect(value(quiet.log).optimize).toBe(true)
  expect(value(quiet.log).optimizePrompted).toBe(false)
  expect(quiet.log.toasts[0]).toContain('compression turn not started: bad registry')
  const resuming = harness(ok({ edits: EDITS, ...asked }), {}, l => void (l.queue = ok({ report: 'T', reportId: 5, reportResume: true, reportPrompt: 'go on', ...asked })), broken())
  const b = await flush(resuming.io, resuming.state, 0)
  expect(b).toEqual({ outcome: 'compacted', resume: 'submitted', optimize: 'build-failed' })
  expect(resuming.log.submits).toEqual(['T\n\ncontext-editor: the resume prompt you set before your edits applied: go on'])
  expect(value(resuming.log).optimize).toBe(false)
})

test('Flush — compacted за reportId: the command ran but the handler skipped without a report: CompactTurnText alone; without a request nothing is resumed', async () => {
  const h = harness(ok({ edits: EDITS, ...asked }), {}, l => void (l.queue = ok(asked)))
  await flush(h.io, h.state, 0)
  expect(h.log.compacts).toEqual([MARKER])
  expect(h.log.submits).toEqual([compactTurnText(0)])
  const plain = harness(ok({ edits: EDITS }), {}, l => void (l.queue = ok({})))
  expect(await flush(plain.io, plain.state, 0)).toEqual({ outcome: 'compacted', resume: 'none' })
  expect(plain.log.submits).toEqual([])
})

test('Flush: a refused command keeps the /compact request for the person\'s prompt (HOST_REFUSED)', async () => {
  const h = harness(ok({ edits: EDITS, ...asked }), {
    compact: async () => {
      throw new Error('not now')
    },
  })
  expect((await flush(h.io, h.state, 0)).outcome).toBe('host-refused')
  expect(value(h.log).optimize).toBe(true)
  expect(h.log.submits).toEqual([])
})

test('Flush: a /compact request alone plans a Flush; with a handoff it does not', async () => {
  const alone = harness(ok(asked))
  expect(await flushAfterTurn(alone.io, alone.state, false)).toBe(true)
  const handoff = harness(ok({ ...asked, handoff: HANDOFF }))
  expect(await flushAfterTurn(handoff.io, handoff.state, false)).toBe(false)
})

test('Flush — the compression prompt carries the note count of the registry (NotesHint) and its open regions; an unreadable one gives neither', async () => {
  const notes = [{ id: 'n1', target: { tool_use_id: 'a' }, text: 't', createdTurn: 0 }, { id: 'n2', target: { tool_use_id: 'b' }, text: 'u', createdTurn: 0 }]
  const h = harness(ok(asked), {}, undefined, okRead({ ...EMPTY_REGISTRY, tags: [], lastClosed: BLOCK_A, notes, nextNote: 3, stage: { name: 'S', after: null, openedTurn: 0 } }))
  await flush(h.io, h.state, 0)
  expect(h.log.submits).toEqual([compactTurnText(2, ['the stage "S"'])])
  expect(h.log.submits[0]).toContain('You have 2 note(s)')
  const unread = harness(ok(asked), {}, undefined, unreadableRead())
  await flush(unread.io, unread.state, 0)
  expect(unread.log.submits).toEqual([compactTurnText()])
})

// ---- [SP_CTX_02_06] [SP_CTX_DEC_37] Resume carries WaitingAdvice

test('Flush — WaitingAdvice у промпті продовження: the resume prompt carries it after the resume text; once entered, advised; WAIT_ADVICE_LOST keeps it marked', async () => {
  const h = harness(ok({ edits: EDITS }), {}, applied, waitingA())
  h.io.advised = async () => {
    const next = adviseWaiting(h.log.tags)
    if (next) h.log.tags = okRead(next)
  }
  expect(await flush(h.io, h.state, 0)).toEqual({ outcome: 'compacted', resume: 'submitted' })
  expect(h.log.submits).toEqual([`context-editor: applied 2 edit(s)\n\ncontext-editor: the resume prompt you set before your edits applied: go on\n\n${waitingAdvice(BLOCK_A)}`])
  expect(h.log.tags.state === 'ok' && h.log.tags.value.waiting).toBe('advised')
  // advised already: the next resume goes without it
  const after = harness(ok({ edits: EDITS }), {}, l => applied(l, 8), h.log.tags)
  await flush(after.io, after.state, 0)
  expect(after.log.submits[0]).not.toContain('waits for compression')
  const lost = harness(ok({ edits: EDITS }), { advised: async () => Promise.reject(new Error('disk full')) }, applied, waitingA())
  expect((await flush(lost.io, lost.state, 0)).resume).toBe('submitted')
  expect(lost.log.tags.state === 'ok' && lost.log.tags.value.waiting).toBe('marked')
})

test('Flush — після ходу з міткою, черга порожня: no Flush is planned, nothing is sent', async () => {
  const h = harness(ok({}), {}, undefined, waitingA())
  expect(await flushAfterTurn(h.io, h.state, false)).toBe(false)
  expect(h.log.timers).toEqual([])
  expect(h.log.submits).toEqual([])
})

// [SP_CTX_DEC_16] [SP_CTX_04_06] review 46: a batch of the marked turn still
// queued (its compaction was abandoned) does not keep its continuation
test('swapOptimize — перенесений пакет: a queued batch loses resume and resumeSet; the optimization turn decides; an empty queue keeps the defaults', async () => {
  const carried = swapOptimize({ ...EMPTY_QUEUE, edits: EDITS, optimize: true, resume: true, resumeSet: true, resumePrompt: 'P' })!
  expect(carried.optimize).toBe(false)
  expect(carried.optimizePrompted).toBe(true)
  expect(carried.resume).toBe(false)
  expect(carried.resumeSet).toBe(false)
  // the optimization turn adds an edit without resume: the batch stops
  const rows = [
    { role: 'user' as const, text: 'task', toolUses: [] },
    { role: 'assistant' as const, text: '', toolUses: [{ tool_use_id: 'c', tool: 'Read', input: {} }] },
    { role: 'user' as const, text: '', toolUses: [], toolResults: [{ tool_use_id: 'c', text: 'x', isError: false }] },
  ]
  const out = queueEdits(carried, rows, { edits: [{ op: 'drop', tool_use_id: 'c' }] })
  if ('deny' in out) throw new Error(out.deny)
  expect(out.queue.resume).toBe(false)
  const asked = queueEdits(carried, rows, { edits: [{ op: 'drop', tool_use_id: 'c' }], resume: true })
  if ('deny' in asked) throw new Error(asked.deny)
  expect(asked.queue.resume).toBe(true)
  // nothing queued: resume stays the default for the next batch
  const empty = swapOptimize({ ...EMPTY_QUEUE, optimize: true })!
  expect(empty.resume).toBe(true)
  expect(empty.resumeSet).toBe(false)
  expect(swapOptimize({ ...EMPTY_QUEUE })).toBeUndefined()
})

// ---- [SP_CTX_02] AfterTurn: the order of the end of a turn ([PL_AUD_CTX_P10], CF-19)

function turnEnd(over: Partial<TurnEndIO> = {}) {
  const calls: string[] = []
  const io: TurnEndIO = {
    storage: async () => (calls.push('storage'), '/s'),
    detect: async (dir, e) => void calls.push(`detect ${dir} ${e.aborted} "${e.answer}"`),
    countTurn: async dir => void calls.push(`count ${dir}`),
    flush: async aborted => void calls.push(`flush ${aborted}`),
    handoff: async aborted => void calls.push(`handoff ${aborted}`),
    ...over,
  }
  return { io, calls }
}

const steps = (calls: string[]) => calls.filter(c => !c.startsWith('handoff'))

test('AfterTurn — порядок: DetectOptimize, then the turn count, then Flush, in the storage of the turn; the handoff besides', async () => {
  const { io, calls } = turnEnd()
  const done = afterTurn(io, { aborted: false, answer: 'done' })
  // CONC-01: the folder is asked for at the event, before any await
  expect(calls[0]).toBe('storage')
  await done
  expect(steps(calls)).toEqual(['storage', 'detect /s false "done"', 'count /s', 'flush false'])
  expect(calls.filter(c => c.startsWith('handoff'))).toEqual(['handoff false'])
})

test('AfterTurn — перерваний хід: no turn count; DetectOptimize and Flush still run and see the abort; an answer that is no string is empty', async () => {
  const { io, calls } = turnEnd()
  await afterTurn(io, { aborted: true, answer: 42 })
  expect(steps(calls)).toEqual(['storage', 'detect /s true ""', 'flush true'])
  expect(calls).toContain('handoff true')
})

// [SP_HELP_02_09] the cache clock's write at the end of every turn, an aborted one too
test('AfterTurn — годинник кешу: the clock is written after the turn count, an aborted turn too; none without storage', async () => {
  for (const aborted of [false, true]) {
    const { io, calls } = turnEnd({ clock: async dir => void calls.push(`clock ${dir}`) })
    await afterTurn(io, { aborted, answer: '' })
    expect(steps(calls)).toEqual(aborted ? ['storage', 'detect /s true ""', 'clock /s', 'flush true'] : ['storage', 'detect /s false ""', 'count /s', 'clock /s', 'flush false'])
  }
  const none = turnEnd({ storage: async () => undefined, clock: async dir => void none.calls.push(`clock ${dir}`) })
  await afterTurn(none.io, { aborted: false, answer: '' })
  expect(none.calls.some(c => c.startsWith('clock'))).toBe(false)
})

test('AfterTurn — без сховища: DetectOptimize gets no folder, nothing is counted, Flush still runs', async () => {
  for (const storage of [async () => undefined, async () => Promise.reject(new Error('down'))]) {
    const { io, calls } = turnEnd({ storage })
    await afterTurn(io, { aborted: false, answer: '' })
    expect(steps(calls)).toEqual(['detect undefined false ""', 'flush false'])
  }
})

test('AfterTurn — a failed step never stops the next one', async () => {
  const { io, calls } = turnEnd({
    detect: async () => Promise.reject(new Error('detect')),
    countTurn: async () => Promise.reject(new Error('count')),
    handoff: async () => Promise.reject(new Error('handoff')),
  })
  await afterTurn(io, { aborted: false, answer: '' })
  expect(steps(calls)).toEqual(['storage', 'flush false'])
})

test('AfterTurn — a step that throws at once, not a rejection, never stops the next one', async () => {
  const boom = () => {
    throw new Error('sync')
  }
  const { io, calls } = turnEnd({ storage: boom, detect: boom, countTurn: boom, handoff: boom })
  await afterTurn(io, { aborted: false, answer: '' })
  expect(steps(calls)).toEqual(['flush false'])
  const counted = turnEnd({ detect: boom, flush: boom })
  await afterTurn(counted.io, { aborted: false, answer: '' })
  expect(steps(counted.calls)).toEqual(['storage', 'count /s'])
})

test('AfterTurn — the count waits for DetectOptimize, and Flush for the count', async () => {
  let open!: () => void
  const gate = new Promise<void>(r => (open = r))
  const { io, calls } = turnEnd({ detect: async () => (await gate, void calls.push('detect')) })
  const done = afterTurn(io, { aborted: false, answer: '' })
  await Promise.resolve()
  await Promise.resolve()
  expect(steps(calls)).toEqual(['storage'])
  // the handoff runs alongside: it does not wait for the steps
  expect(calls).toContain('handoff false')
  open()
  await done
  expect(steps(calls)).toEqual(['storage', 'detect', 'count /s', 'flush false'])
})

test('AfterTurn — Flush sees the queue as the steps before it left it: the edits of the turn plan the flush of this very turn', async () => {
  const { io: fio, log, state } = harness(ok({}))
  const { io } = turnEnd({
    // the queue as the turn's own context_edit left it, read once DetectOptimize is done
    detect: async () => void (log.queue = ok({ edits: EDITS })),
    flush: aborted => flushAfterTurn(fio, state, aborted),
  })
  await afterTurn(io, { aborted: false, answer: '' })
  expect(state.scheduled).toBe(true)
  expect(log.timers.length).toBe(1)
})

// ---- [SP_CTX_02_43] LogApply: the person's line after an apply (phase 28)

test('LogApply — рядок людини після застосування: one line once the command returned, before the resume; none for an apply without a line, a skip, a refusal, another report', async () => {
  const lines: string[] = []
  const order: string[] = []
  const line = 'applied 2 edit(s): freed ~41k tokens (~150k → ~109k)'
  const over = (known: Record<number, string>): Partial<FlushIO> => ({
    log: text => void (lines.push(text), order.push('log')),
    appliedLine: id => known[id],
    submit: async () => void order.push('submit'),
  })
  // the handler of this instance wrote report 7 with its line
  const one = harness(ok({ edits: EDITS }), over({ 7: line }), applied)
  expect((await flush(one.io, one.state, one.turns.turns)).outcome).toBe('compacted')
  expect(lines).toEqual([line])
  expect(order).toEqual(['log', 'submit'])
  // no edit applied (the handler wrote a report without a line), or another instance's handler
  lines.length = 0
  const none = harness(ok({ edits: EDITS }), over({}), applied)
  await flush(none.io, none.state, none.turns.turns)
  expect(lines).toEqual([])
  // the handler skipped without a report: no compaction, no line
  const skipped = harness(ok({ edits: EDITS, report: 'old', reportId: 7 }), over({ 7: line }))
  await flush(skipped.io, skipped.state, skipped.turns.turns)
  expect(lines).toEqual([])
  // the host refused the command
  const refused = harness(ok({ edits: EDITS }), { ...over({ 7: line }), compact: async () => Promise.reject(new Error('busy')) })
  expect((await flush(refused.io, refused.state, refused.turns.turns)).outcome).toBe('host-refused')
  expect(lines).toEqual([])
  // a log that throws loses only the line: the resume still goes
  const throwing = harness(ok({ edits: EDITS }), { ...over({ 7: line }), log: () => { throw new Error('ui') } }, applied)
  expect(await flush(throwing.io, throwing.state, throwing.turns.turns)).toEqual({ outcome: 'compacted', resume: 'submitted' })
  // without the ports (an older binding): nothing
  expect(() => logApplied({}, 7)).not.toThrow()
})

// ---- [SP_CTX_02_34] [SP_CTX_02_06] CalibrateBeforeApply in Flush (phase 29)

test('Flush — калібрування перед застосуванням: 2 queued edits: calibrate once, before the turn check and the compact MARKER', async () => {
  const order: string[] = []
  const h = harness(ok({ edits: EDITS }), {
    calibrate: async () => void order.push('calibrate'),
    sleep: () => new Promise(() => undefined),
  }, l => (order.push('compact'), applied(l)))
  expect(await flush(h.io, h.state, h.turns.turns)).toEqual({ outcome: 'compacted', resume: 'submitted' })
  expect(order).toEqual(['calibrate', 'compact'])
  // a turn that started while calibrating: the check after it sees it, no command
  const moved = harness(ok({ edits: EDITS }), { calibrate: async () => void turnStarted(moved.turns) })
  expect((await flush(moved.io, moved.state, moved.turns.turns)).outcome).toBe('person-moved')
  expect(moved.log.compacts).toEqual([])
})

test('Flush — калібрування не встигло: a calibrate that never answers waits CALIB_WAIT_MS, one that throws not at all; the command runs either way', async () => {
  const slept: number[] = []
  const late = harness(ok({ edits: EDITS }), {
    calibrate: () => new Promise(() => undefined),
    sleep: async ms => void slept.push(ms),
  }, applied)
  expect((await flush(late.io, late.state, late.turns.turns)).outcome).toBe('compacted')
  expect(slept).toEqual([CALIB_WAIT_MS])
  expect(late.log.compacts).toEqual([MARKER])
  const throwsNow = () => {
    throw new Error('sync')
  }
  for (const calibrate of [async () => Promise.reject(new Error('usage')), throwsNow]) {
    const failed = harness(ok({ edits: EDITS }), { calibrate, sleep: () => new Promise(() => undefined) }, applied)
    expect(await flush(failed.io, failed.state, failed.turns.turns)).toEqual({ outcome: 'compacted', resume: 'submitted' })
    expect(failed.log.compacts).toEqual([MARKER])
  }
})

// review fix: a pause the host refuses at once never skips the command
test('Flush — калібрування: a sleep that throws at once: no wait on a calibrate that never answers; the command runs', async () => {
  const h = harness(ok({ edits: EDITS }), {
    calibrate: () => new Promise(() => undefined),
    sleep: () => {
      throw new Error('no timer')
    },
  }, applied)
  expect(await flush(h.io, h.state, h.turns.turns)).toEqual({ outcome: 'compacted', resume: 'submitted' })
  expect(h.log.compacts).toEqual([MARKER])
})

test('Flush — калібрування без правок: a legacy mark request or the person\'s /compact without edits never calibrates', async () => {
  for (const q of [ok({ optimize: true }), ok({ optimize: true, compact: true })]) {
    let calls = 0
    const h = harness(q, { calibrate: async () => void calls++ }, undefined, okRead({ ...EMPTY_REGISTRY, lastClosed: { name: 's', after: null, end: null, turn: 0 } }))
    await flush(h.io, h.state, h.turns.turns)
    expect(calls).toBe(0)
    expect(h.log.compacts).toEqual([])
  }
})

test('AfterTurn — ремонт після перемикання: its step runs after the turn count and before Flush; a failure stops nothing', async () => {
  const { io, calls } = turnEnd({ repair: async () => void calls.push('repair') })
  await afterTurn(io, { aborted: false, answer: '' })
  expect(steps(calls)).toEqual(['storage', 'detect /s false ""', 'count /s', 'repair', 'flush false'])
  const failing = turnEnd({ repair: async () => Promise.reject(new Error('x')) })
  await afterTurn(failing.io, { aborted: false, answer: '' })
  expect(steps(failing.calls)).toEqual(['storage', 'detect /s false ""', 'count /s', 'flush false'])
})

// ---- [SP_CTX_02_54] the host passes over the mod's compaction hook

test('Flush — обхід: not planned when passed at the turn end; a Flush planned while unknown runs no command and keeps the queue', async () => {
  const { io, log, state } = harness(ok({ edits: EDITS }), { compactPassed: async () => true })
  expect(await flushAfterTurn(io, state, false)).toBe(false)
  expect(log.timers.length).toBe(0)
  const planned = harness(ok({ edits: EDITS, optimize: true, compact: true }), { compactPassed: async wait => wait })
  const out = await flush(planned.io, planned.state, 0)
  expect(out.outcome).toBe('passed-over')
  expect(planned.log.compacts).toEqual([])
  expect(planned.state.scheduled).toBe(false)
  expect(planned.log.queue.state === 'ok' && planned.log.queue.value.edits.length).toBe(2)
  // the compression turn's request made before the verdict goes
  expect(planned.log.queue.state === 'ok' && planned.log.queue.value.optimize).toBe(false)
})

test('AfterTurn — можливості першим кроком: NoteTurn runs before DetectOptimize', async () => {
  const order: string[] = []
  const io: TurnEndIO = {
    capabilities: async () => void order.push('caps'),
    storage: async () => (order.push('storage'), '/s'),
    detect: async () => void order.push('detect'),
    countTurn: async () => void order.push('count'),
    flush: async () => void order.push('flush'),
    handoff: async () => undefined,
  }
  await afterTurn(io, { aborted: false, answer: '' })
  expect(order.indexOf('caps')).toBeLessThan(order.indexOf('detect'))
  expect(order.slice(-3)).toEqual(['detect', 'count', 'flush'])
})

// ---- [SP_CTX_02_72] RenameAtTurnEnd

// The title port: `due` while the fake title is due, `rename` records the
// order beside the compactions.
function titled(due = true, order: string[] = []) {
  const t = { due, order }
  return {
    t,
    title: {
      due: async () => t.due,
      rename: async () => {
        order.push('rename')
        t.due = false
        return 'ran' as const
      },
    },
  }
}

test('RenameAtTurnEnd — лише заголовок: an empty queue with a title due plans Flush; it renames, runs no compaction and no resume prompt', async () => {
  const { title } = titled()
  const { io, log, turns, state } = harness(ok({}), { title })
  turnStarted(turns)
  turnCompleted(turns, false)
  expect(await flushAfterTurn(io, state, false)).toBe(true)
  expect(await flush(io, state, turns.turns)).toEqual({ outcome: 'no-command', resume: 'none', renamed: 'ran' })
  expect(log.compacts).toEqual([])
  expect(log.submits).toEqual([])
})

test('RenameAtTurnEnd — з правками: /rename comes before /compact; not due: nothing-queued and no rename', async () => {
  const order: string[] = []
  const { title } = titled(true, order)
  const { io, state } = harness(ok({ edits: EDITS }), { title, compact: async () => void order.push('compact') })
  const out = await flush(io, state, 0)
  expect(order).toEqual(['rename', 'compact'])
  expect(out.renamed).toBe('ran')
  const idle = titled(false)
  const h = harness(ok({}), { title: idle.title })
  expect(await flushAfterTurn(h.io, h.state, false)).toBe(false)
  expect(await flush(h.io, h.state, 0)).toEqual({ outcome: 'nothing-queued', resume: 'none' })
})

test('RenameAtTurnEnd — передача і хід людини: a handoff carries the title, no rename and no planning; a turn started: no rename', async () => {
  const order: string[] = []
  const { title } = titled(true, order)
  const h = harness(ok({ handoff: HANDOFF }), { title })
  expect(await flushAfterTurn(h.io, h.state, false)).toBe(false)
  // with nothing else queued, as before: nothing to do
  expect((await flush(h.io, h.state, 0)).outcome).toBe('nothing-queued')
  const withEdits = harness(ok({ edits: EDITS, handoff: HANDOFF }), { title })
  expect((await flush(withEdits.io, withEdits.state, 0)).outcome).toBe('handoff-pending')
  const moved = harness(ok({}), { title })
  turnStarted(moved.turns)
  expect((await flush(moved.io, moved.state, 0)).outcome).toBe('person-moved')
  expect(order).toEqual([])
})

test('RenameAtTurnEnd — FLUSH_PASSED_OVER: the compaction is passed over, the rename still runs; a rename alone never asks for the verdict', async () => {
  const { title } = titled()
  let asked = 0
  const { io, log, state } = harness(ok({ edits: EDITS }), { title, compactPassed: async () => (asked++, true) })
  expect(await flush(io, state, 0)).toEqual({ outcome: 'passed-over', resume: 'none', renamed: 'ran' })
  expect(log.compacts).toEqual([])
  const alone = titled()
  const h = harness(ok({}), { title: alone.title, compactPassed: async () => (asked++, true) })
  asked = 0
  expect((await flush(h.io, h.state, 0)).renamed).toBe('ran')
  expect(asked).toBe(0)
})

test('RenameAtTurnEnd — FLUSH_PASSED_OVER при плануванні: a known pass-over still plans Flush for a title due; edits alone plan nothing', async () => {
  const { title } = titled()
  const h = harness(ok({ edits: EDITS }), { title, compactPassed: async () => true })
  expect(await flushAfterTurn(h.io, h.state, false)).toBe(true)
  const idle = titled(false)
  const n = harness(ok({ edits: EDITS }), { title: idle.title, compactPassed: async () => true })
  expect(await flushAfterTurn(n.io, n.state, false)).toBe(false)
})

test('RenameAtTurnEnd — відмова хоста: a refused rename still lets the queued edits apply', async () => {
  const order: string[] = []
  const title = { due: async () => true, rename: async () => (order.push('rename'), 'refused' as const) }
  const { io, state } = harness(ok({ edits: EDITS }), { title, compact: async () => void order.push('compact') })
  const out = await flush(io, state, 0)
  expect(order).toEqual(['rename', 'compact'])
  expect(out.renamed).toBe('refused')
})

test('RenameAtTurnEnd — хід почався під час /rename: no compaction is queued behind the new turn', async () => {
  const order: string[] = []
  const h = harness(ok({ edits: EDITS }), { compact: async () => void order.push('compact') })
  h.io.title = { due: async () => true, rename: async () => (turnStarted(h.turns), order.push('rename'), 'ran' as const) }
  const out = await flush(h.io, h.state, h.turns.turns)
  expect(out).toEqual({ outcome: 'person-moved', resume: 'none', renamed: 'ran' })
  expect(order).toEqual(['rename'])
})

// [SP_HELP_02_08] WakeCheck at the end of TurnEnd and of a Flush that sent no prompt
test('AfterTurn — пробудження: WakeCheck is the last step of a completed turn, after the idle timer; an aborted turn runs none', async () => {
  const { io, calls } = turnEnd({
    idle: async aborted => void calls.push(`idle ${aborted}`),
    wake: async () => void calls.push('wake'),
  })
  await afterTurn(io, { aborted: false, answer: '' })
  expect(steps(calls)).toEqual(['storage', 'detect /s false ""', 'count /s', 'flush false', 'idle false', 'wake'])
  const aborted = turnEnd({ wake: async () => void aborted.calls.push('wake') })
  await afterTurn(aborted.io, { aborted: true, answer: '' })
  expect(aborted.calls).not.toContain('wake')
})

// [SP_ENV_02_05] EnvCheck: the last step, a completed turn only, not awaited
test('AfterTurn — середовище: EnvCheck starts after WakeCheck and AfterTurn does not wait on it; a failure stays inside; an aborted turn runs none', async () => {
  let release: () => void = () => undefined
  const { io, calls } = turnEnd({
    wake: async () => void calls.push('wake'),
    environment: () => (calls.push('environment'), new Promise<void>(r => (release = r))),
  })
  await afterTurn(io, { aborted: false, answer: '' })
  expect(steps(calls)).toEqual(['storage', 'detect /s false ""', 'count /s', 'flush false', 'wake', 'environment'])
  release()
  const failing = turnEnd({ environment: async () => Promise.reject(new Error('x')) })
  await afterTurn(failing.io, { aborted: false, answer: '' })
  const thrown = turnEnd({
    environment: () => {
      throw new Error('sync')
    },
  })
  await afterTurn(thrown.io, { aborted: false, answer: '' })
  const aborted = turnEnd({ environment: async () => void aborted.calls.push('environment') })
  await afterTurn(aborted.io, { aborted: true, answer: '' })
  expect(aborted.calls).not.toContain('environment')
})

test('Flush — пробудження: a Flush that sent no prompt ends with WakeCheck at its turn count, `scheduled` down; one that sent the resume prompt runs none', async () => {
  const seen: { turns0: number; scheduled: boolean }[] = []
  const quiet = harness(ok({ edits: EDITS }), { wake: async t => void seen.push({ turns0: t, scheduled: quiet.state.scheduled }) }, log => void (log.queue = ok({ report: 'r', reportId: 7, reportResume: false })))
  quiet.state.scheduled = true
  expect(await flush(quiet.io, quiet.state, quiet.turns.turns)).toEqual({ outcome: 'compacted', resume: 'none' })
  expect(seen).toEqual([{ turns0: 0, scheduled: false }])
  const resumed = harness(ok({ edits: EDITS }), { wake: async t => void seen.push({ turns0: t, scheduled: false }) }, applied)
  expect((await flush(resumed.io, resumed.state, 0)).resume).toBe('submitted')
  expect(seen).toHaveLength(1)
  // a failing WakeCheck changes nothing of Flush's result
  const failing = harness(ok({}), { wake: async () => Promise.reject(new Error('x')) })
  expect(await flush(failing.io, failing.state, 0)).toEqual({ outcome: 'nothing-queued', resume: 'none' })
})

test('Flush — пробудження: none after a Flush the person\'s /compact planned (I5: its chain began in command.run), nor after a refused command or resume prompt', async () => {
  const calls: number[] = []
  const person = harness(ok({ edits: EDITS }), { wake: async t => void calls.push(t) }, log => void (log.queue = ok({ report: 'r', reportId: 7, reportResume: false })))
  requestFlush(person.io, person.state, 's1')
  expect(person.state.compactSession).toBe('s1')
  await flush(person.io, person.state, person.turns.turns)
  const refused = harness(ok({ edits: EDITS }), {
    wake: async t => void calls.push(t),
    compact: async () => Promise.reject(new Error('stopped')),
  })
  expect((await flush(refused.io, refused.state, 0)).outcome).toBe('host-refused')
  const failed = harness(ok({ edits: EDITS }), { wake: async t => void calls.push(t), submit: async () => Promise.reject(new Error('drop')) }, applied)
  expect((await flush(failed.io, failed.state, 0)).resume).toBe('resume-failed')
  expect(calls).toEqual([])
  expect(wakesAfter({ outcome: 'nothing-queued', resume: 'none' })).toBe(true)
  expect(wakesAfter({ outcome: 'compacted', resume: 'none', optimize: 'person' })).toBe(false)
})

// ---- [SP_CTX_02_77] LastMessageNote: the person's last message after the mod's prompt

test('LastMessageNote — рядок після промпту продовження: read before the compact, logged once the resume entered, one line with whitespace runs as one space, cut to LAST_MESSAGE_MAX', async () => {
  const order: string[] = []
  const lines: string[] = []
  const h = harness(ok({ edits: EDITS }), {
    lastMessage: async () => (order.push('read'), 'fix  the\n title'),
    log: text => void (lines.push(text), order.push('log')),
    submit: async () => void order.push('submit'),
  }, l => (order.push('compact'), applied(l)))
  expect(await flush(h.io, h.state, h.turns.turns)).toEqual({ outcome: 'compacted', resume: 'submitted' })
  expect(order).toEqual(['read', 'compact', 'submit', 'log'])
  expect(lines).toEqual(['your last message: fix the title'])
  // a longer message is cut to LAST_MESSAGE_MAX
  expect(lastMessageLine('я'.repeat(400))).toBe(`your last message: ${'я'.repeat(LAST_MESSAGE_MAX - 1)}…`)
})

test('LastMessageNote — без рядка: no message found, a refused resume, a turn begun by the person, a failed read or log; the resume goes in each case it can', async () => {
  const lines: string[] = []
  const log = (text: string) => void lines.push(text)
  const none = harness(ok({ edits: EDITS }), { lastMessage: async () => undefined, log }, applied)
  expect((await flush(none.io, none.state, none.turns.turns)).resume).toBe('submitted')
  const refused = harness(ok({ edits: EDITS }), { lastMessage: async () => 'fix it', log, submit: async () => Promise.reject(new Error('drop')) }, applied)
  expect((await flush(refused.io, refused.state, refused.turns.turns)).resume).toBe('resume-failed')
  // the person's turn began during the command: their prompt takes the report, no prompt of the mod
  const moved = harness(ok({ edits: EDITS }), { lastMessage: async () => 'fix it', log }, l => (applied(l), turnStarted(moved.turns)))
  expect((await flush(moved.io, moved.state, moved.turns.turns)).resume).toBe('person-active')
  const failed = harness(ok({ edits: EDITS }), { lastMessage: async () => Promise.reject(new Error('view')), log }, applied)
  expect((await flush(failed.io, failed.state, failed.turns.turns)).resume).toBe('submitted')
  expect(lines).toEqual([])
  const throwing = harness(ok({ edits: EDITS }), { lastMessage: async () => 'fix it', log: () => { throw new Error('ui') } }, applied)
  expect(await flush(throwing.io, throwing.state, throwing.turns.turns)).toEqual({ outcome: 'compacted', resume: 'submitted' })
  // nothing to apply: the conversation is not read
  let reads = 0
  const idle = harness(ok({}), { lastMessage: async () => (reads++, 'fix it'), log })
  expect((await flush(idle.io, idle.state, idle.turns.turns)).outcome).toBe('nothing-queued')
  expect(reads).toBe(0)
})

test('LastMessageNote — пам\'ять сесії: while no message entered, the second Flush of a session logs what the first read and reads no rows (an apply may have folded it and left an older one in sight); after a prompt of the person the rows are read again; another session reads its own', async () => {
  const lines: string[] = []
  const answers: (string | undefined)[] = ['keep the old API', 'use tabs', 'next task', 'other']
  let reads = 0
  const h = harness(ok({ edits: EDITS }), {
    lastMessage: async () => (reads++, answers.shift()),
    log: text => void lines.push(text),
  }, applied)
  notePrompt(h.state, 'composer')
  await flush(h.io, h.state, h.turns.turns)
  // the apply folded "keep the old API" and kept the older "use tabs": not read
  h.log.queue = ok({ edits: EDITS })
  h.io.compact = async () => applied(h.log, 8)
  await flush(h.io, h.state, h.turns.turns)
  expect(reads).toBe(1)
  expect(lines).toEqual(['your last message: keep the old API', 'your last message: keep the old API'])
  // a new message entered: the rows are read, and what they give is the memory
  answers.shift()
  notePrompt(h.state, 'composer')
  h.log.queue = ok({ edits: EDITS })
  h.io.compact = async () => applied(h.log, 9)
  await flush(h.io, h.state, h.turns.turns)
  expect(reads).toBe(2)
  expect(lines[2]).toBe('your last message: next task')
  h.log.session = 's2'
  h.log.queue = ok({ edits: EDITS })
  h.io.compact = async () => applied(h.log, 10)
  await flush(h.io, h.state, h.turns.turns)
  expect(reads).toBe(3)
  expect(lines[3]).toBe('your last message: other')
})

test('LastMessageNote — хід стискання /compact: the line follows the compression turn\'s prompt too', async () => {
  const order: string[] = []
  const h = harness(ok(asked), {
    lastMessage: async () => 'fix it',
    log: text => void order.push(text),
    submit: async () => void order.push('submit'),
  })
  expect((await flush(h.io, h.state, h.turns.turns)).optimize).toBe('submitted')
  expect(order).toEqual(['submit', 'your last message: fix it'])
})

test('ReadLastMessage — пам\'ять і лічильник: the memory answers while its count stands; a counted entry (a prompt that may be the person\'s, a person\'s delivery) makes the next read take the rows, and a newer message they no longer show leaves none; a prompt is counted before it goes on and once it entered (CountEntry); a failed read leaves none and one debug line', async () => {
  const st = newFlushState()
  const debug: string[] = []
  const io = { sessionId: async () => 's1', lastMessage: async (): Promise<string | undefined> => 'from rows', debug: (t: string) => void debug.push(t) }
  st.person = { session: 's1', words: 'kept', seen: 0 }
  expect(await readLastMessage(io, st)).toBe('kept')
  // prompts that are never the person's leave the count
  for (const origin of ['plugin', 'task-notification', 'scheduled-trigger', 'peer', 'peer-send-message', 'auto-continuation']) notePrompt(st, origin)
  notePrompt(st, 'composer', true)
  noteDelivery(st, 'agent')
  expect(await readLastMessage(io, st)).toBe('kept')
  for (const origin of ['composer', 'sdk', 'bridge', 'unclassified', undefined]) notePrompt(st, origin)
  noteDelivery(st, 'person')
  expect(st.entered).toBe(6)
  expect(await readLastMessage(io, st)).toBe('from rows')
  expect(st.person).toEqual({ session: 's1', words: 'from rows', seen: 6 })
  // the newer message is folded already: none, never the older memory
  notePrompt(st, 'composer')
  expect(await readLastMessage({ ...io, lastMessage: async () => undefined }, st)).toBeUndefined()
  expect(st.person).toBeUndefined()
  st.person = { session: 's1', words: 'kept', seen: 0 }
  expect(await readLastMessage({ ...io, lastMessage: async () => Promise.reject(new Error('view')) }, st)).toBeUndefined()
  expect(st.person).toBeUndefined()
  expect(debug).toEqual(['last message not read: view'])
  // CountEntry: a read between the first count and the row keeps the older
  // message under the new count; the second count makes the next read take the rows
  const gap = newFlushState()
  let rows = 'P1'
  const live = { sessionId: async () => 's1', lastMessage: async (): Promise<string | undefined> => rows }
  await countEntry(gap, 'composer', undefined, async () => {
    expect(await readLastMessage(live, gap)).toBe('P1')
    rows = 'P2'
  })
  expect(gap.entered).toBe(2)
  expect(await readLastMessage(live, gap)).toBe('P2')
  // a failed prompt is counted twice all the same, and its failure goes on
  await expect(countEntry(gap, 'composer', undefined, async () => Promise.reject(new Error('drop')))).rejects.toThrow('drop')
  expect(gap.entered).toBe(4)
  // another session's memory is not this one's
  st.person = { session: 's0', words: 'kept', seen: st.entered! }
  expect(await readLastMessage(io, st)).toBe('from rows')
  // without the port (an older binding): none, the state untouched
  expect(await readLastMessage({ sessionId: async () => 's1' }, st)).toBeUndefined()
})
