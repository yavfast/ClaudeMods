// [SP_NVAL_02_07] OnAgentSpawn, OnAgentReport, OnReceive and OnAppend: the line a subagent's prompt gets,
// and the masking of a subagent's report, of a delivery into the session and of the prompt row that carries a
// subagent's message to the main conversation. Pure behind the spaces, the sources and the masking memory.

import { maskSet, type MaskMemory, maskText, type Pair } from './mask'
import { listValues, type SourceIO } from './resolve'
import { errorText, type Ids, operation, type Store } from './space'
import { DELIVERY_WITHHELD, REPORT_WITHHELD, SPAWN_NAMES_MAX, spawnLine } from './texts'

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

// SPAWN_LINE after the prompt: the names of the full list without the shadowed and the built-in, in the order
// SESSION, PROJECT, GLOBAL and by name, at most SPAWN_NAMES_MAX, then the count of the rest. References in the
// prompt stay as written. A failure to build the line leaves the prompt as it came.
export async function onAgentSpawn<R>(d: AgentDeps, e: SpawnEvent, next: (e: SpawnEvent) => Promise<R>): Promise<R> {
  let line: string | null = null
  try {
    const { rows } = await listValues(operation(d.st, d.ids(e.parentAgentId)))
    const named = rows.filter(r => r.space !== 'RUNTIME' && r.shadowedBy === null)
    const names = named.slice(0, SPAWN_NAMES_MAX).map(r => ({ space: r.space, name: r.name, hidden: r.hidden }))
    line = spawnLine(d.ownTool, names, named.length - names.length)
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

// A row whose masking failed: a peer's prompt row with one text block DELIVERY_WITHHELD, any other row as it came.
export const appendWithheld = <E extends AppendEvent>(e: E): E =>
  e.door === 'prompt' && e.origin.kind === 'peer' ? { ...e, message: { ...e.message, content: [{ type: 'text', text: DELIVERY_WITHHELD }] } } : e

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
  origin: { kind: string; [key: string]: unknown }
  message: { content: AppendBlock[]; [key: string]: unknown }
  agentId?: string
  [key: string]: unknown
}

// A row of the door `prompt` with origin `peer` (a subagent's message to the main conversation, another
// Claude session's message): each text block masked before the host records it. Other rows pass untouched.
// A failed masking leaves one text block, DELIVERY_WITHHELD.
export async function onAppend<R>(d: AgentDeps, e: AppendEvent, next: (e: AppendEvent) => Promise<R>): Promise<R> {
  if (e.door !== 'prompt' || e.origin.kind !== 'peer') return next(e)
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
  return content === null ? next(e) : next({ ...e, message: { ...e.message, content } })
}
