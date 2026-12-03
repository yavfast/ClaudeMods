// [PL_SESS_P16] [SP_SESS_01_16] [SP_SESS_02_15] The strip above the prompt as the hook draws it: the line's Markdown
// and its buttons in the same line, after the text. Pure: register.tsx binds the hook, the presses and the port
// (rule STRUCT-02).

import type { BoxProps, ButtonProps, ElementConstructor, MarkdownProps, RenderElement } from 'claude-code'
import type { StripActions, StripButton } from './strip'

/** [SP_SESS_02_15] The elements the strip takes from the surface's table. */
export type StripKit = {
  Box: ElementConstructor<BoxProps>
  Markdown: ElementConstructor<MarkdownProps>
  Button: ElementConstructor<ButtonProps>
}

/**
 * [SP_SESS_02_15] The strip: keys `strip` (the row), `strip-text`, `strip-actions` and the buttons' own (`strip-open`,
 * `strip-copy`, `strip-close`). The row never wraps and its gaps are column gaps only: VS Code 2.1.334 wraps a row Box
 * by default and draws a Markdown block at the full width, which put the buttons a blank line below the text; the
 * buttons keep their width and the text takes what is left (plugin-hooks 142).
 */
export function stripBody(kit: StripKit, text: string, buttons: readonly StripButton[], on: StripActions): RenderElement {
  const { Box, Markdown, Button } = kit
  const row = (
    <Box key="strip-actions" flexDirection="row" flexWrap="nowrap" flexShrink={0} columnGap={1}>
      {buttons.map(b => (b.key === 'strip-close'
        ? <Button key={b.key} label={b.label} variant="secondary" role="dismiss" onPress={() => on.close()} />
        : b.key === 'strip-copy'
          ? <Button key={b.key} label={b.label} variant="secondary" onPress={press => on.copy(press.surface)} />
          : <Button key={b.key} label={b.label} variant="secondary" onPress={() => on.open()} />))}
    </Box>
  )
  return (
    <Box key="strip" flexDirection="row" flexWrap="nowrap" alignItems="center" columnGap={1}>
      <Markdown key="strip-text" text={text} />
      {row}
    </Box>
  )
}
