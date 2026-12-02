// [SP_VIS_02_13] The pane `Visualizations`: the gallery as a list (newest first), `Previous`/`Next`, the
// visualization it shows (the card's body, controls with the place `pane`, no `to-pane`), the page line
// (while the server runs: a Markdown link and a `Code` block with the address, §02_15).
// Keys of its own: `gallery`, `previous`, `next`, `page`, `empty`; the visualization's are `<id>-<role>`
// as in the card (§02_12). Elements come from the surface's table as a kit: this module never sees `$`.

import type { RenderElement } from 'claude-code'
import { type CardHandlers, type CardKit, visBody } from './card'
import { itemLabel, type PaneState } from './gallery'
import { PANE_LABELS, TERMINAL_PANE_LABELS, UI_EMPTY_GALLERY, uiGalleryLine, uiPageLink } from './texts'

/** [SP_VIS_02_15] The page line: a link and the address as code while the server runs, else UI_PAGE as text. */
function pageBody(kit: CardKit, page: PaneState['page']): RenderElement {
  const { Box, Text, Markdown, Code } = kit
  if (page.address === null) return <Box key="page"><Text dimColor>{page.line}</Text></Box>
  return (
    <Box key="page" flexDirection="column">
      <Markdown key="page-link" text={uiPageLink(page.address)} />
      <Box key="page-address"><Code source={page.address} /></Box>
    </Box>
  )
}

/** [SP_VIS_02_13] The gallery in the terminal (no pick in a `Select` there, p120): UI_GALLERY_LINE, `n` from the oldest. */
function galleryLine(kit: CardKit, state: PaneState): RenderElement {
  const { Box, Text } = kit
  const at = state.items.findIndex(item => item.id === state.shown)
  const item = state.items[at]
  return <Box key="gallery"><Text>{uiGalleryLine(state.items.length - at, state.items.length, item ? itemLabel(item) : '')}</Text></Box>
}

/** [SP_VIS_02_13] The pane's body. */
export function paneBody(kit: CardKit, state: PaneState, on: CardHandlers): RenderElement {
  const { Box, Text, Button, Select } = kit
  const labels = kit.terminal ? TERMINAL_PANE_LABELS : PANE_LABELS
  if (state.shown === null) {
    return (
      <Box flexDirection="column" paddingX={1}>
        <Box key="empty"><Text>{UI_EMPTY_GALLERY}</Text></Box>
        {pageBody(kit, state.page)}
      </Box>
    )
  }
  return (
    <Box flexDirection="column" paddingX={1}>
      {kit.terminal ? galleryLine(kit, state) : (
        <Select key="gallery" options={state.items.map(item => ({ value: item.id, label: itemLabel(item) }))} value={state.shown}
          onSelect={id => on.act({ kind: 'select', id })} />
      )}
      <Box flexDirection="row" gap={1}>
        <Button key="previous" label={labels.previous} variant="secondary" dimColor={state.oldest} onPress={() => on.act({ kind: 'previous' })} />
        <Button key="next" label={labels.next} variant="secondary" dimColor={state.newest} onPress={() => on.act({ kind: 'next' })} />
      </Box>
      {state.card ? <Box flexDirection="column">{visBody(kit, state.card, on)}</Box> : null}
      {pageBody(kit, state.page)}
    </Box>
  )
}
