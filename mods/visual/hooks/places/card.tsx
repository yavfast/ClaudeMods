// [SP_VIS_02_12] The elements of a card under the row of a `show` call: in a round frame the title line,
// the button row (the views, the actions), the list of representations, the picture by surface or a view, the
// controls, the status lines and the last action's line. The pane (pane.tsx) draws the visualization it shows with the same body. Keys are `<id>-<role>`
// with the full id, the same between redraws; `Text`, `Svg` and `Code` take no `key` (the host drops it),
// so a keyed `Box` holds them. Elements come from the surface's table (`$.ui.resolve(e)`), passed in as a
// kit: this module never sees `$`.

import type {
  BoxProps, ButtonProps, CodeProps, ElementConstructor, InputProps, MarkdownProps, RenderElement, SelectProps, SvgProps, TextProps,
} from 'claude-code'
import { textAlternative, alternative } from '../draw/alt'
import { FRAME_CELLS, REPS_CELLS, viewKindOf } from '../constants'
import type { View } from '../model'
import type { Action } from './actions'
import type { CardState } from './cards'
import { type ControlView, fieldKey, type Place } from './forms'
import { pictureSlot } from './surface'
import {
  ACTION_LABELS, type ActionRole, REP_DRAWN, REP_DRAWN_VALUE, REP_LABELS, TERMINAL_LABELS, UI_FORM_TERMINAL, UI_FORM_WAIT, UI_GROUP_SEP, UI_NOT_CHOSEN,
  UI_ON_PANE, UI_REP_LABEL, viewLabel,
} from './texts'

/** [SP_VIS_02_11] The elements a card draws with; `Svg` only where the surface draws it. */
export type CardKit = {
  Box: ElementConstructor<BoxProps>
  Text: ElementConstructor<TextProps>
  Button: ElementConstructor<ButtonProps>
  Markdown: ElementConstructor<MarkdownProps>
  Code: ElementConstructor<CodeProps>
  Input: ElementConstructor<InputProps>
  Select: ElementConstructor<SelectProps>
  Svg?: ElementConstructor<SvgProps>
  /**
   * [SP_VIS_02_12] [SP_VIS_02_16] The terminal: no title row (the host's call row has it), short labels, and
   * no `Input` or `Select` (no focus, no pick by mouse there, p120): a value line and option buttons instead.
   */
  terminal?: boolean
}

/** [SP_VIS_02_14] What a press does (`void act(…)` of actions.ts), and where the body stands. */
export type CardHandlers = { act: (action: Action) => void; place: Place }

const VIEWS: readonly View[] = ['picture', 'source', 'data']

/** [SP_VIS_02_12] The card of a `show` call: the body in a round frame. */
export function cardBody(kit: CardKit, state: CardState, on: CardHandlers): RenderElement {
  const { Box } = kit
  return <Box flexDirection="column" borderStyle="round" paddingX={1}>{visBody(kit, state, on)}</Box>
}

/**
 * [SP_VIS_02_22] The row of a `show` call: the host's row, then the card. VS Code fits a row to its content, up to the
 * conversation's width: a `Box` wider than any conversation that may shrink takes all of it, whatever the width is (a
 * width of 100 % does not: it is a part of the width it would set). It holds the card alone: the host refuses its own row
 * in a `Box` with a size, and the row stretches beside the card. The terminal's row is full width by itself.
 */
export function cardRow(kit: CardKit, row: RenderElement, card: RenderElement): RenderElement {
  const { Box } = kit
  if (!kit.Svg) return <Box flexDirection="column">{row}{card}</Box>
  return (
    <Box flexDirection="column">
      {row}
      <Box flexDirection="row" flexWrap="nowrap">
        <Box flexDirection="column" width={FRAME_CELLS} flexShrink={1}>{card}</Box>
      </Box>
    </Box>
  )
}

/** [SP_VIS_02_12] [SP_VIS_02_13] The body of a visualization; the pane's has no `to-pane`. */
export function visBody(kit: CardKit, state: CardState, on: CardHandlers): RenderElement[] {
  const { Box, Text } = kit
  const key = (role: string): string => `${state.id}-${role}`
  if (state.onPane) return onPaneBody(kit, state, on, key)
  const [status, ...lines] = state.status
  const body: (RenderElement | null)[] = [
    titleRow(kit, state, key),
    buttonRow(kit, state, on, key),
    repsRow(kit, state, on, key),
    viewBody(kit, state, key),
    ...controlsBody(kit, state, on, key),
    status === undefined ? null : <Box key={key('status')}><Text>{status}</Text></Box>,
    ...lines.map((line, i) => <Box key={key(`status/${i + 1}`)}><Text dimColor>{line}</Text></Box>),
    state.last === null ? null : <Box key={key('last')}><Text>{state.last}</Text></Box>,
  ]
  return body.filter((el): el is RenderElement => el !== null)
}

/**
 * [SP_VIS_02_12] The button row above the picture: the views, the dim UI_GROUP_SEP, the actions (the pane's
 * without `to-pane`). Each group is a row of its own, so a narrow chat wraps between the groups, not inside one.
 */
function buttonRow(kit: CardKit, state: CardState, on: CardHandlers, key: (role: string) => string): RenderElement {
  const { Box, Text, Button } = kit
  const roles = (Object.keys(ACTION_LABELS) as ActionRole[]).filter(role => on.place !== 'pane' || role !== 'to-pane')
  const labels = kit.terminal ? TERMINAL_LABELS : ACTION_LABELS
  return (
    <Box key={key('actions')} flexDirection="row" flexWrap="wrap" gap={1}>
      <Box flexDirection="row" gap={1}>
        {VIEWS.map(view => (
          <Button key={key(`view-${view}`)} label={viewLabel(view, state.view, kit.terminal)} variant={view === state.view ? 'primary' : 'secondary'}
            onPress={() => on.act({ kind: 'view', id: state.id, view })} />
        ))}
      </Box>
      <Text dimColor>{UI_GROUP_SEP}</Text>
      <Box flexDirection="row" gap={1}>
        {roles.map(role => (
          <Button key={key(role)} label={labels[role]} variant="secondary" onPress={() => on.act({ kind: role, id: state.id })} />
        ))}
      </Box>
    </Box>
  )
}

/**
 * [SP_VIS_02_12] The list of representations (§02_20): a drop-down of `As drawn` and the offered kinds, the drawn one
 * chosen; none without representations, and none in the terminal (no picture there; the text alternative is the agent's).
 * A row of its own under the button row, in a `Box` REPS_CELLS wide: VS Code's field grows to the whole row otherwise.
 */
function repsRow(kit: CardKit, state: CardState, on: CardHandlers, key: (role: string) => string): RenderElement | null {
  const { Box, Select } = kit
  if (kit.terminal || state.views.length === 0) return null
  const options = [{ value: REP_DRAWN_VALUE, label: REP_DRAWN }, ...state.views.map(rep => ({ value: rep, label: REP_LABELS[rep] }))]
  return (
    <Box width={REPS_CELLS}>
      <Select key={key('reps')} label={UI_REP_LABEL} options={options} value={state.rep ?? REP_DRAWN_VALUE}
        onSelect={value => on.act({ kind: 'rep', id: state.id, rep: viewKindOf(value) })} />
    </Box>
  )
}

/** [SP_VIS_02_12] The title row; none in the terminal, where the host's call row carries the title. */
function titleRow(kit: CardKit, state: CardState, key: (role: string) => string): RenderElement | null {
  const { Box, Text } = kit
  return kit.terminal ? null : <Box key={key('title')}><Text bold>{state.title}</Text></Box>
}

/**
 * [SP_VIS_02_12] The card of `target: pane`: the title and one line — UI_DRAWING while written, UI_ON_PANE
 * with `to-pane` once shown — then the last action's line. The picture is on the pane, not in the chat.
 */
function onPaneBody(kit: CardKit, state: CardState, on: CardHandlers, key: (role: string) => string): RenderElement[] {
  const { Box, Text, Button } = kit
  const line = state.stage === 'shown'
    ? (
      <Box key={key('actions')} flexDirection="row" flexWrap="wrap" gap={1}>
        <Box key={key('status')}><Text>{UI_ON_PANE}</Text></Box>
        <Button key={key('to-pane')} label={(kit.terminal ? TERMINAL_LABELS : ACTION_LABELS)['to-pane']} variant="secondary"
          onPress={() => on.act({ kind: 'to-pane', id: state.id })} />
      </Box>
    )
    : <Box key={key('status')}><Text>{state.status[0] ?? ''}</Text></Box>
  const body: (RenderElement | null)[] = [
    titleRow(kit, state, key),
    line,
    state.last === null ? null : <Box key={key('last')}><Text>{state.last}</Text></Box>,
  ]
  return body.filter((el): el is RenderElement => el !== null)
}

/**
 * [SP_VIS_02_11] [SP_VIS_02_12] The picture slot or the view, with the note line under the picture. [SP_VIS_02_23] A native
 * table is the host's Markdown in place of the picture: no `Box`, no UI_TOO_LARGE. [SP_VIS_02_22] The picture keeps its own
 * size: its `Box` does not shrink, so a narrower card or pane scrolls sideways.
 */
function viewBody(kit: CardKit, state: CardState, key: (role: string) => string): RenderElement | null {
  const { Box, Text, Markdown, Code, Svg } = kit
  const picture = state.picture
  if (state.view === 'source') {
    return state.source === '' ? null : <Box key={key('source')}><Code source={state.source} wrap="wrap" /></Box>
  }
  if (!picture) return null
  if (state.view === 'data') return <Markdown key={key('data')} text={alternative(picture.tree)} />
  if (state.native !== null) return <Markdown key={key('picture')} text={state.native} />
  const slot = pictureSlot(Svg !== undefined, picture.drawing, () => textAlternative(picture.tree, picture.alt))
  if (!slot) return null
  if (slot.kind === 'svg' && Svg) {
    return (
      <Box key={key('picture')} flexDirection="row" flexWrap="nowrap">
        <Box flexShrink={0}><Svg source={slot.source} alt={slot.alt} width={slot.width} /></Box>
      </Box>
    )
  }
  if (slot.kind !== 'text') return null
  return (
    <Box flexDirection="column">
      <Markdown key={key('picture')} text={slot.text} />
      <Box key={key('note')}><Text dimColor>{slot.note}</Text></Box>
    </Box>
  )
}

/** [SP_VIS_02_16] The controls of a `shown` visualization, or UI_FORM_WAIT while its description is written. */
function controlsBody(kit: CardKit, state: CardState, on: CardHandlers, key: (role: string) => string): RenderElement[] {
  const { Box, Text } = kit
  if (state.formWait) return [<Box key={key('controls')}><Text dimColor>{UI_FORM_WAIT}</Text></Box>]
  return state.controls.map(control => (control.kind === 'form' ? formBody(kit, state.id, control, on, key) : choicesBody(kit, state.id, control, on, key)))
}

/** [SP_VIS_02_16] A form: its title in bold, a field or a list per field, its button. */
function formBody(kit: CardKit, id: string, form: ControlView, on: CardHandlers, key: (role: string) => string): RenderElement {
  const { Box, Text, Button, Input, Select } = kit
  const submit = (field?: { key: string; value: string }): void => on.act({ kind: 'submit', id, control: form.key, place: on.place, field })
  if (kit.terminal) return terminalForm(kit, id, form, on, key, submit)
  return (
    <Box flexDirection="column">
      <Box key={key(form.key)}><Text bold>{form.title ?? ''}</Text></Box>
      {form.fields.map(field => {
        const valueKey = fieldKey(form.key, field.name)
        if (field.kind === 'select') {
          if (field.options.length === 0) return null
          // No value yet: an empty first option, so VS Code does not show the first real one as chosen.
          const options = [...(field.value === '' ? [{ value: '', label: UI_NOT_CHOSEN }] : []), ...field.options.map(value => ({ value }))]
          return (
            <Select key={key(valueKey)} label={field.label} options={options}
              value={field.value === '' || field.options.includes(field.value) ? field.value : undefined}
              onSelect={value => on.act({ kind: 'input', id, key: valueKey, value })} />
          )
        }
        return (
          <Input key={key(valueKey)} label={field.label} placeholder={field.placeholder ?? undefined} value={field.value}
            onInput={value => on.act({ kind: 'input', id, key: valueKey, value })}
            onSubmit={value => submit({ key: valueKey, value })} />
        )
      })}
      <Button key={key(`${form.key}#submit`)} label={form.submit ?? ''} variant="primary" onPress={() => submit()} />
    </Box>
  )
}

/**
 * [SP_VIS_02_16] A form in the terminal: its title, UI_FORM_TERMINAL when it has a field, a value line per
 * field, a button per option of a list (the chosen one marked), its button.
 */
function terminalForm(kit: CardKit, id: string, form: ControlView, on: CardHandlers, key: (role: string) => string, submit: () => void): RenderElement {
  const { Box, Text, Button } = kit
  return (
    <Box flexDirection="column">
      <Box key={key(form.key)}><Text bold>{form.title ?? ''}</Text></Box>
      {form.fields.some(field => field.kind === 'field') ? <Box key={key(`${form.key}#note`)}><Text dimColor>{UI_FORM_TERMINAL}</Text></Box> : null}
      {form.fields.map(field => {
        const valueKey = fieldKey(form.key, field.name)
        if (field.kind === 'field') return <Box key={key(valueKey)}><Text>{`${field.label}: ${field.value === '' ? '(empty)' : field.value}`}</Text></Box>
        return (
          <Box key={key(valueKey)} flexDirection="row" flexWrap="wrap" gap={1}>
            <Text>{`${field.label}:`}</Text>
            {field.options.map((option, i) => (
              <Button key={key(`${valueKey}/${i}`)} label={option === field.value ? `• ${option}` : option} variant="secondary"
                onPress={() => on.act({ kind: 'input', id, key: valueKey, value: option, redraw: true })} />
            ))}
          </Box>
        )
      })}
      <Button key={key(`${form.key}#submit`)} label={form.submit ?? ''} variant="primary" onPress={() => submit()} />
    </Box>
  )
}

/** [SP_VIS_02_16] A choice: a button per option. */
function choicesBody(kit: CardKit, id: string, choices: ControlView, on: CardHandlers, key: (role: string) => string): RenderElement {
  const { Box, Button } = kit
  return (
    <Box flexDirection="row" flexWrap="wrap" gap={1}>
      {choices.options.map((option, i) => (
        <Button key={key(`${choices.key}/${i}`)} label={option} variant="secondary"
          onPress={() => on.act({ kind: 'choice', id, control: choices.key, option, place: on.place })} />
      ))}
    </Box>
  )
}
