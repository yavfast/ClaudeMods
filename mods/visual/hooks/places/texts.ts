// [SP_VIS_02_12] The texts of the interface (English, as the service lines of the context-editor mod):
// one home for every line and label the card, the pane and the command `/visual` show (rule STRUCT-01).

import type { ViewKind } from '../constants'
import type { View } from '../model'
import { counted } from '../result'

/** [SP_VIS_02_12] Status of a card while the description is being written. */
export const UI_DRAWING = 'Drawing…'
/** [SP_VIS_02_12] Status of an interrupted card. */
export const UI_INTERRUPTED = 'Interrupted — partial picture'
/** [SP_VIS_02_12] Title line while the stream has no title yet. */
export const NO_TITLE = '…'
/** [SP_VIS_02_11] Note under the text alternative on a surface without `Svg`. */
export const TEXT_SURFACE_NOTE = 'Picture: open interactively, or view in VS Code'
/** [SP_VIS_02_06] Why a `Diagram` of the stream is drawn unconverted. */
export const STREAM_DIAGRAM_REASON = 'converted when the description is complete'
/** [SP_VIS_02_16] In place of the controls while the description is written. */
export const UI_FORM_WAIT = 'Form available when the description is complete'
/** [SP_VIS_04_03] The first press, until the host takes the request (during a turn: until its end). */
export const UI_SENDING = 'Sending… the session takes it when idle'
/** [SP_VIS_04_03] The request entered. */
export const UI_SENT = 'Sent'
/** [SP_VIS_04_03] A press while the request of the same control waits. */
export const UI_PENDING = 'Already sent, waiting for the session'
/** [SP_VIS_02_12] The card of a visualization `show` put on the pane (`target: pane`). */
export const UI_ON_PANE = 'Shown on the pane'
/** [SP_VIS_02_13] The pane of a session with no visualization. */
export const UI_EMPTY_GALLERY = 'No visualizations in this session yet'
/** [SP_VIS_02_16] The empty first option of a form's `Select` with no value. */
export const UI_NOT_CHOSEN = '—'
/** [SP_VIS_02_16] Under the title of a form with a field, in the terminal (no `Input` focus there, p120). */
export const UI_FORM_TERMINAL = 'Fields cannot be typed in this terminal — send the values in the prompt'

/** [SP_VIS_02_13] UI_GALLERY_LINE: the pane's gallery in the terminal, `<n> of <m> · <label>`. */
export function uiGalleryLine(n: number, m: number, label: string): string {
  return `${n} of ${m} · ${label}`
}

/** [SP_VIS_02_12] UI_FAILED: `Nothing drawn: <code>: <message>`; `what` is `<code>: <message>`. */
export function uiFailed(what: string): string {
  return `Nothing drawn: ${what}`
}

/** [SP_VIS_02_12] UI_PROBLEMS: `<k> errors, <m> warnings — see the tool result`, singular for one. */
export function uiProblems(errors: number, warnings: number): string {
  return `${counted(errors, 'error')}, ${counted(warnings, 'warning')} — see the tool result`
}

/** [SP_VIS_04_03] UI_NOT_SENT: the host dropped the request. */
export function uiNotSent(reason: string): string {
  return `Not sent: ${reason}`
}

/** [SP_VIS_02_14] UI_SAVED: the path relative to the project root. */
export function uiSaved(rel: string): string {
  return `Saved: ${rel}`
}

/** [SP_VIS_02_14] The actions a failure line names. */
export const ACTION_NAMES = { 'to-pane': 'To pane', save: 'Save', ask: 'Ask' } as const

/** [SP_VIS_02_12] UI_ACTION_FAILED: `<Action> failed: <reason>`. */
export function uiActionFailed(action: keyof typeof ACTION_NAMES, reason: string): string {
  return `${ACTION_NAMES[action]} failed: ${reason}`
}

/** [SP_VIS_02_12] The views in the order of the button row: their icons (VS Code) and words (both surfaces). */
const VIEW_ICONS: Readonly<Record<View, string>> = {
  picture: '\u{1F5BC}\u{FE0F}', // framed picture, emoji presentation
  source: '</>',
  data: '\u{1F4CB}', // clipboard
}
const VIEW_WORDS: Readonly<Record<View, string>> = { picture: 'Picture', source: 'Source', data: 'Data' }

/**
 * [SP_VIS_02_12] The label of a view's button. VS Code: the icon and the word, the current one's word in bold
 * letters (VS Code draws a button's `label` only, no `Text` style, and draws old-look `primary` as `secondary`,
 * p118). The terminal: the word, the current one marked `• `.
 */
export function viewLabel(view: View, current: View, terminal = false): string {
  const word = VIEW_WORDS[view]
  if (terminal) return view === current ? `• ${word}` : word
  return `${VIEW_ICONS[view]} ${view === current ? boldSans(word) : word}`
}

/** [SP_VIS_02_12] Latin letters and digits as Unicode Mathematical Sans-Serif Bold (U+1D5D4…); the rest unchanged. */
function boldSans(text: string): string {
  let out = ''
  for (const ch of text) {
    const c = ch.codePointAt(0) ?? 0
    out += c >= 0x41 && c <= 0x5a ? String.fromCodePoint(0x1d5d4 + c - 0x41)
      : c >= 0x61 && c <= 0x7a ? String.fromCodePoint(0x1d5ee + c - 0x61)
        : c >= 0x30 && c <= 0x39 ? String.fromCodePoint(0x1d7ec + c - 0x30)
          : ch
  }
  return out
}

/** [SP_VIS_02_12] UI_GROUP_SEP: the dim text between the views and the actions of the button row. */
export const UI_GROUP_SEP = '│'

/**
 * [SP_VIS_02_12] The list of representations (§02_20): its label, and its options — `As drawn` (value `drawn`, the
 * agent's kinds), then the kinds. A drop-down, not a row of buttons: the developer's word on the live run of phase 15.
 */
export const UI_REP_LABEL = 'Show as'
export const REP_DRAWN = 'As drawn'
export const REP_DRAWN_VALUE = 'drawn'
export const REP_LABELS: Readonly<Record<ViewKind, string>> = { bar: 'Bars', line: 'Line', pie: 'Pie', table: 'Table' }

/** [SP_VIS_02_12] [SP_VIS_02_14] The actions after the views, in the order of the button row: key role → icon. */
const ACTION_ICONS = {
  'to-pane': '\u{1F4CC}', // pushpin
  'open-page': '\u{1F310}', // globe with meridians
  save: '\u{1F4BE}', // floppy disk
  ask: '\u{1F4AC}', // speech balloon
} as const

export type ActionRole = keyof typeof ACTION_ICONS

/** [SP_VIS_02_12] The actions' words: the terminal's labels (short, so the row fits beside the pane, ~88 columns). */
export const TERMINAL_LABELS: Readonly<Record<ActionRole, string>> = { 'to-pane': 'Pane', 'open-page': 'Page', save: 'Save', ask: 'Ask' }

/** [SP_VIS_02_12] VS Code's labels of the actions: the icon and the word, in the order of ACTION_ICONS. */
export const ACTION_LABELS = Object.fromEntries(
  (Object.keys(ACTION_ICONS) as ActionRole[]).map(role => [role, `${ACTION_ICONS[role]} ${TERMINAL_LABELS[role]}`]),
) as Readonly<Record<ActionRole, string>>

/** [SP_VIS_02_12] [SP_VIS_03_02] Note under a drawing over SVG_HOST_LIMIT (a surface that draws SVG): names the page button. */
export const UI_TOO_LARGE = `Picture too large for the card — open the page (${ACTION_LABELS['open-page']})`

/** [SP_VIS_02_13] The pane: its id (`$.ui.open`, `requestId`), title and buttons (words in the terminal, arrows beside them in VS Code). */
export const PANE_ID = 'visual'
export const PANE_TITLE = 'Visualizations'
export const TERMINAL_PANE_LABELS = { previous: 'Previous', next: 'Next' } as const
export const PANE_LABELS: Readonly<Record<keyof typeof TERMINAL_PANE_LABELS, string>> = {
  previous: `◀ ${TERMINAL_PANE_LABELS.previous}`,
  next: `${TERMINAL_PANE_LABELS.next} ▶`,
}

/** [SP_VIS_01_09] The states of the page server. */
export type PageStatus = 'stopped' | 'starting' | 'running' | 'failed'

/** [SP_VIS_02_12] UI_PAGE: the page line of the pane. */
export function uiPage(status: PageStatus, address: string | null = null, reason: string | null = null): string {
  switch (status) {
    case 'stopped':
      return 'Page: stopped'
    case 'starting':
      return 'Page: starting…'
    case 'running':
      return `Page: ${address ?? ''}`
    case 'failed':
      return `Page failed: ${reason ?? ''}`
  }
}

/** [SP_VIS_02_15] UI_PAGE while the server runs, as Markdown: the address as a link. */
export function uiPageLink(address: string): string {
  return `Page: [${address}](${address})`
}

/** [SP_VIS_02_17] The command `/visual`: its registration and its answers. The host writes an answer
 * after the plugin's name (`visual: <answer>`, plugin-hooks 60), so the answers carry no prefix. */
export const COMMAND = { name: 'visual', description: 'Show the visualizations of this session in a pane', argumentHint: '[page | lan | stop]' } as const
export const CMD_PANE_OPENED = 'pane opened'
export const CMD_USAGE = 'usage: /visual [page | lan | stop]'
export const CMD_PAGE_STOPPED = 'page stopped'

/**
 * [SP_VIS_02_17] [SP_SESS_02_23] The extension of the session view part: `level <presentation | choice | full>`, its
 * argument hint and usage while the part is on, and the answer with the part off ([SP_SESS_01_03]).
 */
export const SESSION_LEVELS = ['presentation', 'choice', 'full'] as const
export const COMMAND_HINT_SESSION = `[page | lan | stop | strip | level <${SESSION_LEVELS.join('|')}>]`
export const CMD_USAGE_SESSION = `usage: /visual ${COMMAND_HINT_SESSION}`
export const CMD_SESSION_OFF = 'session view is off (/config → Session view)'
export const CMD_LEVEL_FAILED = 'session level not changed (see the debug log)'
/** [SP_SESS_02_15] `strip`: the strip closed for the session is back (also when it was not closed). */
export const CMD_STRIP_SHOWN = 'strip shown'
export const CMD_STRIP_FAILED = 'strip not shown (see the debug log)'

/** [SP_SESS_02_23] `level <level>`: the session's level is set. */
export function cmdLevel(level: string): string {
  return `session level ${level}`
}

/** [SP_VIS_02_17] The answer row with a page address: UI_OPEN and UI_COPY, the labels of its buttons. */
export const UI_OPEN = { idle: 'Open', failed: 'Open failed' } as const
export const UI_COPY = { idle: 'Copy', copied: 'Copied', failed: 'Copy failed' } as const

/** [SP_VIS_02_17] `page`: the server runs at its address. */
export function cmdPage(address: string): string {
  // Two lines: VS Code draws a one-line command answer as a divider without Markdown (no link, cut with an ellipsis),
  // an answer of several lines as Markdown, where the bare address becomes a link (plugin-hooks 137).
  return `page running\n${address}`
}

/** [SP_VIS_02_17] `page`: the server did not start. */
export function cmdPageFailed(reason: string): string {
  return `page failed: ${reason}`
}

/** [SP_SESS_02_40] `lan off`: the page is for this machine alone again. */
export const CMD_LAN_CLOSED = 'page closed to the local network'
export const CMD_LAN_NOT_CLOSED = 'page not closed to the local network (see the debug log)'

/** [SP_SESS_02_40] `lan`: the network address on a line of its own, as `page` gives its address. */
export function cmdLan(address: string, plain?: string): string {
  // [SP_SESS_02_42] Without a certificate the person hears that the traffic can be read, and why.
  return `page open to the local network${plain === undefined ? '' : `, not encrypted: ${plain}`}\n${address}`
}

/** [SP_SESS_02_39] Beside a network address nobody asked for. */
export function lanPlain(why: string): string {
  return `the page's network address is not encrypted: ${why}`
}

/** [SP_SESS_02_43] `lan forget`: no device of the network controls a session page any more. */
export const CMD_LAN_FORGOTTEN = 'confirmed devices forgotten: each asks for a code again'
export function cmdLanNotForgotten(reason: string): string {
  return `devices not forgotten: ${reason}`
}

/** [SP_SESS_02_43] The person's line with the code a device of the network asked for: the model never sees it. */
export function deviceAsks(name: string, from: string, code: string): string {
  return `a device asks to control the session page: ${name}, ${from}. Code ${code}, good for 5 min; not yours — leave it`
}

/** [SP_SESS_02_43] The code was typed on the device. */
export function devicePaired(name: string, from: string): string {
  return `device confirmed for 30 days: ${name}, ${from}; /visual lan forget takes every confirmation back`
}

/** [SP_SESS_02_40] `lan`: the page did not open to the network. */
export function cmdLanFailed(reason: string): string {
  return `page not open to the local network: ${reason}`
}

/** [SP_VIS_02_17] The pane was opened but not placed. */
export function cmdPaneNotOpened(reason: string): string {
  return `pane not opened: ${reason}`
}
