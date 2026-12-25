// [SP_SESS_02_38] The resource summary card under a `session_view` row: one Markdown element of the host in the
// frame of a call's card (SP_VIS_02_12); the host draws the tables (SP_VIS_02_23). No buttons, no state. Elements
// come from the surface's table, passed in as a kit: this module never sees `$`.

import type { BoxProps, ElementConstructor, MarkdownProps, RenderElement } from 'claude-code'

/** The elements the card draws with. */
export type SummaryKit = { Box: ElementConstructor<BoxProps>; Markdown: ElementConstructor<MarkdownProps> }

/** [SP_SESS_02_38] The card of the call `call` with the text `text`. */
export function summaryBody(kit: SummaryKit, call: string, text: string): RenderElement {
  const { Box, Markdown } = kit
  return (
    <Box flexDirection="column" borderStyle="round" paddingX={1}>
      <Markdown key={`${call}-summary`} text={text} />
    </Box>
  )
}
