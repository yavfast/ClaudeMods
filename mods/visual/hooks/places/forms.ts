// [SP_VIS_01_10] [SP_VIS_02_16] Forms and choices: what a place draws of a control (ControlView, the
// shape the page's snapshot takes too, §01_12) and the text a press submits to the agent (FormRequest).
// Pure: the actions (actions.ts) keep the `pending` state and call the host.

import { FORM_VALUE_MAX } from '../constants'
import type { ControlRef } from '../draw/draw'
import { nodesOf, optText, textOf } from '../draw/nodes'
import { id8, type ViewState } from '../model'
import { listOf } from '../notation/validate'

/** [SP_VIS_01_10] Where a request comes from. */
export type Place = 'card' | 'pane' | 'page'

/** [SP_VIS_01_12] A field of a form as a place draws it; `value` from the view state, else the default. */
export type FieldView = {
  kind: 'field' | 'select'
  name: string
  label: string
  placeholder: string | null
  options: string[]
  value: string
}

/** [SP_VIS_01_12] A control as a place draws it. */
export type ControlView = {
  key: string
  kind: 'form' | 'choices'
  /** `Form.title`; null for `choices`. */
  title: string | null
  /** `Choices.name`; null for `form`. */
  name: string | null
  fields: FieldView[]
  /** The text of the form's button; null for `choices`. */
  submit: string | null
  options: string[]
  /** False while the stage is not `shown` or a request of it waits (§04_03). */
  enabled: boolean
}

/**
 * [SP_VIS_01_10] [SP_VIS_02_14] A value as kept and as sent: longer than FORM_VALUE_MAX — its first
 * FORM_VALUE_MAX characters and `…` (one fewer when the cut would split a surrogate pair). Applying it
 * again changes nothing.
 */
export function cutValue(value: string): string {
  if (value.length <= FORM_VALUE_MAX) return value
  let end = FORM_VALUE_MAX
  const last = value.charCodeAt(end - 1)
  if (last >= 0xd800 && last <= 0xdbff) end--
  return `${value.slice(0, end)}…`
}

/** [SP_VIS_01_01] The key of a field's value: `<control key>/<field name>`. */
export function fieldKey(control: string, name: string): string {
  return `${control}/${name}`
}

/** [SP_VIS_04_03] The key of a control's `pending` state. */
export function pendingKey(id: string, control: string): string {
  return `${id}/${control}`
}

/** [SP_VIS_01_12] The controls of a drawing as a place draws them, with the values the person typed. */
export function controlViews(controls: readonly ControlRef[], state: ViewState, enabled: (key: string) => boolean): ControlView[] {
  return controls.map(ref => {
    const args = ref.node.args
    if (ref.component === 'Choices') {
      return {
        key: ref.key, kind: 'choices', title: null, name: textOf(args.name), fields: [], submit: null,
        options: listOf(args.options).map(textOf), enabled: enabled(ref.key),
      }
    }
    const fields: FieldView[] = nodesOf(args.fields).map(field => {
      const name = textOf(field.args.name)
      const typed = state.values[fieldKey(ref.key, name)]
      if (field.component === 'Select') {
        const options = listOf(field.args.options).map(textOf)
        return { kind: 'select', name, label: textOf(field.args.label), placeholder: null, options, value: typed ?? optText(field.args.value) ?? '' }
      }
      return { kind: 'field', name, label: textOf(field.args.label), placeholder: optText(field.args.placeholder), options: [], value: typed ?? '' }
    })
    return {
      key: ref.key, kind: 'form', title: textOf(args.title), name: null, fields,
      submit: optText(args.submit) ?? 'Send', options: [], enabled: enabled(ref.key),
    }
  })
}

/** [SP_VIS_01_10] A value line: `(empty)`, `(not chosen)`, the cut value with its lines indented by two spaces. */
function valueText(field: FieldView): string {
  if (field.value === '') return field.kind === 'select' ? '(not chosen)' : '(empty)'
  return cutValue(field.value).replace(/\r\n?/g, '\n').split('\n').join('\n  ')
}

/** [SP_VIS_01_10] The tail every request shares: the visualization and the place. */
function whereText(vis: { id: string; title: string }, place: Place): string {
  return `in «${vis.title}» (vis:${id8(vis.id)}; place: ${place})`
}

/** [SP_VIS_01_10] The request of a form: its header, then one line per field in the order of the description. */
export function formRequest(vis: { id: string; title: string }, form: ControlView, place: Place): string {
  const lines = form.fields.map(field => `- ${field.label}: ${valueText(field)}`)
  return [`[visual] Form «${form.title ?? ''}» ${whereText(vis, place)}:`, ...lines].join('\n')
}

/** [SP_VIS_01_10] The request of a choice. */
export function choiceRequest(vis: { id: string; title: string }, choices: ControlView, option: string, place: Place): string {
  return `[visual] Choice «${option}» for «${choices.name ?? ''}» ${whereText(vis, place)}`
}
