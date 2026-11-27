// [SP_VIS_02_12] The texts of the interface (English, as the service lines of the context-editor mod):
// one home for every line and label the card shows (rule STRUCT-01). The pane's texts join in phase 8.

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

/** [SP_VIS_02_12] UI_FAILED: `Nothing drawn: <code>: <message>`; `what` is `<code>: <message>`. */
export function uiFailed(what: string): string {
  return `Nothing drawn: ${what}`
}

/** [SP_VIS_02_12] UI_PROBLEMS: `<k> errors, <m> warnings — see the tool result`. */
export function uiProblems(errors: number, warnings: number): string {
  return `${errors} errors, ${warnings} warnings — see the tool result`
}

/** [SP_VIS_02_12] The views and their buttons, in the order of the button row. */
export const VIEW_LABELS = { picture: 'Picture', source: 'Source', data: 'Data' } as const

/** [SP_VIS_02_12] [SP_VIS_02_14] The actions after the views: key role → label. */
export const ACTION_LABELS = { 'to-pane': 'To pane', 'open-page': 'Open interactively', save: 'Save', ask: 'Ask about it' } as const

export type ActionRole = keyof typeof ACTION_LABELS
