// [PL_VIS_P8] The pane and the controls of a card, mounted through the plugin on `vscode` and `terminal`
// (§02_13, §02_16): the empty pane, a form's fields and button, its request through `prompt.submit` with
// the place `card`, UI_PENDING while it waits, `ask` through `prompt.fill`, a choice. The tests have no
// file system: the gallery is empty and each card is drawn from its call's input (§02_18).
// Keep-Test: these mounts are the only check, short of a live run, that each surface takes the trees of
// the pane and of the controls, and that a press reaches the host's prompt.

import { expect, mock, test } from 'claude-code/testing'
import { PANE_ID, UI_EMPTY_GALLERY, UI_FORM_TERMINAL, UI_NOT_CHOSEN, UI_PENDING, UI_SENT } from '../hooks/places/texts'

const SURFACES = ['vscode', 'terminal'] as const

/** The props of a finished `show` row. */
function row(id: string, input: unknown) {
  return { tool_use_id: id, tool: 'mcp__visual__show', input, isRunning: false, isErrored: false, isInterrupted: false, output: 'visual: shown' }
}

test('the empty pane: UI_EMPTY_GALLERY and the page line [SP_VIS_02_13]', { timeoutMs: 20_000 }, async $ => {
  for (const surface of SURFACES) {
    const ui = await $.ui.mount({
      plugin: 'visual', surface, component: 'Pane', requestId: PANE_ID,
      props: { title: 'Visualizations', isFocused: false, bodyColumns: 80, placement: 'dock' } as never,
    })
    expect((await ui.find({ key: 'empty' }))?.text).toBe(UI_EMPTY_GALLERY)
    expect((await ui.find({ key: 'page' }))?.text).toBe('Page: stopped')
    await ui.unmount()
  }
})

test('a form in a card: fields, the button, the request with the place card, UI_PENDING while it waits, UI_SENT after; ask fills the draft; a choice [SP_VIS_02_16] [SP_VIS_04_03] [SP_VIS_05_03]', { timeoutMs: 20_000 }, async ($, on) => {
  const clock = mock.clock(on)
  const submitted: string[] = []
  on('prompt.submit', async (_, e) => {
    submitted.push(e.text)
    await clock.sleep(1000)
    return { text: e.text }
  })
  const filled: string[] = []
  on('prompt.fill', async (_, e) => {
    filled.push(e.text)
    return { isFilled: true, text: '', cursor: 0 }
  })
  for (const surface of SURFACES) {
    const id = `toolu_form_${surface}`
    const source = 'root = Column([Form("Q", [Field("name", "Name", "who"), Select("seat", "Seat", ["a", "w"])], "Go"), Choices("next", ["Yes", "No"])])'
    const ui = await $.ui.mount({ plugin: 'visual', surface, component: 'ToolUse', requestId: id, props: row(id, { title: 'Ask', source }) })
    const form = 'form:/children/0'
    expect((await ui.find({ key: `${id}-${form}` }))?.text).toBe('Q')
    const field = await ui.find({ key: `${id}-${form}/name` })
    if (surface === 'vscode') {
      expect([field?.type, field?.props.label, field?.props.placeholder]).toEqual(['Input', 'Name', 'who'])
      // [SP_VIS_02_16] A list with no value has an empty first option, so VS Code shows nothing chosen.
      const seat = await ui.find({ key: `${id}-${form}/seat` })
      expect([seat?.type, (seat?.props.options as Array<{ value: string; label?: string }>)[0], seat?.props.value]).toEqual(['Select', { value: '', label: UI_NOT_CHOSEN }, ''])
    } else {
      // [SP_VIS_02_16] The terminal: a value line, the note, a button per option (no `Input` focus, no pick in a `Select`, p120).
      expect([field?.type, field?.text, (await ui.find({ key: `${id}-${form}#note` }))?.text]).toEqual(['Box', 'Name: (empty)', UI_FORM_TERMINAL])
      expect((await ui.find({ key: `${id}-${form}/seat/1` }))?.text).toBe('w')
    }
    expect((await ui.find({ key: `${id}-${form}#submit` }))?.text).toBe('Go')
    expect((await ui.findAll({ type: 'Button' })).map(b => b.key)).toContain(`${id}-choices:/children/1/1`)
    expect((await ui.find({ key: `${id}-view-picture` }))?.text).toBe(surface === 'vscode' ? '\u{1F5BC}\u{FE0F} \u{1D5E3}\u{1D5F6}\u{1D5F0}\u{1D601}\u{1D602}\u{1D5FF}\u{1D5F2}' : '• Picture')

    if (surface === 'vscode') {
      await ui.input({ key: `${id}-${form}/name`, text: 'Ann', kind: 'change' })
      await ui.select({ key: `${id}-${form}/seat`, value: 'w' })
    } else {
      await ui.press({ key: `${id}-${form}/seat/1` })
      expect((await ui.find({ key: `${id}-${form}/seat/1` }))?.text).toBe('• w')
    }
    await ui.press({ key: `${id}-${form}#submit` })
    await ui.press({ key: `${id}-${form}#submit` })
    expect((await ui.find({ key: `${id}-last` }))?.text).toBe(UI_PENDING)
    await clock.advance(1000)
    await clock.settle()
    expect((await ui.find({ key: `${id}-last` }))?.text).toBe(UI_SENT)
    expect(submitted.at(-1)).toBe(`[visual] Form «Q» in «Ask» (vis:form_${surface.slice(0, 3)}; place: card):\n- Name: ${surface === 'vscode' ? 'Ann' : '(empty)'}\n- Seat: w`)

    await ui.press({ key: `${id}-ask` })
    expect(filled.at(-1)).toBe(`[vis:form_${surface.slice(0, 3)} «Ask»] `)
    await ui.press({ key: `${id}-choices:/children/1/0` })
    await clock.advance(1000)
    await clock.settle()
    expect(submitted.at(-1)).toBe(`[visual] Choice «Yes» for «next» in «Ask» (vis:form_${surface.slice(0, 3)}; place: card)`)
    await ui.unmount()
  }
})
