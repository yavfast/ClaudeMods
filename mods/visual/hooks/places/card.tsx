// [SP_VIS_02_12] The elements of a card under the row of a `show` call: in a round frame the title line,
// the picture by surface or a view, the button row and the status lines. Keys are `<id>-<role>` with the
// full id, the same between redraws; `Text`, `Svg` and `Code` take no `key` (the host drops it), so a keyed
// `Box` holds them. Elements come from the surface's table (`$.ui.resolve(e)`), passed in as a kit: this
// module never sees `$`.

import type { BoxProps, ButtonProps, CodeProps, ElementConstructor, MarkdownProps, RenderElement, SvgProps, TextProps } from 'claude-code'
import { textAlternative, alternative } from '../draw/alt'
import type { View } from '../model'
import type { CardState } from './cards'
import { pictureSlot } from './surface'
import { ACTION_LABELS, VIEW_LABELS, type ActionRole } from './texts'

/** [SP_VIS_02_11] The elements a card draws with; `Svg` only where the surface draws it. */
export type CardKit = {
  Box: ElementConstructor<BoxProps>
  Text: ElementConstructor<TextProps>
  Button: ElementConstructor<ButtonProps>
  Markdown: ElementConstructor<MarkdownProps>
  Code: ElementConstructor<CodeProps>
  Svg?: ElementConstructor<SvgProps>
}

/** [SP_VIS_02_14] What a press does: a view, or another action (phase 8). */
export type CardHandlers = {
  view: (view: View) => void | Promise<unknown>
  action: (role: ActionRole) => void | Promise<unknown>
}

const VIEWS: readonly View[] = ['picture', 'source', 'data']

/** [SP_VIS_02_12] The card of a `show` call. */
export function cardBody(kit: CardKit, state: CardState, on: CardHandlers): RenderElement {
  const { Box, Text, Button } = kit
  const key = (role: string): string => `${state.id}-${role}`
  const [status, ...lines] = state.status
  return (
    <Box flexDirection="column" borderStyle="round" paddingX={1}>
      <Box key={key('title')}><Text bold>{state.title}</Text></Box>
      {viewBody(kit, state, key)}
      <Box key={key('actions')} flexDirection="row" flexWrap="wrap" gap={1}>
        {VIEWS.map(view => (
          <Button key={key(`view-${view}`)} label={VIEW_LABELS[view]} variant={view === state.view ? 'primary' : 'secondary'}
            onPress={() => on.view(view)} />
        ))}
        {(Object.keys(ACTION_LABELS) as ActionRole[]).map(role => (
          <Button key={key(role)} label={ACTION_LABELS[role]} variant="secondary" onPress={() => on.action(role)} />
        ))}
      </Box>
      {status === undefined ? null : <Box key={key('status')}><Text>{status}</Text></Box>}
      {lines.map((line, i) => <Box key={key(`status/${i + 1}`)}><Text dimColor>{line}</Text></Box>)}
    </Box>
  )
}

/** [SP_VIS_02_11] [SP_VIS_02_12] The picture slot or the view, with the note line under the picture. */
function viewBody(kit: CardKit, state: CardState, key: (role: string) => string): RenderElement | null {
  const { Box, Text, Markdown, Code, Svg } = kit
  const picture = state.picture
  if (state.view === 'source') {
    return state.source === '' ? null : <Box key={key('source')}><Code source={state.source} wrap="wrap" /></Box>
  }
  if (!picture) return null
  if (state.view === 'data') return <Markdown key={key('data')} text={alternative(picture.tree)} />
  const slot = pictureSlot(Svg !== undefined, picture.drawing, () => textAlternative(picture.tree, picture.alt))
  if (!slot) return null
  if (slot.kind === 'svg' && Svg) {
    const svg = <Svg source={slot.source} alt={slot.alt} width={slot.width} />
    return slot.cells === null ? <Box key={key('picture')}>{svg}</Box> : <Box key={key('picture')} width={slot.cells}>{svg}</Box>
  }
  if (slot.kind !== 'text') return null
  return (
    <Box flexDirection="column">
      <Markdown key={key('picture')} text={slot.text} />
      <Box key={key('note')}><Text dimColor>{slot.note}</Text></Box>
    </Box>
  )
}
