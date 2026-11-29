// [PL_VIS_P8] The request a form or a choice submits to the agent (§01_10): the exact text, the cut at
// FORM_VALUE_MAX, `(empty)`, `(not chosen)`, the continuation of a line, the place.
// Keep-Test: SP_VIS_05_01 «Запит форми» — the agent reads this text as the person's answer; a change of a
// character changes what the agent is told.

import { expect, test } from 'claude-code/testing'
import { FORM_VALUE_MAX } from '../hooks/constants'
import { draw } from '../hooks/draw/draw'
import { defaultView } from '../hooks/model'
import { parse } from '../hooks/notation/parse'
import { validate } from '../hooks/notation/validate'
import { VOCAB_V1 } from '../hooks/notation/vocab'
import { choiceRequest, controlViews, cutValue, fieldKey, formRequest } from '../hooks/places/forms'

const VIS = { id: 'toolu_01FORMTEST', title: 'Trip' }

/** The controls of a description, with the values typed. */
function controls(source: string, values: Record<string, string> = {}) {
  const tree = validate(parse(source), VOCAB_V1).tree
  if (!tree) throw new Error('no tree')
  return controlViews(draw(tree).controls, { ...defaultView(), values }, () => true)
}

const FORM = [
  'root = Column([f, c])',
  'f = Form("Booking", [Field("name", "Name", "your name"), Field("note", "Note"), Select("seat", "Seat", ["aisle", "window"]), Select("meal", "Meal", ["veg", "fish"], "fish")], "Book")',
  'c = Choices("next", ["Go", "Stop"])',
].join('\n')

test('a form request: the header, a line per field in order, (empty), (not chosen), a default, the cut, the continuation [SP_VIS_01_10] [SP_VIS_05_01]', () => {
  const [form, choices] = controls(FORM)
  expect([form?.key, form?.kind, form?.submit, choices?.key, choices?.kind]).toEqual(['form:/children/0', 'form', 'Book', 'choices:/children/1', 'choices'])
  // Nothing typed: an empty field, a list with no choice, a list with its default.
  expect(formRequest(VIS, form!, 'card')).toBe([
    '[visual] Form «Booking» in «Trip» (vis:01FORMTE; place: card):',
    '- Name: (empty)',
    '- Note: (empty)',
    '- Seat: (not chosen)',
    '- Meal: fish',
  ].join('\n'))

  const long = 'x'.repeat(FORM_VALUE_MAX + 500)
  const typed = controls(FORM, {
    [fieldKey(form!.key, 'name')]: 'Ann',
    [fieldKey(form!.key, 'note')]: `line one\r\nline two\nline three`,
    [fieldKey(form!.key, 'seat')]: long,
  })[0]!
  expect(formRequest(VIS, typed, 'pane').split('\n')).toEqual([
    '[visual] Form «Booking» in «Trip» (vis:01FORMTE; place: pane):',
    '- Name: Ann',
    '- Note: line one',
    '  line two',
    '  line three',
    `- Seat: ${'x'.repeat(FORM_VALUE_MAX)}…`,
    '- Meal: fish',
  ])
  expect(choiceRequest(VIS, choices!, 'Stop', 'page')).toBe('[visual] Choice «Stop» for «next» in «Trip» (vis:01FORMTE; place: page)')
})

test('the cut of a value: first FORM_VALUE_MAX characters and …, applied twice the same, a surrogate pair kept whole [SP_VIS_01_10] [SP_VIS_02_14]', () => {
  const once = cutValue('y'.repeat(FORM_VALUE_MAX + 1))
  expect([once.length, once.endsWith('…'), cutValue(once)]).toEqual([FORM_VALUE_MAX + 1, true, once])
  expect(cutValue('z'.repeat(FORM_VALUE_MAX))).toBe('z'.repeat(FORM_VALUE_MAX))
  const pair = `${'a'.repeat(FORM_VALUE_MAX - 1)}😀tail`
  expect(cutValue(pair)).toBe(`${'a'.repeat(FORM_VALUE_MAX - 1)}…`)
})
