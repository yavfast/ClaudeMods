// [SP_CTX_02_75] [C_CTX_DEC_45] StageEndAdvice: the third channel of the soft
// hint ([SP_CTX_02_37]). When the agent marks the end of a stage in the plan
// it keeps for the session view (another mod's tool), the line proposes to
// fold everything since the last compressed block into one stage record, with
// the call ready but for its summary. It never queues, closes or tags
// anything, and says nothing when the fold would not pay. Pure logic behind
// the ports of the soft hint; register.ts binds it to `$`.
import type { SessionMessage } from 'claude-code'
import { breakEven, cacheCost, cacheShape, requestsSoFar, verdictOf, type Verdict } from './cache'
import { personDelivered, type QueuedDelivery } from './deliveries'
import { collectMedia, indexRows, MAX_KEEP, narrowEnd, OWN_TOOLS, personRowKind, touchedBy, unmatchedIn } from './edits'
import { answerText, claim, given, HINT_BATCH, HINT_CANDIDATES, measure, once, requestsText, stepThreshold, SUGGESTION, verdictText, type Deadline, type HintIO, type HintMemo, type HintOutcome } from './hints'
import { charsOf, isCollapseRow, resultsOf, rowChars } from './rows'
import { carrierRow, markIndex, tokensText, turnPrompt } from './stages'
import type { TagRegistry } from './tags'

// ---- [SP_CTX_01_12] constants

// the tool whose stage marks the advice reads: the plan of the `visual` mod
export const PLAN_TOOL = 'mcp__visual__session_view'
// tokens a stage record is taken to hold
export const STAGE_RECORD = 1_500
// how long the plan's answer waits for the line: a stage's end is rare, and a
// loaded machine needs more than the other channels' HINT_WAIT_MS
export const STAGE_WAIT_MS = 2_000

const ENDED = /^session_view: stage ok — (\S+)(?: started and)? (?:done|failed|skipped)\b/

// [SP_CTX_02_75] PlanStageEnd: the id of the plan's stage this call ended, or
// undefined: another tool or operation, a refusal, a mark that changed
// nothing or did not end a stage. The answer's text is the core's `text` or,
// where a hook answered the call itself (the plan's mod does), its `result`.
// Pure.
export function planStageEnd(call: { tool: string; input: unknown }, done: { text?: unknown; result?: unknown; isError?: unknown }): string | undefined {
  const text = done.text ?? done.result
  if (call.tool !== PLAN_TOOL || done.isError === true || typeof text !== 'string') return undefined
  if (typeof call.input !== 'object' || call.input === null || (call.input as { op?: unknown }).op !== 'stage') return undefined
  return ENDED.exec(text)?.[1]
}

export type StageSpan = { first: number; last: number; keep?: number }

// The rows a..b without the ends that would part a call from its result: a
// call whose result lies past b goes with all after it, a result whose call
// lies before a goes with all before it. Undefined when nothing is left.
function wholePairs(rows: readonly SessionMessage[], a: number, b: number): { first: number; last: number } | undefined {
  for (;;) {
    const answered = new Set<string>()
    for (let i = a; i <= b; i++) for (const r of resultsOf(rows[i]!)) answered.add(r.tool_use_id)
    const made = new Set<string>()
    let first = a
    let last = b
    for (let i = a; i <= last; i++) {
      if (resultsOf(rows[i]!).some(r => !made.has(r.tool_use_id))) first = i + 1
      if (rows[i]!.toolUses.some(u => !answered.has(u.tool_use_id))) last = i - 1
      for (const u of rows[i]!.toolUses) made.add(u.tool_use_id)
    }
    if (first > last) return undefined
    if (first === a && last === b) {
      // [SP_CTX_02_03] a range cannot end on a row of thinking alone: the
      // advice names the end PrepareEdits would narrow it to (NarrowEnd)
      last = narrowEnd(rows, first, last)
      return first <= last ? { first, last } : undefined
    }
    a = first
    b = last
  }
}

// [SP_CTX_02_75] The rows a stage record would stand for: from after the last
// collapse record or the block a close reported (never row 0: HEAD_ROW) to
// the last row before the call at `carrier`, less the text of that response,
// in whole call pairs. A result with a message of the person delivered behind
// it cannot be folded ([SP_CTX_02_58]), so of the parts around such results
// it is the largest. `keep`: the person's request of this turn, when it lies
// inside. Pure.
export function stageSpan(rows: readonly SessionMessage[], reg: Pick<TagRegistry, 'lastClosed'>, carrier: number, delivered: readonly QueuedDelivery[] = []): StageSpan | undefined {
  let from = 0
  for (let i = Math.min(carrier, rows.length) - 1; i > from; i--)
    if (isCollapseRow(rows[i]!)) from = i
  const closed = reg.lastClosed ? markIndex(rows, reg.lastClosed.end) : -1
  if (closed !== 'lost') from = Math.max(from, closed)
  let end = Math.min(carrier, rows.length)
  while (end - 1 > from && rows[end - 1]!.role === 'assistant' && !rows[end - 1]!.toolUses.length) end--
  let best: { first: number; last: number } | undefined
  let size = 0
  let at = from + 1
  for (let i = at; i <= end; i++) {
    if (i < end && !personDelivered(rows, i, delivered)) continue
    const part = wholePairs(rows, at, i - 1)
    const chars = part ? charsOf(rows, part.first, part.last) : 0
    if (part && chars > size) {
      best = part
      size = chars
    }
    at = i + 1
  }
  if (!best) return undefined
  const p = turnPrompt(rows, carrier)
  return { ...best, ...(p >= best.first && p <= best.last && personRowKind(rows[p]) ? { keep: p } : {}) }
}

// `given`, `opened`: the arguments of AnswerText ([SP_CTX_02_85]); `keeps`:
// every row the call names in "keep" (the turn's request and the person's
// rows where unmatched prompt media may lie), in place of `keep` alone
export type StageOffer = StageSpan & { keeps?: readonly number[] } & { stage: string; freed: number; conversation: number; rewrite: number; rStar: number; rHat: number; verdict: Exclude<Verdict, 'not-yet'>; given: number; opened: boolean }

// [SP_CTX_02_75] StageEndText: one line; the call in it is JSON as it stands.
export function stageEndText(o: StageOffer): string {
  const kept = o.keeps ?? (o.keep !== undefined ? [o.keep] : [])
  const keep = kept.length ? `"keep":[${kept.join(',')}],` : ''
  const call = `{"edits":[{"op":"collapse","from_index":${o.first},"to_index":${o.last},${keep}"summary":"<goal; decisions with their reasons; facts with sources; changed files; open questions; the person's words still in force>"}]}`
  return `${SUGGESTION} stage "${o.stage}" of your plan ended: rows #${o.first}..#${o.last}, not compressed yet (~${tokensText(o.freed)} of the ~${tokensText(o.conversation)} conversation) can become one stage record. Call ${OWN_TOOLS}context_edit with ${call}, then end the turn with a one-line status: that is no stop for the person, the mod applies the edit and resumes the session by itself at once (when the request is finished, add "resume": false). It rewrites the prompt cache once (~${tokensText(o.rewrite)}); pays back after ~${requestsText(o.rStar)} requests, this conversation has made ~${requestsText(o.rHat)} → ${verdictText(o.verdict)}. A skill or a file read in these rows goes too: the apply report lists what went, with the call to open each again. That the next stage still needs these rows is a reason to decline. ${answerText(o.given, o.opened)}`
}

export type StageAdviceIO = HintIO & {
  // [SP_CTX_02_18] Key(), read before the rows; the line names row indexes,
  // so it renews listedKey as a listing does
  key: () => Promise<string>
  setListed: (key: string) => void
  // [SP_CTX_02_58] the host's mid-turn deliveries not put back as rows yet
  deliveries: () => Promise<readonly QueuedDelivery[]>
}

type Outcome = { outcome: HintOutcome; line?: string }

// [SP_CTX_02_75] StageEndAdvice, after the call `callId` that ended `stage`.
// One check at a time with the other channels. A check that proposes nothing
// writes nothing: the rows wait for the next stage's end.
export function stageEndAdvice(io: StageAdviceIO, memo: HintMemo, stage: string, callId: string | undefined, d: Deadline = { expired: false, claimed: false }): Promise<Outcome> {
  return once(memo, async () => {
    const tags = await io.readTags()
    const aliases = await io.readAliases()
    if (tags.state !== 'ok' || aliases.state === 'unreadable') return { outcome: 'no-registry' }
    const reg = tags.value
    const state = reg.hint
    const { tokens, window } = await io.request()
    if (tokens === undefined) return { outcome: 'no-size' }
    // a line given and left: again only after a step of growth
    if (state?.boundary !== undefined && tokens >= state.boundary && tokens - state.boundary < stepThreshold(window)) return { outcome: 'repeated' }
    const key = await io.key()
    const rows = await io.rows()
    const span = stageSpan(rows, reg, carrierRow(rows, callId), await io.deliveries())
    if (!span) return { outcome: 'small-batch' }
    const q = await io.readQueue()
    const ix = indexRows(rows)
    const queued = q.state === 'unreadable' ? [] : q.value.edits
    // the agent compresses these rows already
    if (queued.some(e => touchedBy(rows, e, ix)?.rows.some(i => i >= span.first && i <= span.last))) return { outcome: 'queued' }
    const { conversation, whole, ratio } = await measure(io, rows, reg)
    const chars = charsOf(rows, span.first, span.last) - (span.keep !== undefined ? rowChars(rows[span.keep]!) : 0)
    const freed = Math.round(chars / ratio - STAGE_RECORD)
    if (freed < Math.max(HINT_CANDIDATES, HINT_BATCH * conversation)) return { outcome: 'small-batch' }
    const api = io.api ? await io.api().catch((): readonly unknown[] => []) : []
    // [SP_CTX_02_75] prompt media no row could be tied to may lie in a row
    // of the span ([SP_CTX_02_10]): the apply would refuse a collapse that
    // folds it. A row of the person's goes into "keep"; one that cannot (a
    // command row, a reminder) leaves no call to give.
    const { unmatchedPromptMedia, unmatchedRows } = collectMedia(api, rows)
    const folded = Array.from({ length: span.last - span.first + 1 }, (_, k) => span.first + k).filter(i => i !== span.keep)
    const suspect = unmatchedIn(rows, folded, { unmatchedPromptMedia, unmatchedRows })
    if (suspect.length >= MAX_KEEP || suspect.some(i => !personRowKind(rows[i]))) return { outcome: 'unmatched-media' }
    const keeps = [...(span.keep !== undefined ? [span.keep] : []), ...suspect].sort((a, b) => a - b)
    const shape = cacheShape(rows, api)
    const { rewrite } = cacheCost(shape, span.first, freed, whole, ratio, Infinity)
    const rStar = breakEven({ rewrite, freed, summary: STAGE_RECORD, request: tokens })
    const rHat = requestsSoFar(shape)
    const verdict = verdictOf(rStar, rHat)
    if (verdict === 'not-yet') return { outcome: 'not-worth' }
    const n = given(state, tokens)
    const line = stageEndText({ ...span, keeps, stage, freed, conversation, rewrite, rStar, rHat, verdict, given: n, opened: reg.guideOpened === true })
    if (d.expired) return { outcome: 'expired' }
    const got = await claim(io, state, { ...(state?.proposed !== undefined ? { proposed: state.proposed } : {}), tokens, marks: aliases.value.next, boundary: tokens, given: n }, d)
    if (got === 'late') return { outcome: 'expired' }
    if (got === 'taken') return { outcome: 'not-claimed' }
    memo.checked = undefined
    io.setListed(key)
    return { outcome: 'hint', line }
  })
}
