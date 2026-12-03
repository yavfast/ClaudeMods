// [PL_SESS_P7] [SP_SESS_01_16] [SP_SESS_02_15] The strip above the prompt: the fields of `Page.strip` in their
// order from the view data, the page's state always last; joined by ` · `, at most STRIP_MAX characters, cut from
// the end of the fields. Pure: the snapshot step computes it with every snapshot, the server stopped too.
// [PL_SESS_P16] Its buttons, whether the hook draws it (`stripView`) and what its presses do (`stripPresses`).

import type { RenderSurface } from 'claude-code'
import { STRIP_MAX } from './constants'
import type { Lang } from './labels'
import type { StripMarks } from './types'
import type { ViewData } from './viewdata'

/** [SP_SESS_01_11] The fields of `Page.strip` (the vocabulary's enum of `Page.strip` names the same; a test compares them). */
export const STRIP_FIELDS = ['stage', 'progress', 'agents', 'focus', 'time'] as const

/** [SP_SESS_01_11] A field of `Page.strip`. */
export type StripField = (typeof STRIP_FIELDS)[number]

/** [SP_SESS_01_11] `Page.strip` when the layout gives none. */
export const STRIP_DEFAULT: readonly StripField[] = ['stage', 'progress', 'agents', 'focus']

/**
 * [SP_SESS_01_16] The page's state: `open` — a tab is connected; `idle` — the server runs (or starts), no tab;
 * `failed` — the server failed; `stopped` — no server.
 */
export type PageState = 'open' | 'idle' | 'failed' | 'stopped'

/** What the strip is made of. */
export type StripInput = {
  fields: readonly StripField[]
  data: ViewData
  /** The name of the newest `hot` object, or null. */
  focus: string | null
  page: PageState
  lang: Lang
}

/** [SP_SESS_01_16] The words of the strip by language. */
const WORDS: Readonly<Record<Lang, {
  stage: (n: number, of: number) => string
  progress: (p: number) => string
  agents: (k: number) => string
  focus: (name: string) => string
  page: Readonly<Record<PageState, string>>
}>> = {
  en: {
    stage: (n, of) => `Stage ${n}/${of}`,
    progress: p => `${p}%`,
    agents: k => `agents: ${k}`,
    focus: name => `focus: ${name}`,
    page: { open: 'page ●', idle: 'page ○', failed: 'page unavailable', stopped: 'page: /visual page' },
  },
  uk: {
    stage: (n, of) => `Етап ${n}/${of}`,
    progress: p => `${p} %`,
    agents: k => `агенти: ${k}`,
    focus: name => `фокус: ${name}`,
    page: { open: 'сторінка ●', idle: 'сторінка ○', failed: 'сторінка недоступна', stopped: 'сторінка: /visual page' },
  },
}

/** The separator of the fields. */
const SEP = ' · '

/**
 * [SP_SESS_01_16] The text of one field, or null when it is empty: `stage` — the running stage's number of the
 * current plan, else the title of the last finished one (agent's reading: with nothing running and nothing finished
 * the field is empty); `progress` — null progress empty; `agents` — running nodes, 0 empty; `focus` — no `hot`
 * object empty; `time` — the time summary.
 */
function fieldText(field: StripField, input: StripInput): string | null {
  const words = WORDS[input.lang]
  const { data } = input
  switch (field) {
    case 'stage': {
      const current = data.stages.filter(s => !s.earlierPlan)
      if (current.length === 0) return null
      const running = current.find(s => s.status === 'running')
      if (running) return words.stage(current.indexOf(running) + 1, current.length)
      const finished = current.filter(s => s.status === 'done' || s.status === 'skipped' || s.status === 'failed')
      return finished.length > 0 ? finished[finished.length - 1]!.title : null
    }
    case 'progress': return data.task.progress === null ? null : words.progress(data.task.progress)
    case 'agents': {
      const k = data.agents.filter(a => a.status === 'running').length
      return k === 0 ? null : words.agents(k)
    }
    case 'focus': return input.focus === null ? null : words.focus(input.focus)
    case 'time': return data.activity.summary === '' ? null : data.activity.summary
  }
}

/**
 * [SP_SESS_01_16] The strip: the non-empty fields in their order, then the page's state; a longer line loses fields
 * from the end, and a first field still too long is clipped with `…`; the page's state stays.
 */
export function stripLine(input: StripInput): string {
  const page = WORDS[input.lang].page[input.page]
  const parts: string[] = []
  for (const field of input.fields) {
    const text = fieldText(field, input)
    if (text !== null) parts.push(text.replace(/\s+/g, ' ').trim())
  }
  while (parts.length > 0 && [...parts, page].join(SEP).length > STRIP_MAX) {
    if (parts.length > 1) {
      parts.pop()
      continue
    }
    const room = STRIP_MAX - page.length - SEP.length - 1
    parts[0] = room > 0 ? `${parts[0]!.slice(0, room)}…` : ''
    if (parts[0] === '') parts.pop()
    break
  }
  return [...parts, page].join(SEP)
}

/** Markdown's own characters in a text, escaped so the strip shows them as typed. */
function escapeMarkdown(text: string): string {
  return text.replace(/[\\`*_[\]<>|#]/g, c => `\\${c}`)
}

/**
 * [SP_SESS_01_16] The strip as the band draws it (Markdown): the text as typed, the page's state — its last field — a
 * link to the page's address while the server runs, as the pane's page line (SP_VIS_02_13).
 */
export function stripMarkdown(strip: string, address: string | null): string {
  const cut = strip.lastIndexOf(SEP)
  const head = cut < 0 ? '' : strip.slice(0, cut + SEP.length)
  const page = cut < 0 ? strip : strip.slice(cut + SEP.length)
  return `${escapeMarkdown(head)}${address === null ? escapeMarkdown(page) : `[${escapeMarkdown(page)}](${address})`}`
}

/** [SP_SESS_01_16] A button of the strip. */
export type StripButton = { key: 'strip-open' | 'strip-copy' | 'strip-close'; label: string }

/** [SP_SESS_01_16] The labels of the strip's buttons by language. */
const BUTTONS: Readonly<Record<Lang, { open: string; openFailed: string; copy: string; copied: string; close: string }>> = {
  en: { open: 'Open page', openFailed: 'Open failed', copy: 'Copy address', copied: 'Copied', close: 'Close' },
  uk: { open: 'Відкрити сторінку', openFailed: 'Не відкрито', copy: 'Копіювати адресу', copied: 'Скопійовано', close: 'Закрити' },
}

/** [SP_SESS_01_16] What the buttons of the strip read: the module's memory, never the disk. */
export type StripButtonsInput = {
  /** The page's open connections. */
  clients: number
  /** The address of the current session's running page; null without one. */
  address: string | null
  marks: StripMarks
  lang: Lang
}

/**
 * [SP_SESS_01_16] The strip's buttons: `strip-open` while no tab is connected («Open failed» after a failed open until
 * the next press); `strip-copy` while no tab is connected and the current session's page runs («Copied» while the
 * address is the one copied); `strip-close` always.
 */
export function stripButtons(input: StripButtonsInput): StripButton[] {
  const words = BUTTONS[input.lang]
  const out: StripButton[] = []
  if (input.clients === 0) {
    out.push({ key: 'strip-open', label: input.marks.openFailed ? words.openFailed : words.open })
    if (input.address !== null) out.push({ key: 'strip-copy', label: input.marks.copied === input.address ? words.copied : words.copy })
  }
  out.push({ key: 'strip-close', label: words.close })
  return out
}

/** [SP_SESS_01_16] The cells of a button in the terminal: `[ label ]`. */
function buttonCells(button: StripButton): number {
  return button.label.length + 4
}

/**
 * [SP_SESS_01_16] The cells the strip's text takes on the surface: the line as typed; the terminal draws the page's
 * link `[page ○](<address>)` as `page ○ (<address>)` (plugin-hooks 131), so its address and ` ()` count too.
 */
export function textCells(strip: string, markdown: string, surface: string): number {
  const link = surface === 'terminal' ? /\]\(([^()\s]+)\)$/.exec(markdown) : null
  return strip.length + (link === null ? 0 : (link[1] ?? '').length + 3)
}

/** [SP_SESS_01_16] The cells the buttons take in the line of the text: each after one space. */
export function buttonsWidth(buttons: readonly StripButton[]): number {
  return buttons.reduce((sum, b) => sum + 1 + buttonCells(b), 0)
}

/**
 * [SP_SESS_01_16] The strip's line cut to `width` cells: the page's state — its last field — stays whole (wider than
 * `width`, the host wraps it), the rest is cut by characters, without a trailing separator, and ends with «…»; with no
 * room for the rest, the page's state alone.
 */
export function fitStrip(strip: string, width: number): string {
  if (strip.length <= width) return strip
  const cut = strip.lastIndexOf(SEP)
  if (cut < 0) return strip
  const page = strip.slice(cut + SEP.length)
  const room = width - page.length - SEP.length - 1
  const head = room > 0 ? Array.from(strip.slice(0, cut)).slice(0, room).join('').replace(/[\s·]+$/u, '') : ''
  return head === '' ? page : `${head}…${SEP}${page}`
}

/**
 * [SP_SESS_01_16] The text the strip draws beside its buttons: on the terminal, where the page's link takes its
 * address's cells, without the link when the text and the buttons do not fit `bodyColumns`, then cut to the room
 * left (`fitStrip`); elsewhere the Markdown as it is.
 */
function sideText(input: StripViewInput, buttons: readonly StripButton[]): string {
  if (input.surface !== 'terminal') return input.markdown
  const room = input.bodyColumns - buttonsWidth(buttons)
  if (textCells(input.strip, input.markdown, 'terminal') <= room) return input.markdown
  return stripMarkdown(fitStrip(input.strip, room), null)
}

/** [SP_SESS_02_15] What the strip's hook reads: the band's props, the part's memory and the places' view of the server. */
export type StripViewInput = {
  hasSurvey: boolean
  /** The strip's plain line (`sess.strip`) and its Markdown (`sess.stripText`). */
  strip: string
  markdown: string
  /** `view.stripClosed`. */
  closed: boolean
  clients: number
  /** The current session's running page (`runningAddress`). */
  address: string | null
  marks: StripMarks
  lang: Lang
  bodyColumns: number
  surface: string
}

/**
 * [SP_SESS_02_15] [SP_SESS_01_16] Whether the hook draws the strip and with what: null — the host's band (a survey
 * open, no line yet, the strip closed for the session); else the buttons, always in the line of the text, and the
 * text's Markdown that leaves them room (`sideText`).
 */
export function stripView(input: StripViewInput): { buttons: StripButton[]; markdown: string } | null {
  if (input.hasSurvey || input.markdown === '' || input.closed) return null
  const buttons = stripButtons(input)
  return { buttons, markdown: sideText(input, buttons) }
}

/** [SP_SESS_02_15] What the strip's buttons do. */
export type StripActions = { open: () => void; copy: (surface: RenderSurface) => void; close: () => void }

/** [SP_SESS_02_15] The ports of the strip's presses: the places' open and copy, the part's closing, a redraw, the debug line. */
export type StripPressPort = {
  /** `openPageOutside`: the page starts as `/visual page` does and opens in the system's browser. */
  openPage(): Promise<{ ok: true } | { ok: false; reason: string }>
  copy(address: string, surface: RenderSurface): Promise<{ copied: true } | { copied: false; reason: string }>
  /** `view.stripClosed` set on the session's chain; false — the change did not run. */
  close(): Promise<boolean>
  redraw(): void
  debug(text: string): void
}

/**
 * [SP_SESS_02_15] The strip's presses over the marks of the module's memory: `strip-open` clears «Open failed», then
 * sets it by the result; `strip-copy` marks the address copied on success; `strip-close` closes the strip for the
 * session. Each failure is one debug line, a thrown one too (rule ERR-01); each result draws the band again.
 */
export function stripPresses(port: StripPressPort, marks: StripMarks, address: string | null): StripActions {
  const fail = (what: string) => (err: unknown) => port.debug(`visual: strip ${what} failed: ${err instanceof Error ? err.message : String(err)}`)
  return {
    open: () => {
      marks.openFailed = false
      port.redraw()
      port.openPage().then(done => {
        if (!done.ok) port.debug(`visual: session page not opened: ${done.reason}`)
        marks.openFailed = !done.ok
        port.redraw()
      }, (err: unknown) => {
        fail('open')(err)
        marks.openFailed = true
        port.redraw()
      }).catch(fail('redraw'))
    },
    copy: surface => {
      if (address === null) return
      port.copy(address, surface).then(done => {
        if (done.copied) marks.copied = address
        else port.debug(`visual: page address not copied: ${done.reason}`)
        port.redraw()
      }).catch(fail('copy'))
    },
    close: () => {
      port.close().then(ran => {
        if (!ran) port.debug('visual: strip not closed')
      }).catch(fail('close'))
    },
  }
}

/** [SP_SESS_01_16] The address of the current session's running page, from the places' view of the server; null otherwise. */
export function runningAddress(page: { status: string; dir: string | null; address: string | null }, dir: string | null): string | null {
  return page.status === 'running' && dir !== null && page.dir === dir ? page.address : null
}
