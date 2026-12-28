import { expect, test } from 'claude-code/testing'
import { expand, parseItems, refText, shellQuote, type Resolved, type ResolvePort } from '../hooks/refs'
import { EXPANSION_OVER_LIMIT, VALUE_MAX, type Space } from '../hooks/texts'
import type { Param } from '../hooks/templates'

// ---- fakes: a resolve port over fixed spaces ([SP_NVAL_02_02] shadowing SESSION, PROJECT, GLOBAL)

interface Fake {
  content: string
  capture?: boolean
  params?: Param[] // [SP_NVAL_01_12] a command template
  note?: string
  hidden?: boolean
}

const OWN = 'mcp__named-values__values'

function port(spaces: Partial<Record<Space, Record<string, Fake>>>): ResolvePort & { calls: string[] } {
  const calls: string[] = []
  return {
    calls,
    async resolve(name: string, space: Space | null): Promise<Resolved> {
      calls.push(`${space ?? ''}::${name}`)
      const order: Space[] = space === null ? ['SESSION', 'PROJECT', 'GLOBAL'] : [space]
      for (const s of order) {
        const v = spaces[s]?.[name]
        if (v !== undefined) {
          return { kind: 'found', ref: refText(s, name), content: v.content, capture: v.capture === true, params: v.params ?? [], note: v.note ?? '', hidden: v.hidden === true }
        }
      }
      return { kind: 'missing' }
    },
  }
}

const codes = (r: Awaited<ReturnType<typeof expand>>): string[] => (r.kind === 'refused' ? r.errors.map(e => e.code) : [])

const commandOf = (r: Awaited<ReturnType<typeof expand>>): unknown => (r.kind === 'ok' ? r.input.command : r.errors.map(e => e.code))

// ---- [SP_NVAL_05_01] ParseItems

test('[SP_NVAL_05_01] ParseItems: усі форми', async () => {
  const { items, errors } = parseItems('※a ※PROJECT::b ※c@sh ※d«x y» ※※e ※→f@show ※1 ※ g', false)
  expect(errors).toEqual([])
  expect(items).toEqual([
    { kind: 'ref', space: null, name: 'a', sh: false, fallback: null, raw: '※a', args: null },
    { kind: 'text', text: ' ' },
    { kind: 'ref', space: 'PROJECT', name: 'b', sh: false, fallback: null, raw: '※PROJECT::b', args: null },
    { kind: 'text', text: ' ' },
    { kind: 'ref', space: null, name: 'c', sh: true, fallback: null, raw: '※c@sh', args: null },
    { kind: 'text', text: ' ' },
    { kind: 'ref', space: null, name: 'd', sh: false, fallback: 'x y', raw: '※d«x y»', args: null },
    { kind: 'text', text: ' ※e ' },
    { kind: 'capture', name: 'f', show: true, overwrite: false, raw: '※→f@show' },
    { kind: 'text', text: ' ※1 ※ g' },
  ])
})

test('[SP_NVAL_05_01] ParseItems: уточнення не зі словника — посилання й буквальний текст', async () => {
  expect(parseItems('※user@shop', false).items).toEqual([
    { kind: 'ref', space: null, name: 'user', sh: false, fallback: null, raw: '※user', args: null },
    { kind: 'text', text: '@shop' },
  ])
})

test('[SP_NVAL_05_01] ParseItems: незакритий запасний вміст — посилання й буквальний «', async () => {
  expect(parseItems('※d«x', false).items).toEqual([
    { kind: 'ref', space: null, name: 'd', sh: false, fallback: null, raw: '※d', args: null },
    { kind: 'text', text: '«x' },
  ])
})

test('[SP_NVAL_05_01] ParseItems: простір без :: — NV_RESERVED; помилки імені — NV_BAD_NAME', async () => {
  expect(parseItems('※PROJECT', false).errors.map(e => e.code)).toEqual(['NV_RESERVED'])
  expect(parseItems('※→SESSION', false).errors.map(e => e.code)).toEqual(['NV_RESERVED'])
  const long = 'n'.repeat(65)
  const bad = parseItems(`※PROJECT:: ※→PROJECT::x ※${long} ※${'n'.repeat(64)}`, false)
  expect(bad.errors.map(e => [e.code, e.raw])).toEqual([
    ['NV_BAD_NAME', '※PROJECT::'],
    ['NV_BAD_NAME', '※→PROJECT::x'],
    ['NV_BAD_NAME', `※${long}`],
  ])
})

test('[SP_NVAL_05_01] ParseItems: позначка захоплення у вмісті значення — текст', async () => {
  expect(parseItems('※→x', true)).toEqual({ items: [{ kind: 'text', text: '※→x' }], errors: [] })
})

test("[SP_NVAL_05_01] ParseItems: захоплення у вбудоване ім'я — NV_RESERVED", async () => {
  expect(parseItems('id ※→session_id', false).errors.map(e => [e.code, e.raw])).toEqual([['NV_RESERVED', '※→session_id']])
  expect(parseItems('※→session_ids', false).errors).toEqual([]) // another name, not a builtin
})

// ---- [SP_NVAL_05_04] edge cases of the grammar

test('[SP_NVAL_05_04] ※ перед кирилицею, цифрою чи → без імені — буквально', async () => {
  expect(parseItems('※Примітка ※1 ※→ ※', false)).toEqual({ items: [{ kind: 'text', text: '※Примітка ※1 ※→ ※' }], errors: [] })
})

test('[SP_NVAL_05_04] Уточнення після запасного вмісту: ※branch«main»@sh ≡ ※branch@sh«main»', async () => {
  const after = parseItems('※branch«main»@sh', false).items[0]
  const before = parseItems('※branch@sh«main»', false).items[0]
  expect(after).toMatchObject({ kind: 'ref', name: 'branch', sh: true, fallback: 'main' })
  expect(before).toMatchObject({ kind: 'ref', name: 'branch', sh: true, fallback: 'main' })
  const r = await expand('Bash', { command: 'git checkout ※branch«main»@sh' }, port({}), OWN)
  expect(commandOf(r)).toBe("git checkout 'main'")
})

test('[SP_NVAL_05_04] Ключ словника AI_DSL у файлі, який пише агент: NV_UNKNOWN_NAME; з ※※ — буквально', async () => {
  const refused = await expand('Write', { file_path: '/tmp/x.md', content: 'key ※sys¦idmp' }, port({}), OWN)
  expect(refused.kind === 'refused' ? refused.errors.map(e => [e.code, e.raw]) : []).toEqual([['NV_UNKNOWN_NAME', '※sys']])
  const escaped = await expand('Write', { file_path: '/tmp/x.md', content: 'key ※※sys¦idmp' }, port({}), OWN)
  expect(escaped.kind === 'ok' ? escaped.input.content : null).toBe('key ※sys¦idmp')
})

test('[SP_NVAL_05_04] Два захоплення в одному виклику — NV_CAPTURE_TWICE, і в різних полях', async () => {
  expect(codes(await expand('Bash', { command: 'x ※→a y ※→b' }, port({}), OWN))).toEqual(['NV_CAPTURE_TWICE'])
  expect(codes(await expand('Edit', { old_string: '※→a', new_string: '※→b' }, port({}), OWN))).toEqual(['NV_CAPTURE_TWICE'])
})

// ---- [SP_NVAL_05_01] Expand

test('[SP_NVAL_05_01] Expand: вкладені посилання', async () => {
  const r = await expand('Bash', { command: 'ls ※a' }, port({ PROJECT: { a: { content: '※b/x' }, b: { content: '/p' } } }), OWN)
  expect(r).toEqual({ kind: 'ok', input: { command: 'ls /p/x' }, changed: true, capture: null, calls: [] })
})

test('[SP_NVAL_05_01] Expand: цикл і глибина', async () => {
  const cycle = await expand('Bash', { command: '※a' }, port({ SESSION: { a: { content: '※b' }, b: { content: '※a' } } }), OWN)
  expect(cycle.kind === 'refused' ? cycle.errors.map(e => [e.code, e.ref]) : []).toEqual([['NV_CYCLE', '※SESSION::a']])
  const chain = (n: number): Record<string, Fake> => {
    const s: Record<string, Fake> = {}
    for (let k = 0; k < n; k++) s[`a${k}`] = { content: `※a${k + 1}` }
    s[`a${n}`] = { content: 'end' }
    return s
  }
  expect(commandOf(await expand('Bash', { command: '※a0' }, port({ SESSION: chain(4) }), OWN))).toBe('end') // a0 … a4
  const deep = await expand('Bash', { command: '※a0' }, port({ SESSION: chain(5) }), OWN) // ※a5 at depth 5
  expect(deep.kind === 'refused' ? deep.errors.map(e => [e.code, e.raw, e.ref]) : []).toEqual([['NV_DEPTH', '※a5', '※SESSION::a4']])
})

test('[SP_NVAL_05_01] Expand: захоплене значення непрозоре', async () => {
  const r = await expand('Bash', { command: 'echo ※c' }, port({ SESSION: { c: { content: '※a', capture: true }, a: { content: 'A' } } }), OWN)
  expect(commandOf(r)).toBe('echo ※a')
})

test('[SP_NVAL_05_01] Expand: аргумент оболонки', async () => {
  const r = await expand('Bash', { command: 'echo ※v@sh' }, port({ SESSION: { v: { content: "it's" } } }), OWN)
  expect(commandOf(r)).toBe("echo 'it'\\''s'")
  expect(shellQuote('')).toBe("''")
})

test('[SP_NVAL_05_01] Expand: запасний вміст буквальний і лише для відсутнього імені', async () => {
  expect(commandOf(await expand('Bash', { command: 'git checkout ※nope«main»' }, port({}), OWN))).toBe('git checkout main')
  expect(commandOf(await expand('Bash', { command: 'x ※nope«※a»' }, port({ SESSION: { a: { content: 'A' } } }), OWN))).toBe('x ※a')
  expect(codes(await expand('Bash', { command: 'git checkout ※nope' }, port({}), OWN))).toEqual(['NV_UNKNOWN_NAME'])
})

test('[SP_NVAL_05_01] Expand: виключені поля й власний інструмент не змінено', async () => {
  const p = port({ SESSION: { a: { content: 'A' } } })
  const bash = await expand('Bash', { command: 'echo ※a', description: 'print ※a' }, p, OWN)
  expect(bash.kind === 'ok' ? bash.input : null).toEqual({ command: 'echo A', description: 'print ※a' })
  const agent = await expand('Agent', { prompt: 'use ※a', description: 'about ※a', subagent_type: 'x ※a' }, p, OWN)
  expect(agent.kind === 'ok' ? agent.input : null).toEqual({ prompt: 'use ※a', description: 'about ※a', subagent_type: 'x A' })
  // [C_NVAL_DEC_24] a subagent's final report: quoted references, a capture mark, a template's call, a doubled mark
  const report = { message: 'quotes ※a, ※nope, ※→out, ※deploy(target=x) and ※※' }
  const handed = await expand('SubagentHandback', report, p, OWN)
  expect(handed).toEqual({ kind: 'ok', input: report, changed: false, capture: null, calls: [] })
  const own = { op: 'write', name: 'b', value: '※nope' }
  const mine = await expand(OWN, own, p, OWN)
  expect(mine.kind === 'ok' && mine.input === own && !mine.changed).toBe(true)
})

test('[SP_NVAL_05_01] Expand: межа роботи — посилання й символи (SP_NVAL_DEC_10)', async () => {
  const p = port({ SESSION: { w: { content: '※v'.repeat(101) }, v: { content: '※u'.repeat(101) }, u: { content: 'x' } } })
  const refs = await expand('Bash', { command: 'echo ※w' }, p, OWN) // 1 + 101 + 10 201 inserts
  expect(refs.kind === 'refused' ? refs.errors.map(e => [e.code, e.reason]) : []).toEqual([['NV_TOO_BIG', EXPANSION_OVER_LIMIT]])
  expect(p.calls.filter(c => c === '::v')).toHaveLength(1) // resolved once per call
  const big = port({ SESSION: { big: { content: 'x'.repeat(VALUE_MAX) } } })
  expect(commandOf(await expand('Write', { command: '※big' }, big, OWN))).toHaveLength(VALUE_MAX) // parse, build, insert: 3 MiB
  expect(codes(await expand('Write', { command: '※big ※big ※big' }, big, OWN))).toEqual(['NV_TOO_BIG'])
  // parsed once per call: one parse + two builds + two inserts = 5 × 800 000 fits; a second parse (6 ×) would not
  const once = port({ SESSION: { v: { content: 'x'.repeat(800_000) } } })
  expect(commandOf(await expand('Bash', { command: '※v ※v' }, once, OWN))).toHaveLength(1_600_001)
})

test('[SP_NVAL_05_01] Expand: одна помилка на місце', async () => {
  const p = port({ SESSION: { v: { content: 'x ※nope' } } })
  const r = await expand('Bash', { command: '※v '.repeat(200) }, p, OWN)
  expect(r.kind === 'refused' ? r.errors.map(e => [e.code, e.raw, e.ref]) : []).toEqual([['NV_UNKNOWN_NAME', '※nope', '※SESSION::v']])
  expect(codes(await expand('Bash', { command: '※x ※x' }, p, OWN))).toEqual(['NV_UNKNOWN_NAME'])
})

// ---- Expand on nested input, capture marks and the collection of every error

test('[SP_NVAL_02_03] Expand: позначку вирізано, поля вглиб, той самий об\'єкт без змін, усі помилки разом', async () => {
  const p = port({ SESSION: { a: { content: 'A' } } })
  const cap = await expand('Bash', { command: 'gh auth token ※→tok' }, p, OWN)
  expect(cap).toEqual({ kind: 'ok', input: { command: 'gh auth token ' }, changed: true, capture: { name: 'tok', show: false, overwrite: false }, calls: [] })
  const input = { file_path: '/x', edits: [{ old_string: 'keep', new_string: '※a' }, { old_string: 'k', new_string: 'v' }], n: 3 }
  const deep = await expand('MultiEdit', input, p, OWN)
  expect(deep.kind === 'ok' ? deep.input : null).toEqual({ ...input, edits: [{ old_string: 'keep', new_string: 'A' }, { old_string: 'k', new_string: 'v' }] })
  expect(deep.kind === 'ok' && (deep.input.edits as unknown[])[1] === input.edits[1]).toBe(true)
  const plain = { command: 'ls ※1 ※ x', list: ['a', 'b'] }
  const same = await expand('Bash', plain, p, OWN)
  expect(same.kind === 'ok' && same.input === plain && !same.changed).toBe(true)
  expect(codes(await expand('Bash', { command: '※x ※PROJECT ※y' }, p, OWN))).toEqual(['NV_RESERVED', 'NV_UNKNOWN_NAME', 'NV_UNKNOWN_NAME'])
})

// ---- [SP_NVAL_05_02] I1 and I7

test('[SP_NVAL_05_02] I1: Expand або розгортає все, або відмовляє', async () => {
  const p = port({ SESSION: { a: { content: '※b' }, b: { content: '※a' }, ok: { content: '/p/※c' }, c: { content: 'q' } } })
  const inputs = ['※nope', '※PROJECT x', '※a', 'cd ※ok && ※nope«f»', '※SESSION::ok/※c@sh', '※RUNTIME', '※→SESSION::x']
  for (const command of inputs) {
    const r = await expand('Bash', { command }, p, OWN)
    if (r.kind === 'ok') {
      const out = String(r.input.command)
      for (let i = out.indexOf('※'); i >= 0; i = out.indexOf('※', i + 1)) {
        const c = out.charAt(i + 1)
        expect(/[A-Za-z_]/.test(c)).toBe(false)
      }
    } else {
      expect(r.errors.length > 0).toBe(true)
    }
  }
  // ※ + letter comes back only from a literal fallback or a captured value's content
  const q = port({ SESSION: { c: { content: '※a', capture: true }, a: { content: 'A' } } })
  expect(commandOf(await expand('Bash', { command: 'x ※nope«※a»' }, q, OWN))).toBe('x ※a')
  expect(commandOf(await expand('Bash', { command: 'x ※c ※a' }, q, OWN))).toBe('x ※a A')
})

test('[SP_NVAL_05_02] I7: захоплене значення непрозоре в SESSION і після share у PROJECT', async () => {
  const p = port({ SESSION: { c: { content: '※a', capture: true } }, PROJECT: { d: { content: '※a', capture: true } }, GLOBAL: { a: { content: 'A' } } })
  expect(commandOf(await expand('Bash', { command: '※c ※PROJECT::d' }, p, OWN))).toBe('※a ※a')
})
