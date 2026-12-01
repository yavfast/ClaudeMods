// [SP_VIS_02_12] The texts of the interface (English, as the service lines of the context-editor mod):
// one home for every line and label the card, the pane and the command `/visual` show (rule STRUCT-01).

import type { ViewKind } from '../constants'
import type { View } from '../model'
import { counted } from '../result'

/** [SP_VIS_02_12] Status of a card while the description is being written. */
export const UI_DRAWING = 'Drawing…'
/** [SP_VIS_02_12] Status of an interrupted card. */
export const UI_INTERRUPTED = 'Interrupted — partial picture'
/** [SP_VIS_02_12] [SP_VIS_03_02] Note under a drawing over SVG_HOST_LIMIT. */
export const UI_TOO_LARGE = 'Picture too large for the card — open interactively'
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

/** [SP_VIS_02_12] The views and their buttons, in the order of the button row. */
export const VIEW_LABELS = { picture: 'Picture', source: 'Source', data: 'Data' } as const

/** [SP_VIS_02_12] The label of a view's button; the current one is marked (VS Code draws `primary` as `secondary`, p118). */
export function viewLabel(view: View, current: View): string {
  return view === current ? `• ${VIEW_LABELS[view]}` : VIEW_LABELS[view]
}

/**
 * [SP_VIS_02_12] The list of representations (§02_20): its label, and its options — `As drawn` (value `drawn`, the
 * agent's kinds), then the kinds. A drop-down, not a row of buttons: the developer's word on the live run of phase 15.
 */
export const UI_REP_LABEL = 'Show as'
export const REP_DRAWN = 'As drawn'
export const REP_DRAWN_VALUE = 'drawn'
export const REP_LABELS: Readonly<Record<ViewKind, string>> = { bar: 'Bars', line: 'Line', pie: 'Pie', table: 'Table' }

/** [SP_VIS_02_12] [SP_VIS_02_14] The actions after the views: key role → label. */
export const ACTION_LABELS = { 'to-pane': 'To pane', 'open-page': 'Open interactively', save: 'Save', ask: 'Ask about it' } as const

export type ActionRole = keyof typeof ACTION_LABELS

/** [SP_VIS_02_12] The terminal's short labels of the button row, so it fits beside the pane (~88 columns). */
export const TERMINAL_LABELS: Record<ActionRole, string> = { 'to-pane': 'Pane', 'open-page': 'Page', save: 'Save', ask: 'Ask' }

/** [SP_VIS_02_13] The pane: its id (`$.ui.open`, `requestId`), title and buttons. */
export const PANE_ID = 'visual'
export const PANE_TITLE = 'Visualizations'
export const PANE_LABELS = { previous: 'Previous', next: 'Next' } as const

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
export const COMMAND = { name: 'visual', description: 'Show the visualizations of this session in a pane', argumentHint: '[page | stop]' } as const
export const CMD_PANE_OPENED = 'pane opened'
export const CMD_USAGE = 'usage: /visual [page | stop]'
export const CMD_PAGE_STOPPED = 'page stopped'

/**
 * [SP_VIS_02_17] [SP_SESS_02_23] The extension of the session view part: `level <presentation | choice | full>`, its
 * argument hint and usage while the part is on, and the answer with the part off ([SP_SESS_01_03]).
 */
export const SESSION_LEVELS = ['presentation', 'choice', 'full'] as const
export const COMMAND_HINT_SESSION = `[page | stop | level <${SESSION_LEVELS.join('|')}>]`
export const CMD_USAGE_SESSION = `usage: /visual ${COMMAND_HINT_SESSION}`
export const CMD_SESSION_OFF = 'session view is off (/config → Session view)'
export const CMD_LEVEL_FAILED = 'session level not changed (see the debug log)'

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

/** [SP_VIS_02_17] The pane was opened but not placed. */
export function cmdPaneNotOpened(reason: string): string {
  return `pane not opened: ${reason}`
}
