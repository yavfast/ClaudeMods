// [PL_VIS_P18] The project theme (§01_14, §02_21 of visual.draw.sp.md): the colour checks against the verdicts of
// `dataviz`, each condition of the form, the report in `show` results over a session, the card memory drawn again
// in a new theme, and determinism with a project palette (§05_01–05_02 of visual.expectations.sp.md).

import { expect, test } from 'claude-code/testing'
import { draw } from '../hooks/draw/draw'
import { checkPalette } from '../hooks/draw/palette'
import { THEME } from '../hooks/draw/theme'
import { NO_THEME, readTheme, THEME_PATH, ThemeMemory, themeOf } from '../hooks/projecttheme'
import { parse } from '../hooks/notation/parse'
import { validate, type TreeNode } from '../hooks/notation/validate'
import { VOCAB_V1 } from '../hooks/notation/vocab'
import { PlacesMemory } from '../hooks/places/port'
import { show } from '../hooks/show'
import { contextOf, FakeHost, ROOT } from './fakehost'

const MOD_LIGHT = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647']
const MOD_DARK = ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263']
const OLD_LIGHT = ['#2563eb', '#16a34a', '#d97706', '#9333ea', '#0891b2', '#dc2626', '#4b5563', '#db2777']
const OLD_DARK = ['#60a5fa', '#4ade80', '#fbbf24', '#c084fc', '#22d3ee', '#f87171', '#9ca3af', '#f472b6']
const FILE = `${ROOT}/${THEME_PATH}`

function file(light: readonly unknown[], dark: readonly unknown[]): string {
  return JSON.stringify({ palette: { light, dark } })
}

function treeOf(source: string): TreeNode {
  return validate(parse(source), VOCAB_V1).tree!
}

test('the colour checks give the verdicts of dataviz: the mod palette passes both modes, the old one fails as the validator said [SP_VIS_02_21] [SP_VIS_05_01]', () => {
  expect(checkPalette(MOD_LIGHT, 'light')).toEqual([])
  expect(checkPalette(MOD_DARK, 'dark')).toEqual([])
  const line = (p: { code: string; path: string | null; message: string }): string => `${p.code} ${p.path}: ${p.message}`
  // validate_palette.js of dataviz (host 2.1.334), pair by pair: light 6.2 protan, 4.1 protan; dark 7.3 protan, 1.9 deutan.
  expect(checkPalette(OLD_LIGHT, 'light').map(line)).toEqual([
    'theme-chroma /palette/light/6: #4b5563 has chroma 0.026; below 0.10 it reads as gray',
    'theme-cvd /palette/light/2: #16a34a and #d97706 differ by ΔE 6.2 under protan; neighbours need 8',
    'theme-cvd /palette/light/7: #4b5563 and #db2777 differ by ΔE 4.1 under protan; neighbours need 8',
  ])
  const dark = checkPalette(OLD_DARK, 'dark').map(line)
  expect(dark.filter(l => l.startsWith('theme-lightness')).map(l => l.split(' has ')[1])).toEqual(
    ['0.714', '0.800', '0.837', '0.722', '0.797', '0.711', '0.714', '0.725'].map(L => `lightness ${L}; the dark band is 0.48–0.70`))
  expect(dark.filter(l => !l.startsWith('theme-lightness'))).toEqual([
    'theme-chroma /palette/dark/6: #9ca3af has chroma 0.019; below 0.10 it reads as gray',
    'theme-cvd /palette/dark/2: #4ade80 and #fbbf24 differ by ΔE 7.3 under protan; neighbours need 8',
    'theme-cvd /palette/dark/7: #9ca3af and #f472b6 differ by ΔE 1.9 under deutan; neighbours need 8',
  ])
  // One colour has no neighbours; a gray one still fails its own checks.
  expect(checkPalette(['#808080'], 'light').map(p => p.code)).toEqual(['theme-chroma'])
})

test('the form rejects a file at its first failing condition with one theme-invalid, and THEME is drawn [SP_VIS_02_21] [SP_VIS_05_01]', () => {
  const rejected = (text: string): string => {
    const pt = themeOf(text)
    expect([pt.status, pt.theme, pt.problems.length, pt.problems[0]!.code, pt.problems[0]!.severity]).toEqual(['rejected', THEME, 1, 'theme-invalid', 'error'])
    return `${pt.problems[0]!.path}: ${pt.problems[0]!.message}`
  }
  expect(rejected('{"palette": ').startsWith('/: not JSON: ')).toBe(true)
  expect(rejected('[]')).toBe('/: expected an object with palette')
  expect(rejected('{}')).toBe('/palette: expected an object with light and dark')
  expect(rejected('{"palette": {"light": "#257de0", "dark": []}}')).toBe('/palette/light: expected a list of colours')
  expect(rejected('{"palette": {"light": [], "dark": []}}')).toBe('/palette/light: 0 colours; the palette takes 1 to 8')
  expect(rejected(file([...MOD_LIGHT, '#000000'], [...MOD_DARK, '#000000']))).toBe('/palette/light: 9 colours; the palette takes 1 to 8')
  expect(rejected(file(['#257de0'], ['#abc']))).toBe('/palette/dark/0: #abc is not a #rrggbb colour')
  expect(rejected(file(['#257de0', 12], ['#338ced', '#e76624']))).toBe('/palette/light/1: 12 is not a #rrggbb colour')
  expect(rejected(file(['#257de0', '#f47230'], ['#338ced', '#e76624', '#00a888']))).toBe('/palette/dark: 3 dark colours for 2 light')
  // Condition 8: a mod role with another dark pair, a group tint that lands on IMAGE_BACKING, one colour in two slots.
  expect(rejected(file(['#2563eb'], ['#000000']))).toBe('/palette/light/0: #2563eb would change the active tone in the dark theme')
  expect(rejected(file(['#e6e6e6'], ['#555555']))).toBe("/palette/light/0: #fdfdfd would change the mod's image backing in the dark theme")
  expect(rejected(file(['#257de0', '#257DE0'], ['#338ced', '#e76624']))).toBe('/palette/light/1: #257de0 would change slot 0 in the dark theme')
  // A field the mod does not read warns, in the order of the file, and the palette is drawn.
  const extra = themeOf('{"name": "x", "palette": {"light": ["#257DE0"], "dark": ["#338ced"], "note": 1}, "z": 0}')
  expect([extra.status, extra.theme.palette, extra.key]).toEqual(['used', ['#257de0'], 'used:#257de0/#338ced;ignored:/name,/palette/note,/z'])
  expect(extra.problems.map(p => `${p.code} ${p.path}`)).toEqual(['theme-ignored /name', 'theme-ignored /palette/note', 'theme-ignored /z'])
  // A field name reaches the result escaped and cut: no line break (U+2028 too), at most 20 characters.
  expect(themeOf(JSON.stringify({ 'a\u2028b': 1, palette: { light: ['#257de0'], dark: ['#338ced'] } })).problems[0]!.path).toBe('/a\\u2028b')
  expect(themeOf(`{"a\\nb${'x'.repeat(30)}": 1, "palette": {"light": ["#257de0"], "dark": ["#338ced"]}}`).problems[0]!.path).toBe(`/a\\nb${'x'.repeat(15)}…`)
})

test('the theme block reaches the agent on the first drawing of a session and after each change of content only [SP_VIS_02_21] [SP_VIS_02_01] [SP_VIS_05_01]', async () => {
  const host = new FakeHost()
  host.behaviour.realpath = { stdout: `${ROOT}\n${FILE}\n` }
  const memory = new ThemeMemory()
  const ctx = { ...contextOf(host), theme: { memory, root: async () => ROOT, session: async () => host.session } }
  let n = 0
  const shown = async (): Promise<string[]> => {
    const out = await show({ id: `toolu_t${++n}`, input: { title: 'T', source: 'root = BarChart(["a", "b"], [Series("s", [1, 2])])' } }, ctx)
    expect(out.record!.errors.concat(out.record!.warnings).some(p => p.source === 'theme')).toBe(false)
    return out.text.split('\n').slice(1)
  }
  const write = (text: string, mtime: number): void => {
    host.files.set(FILE, text)
    host.mtimes.set(FILE, mtime)
  }
  write(file(OLD_LIGHT.slice(0, 2), OLD_DARK.slice(0, 2)), 1)
  expect(await shown()).toEqual([
    `theme (${THEME_PATH}): the project's palette, 2 colours`,
    '- theme-lightness /palette/dark/0: #60a5fa has lightness 0.714; the dark band is 0.48–0.70',
    '- theme-lightness /palette/dark/1: #4ade80 has lightness 0.800; the dark band is 0.48–0.70',
  ])
  const reads = host.runs.filter(r => r[0] === 'realpath').length
  expect(await shown()).toEqual([])
  expect(host.runs.filter(r => r[0] === 'realpath').length).toBe(reads)
  write('{ "palette": { "dark": ["#60A5FA", "#4ADE80"], "light": ["#2563EB", "#16A34A"] } }', 2)
  expect(await shown()).toEqual([])
  write(file(MOD_LIGHT.slice(0, 2), MOD_DARK.slice(0, 2)), 3)
  expect(await shown()).toEqual([`theme (${THEME_PATH}): the project's palette, 2 colours`])
  host.files.delete(FILE)
  expect(await shown()).toEqual([`theme (${THEME_PATH}): no file, the mod's palette is drawn`])
  // A session that never had a file never sees the block.
  host.session = 'sess2'
  expect([await shown(), await shown()]).toEqual([[], []])
  // A file that leads outside the root is not read: THEME, and the block says so.
  host.behaviour.realpath = { stdout: `${ROOT}\n/elsewhere/theme.json\n` }
  write(file(MOD_LIGHT, MOD_DARK), 4)
  expect(await shown()).toEqual([
    `theme (${THEME_PATH}): not used, the mod's palette is drawn`,
    '- theme-unreadable /: .session-view/theme.json leads outside the project root',
  ])
  // A failed read keeps no stamp: once the reader works again, the same file is read with no change to it.
  host.behaviour.realpath = { exitCode: 1, stderr: 'timed out' }
  write(file(MOD_LIGHT.slice(0, 2), MOD_DARK.slice(0, 2)), 5)
  expect((await shown())[0]).toBe(`theme (${THEME_PATH}): not used, the mod's palette is drawn`)
  host.behaviour.realpath = { stdout: `${ROOT}\n${FILE}\n` }
  expect(await shown()).toEqual([`theme (${THEME_PATH}): the project's palette, 2 colours`])
})

test('a card in memory drawn in another theme is drawn again in the current one; a theme draws the same SVG twice and keeps the mod roles [SP_VIS_02_12] [SP_VIS_02_21] [SP_VIS_05_02]', async () => {
  const tree = treeOf('root = BarChart(["a", "b"], [Series("s", [1, 2]), Series("t", [2, 1])])')
  const project = themeOf(file(['#123456', '#abcdef'], ['#654321', '#fedcba']))
  const once = draw(tree, project.theme)
  expect(draw(tree, project.theme).svg).toBe(once.svg)
  expect(['fill="#123456"', 'fill="#abcdef"', '[fill="#123456"]{fill:#654321}'].every(s => once.svg.includes(s))).toBe(true)
  expect(once.svg.includes(`fill="${THEME.palette[0]}"`)).toBe(false)
  expect([project.theme.background, project.theme.tones, project.theme.font]).toEqual([THEME.background, THEME.tones, THEME.font])

  const themes = new ThemeMemory()
  const mem = new PlacesMemory(themes)
  const picture = { drawing: draw(tree, THEME), tree, alt: null, converted: new Map(), look: NO_THEME, width: 720 }
  mem.cards.set('toolu_c', { record: {} as never, picture, saved: true })
  expect(mem.cards.get('toolu_c')!.picture).toBe(picture)
  const host = new FakeHost()
  host.behaviour.realpath = { stdout: `${ROOT}\n${FILE}\n` }
  host.files.set(FILE, file(['#123456', '#abcdef'], ['#654321', '#fedcba']))
  await readTheme(host, themes, ROOT)
  const again = mem.cards.get('toolu_c')!.picture!
  expect([again.look.key, again.drawing.svg]).toEqual([project.key, once.svg])
  expect(mem.cards.get('toolu_c')!.picture).toBe(again)
})
