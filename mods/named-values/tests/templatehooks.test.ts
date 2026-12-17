// [SP_NVAL_02_04] [SP_NVAL_02_07] [SP_NVAL_02_08] [SP_NVAL_02_11] [SP_NVAL_02_12] [SP_NVAL_02_13] [SP_NVAL_02_19] Command
// templates at the hooks and the tool: the rows of [SP_NVAL_05_01] for `values` (write, read, list, share of a
// template), StartList and OnAgentSpawn, ValuesCard, and OnToolCall with the refusal's help and the person's log line. The mark comes from MARK: a literal one would be a reference in the call writing this file.

import { expect, test } from 'claude-code/testing'
import { type SpawnEvent, onAgentSpawn } from '../hooks/agents'
import { valuesCard } from '../hooks/card'
import { onToolCall } from '../hooks/calls'
import { maskSet, maskText } from '../hooks/mask'
import { refText, shellQuote } from '../hooks/refs'
import { operation } from '../hooks/space'
import { startList } from '../hooks/start'
import { type Param, templateHelp, templateLogLines, templateRow } from '../hooks/templates'
import { runValues, type ToolAnswer, type ToolDeps } from '../hooks/tool'
import {
  HELP_HEAD,
  keptParams,
  MARK as M,
  PARAMS_MAX,
  SPAWN_TEMPLATES,
  TEMPLATE_RULE,
  templateLogFailed,
  valuesError,
  written,
} from '../hooks/texts'
import { parseSpaceFile } from '../hooks/toml'
import { bash, bashCall, GLOBAL, PROJECT, recorder, SECRET, World } from './hook-fixtures'

const td = (w: World): ToolDeps => ({
  st: w.st,
  src: w.src,
  mm: w.mm,
  ids: w.ids(),
  pairs: () => maskSet({ st: w.st, op: operation(w.st, w.ids()), src: w.src, mm: w.mm }),
  guide: w.guide,
})
const run = (w: World, o: Record<string, unknown>): Promise<ToolAnswer> => runValues(td(w), Object.assign(Object.create(null) as Record<string, unknown>, o))
const ok = (text: string): ToolAnswer => ({ ok: true, text })
const err = (code: Parameters<typeof valuesError>[1], detail: string | null = null): ToolAnswer => ({ ok: false, text: valuesError('write', code, detail) })
const entry = (w: World, kind: 'PROJECT' | 'GLOBAL', name: string) => {
  const f = parseSpaceFile(w.fs.text(kind === 'GLOBAL' ? GLOBAL : PROJECT)!, kind)
  return f.kind === 'ok' ? f.entries.get(name) : f
}

const P_IN = [{ name: 'target', description: 'the host' }, { name: 'file', description: 'the file', default: 'a.tgz' }]
const P: Param[] = [
  { name: 'target', description: 'the host', default: null },
  { name: 'file', description: 'the file', default: 'a.tgz' },
]
const BODY = 'scp -- "$file" "$target":/srv/'
const UP = refText('SESSION', 'up')

test('[SP_NVAL_05_01] values write: правила шаблону — NV_BAD_PARAMS з причиною; `params: []` — звичайне значення', async () => {
  const w = new World()
  expect(await run(w, { op: 'write', name: 'up', value: BODY, note: 'Uploads', params: P_IN })).toEqual(ok(written(UP, false, BODY.length)))
  expect((w.doc().values as Record<string, { params?: Param[] }>).up!.params).toEqual(P)
  const bad = (params: unknown, note: string | null = 'n') => run(w, { op: 'write', name: 'b', value: 'x', params, ...(note === null ? {} : { note }) })
  expect(await bad([{ name: 'Target', description: 'x' }])).toEqual(err('NV_BAD_PARAMS', TEMPLATE_RULE.name('Target')))
  expect(await bad([{ name: 'a', description: 'x' }, { name: 'a', description: 'y' }])).toEqual(err('NV_BAD_PARAMS', TEMPLATE_RULE.twice('a')))
  expect(await bad([{ name: 'a', description: '' }])).toEqual(err('NV_BAD_PARAMS', TEMPLATE_RULE.description('a')))
  expect(await bad(Array.from({ length: PARAMS_MAX + 1 }, (_, i) => ({ name: `p${i}`, description: 'd' })))).toEqual(err('NV_BAD_PARAMS', TEMPLATE_RULE.tooMany))
  expect(await bad([{ name: 'a', description: 'x' }], null)).toEqual(err('NV_BAD_PARAMS', TEMPLATE_RULE.note))
  expect(await bad([{ name: 'a', description: 'x' }], '')).toEqual(err('NV_BAD_PARAMS', TEMPLATE_RULE.note))
  expect(await bad('a')).toEqual(err('NV_BAD_PARAMS', TEMPLATE_RULE.shape))
  expect(await bad([{ name: 'a' }])).toEqual(err('NV_BAD_PARAMS', TEMPLATE_RULE.shape))
  expect('b' in w.doc().values).toBe(false) // a refused write writes nothing
  // an empty list: a plain value, no field in space.json
  expect(await run(w, { op: 'write', name: 'up', value: BODY, params: [] })).toEqual(ok(written(UP, false, BODY.length)))
  expect('params' in (w.doc().values as Record<string, object>).up!).toBe(false)
  // the person's file: the parameters as an array of inline tables
  expect((await run(w, { op: 'write', name: 'up', space: 'PROJECT', value: BODY, note: 'Uploads', readonly: true, params: P_IN })).ok).toBe(true)
  expect(w.fs.text(PROJECT)).toContain("params = [\n  { name = 'target', description = 'the host' },\n  { name = 'file', description = 'the file', default = 'a.tgz' },\n]\n")
  expect(entry(w, 'PROJECT', 'up')).toMatchObject({ params: P, readonly: true, note: 'Uploads' })
})

test('[SP_NVAL_05_01] values write: параметри лишаються — запис нового тіла без `params`', async () => {
  const w = new World()
  await run(w, { op: 'write', name: 'up', value: BODY, note: 'Uploads', params: P_IN })
  // STRUCT-07: the answer names the parameters it kept
  expect(await run(w, { op: 'write', name: 'up', value: 'echo "$target"' })).toEqual(ok(`${written(UP, false, 14)}\n${keptParams('target, file="a.tgz"')}`))
  expect((w.doc().values as unknown as Record<string, { params?: Param[]; note: string }>).up).toMatchObject({ params: P, note: 'Uploads' })
  await run(w, { op: 'write', name: 'up', space: 'GLOBAL', value: BODY, note: 'Uploads', params: P_IN })
  await run(w, { op: 'write', name: 'up', space: 'GLOBAL', value: 'echo "$file"' })
  expect(entry(w, 'GLOBAL', 'up')).toMatchObject({ params: P, def: { content: 'echo "$file"' } })
})

test('[SP_NVAL_05_01] values read, list: шаблон — довідка, `runs:` і тіло; прихований — довідка й `runs: (hidden)`; підпис у list', async () => {
  const w = new World()
  await run(w, { op: 'write', name: 'up', value: BODY, note: 'Uploads', params: P_IN })
  const help = templateHelp(UP, P, 'Uploads')
  expect(await run(w, { op: 'read', name: 'up' })).toEqual(ok([...help, '  runs:', BODY].join('\n')))
  expect(await run(w, { op: 'read', name: 'up', lines: '1-1' })).toEqual(ok([...help, '  runs:', `1\t${BODY}`].join('\n')))
  w.person('PROJECT', `[sec]\nvalue = '${SECRET} "$a"'\nhidden = true\nnote = 'Uses a token'\nparams = [{ name = 'a', description = 'the arg' }]\n`)
  const sec = refText('PROJECT', 'sec')
  expect(await run(w, { op: 'read', name: 'sec' })).toEqual(ok([...templateHelp(sec, [{ name: 'a', description: 'the arg', default: null }], 'Uses a token'), '  runs: (hidden)'].join('\n')))
  const list = (await run(w, { op: 'list' })).text.split('\n')
  expect(list.find(l => l.startsWith(`${UP}(`))!.startsWith(`${UP}(target, file="a.tgz")  visible RW  `)).toBe(true)
  expect(list.find(l => l.startsWith(`${sec}(`))!.startsWith(`${sec}(a)  hidden RW  `)).toBe(true)
})

test('[SP_NVAL_05_01] values share: шаблон у PROJECT — параметри переходять масивом вбудованих таблиць', async () => {
  const w = new World()
  await run(w, { op: 'write', name: 'up', value: BODY, note: 'Uploads', params: P_IN })
  expect((await run(w, { op: 'share', name: 'up', to: 'PROJECT' })).ok).toBe(true)
  expect(entry(w, 'PROJECT', 'up')).toMatchObject({ params: P, note: 'Uploads', def: { content: BODY } })
  expect(w.fs.text(PROJECT)).toContain('params = [\n')
  expect((await run(w, { op: 'share', name: 'up', space: 'PROJECT', to: 'GLOBAL' })).ok).toBe(true)
  expect(entry(w, 'GLOBAL', 'up')).toMatchObject({ params: P })
})

test('[SP_NVAL_05_01] StartList, OnAgentSpawn: шаблони — рядки TemplateRow; Other values і рядки `list` без шаблонів', async () => {
  const w = new World()
  w.person(
    'PROJECT',
    "[deploy]\nvalue = 'rsync \"$f\"'\nnote = 'Deploys'\nreadonly = true\nparams = [{ name = 'f', description = 'the file' }]\n" +
      "[draft]\nvalue = 'echo \"$m\"'\nnote = 'Echoes'\nparams = [{ name = 'm', description = 'the message' }]\n" +
      `[sec]\nvalue = '${SECRET} "$a"'\nhidden = true\nnote = 'Uses a token'\nparams = [{ name = 'a', description = 'the arg' }]\n` +
      "[plain]\nvalue = 'wip'\n",
  )
  const row = (name: string, params: Param[], note: string, content: string | null, withNote: boolean) =>
    templateRow({ ref: refText('PROJECT', name), note, params, content, shadowedBy: null }, withNote).join('\n')
  const rows = [
    row('deploy', [{ name: 'f', description: 'the file', default: null }], 'Deploys', 'rsync "$f"', true),
    row('draft', [{ name: 'm', description: 'the message', default: null }], 'Echoes', 'echo "$m"', true),
    row('sec', [{ name: 'a', description: 'the arg', default: null }], 'Uses a token', null, true),
  ]
  const text = (await startList(w.agents(), { text: 'hi' }, new Set()))!
  for (const r of rows) expect(text).toContain(r)
  expect(text).toContain(`${refText('PROJECT', 'plain')}  visible RW`)
  expect(text.split('\n').filter(l => l.startsWith(`${refText('PROJECT', 'draft')}  `))).toEqual([]) // no `list` row of a template
  let prompt = ''
  const e: SpawnEvent = { prompt: 'go', description: 'd', subagentType: 'general-purpose' }
  await onAgentSpawn(w.agents(), e, async x => {
    prompt = x.prompt
    return { ok: true }
  })
  expect(prompt).toContain(`${SPAWN_TEMPLATES}\n${rows.map(r => r.replace(/ {2}\(shadowed by [A-Z]+\)/, '')).join('\n')}\n`)
  expect(prompt).toContain('Other values: PROJECT::plain.')
})

test('[SP_NVAL_05_01] ValuesCard: `params` — рядок CARD_PARAMS після CARD_NOTE', () => {
  const input = { op: 'write', name: 'up', value: 'a', note: 'Uploads', params: [...P_IN, 'junk', { description: 'no name' }] }
  expect(valuesCard(input, written(UP, false, 1), 'done', false, [])).toEqual([`write ${UP}`, 'note: Uploads', 'params: target, file="a.tgz"', 'a'])
})

test('[SP_NVAL_02_04] OnToolCall: виклик шаблону — команда оболонки, рядок журналу людині; приховане значення — даними й замасковане', async () => {
  const w = new World()
  w.person('GLOBAL', `[tok]\nvalue = '${SECRET}'\nhidden = true\n`)
  w.sessionValue('up', BODY, { note: 'Uploads', params: P })
  const { seen, next } = recorder(() => bash('sent'))
  const r = await onToolCall(w.call(), bashCall(`${M}up(target=${M}tok)`), next)
  expect(r.deny).toBeUndefined()
  expect(seen[0]!.command).toBe(`sh -c ${shellQuote(`target=\${1} file=\${2}; shift 2\n${BODY}`)} up ${shellQuote(SECRET)} 'a.tgz'`)
  const pairs = await maskSet({ st: w.st, op: operation(w.st, w.ids()), src: w.src, mm: w.mm })
  const call = { raw: `${M}up(target=${M}tok)`, ref: UP, hidden: false, values: [{ param: 'target', shown: SECRET, kind: 'given' as const, shell: [] }, { param: 'file', shown: 'a.tgz', kind: 'default' as const, shell: [] }], body: BODY }
  expect(w.logged).toEqual(templateLogLines(call, s => maskText(s, pairs)))
  expect(w.logged.some(l => l.includes(SECRET))).toBe(false)
  expect(w.logged[1]).toBe(`  target = ${JSON.stringify(refText('GLOBAL', 'tok'))}`)
  expect(w.doc().used).toContain('GLOBAL::tok') // NoteUsed of the hidden person value, written by FlushUsed
})

test('[SP_NVAL_02_04] OnToolCall: відмова виклику закінчується довідкою шаблону; збій журналу — рядок налагодження, виклик іде далі', async () => {
  const w = new World()
  w.sessionValue('up', BODY, { note: 'Uploads', params: P })
  const { seen, next } = recorder(() => bash('sent'))
  const r = await onToolCall(w.call(), bashCall(`${M}up(host=x)`), next)
  expect(r.deny!.startsWith('named-values: refused before running: ')).toBe(true)
  expect(r.deny).toContain('NV_BAD_CALL')
  expect(r.deny).toContain('unknown parameter host; missing target')
  expect(r.deny!.endsWith(`\n${HELP_HEAD}\n${templateHelp(UP, P, 'Uploads').join('\n')}`)).toBe(true)
  expect(seen).toEqual([]) // refused before running: no log line either
  expect(w.logged).toEqual([])
  w.logFails = true
  const ran = await onToolCall(w.call(), bashCall(`${M}up(target=h)`, 'tu-2'), next)
  expect(ran.deny).toBeUndefined()
  expect(seen.length).toBe(1)
  expect(w.fs.debug).toContain(templateLogFailed('log failed'))
})
