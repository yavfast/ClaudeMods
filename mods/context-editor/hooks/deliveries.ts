// Deliveries of the host in the middle of a turn ([SP_CTX_01_22]): a message
// the person typed while the agent worked, a subagent's report, a background
// task's notification. The host files each as a `queued_command` attachment
// hanging behind a tool_result row and shows it to the model as a system
// turn; it is no conversation row. A row the compaction handler returns with
// its handle brings its attachments along; a rebuilt one does not (spike
// context_editor_attachments; plugin-hooks 43-44). So the mod records the
// rendered text when it passes `session.append` (RecordDelivery,
// [SP_CTX_02_35]) and inserts it as a row right after its rebuilt anchor
// (InsertDeliveries, [SP_CTX_02_36]). Pure logic behind a small port;
// register.ts binds it to `$` on the deliveries' own serial chain.
import type { SessionMessage } from 'claude-code'
import { commandOf, hostFrame, isCollapseRow, isDescribedText, isEmptyRow, isModText, isPlainUserRow, markerKind, PLUGIN_FRAME, resultsOf, rowChars } from './rows'
import { REMINDER_CLOSE, REMINDER_PREFIX } from './media'
import { isCount, jsonObject, trimOldest, type Read, type Renew, type Update } from './store'

// [SP_CTX_01_12]
export const MAX_DELIVERIES = 200
export const MAX_DELIVERY_TEXT = 40_000

// [SP_CTX_01_12] The first non-empty line after the opening
// `<system-reminder…>` tag of a rendered delivery, by class (host texts of
// 2.1.295-2.1.296, transcript decd4bc6).
export const DELIVERY_FRAMES = {
  person: 'The user sent a new message while you were working:',
  agent: 'Another Claude session sent a message while you were working:',
  task: '[SYSTEM NOTIFICATION - NOT USER INPUT]',
} as const

// The paragraph the host puts after the person's words in a delivery.
const PERSON_TAIL = 'This is how Claude Code surfaces'
const OPENING = /^<system-reminder(?:\s[^>]*)?>[^\S\n]*\n/

export type DeliveryKind = 'person' | 'agent' | 'task' | 'other'

// [SP_CTX_01_22]
export type QueuedDelivery = {
  uuid: string
  anchor: string[]
  kind: DeliveryKind
  origin: string
  text: string
  cut: number
  media: number
  at: number
}

export type Deliveries = { items: QueuedDelivery[] }

export const EMPTY_DELIVERIES: Deliveries = { items: [] }

// [SP_CTX_01_22] DeliveryKind: by the frame of the text, not by the origin,
// which differs between hosts (`unclassified` in stream-json, `composer` in
// the terminal, `peer` for subagents in VS Code).
export function deliveryKind(text: string): DeliveryKind {
  const t = text.trimStart()
  const open = OPENING.exec(t)
  if (!open) return 'other'
  const first = t
    .slice(open[0].length)
    .split('\n')
    .find(l => l.trim() !== '')
    ?.trim()
  if (first === DELIVERY_FRAMES.person) return 'person'
  if (first === DELIVERY_FRAMES.agent) return 'agent'
  if (first === DELIVERY_FRAMES.task) return 'task'
  return 'other'
}

// [SP_CTX_02_02] PersonText of an inserted delivery: the person's words of a
// person delivery, "" for a subagent's report or a task's notification,
// undefined for a text that is no delivery of those classes.
export function deliveryWords(text: string): string | undefined {
  const kind = deliveryKind(text)
  if (kind === 'agent' || kind === 'task') return ''
  if (kind !== 'person') return undefined
  const t = text.trimStart()
  const body = t.slice(t.indexOf(DELIVERY_FRAMES.person) + DELIVERY_FRAMES.person.length)
  const ends = [body.indexOf(`\n${PERSON_TAIL}`), body.indexOf(REMINDER_CLOSE)].filter(k => k >= 0)
  return (ends.length ? body.slice(0, Math.min(...ends)) : body).trim()
}

// [SP_CTX_02_02] Rows the host writes as user rows that are no message of
// the person: a plugin's prompt in its frame, and rows of host tags.
// (`<command-message>` alone, without `<command-name>`, is the host's notice of a running command)
// (`[Request interrupted by user…]`: the host's row of an interrupted turn or tool call)
const HOST_ROWS = ['<local-command-stdout>', '<local-command-caveat>', '<task-notification>', '<command-message>', '[Request interrupted by user']
// leading closed spans the host puts before the person's words (VS Code: the
// open file, the selection in the editor)
// (`<system-reminder id="…">`: a subagent's report, [SP_CTX_02_02], phase 20)
const LEADING_SPAN = /^\s*<(ide_opened_file|ide_selection|system-reminder)(?:\s[^>]*)?>[\s\S]*?<\/\1>/

// [SP_CTX_01_12] The start of a built-in compaction's summary (spike
// context_editor_handoff_long, Entry 2).
export const SUMMARY_OPENER = 'This session is being continued from a previous conversation'

// [SP_CTX_02_02] PersonText: what the person wrote in a user row; "" for a
// row that is no message of the person. Leading `<ide_opened_file>`,
// `<ide_selection>` and `<system-reminder>` spans are taken off; a slash command's arguments are
// the person's words, except the mod's own /compact (review round 40) and
// any /rename: a session's name is no message, and the stream-json host shows
// the mod's own /rename as a command row ([SP_CTX_02_73]).
export function personText(raw: string): string {
  return personWords(raw, false)
}

// [SP_CTX_02_77] PersonShown: PersonText for the person's own eyes. A slash
// command keeps its name before its arguments, and one without arguments is
// its name: to the person the command is the message.
export function personShown(raw: string): string {
  return personWords(raw, true)
}

function personWords(raw: string, named: boolean): string {
  // [SP_CTX_01_22] an inserted delivery: the person's words, or none of a subagent's or a task's
  const delivered = deliveryWords(raw)
  if (delivered !== undefined) return delivered
  let t = raw.trim()
  for (let m = LEADING_SPAN.exec(t); m; m = LEADING_SPAN.exec(t)) t = t.slice(m[0].length).trim()
  const cmd = commandOf(t)
  if (cmd) {
    // only the mod's own /compact with its exact marker, of now or before (review round 41)
    if (cmd.name === '/compact' && markerKind(cmd.args) !== undefined) return ''
    if (cmd.name === '/rename') return ''
    return named ? `${cmd.name} ${cmd.args}`.trim() : cmd.args
  }
  // a replacement (of now or marked with MARK before phase 28) and the mod's own words
  if (isModText(t) || t.startsWith(SUMMARY_OPENER)) return ''
  // [SP_CTX_02_58] the text of an expanded skill or a subagent's report is no person's words
  if (hostFrame(t)) return ''
  if (PLUGIN_FRAME.test(t) || HOST_ROWS.some(tag => t.startsWith(tag))) return ''
  return t
}

const KINDS: readonly string[] = ['person', 'agent', 'task', 'other']

function isItem(raw: unknown): raw is QueuedDelivery {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return false
  const e = raw as Record<string, unknown>
  return (
    typeof e.uuid === 'string' &&
    Array.isArray(e.anchor) &&
    e.anchor.length > 0 &&
    e.anchor.every(a => typeof a === 'string') &&
    typeof e.kind === 'string' &&
    KINDS.includes(e.kind) &&
    typeof e.origin === 'string' &&
    typeof e.text === 'string' &&
    e.text.trim() !== '' &&
    e.text.length <= MAX_DELIVERY_TEXT + 100 &&
    isCount(e.cut) &&
    isCount(e.media) &&
    isCount(e.at)
  )
}

// [SP_CTX_01_22] Read states as the queue's: a bad item makes the file
// unreadable, never silently an empty list.
export function parseDeliveries(text: string): Read<Deliveries> {
  const raw = jsonObject(text)
  if (raw.state === 'unreadable') return raw
  const items = raw.value.items
  if (!Array.isArray(items) || items.length > MAX_DELIVERIES) return { state: 'unreadable', reason: 'bad field(s): items' }
  const bad = items.findIndex(e => !isItem(e))
  return bad >= 0 ? { state: 'unreadable', reason: `bad item ${bad + 1}` } : { state: 'ok', value: { items } }
}

// [SP_CTX_01_22] The oldest items go while there are more than
// MAX_DELIVERIES or the file would exceed `maxBytes` (MAX_QUEUE_BYTES).
export function trimDeliveries(d: Deliveries, maxBytes: number): Deliveries {
  const items = trimOldest(d.items, MAX_DELIVERIES, maxBytes, i => ({ items: i }))
  return items === d.items ? d : { items }
}

// ---- [SP_CTX_02_35] RecordDelivery

// The module's memory: the result ids of the last tool-result row of the main
// conversation that passed `session.append`.
export type AnchorMemory = { ids: string[] }

export function newAnchorMemory(): AnchorMemory {
  return { ids: [] }
}

// What RecordDelivery reads of a `session.append` event.
export type DeliveryEvent = {
  door: string
  uuid: string
  agentId?: string
  origin: { kind: string }
  message: { type?: string; name?: string; content?: readonly { type: string; [field: string]: unknown }[] }
}

// [SP_CTX_02_35] One event of the main conversation: a tool-result row sets
// the anchor, a prompt or a response row clears it, a `queued_command`
// delivery behind an anchor gives the item to record. Other doors leave the
// anchor: a chain of deliveries after one result shares it. A subagent's
// event changes nothing. Pure but for `mem`.
export function observeAppend(mem: AnchorMemory, e: DeliveryEvent, now: number): QueuedDelivery | undefined {
  if (e.agentId) return undefined
  const blocks = e.message.content ?? []
  if (e.door === 'tool-result') {
    mem.ids = blocks.filter(b => b.type === 'tool_result').map(b => String(b.tool_use_id))
    return undefined
  }
  if (e.door === 'prompt' || e.door === 'response') {
    mem.ids = []
    return undefined
  }
  if (e.door !== 'delivery' || e.message.type !== 'attachment' || e.message.name !== 'queued_command') return undefined
  const full = blocks.flatMap(b => (b.type === 'text' && typeof b.text === 'string' ? [b.text] : [])).join('\n')
  // not observed (35 of 35 behind a tool_result row): not recorded
  if (!mem.ids.length || !full.trim()) return undefined
  const { text, cut } = cutDelivery(full)
  return {
    uuid: e.uuid,
    anchor: [...mem.ids],
    kind: deliveryKind(full),
    origin: typeof e.origin?.kind === 'string' ? e.origin.kind : '?',
    text,
    cut,
    media: blocks.filter(b => b.type !== 'text').length,
    at: now,
  }
}

const TAG = /<(\/?)([A-Za-z][\w-]*)(?:\s[^<>]*)?>/g

// The first closing tag of `name` in `full` that ends after `from`, exactly as
// written: the terminal host closes a pasted text as `</pasted_content id="…">`,
// with the attribute on the closing tag too.
function closeAfter(full: string, name: string, from: number): string | undefined {
  for (const m of full.matchAll(new RegExp(`</${name}(?:\\s[^<>]*)?>`, 'g'))) if ((m.index ?? 0) + m[0].length > from) return m[0]
  return undefined
}

// The closing tags a cut after `head` takes away: the tags `head` opens and
// does not close, innermost first, each only when the full text closes it
// after the cut (a tag the cut splits counts; a `<br>` or `Array<string>` in
// the body opens nothing), each as the full text writes it. Pure.
function closingTags(full: string, head: string): string {
  const open: string[] = []
  for (const m of head.matchAll(TAG)) {
    const k = open.lastIndexOf(m[2]!)
    if (!m[1]) open.push(m[2]!)
    else if (k >= 0) open.length = k
  }
  return open
    .reverse()
    .flatMap(name => {
      const close = closeAfter(full, name, head.length)
      return close ? [`\n${close}`] : []
    })
    .join('')
}

// [SP_CTX_02_35] A delivery longer than `max` is cut inside its body. In the
// host's frame (the text starts with REMINDER_PREFIX) the closing tags the cut
// took come back after the cut mark, so the row an apply inserts stays a
// well-formed system reminder and never reads as the person's own text (audit
// PL_AUD_CTX, CF-9). The head makes room for them: the text is at most `max`
// plus the mark. Contract: `full` is the host's original delivery text. The
// function is not idempotent (cutting a cut text changes it again), so a cut
// text is never recorded or cut a second time.
export function cutDelivery(full: string, max = MAX_DELIVERY_TEXT): { text: string; cut: number } {
  if (full.length <= max) return { text: full, cut: 0 }
  const framed = full.trimStart().startsWith(REMINDER_PREFIX)
  const tail = (head: string) => (framed ? closingTags(full, head) : '')
  let head = full.slice(0, max)
  // each pass shortens the head, so the loop ends; a shorter head may close
  // fewer tags than the room it left, so it can over-cut a little (harmless)
  for (let t = tail(head); head.length + t.length > max; t = tail(head)) head = full.slice(0, Math.max(0, max - t.length))
  const cut = full.length - head.length
  return { text: `${head}… [context-editor: ${cut} chars cut]${tail(head)}`, cut }
}

// [SP_CTX_01_22] The list with `item`, or undefined: a copy the stream-json
// host passes again after a compaction (same text, an anchor id in common).
export function withDelivery(d: Deliveries, item: QueuedDelivery, maxBytes: number): Deliveries | undefined {
  if (d.items.some(x => x.text === item.text && x.anchor.some(id => item.anchor.includes(id)))) return undefined
  return trimDeliveries({ items: [...d.items, item] }, maxBytes)
}

// [SP_CTX_02_35] Writes one item through the Renew port of the deliveries'
// Store ([SP_CTX_01_07]): an unreadable file is moved aside and the list
// starts anew; one that cannot be moved aside is never overwritten. A
// failure loses this item only.
export async function recordDelivery(renew: Renew<Deliveries>, item: QueuedDelivery, maxBytes: number): Promise<void> {
  await renew(d => withDelivery(d, item, maxBytes))
}

// [SP_CTX_02_07] The items an apply no longer needs go; items recorded
// meanwhile stay. An unreadable file is left alone (Update).
export async function pruneDeliveries(update: Update<Deliveries>, done: ReadonlySet<string>): Promise<void> {
  if (!done.size) return
  await update(d => {
    const items = d.items.filter(x => !done.has(x.uuid))
    return items.length !== d.items.length ? { items } : undefined
  })
}

// ---- [SP_CTX_02_36] InsertDeliveries

export type Inserted = {
  rows: SessionMessage[]
  counts: { inserted: number; removed: number }
  // uuids of the items no longer needed
  done: Set<string>
  // the size of the inserted rows: no space freed or taken by the edits
  added: number
}

const holds = (row: SessionMessage, ids: ReadonlySet<string>) => resultsOf(row).some(t => ids.has(t.tool_use_id))

// [SP_CTX_02_36] "Already a row": a user row with the delivery's text stands
// right after the row that holds one of its anchor ids, past other result-less
// user rows only. The same text elsewhere (the person typed "ok" twice, or
// under another anchor) is another delivery.
function alreadyRow(before: readonly SessionMessage[], anchor: ReadonlySet<string>, text: string): boolean {
  return before.some((r, i) => {
    if (!holds(r, anchor)) return false
    for (let j = i + 1; j < before.length; j++) {
      const n = before[j]!
      if (!isPlainUserRow(n)) return false
      if (n.text === text) return true
    }
    return false
  })
}

// [SP_CTX_02_36] Each delivery goes back as a user row right after its anchor
// row when that row goes without a handle (the host does not carry its
// attachments then): the host merges both into one user message, tool_result
// first, with no pairing repair. An anchor kept with its handle carries the
// attachment itself, unless `goes` says the row leaves later (DropOwnCalls
// removes a row of own results kept by its handle outside the API window); an
// anchor a drop or a collapse took takes the delivery along; a summarize keeps
// it, after the result row under its fresh id. `before`: the rows the edits
// applied to; `rows`: ApplyEdits' output; `renamed`: an applied summarize's
// tool_use_id → FreshId; `allRebuilt`: a seed, where no row keeps a handle. Pure.
export function insertDeliveries(
  before: readonly SessionMessage[],
  rows: readonly SessionMessage[],
  items: readonly QueuedDelivery[],
  renamed: ReadonlyMap<string, string>,
  allRebuilt: boolean,
  goes: (row: SessionMessage) => boolean = () => false,
): Inserted {
  const after = new Map<number, SessionMessage[]>()
  const out: Inserted = { rows: [], counts: { inserted: 0, removed: 0 }, done: new Set(), added: 0 }
  for (const item of items) {
    const anchor = new Set(item.anchor)
    if (!before.some(r => holds(r, anchor)) || alreadyRow(before, anchor, item.text)) {
      out.done.add(item.uuid)
      continue
    }
    const ids = new Set([...item.anchor, ...item.anchor.flatMap(id => (renamed.has(id) ? [renamed.get(id)!] : []))])
    const k = rows.findIndex(r => holds(r, ids))
    if (k < 0) {
      out.counts.removed += 1
      out.done.add(item.uuid)
      continue
    }
    if (rows[k]!.handle !== undefined && !allRebuilt && !goes(rows[k]!)) continue
    const row: SessionMessage = { role: 'user', text: item.text, toolUses: [] }
    after.set(k, [...(after.get(k) ?? []), row])
    out.counts.inserted += 1
    out.added += rowChars(row)
    out.done.add(item.uuid)
  }
  rows.forEach((r, i) => out.rows.push(r, ...(after.get(i) ?? [])))
  return out
}

// [SP_CTX_02_77] LastPersonMessage: the person's latest message, as
// PersonShown gives it, among `rows` and the deliveries that are no rows yet
// (`items`, each behind a result of its anchor row). The scan goes from the
// end back to the latest collapse record and no further: a collapse takes the
// person's rows of its span into the archive ([SP_FOLD_02_04]), so a message
// before the record may be older than one it folded. There, behind a prompt a
// describe replaced, behind the host's own summary and at a prompt without
// text (media alone) there is none: the latest message is not in sight, and
// an older one must not stand for it. A row a collapse kept stands after its
// record and reads as a later message: the caller reads the rows only when a
// message entered since its last read (ReadLastMessage). Pure.
export function lastPersonMessage(rows: readonly SessionMessage[], items: readonly QueuedDelivery[]): string | undefined {
  const person = items.filter(x => x.kind === 'person')
  for (let i = rows.length - 1; i >= 0; i--) {
    const row = rows[i]!
    const ids = person.length ? new Set(resultsOf(row).map(t => t.tool_use_id)) : undefined
    if (ids?.size) {
      // the deliveries behind this row, the latest first
      const hung = person.filter(x => x.anchor.some(id => ids.has(id))).sort((a, b) => b.at - a.at)
      for (const x of hung) {
        const words = deliveryWords(x.text)
        if (words) return words
      }
    }
    if (isPlainUserRow(row)) {
      // a prompt of media alone: a plain read gives it as an empty row
      if (isEmptyRow(row)) return undefined
      const words = personShown(row.text)
      if (words) return words
      const text = row.text.trimStart()
      // the host's summary, or a prompt whose media a describe replaced
      // (PersonText reads it as a replacement)
      if (text.startsWith(SUMMARY_OPENER) || isDescribedText(text)) return undefined
    }
    if (isCollapseRow(row)) return undefined
  }
  return undefined
}

// [SP_CTX_02_02] PersonDelivered: a person's delivery, not yet a row, hangs
// behind a result of rows[i]. The host writes each result as a row of its own,
// of parallel calls too (plugin-hooks 40), so a drop of that call and a
// collapse of the row take the delivery alike.
export function personDelivered(rows: readonly SessionMessage[], i: number, items: readonly QueuedDelivery[]): boolean {
  const r = rows[i]
  if (!r || !resultsOf(r).length) return false
  const ids = new Set(resultsOf(r).map(t => t.tool_use_id))
  return items.some(x => x.kind === 'person' && x.anchor.some(id => ids.has(id)))
}
