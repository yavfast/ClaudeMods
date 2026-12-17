// [SP_NVAL_02_07] OnAgentSpawn, OnAgentReport, OnReceive, OnAppend and OnSubmit: the line a subagent's prompt
// gets, and the masking of a subagent's report, of a delivery into the session and of a subagent's message to
// the main conversation (the prompt row of an idle conversation, the delivery and the prompt of a running
// turn). Pure behind the spaces, the sources and the masking memory.

import { maskSet, type MaskMemory, maskText, type Pair } from './mask'
import { listConstants, listValues, type SourceIO } from './resolve'
import { errorText, type Ids, operation, type Store } from './space'
import { templateRow } from './templates'
import { DELIVERY_WITHHELD, REPORT_WITHHELD, SPAWN_LINE_MAX, SPAWN_NAMES_MAX, spawnLine, spawnName, spawnPart, spawnTemplates } from './texts'
import { codePoints } from './measure'
import { constantRow } from './tool'

export interface AgentDeps {
  st: Store
  src: SourceIO
  mm: MaskMemory
  ownTool: string // the full host name of `values` (STRUCT-08)
  ids(agentId: string | undefined): Ids // once per event (CONC-01)
}

async function pairsFor(d: AgentDeps, agentId: string | undefined): Promise<Pair[]> {
  return maskSet({ st: d.st, op: operation(d.st, d.ids(agentId)), src: d.src, mm: d.mm })
}

// ---- OnAgentSpawn

export interface SpawnEvent {
  prompt: string
  parentAgentId?: string
  [key: string]: unknown
}

const SPAWN_SPACES = ['SESSION', 'PROJECT', 'GLOBAL'] as const

// SPAWN_LINE with `k` positions of `cons`, then `temps` (a template a position), then `others` shown: the part the
// bounds cut ends with `+<N> more`, and the parts after it are left out ([SP_NVAL_01_08]).
function spawnText(tool: string, cons: readonly string[], temps: readonly string[], others: readonly string[], k: number): string {
  const more = cons.length + temps.length + others.length - k
  if (k < cons.length) return spawnLine(tool, spawnPart(cons.slice(0, k), more), null, null)
  const t = k - cons.length
  if (t < temps.length) return spawnLine(tool, spawnPart(cons, 0), spawnTemplates(temps.slice(0, t), more), null)
  return spawnLine(tool, spawnPart(cons, 0), temps.length > 0 ? spawnTemplates(temps, 0) : null, spawnPart(others.slice(0, t - temps.length), more))
}

// SPAWN_LINE after the prompt ([SP_NVAL_02_07], [C_NVAL_DEC_20]): the constants with their content (ListConstants of
// SESSION, PROJECT and GLOBAL without the shadowed, CONSTANT_ROW without the note, every row masked whole), then the
// command templates of any rights (TemplateRow without the shadowing, masked whole), then the names of the other
// values of the full list (no shadowed, built-in, read-only or template), in the order SESSION, PROJECT, GLOBAL and
// by name; positions one by one while at most SPAWN_NAMES_MAX and the line within SPAWN_LINE_MAX characters, the rest
// counted. References in the prompt stay as written. A failure to build the line leaves the prompt as it came.
export async function onAgentSpawn<R>(d: AgentDeps, e: SpawnEvent, next: (e: SpawnEvent) => Promise<R>): Promise<R> {
  let line: string | null = null
  try {
    const op = operation(d.st, d.ids(e.parentAgentId))
    const pairs = await maskSet({ st: d.st, op, src: d.src, mm: d.mm })
    const show = (c: string): string => maskText(c, pairs)
    const listed = (await listConstants(op, SPAWN_SPACES, show)).filter(c => c.shadowedBy === null)
    const cons = listed.filter(c => c.params.length === 0).map(c => show(constantRow(c, false)))
    const temps = listed.filter(c => c.params.length > 0).map(c => show(templateRow(c, false).join('\n')))
    const { rows } = await listValues(op)
    const others = rows
      .filter(r => r.space !== 'RUNTIME' && r.shadowedBy === null && !r.readonly && r.params.length === 0)
      .map(r => spawnName(r.space, r.name, r.hidden))
    const total = cons.length + temps.length + others.length
    let k = 0
    while (k < total && k < SPAWN_NAMES_MAX && codePoints(spawnText(d.ownTool, cons, temps, others, k + 1)) <= SPAWN_LINE_MAX) k++
    line = spawnText(d.ownTool, cons, temps, others, k)
  } catch (err) {
    d.st.io.debug(`named-values: OnAgentSpawn: ${errorText(err)}`)
  }
  return line === null ? next(e) : next({ ...e, prompt: `${e.prompt}\n\n${line}` })
}

// ---- The answers of a failed masking: one home for the hooks' own failure branches and the binding's `.catch`
// (a hook that throws is skipped by the host, and what it guards would go on unmasked).

// A report whose masking failed: its text withheld; a consumed report passes as it came.
export const reportWithheld = (r: ReportResult): ReportResult => (typeof r.text === 'string' ? { text: REPORT_WITHHELD } : r)

// A delivery whose masking failed: the person's own prompt from Remote Control as it came, any other without its text.
export const receiveWithheld = <E extends ReceiveEvent>(e: E): E => (e.origin.kind === 'bridge' ? e : { ...e, text: DELIVERY_WITHHELD })

// A row OnAppend masks: origin `peer` (a subagent's message to the main conversation, another Claude session's
// message), at the door `prompt` (it starts a turn of an idle conversation) or as the `queued_command`
// attachment of the door `delivery` (it reaches a running turn; live run of phase 7).
export const peerRow = (e: AppendEvent): boolean =>
  e.origin?.kind === 'peer' && (e.door === 'prompt' || (e.door === 'delivery' && e.message.type === 'attachment' && e.message.name === 'queued_command'))

// A row whose masking failed: a peer's row with one text block DELIVERY_WITHHELD, any other row as it came.
export const appendWithheld = <E extends AppendEvent>(e: E): E =>
  peerRow(e) ? { ...e, message: { ...e.message, content: [{ type: 'text', text: DELIVERY_WITHHELD }] } } : e

// A prompt a peer delivers into a running turn: `turnId` set (types 2.1.339: only then does a rewrite of its
// text apply), origin `peer`.
const peerSubmit = (e: SubmitEvent): boolean => e.turnId !== undefined && e.origin?.kind === 'peer'

// A prompt whose masking failed: a peer's delivered prompt with the text DELIVERY_WITHHELD, any other as it came.
export const submitWithheld = <E extends SubmitEvent>(e: E): E => (peerSubmit(e) ? { ...e, text: DELIVERY_WITHHELD } : e)

// ---- OnAgentReport

export interface ReportEvent {
  agentId: string
  text: string
  [key: string]: unknown
}

export type ReportResult = { text: string; [key: string]: unknown } | { consumed: string; text?: undefined }

// The report as the host would deliver it, masked; `review` and `warning` of a hook the host drops. A failure
// after `next` withholds the report: a hook that throws after `next` is skipped and the report goes unmasked.
export async function onAgentReport(d: AgentDeps, e: ReportEvent, next: (e: ReportEvent) => Promise<ReportResult>): Promise<ReportResult> {
  const r = await next(e)
  if (typeof r.text !== 'string') return r
  try {
    const t = maskText(r.text, await pairsFor(d, e.agentId))
    return t === r.text ? r : { text: t }
  } catch (err) {
    d.st.io.debug(`named-values: OnAgentReport: ${errorText(err)}`)
    return reportWithheld(r)
  }
}

// ---- OnReceive

export interface ReceiveEvent {
  origin: { kind: string; [key: string]: unknown }
  text: string
  agentId?: string
  [key: string]: unknown
}

// Every delivery before the host queues it, but the person's own prompt from Remote Control (origin `bridge`);
// `origin`, `event` and `agentId` stay as they came. A failed masking delivers DELIVERY_WITHHELD instead.
export async function onReceive<R>(d: AgentDeps, e: ReceiveEvent, next: (e: ReceiveEvent) => Promise<R>): Promise<R> {
  if (e.origin.kind === 'bridge') return next(e)
  let t: string
  try {
    t = maskText(e.text, await pairsFor(d, e.agentId))
  } catch (err) {
    d.st.io.debug(`named-values: OnReceive: ${errorText(err)}`)
    return next(receiveWithheld(e))
  }
  return t === e.text ? next(e) : next({ ...e, text: t })
}

// ---- OnAppend

export interface AppendBlock {
  type: string
  text?: string
  [key: string]: unknown
}

export interface AppendEvent {
  door: string
  origin?: { kind?: unknown; [key: string]: unknown }
  message: { content: AppendBlock[]; type?: unknown; name?: unknown; [key: string]: unknown }
  agentId?: string
  [key: string]: unknown
}

// A peer's row (peerRow): each text block masked before the host records it. Other rows pass untouched.
// A failed masking leaves one text block, DELIVERY_WITHHELD.
export async function onAppend<R>(d: AgentDeps, e: AppendEvent, next: (e: AppendEvent) => Promise<R>): Promise<R> {
  if (!peerRow(e)) return next(e)
  let content: AppendBlock[] | null = null
  try {
    const pairs = await pairsFor(d, e.agentId)
    let changed = false
    const out = e.message.content.map(b => {
      if (b.type !== 'text' || typeof b.text !== 'string') return b
      const t = maskText(b.text, pairs)
      if (t === b.text) return b
      changed = true
      return { ...b, text: t }
    })
    if (changed) content = out
  } catch (err) {
    d.st.io.debug(`named-values: OnAppend: ${errorText(err)}`)
    return next(appendWithheld(e))
  }
  if (content === null) return next(e)
  d.st.io.debug(`named-values: OnAppend masked a ${e.door} row of origin peer`)
  return next({ ...e, message: { ...e.message, content } })
}

// ---- OnSubmit

export interface SubmitEvent {
  text: string
  turnId?: string
  context?: readonly string[] // [SP_NVAL_02_12] the hidden context the model reads beside the prompt
  origin?: { kind?: unknown; [key: string]: unknown }
  [key: string]: unknown
}

// [SP_NVAL_02_07] A peer's prompt delivered into a running turn (peerSubmit): its text masked at
// `prompt.submit`, so the delivery the model reads and the queue record get the masked text. A prompt that
// starts a turn takes no rewrite here: OnAppend masks its row. A failed masking delivers DELIVERY_WITHHELD.
export async function onSubmit<R>(d: AgentDeps, e: SubmitEvent, next: (e: SubmitEvent) => Promise<R>): Promise<R> {
  if (!peerSubmit(e)) return next(e)
  let text: string
  try {
    text = maskText(e.text, await pairsFor(d, undefined))
  } catch (err) {
    d.st.io.debug(`named-values: OnSubmit: ${errorText(err)}`)
    return next(submitWithheld(e))
  }
  if (text === e.text) return next(e)
  d.st.io.debug('named-values: OnSubmit masked a prompt of origin peer delivered into a running turn')
  return next({ ...e, text })
}
