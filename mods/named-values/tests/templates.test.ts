// [SP_NVAL_01_12] [SP_NVAL_01_13] [SP_NVAL_02_16] [SP_NVAL_02_17] [SP_NVAL_02_18] [SP_NVAL_02_19] Command templates: the
// rows of [SP_NVAL_05_01] for ParseItems, ParseCall, ExpandCall, TemplateHelp, TemplateRow and TemplateLog, I8 and I9
// of [SP_NVAL_05_02] (the word form; the run in a shell is the live row) and the template rows of [SP_NVAL_05_04].
// The mark comes from MARK: a literal one in this file would be a reference in the tool call that writes it.

import { expect, test } from 'claude-code/testing'
import { expand, parseItems, refText, shellQuote, type Resolved, type ResolvePort } from '../hooks/refs'
import { type Param, prelude, templateHelp, templateLogLines, templateRow, templateRule } from '../hooks/templates'
import { CALL, EXPANSION_OVER_LIMIT, LOG_BODY_LINES_MAX, MARK as M, PREVIEW_MAX, type Space, TEMPLATE_RULE, VALUE_MAX } from '../hooks/texts'

const OWN = 'mcp__named-values__values'

interface Fake {
  content: string
  capture?: boolean
  params?: Param[]
  note?: string
  hidden?: boolean
}

function port(spaces: Partial<Record<Space, Record<string, Fake>>>): ResolvePort {
  return {
    async resolve(name: string, space: Space | null): Promise<Resolved> {
      for (const s of space === null ? (['SESSION', 'PROJECT', 'GLOBAL'] as Space[]) : [space]) {
        const v = spaces[s]?.[name]
        if (v !== undefined) {
          return { kind: 'found', ref: refText(s, name), content: v.content, capture: v.capture === true, params: v.params ?? [], note: v.note ?? '', hidden: v.hidden === true }
        }
      }
      return { kind: 'missing' }
    },
  }
}

const p = (name: string, def: string | null = null, description = `the ${name}`): Param => ({ name, description, default: def })
const T: Fake = { content: 'echo "$a" "$b"', params: [p('a'), p('b', 'd')], note: 'Echoes two words' }
const bash = (command: string) => ({ command, description: 'x' })
const ok = async (spaces: Partial<Record<Space, Record<string, Fake>>>, command: string) => {
  const r = await expand('Bash', bash(command), port(spaces), OWN)
  if (r.kind !== 'ok') throw new Error(JSON.stringify(r.errors))
  return r
}
const refused = async (spaces: Partial<Record<Space, Record<string, Fake>>>, tool: string, input: Record<string, unknown>) => {
  const r = await expand(tool, input, port(spaces), OWN)
  if (r.kind !== 'refused') throw new Error(`not refused: ${JSON.stringify(r.input)}`)
  return r
}
const call = (script: string, name: string, ...words: string[]): string => `sh -c ${shellQuote(script)} ${name} ${words.join(' ')}`

test('[SP_NVAL_05_01] ParseItems: виклик шаблону — значення текстом, у лапках, змінною оболонки, посиланням і порожнє', () => {
  const { items, errors } = parseItems(`run ${M}t(a=1, b='x, y', c="$f" d=${M}v, e=) done`, false)
  expect(errors).toEqual([])
  expect(items[0]).toEqual({ kind: 'text', text: 'run ' })
  expect(items[2]).toEqual({ kind: 'text', text: ' done' })
  const ref = items[1]!
  if (ref.kind !== 'ref' || ref.args === null) throw new Error('no call')
  expect(ref.raw).toBe(`${M}t(a=1, b='x, y', c="$f" d=${M}v, e=)`)
  expect(ref.args.map(a => [a.name, a.pieces])).toEqual([
    ['a', [{ kind: 'text', text: '1' }]],
    ['b', [{ kind: 'text', text: 'x, y' }]],
    ['c', [{ kind: 'shell', text: '$f' }]],
    ['d', [{ kind: 'ref', space: null, name: 'v', sh: false, fallback: null, raw: `${M}v` }]],
    ['e', []],
  ])
  // a `(` that opens no list stays text after the reference; a list over lines; no modifiers after `)`
  expect(parseItems(`${M}dir(copy)`, false).items).toEqual([
    { kind: 'ref', space: null, name: 'dir', sh: false, fallback: null, raw: `${M}dir`, args: null },
    { kind: 'text', text: '(copy)' },
  ])
  const multi = parseItems(`${M}PROJECT::t(\n  a=1,\n  b=2,\n)@sh`, false).items
  expect(multi[0]).toMatchObject({ kind: 'ref', space: 'PROJECT', name: 't', sh: false, args: [{ name: 'a' }, { name: 'b' }] })
  expect(multi[1]).toEqual({ kind: 'text', text: '@sh' })
})

test('[SP_NVAL_05_01] ParseCall: лапки й екранування як в оболонці POSIX', () => {
  const { items, errors } = parseItems(`${M}t(a='it'\\''s', b="a\\"b", c=it\\'s, d="\${f}x", e=${M}${M}x, f="${M}v/x", g='${M}w', h=$1\${10}$*$f, i=a$, j="a\\qb")`, false)
  expect(errors).toEqual([])
  const ref = items[0]!
  if (ref.kind !== 'ref' || ref.args === null) throw new Error('no call')
  expect(ref.args.map(a => a.pieces)).toEqual([
    [{ kind: 'text', text: "it's" }],
    [{ kind: 'text', text: 'a"b' }],
    [{ kind: 'text', text: "it's" }],
    [{ kind: 'shell', text: '${f}' }, { kind: 'text', text: 'x' }],
    [{ kind: 'text', text: `${M}x` }],
    [{ kind: 'ref', space: null, name: 'v', sh: false, fallback: null, raw: `${M}v` }, { kind: 'text', text: '/x' }],
    [{ kind: 'ref', space: null, name: 'w', sh: false, fallback: null, raw: `${M}w` }], // references stand in single quotes too
    [{ kind: 'shell', text: '$1' }, { kind: 'shell', text: '${10}' }, { kind: 'shell', text: '$*' }, { kind: 'shell', text: '$f' }],
    [{ kind: 'text', text: 'a$' }], // a lone $ is text
    [{ kind: 'text', text: 'a\\qb' }], // another backslash in double quotes stays
  ])
})

test('[SP_NVAL_05_01] ParseCall: помилки — NV_BAD_CALL з причиною і `raw` без значень', () => {
  const bad = (args: string) => parseItems(`${M}t(${args}`, false).errors.map(e => [e.code, e.raw, e.reason])
  const raw = `${M}t(…)`
  expect(bad("a='x)")).toEqual([['NV_BAD_CALL', raw, CALL.unclosed("'", 'a')]])
  expect(bad('a="x)')).toEqual([['NV_BAD_CALL', raw, CALL.unclosed('"', 'a')]])
  expect(bad('a=${x')).toEqual([['NV_BAD_CALL', raw, CALL.unclosed('}', 'a')]])
  expect(bad('a=1')).toEqual([['NV_BAD_CALL', raw, CALL.noParen]])
  expect(bad('x=1, a b)')).toEqual([['NV_BAD_CALL', raw, CALL.expected('a b)')]])
  expect(bad('a=x\\')).toEqual([['NV_BAD_CALL', raw, CALL.loneBackslash]])
  // [SP_NVAL_DEC_22] a shell piece is a variable alone; any other expansion refuses the call, whatever stands in it —
  // the reviewer's probes too, where the shell would end `$(…)` or `${…}` later than a lexer does
  for (const v of ['$(echo x', '"$(date +%F)"', '`date`', '"`x`"', '$((1 + 2))', '"${x:-y}"', '${#x}', '${}', '"$@"', `"$(cat ${M}v)"`, `"\${x:-${M}PROJECT::v}"`,
    `"$(case x in a) echo ${M}v;; esac)"`, `"$(echo x # )\n echo ${M}v)"`, `"\${x:-'}"'}"`]) {
    expect(bad(`a=${v})`)).toEqual([['NV_BAD_CALL', raw, CALL.shellVar('a')]])
  }
  // the call's characters stay text, so nothing of it runs: the error refuses the whole call
  expect(parseItems(`${M}t(a='x)`, false).items).toEqual([{ kind: 'text', text: `${M}t(a='x)` }])
})

test('[SP_NVAL_05_01] ExpandCall: прив’язка — пролог, слова за порядком шаблону, типове, BoundCall', async () => {
  const r = await ok({ PROJECT: { t: T }, SESSION: { v: { content: 'it is v' } } }, `${M}t(a=${M}v) && echo done`)
  expect(r.input.command).toBe(`${call('a=${1} b=${2}; shift 2\necho "$a" "$b"', 't', "'it is v'", "'d'")} && echo done`)
  expect(r.calls).toEqual([
    {
      raw: `${M}t(a=${M}v)`,
      ref: refText('PROJECT', 't'),
      hidden: false,
      values: [
        { param: 'a', shown: 'it is v', kind: 'given', shell: [] },
        { param: 'b', shown: 'd', kind: 'default', shell: [] },
      ],
      body: 'echo "$a" "$b"',
    },
  ])
  // text and a shell expansion make one word; the expansion is left to the outer shell, double-quoted
  const w = await ok({ PROJECT: { t: T } }, `for f in *.txt; do ${M}t(b=x"$f"y, a=''); done`)
  expect(w.input.command).toBe(`for f in *.txt; do ${call('a=${1} b=${2}; shift 2\necho "$a" "$b"', 't', "''", `'x'"$f"'y'`)}; done`)
  expect(w.calls[0]!.values[1]).toEqual({ param: 'b', shown: 'x$fy', kind: 'given', shell: ['$f'] })
  // [SP_NVAL_DEC_22] a variable, text and a value's content in one word: each part quoted on its own
  const d = await ok({ PROJECT: { t: T }, SESSION: { v: { content: "it's v" } } }, `${M}t(a="$dir/"${M}v)`)
  expect(d.input.command).toBe(call('a=${1} b=${2}; shift 2\necho "$a" "$b"', 't', `"$dir"'/''it'\\''s v'`, "'d'"))
})

test('[SP_NVAL_05_01] ExpandCall: параметри від десятого — у фігурних дужках', () => {
  const params = Array.from({ length: 12 }, (_, i) => p(`p${i + 1}`))
  const pre = prelude(params)
  expect(pre.startsWith('p1=${1} p2=${2} ')).toBe(true)
  expect(pre.endsWith('p10=${10} p11=${11} p12=${12}; shift 12')).toBe(true)
})

test('[SP_NVAL_05_01] ExpandCall: місце виклику — лише в `command` Bash на глибині 0; голе посилання й список у значення без параметрів', async () => {
  const S = { PROJECT: { t: T, u: { content: `${M}t(a=1)`, params: [p('x')], note: 'Calls t' }, w: { content: `${M}t(a=1)` }, v: { content: 'plain' } } }
  const reasons = (r: { errors: { code: string; raw: string; ref: string | null; reason: string | null }[] }) => r.errors.map(e => [e.code, e.raw, e.ref, e.reason])
  const help = templateHelp(refText('PROJECT', 't'), T.params!, T.note!)
  const read = await refused(S, 'Read', { file_path: `/x/${M}t(a=1)` })
  expect(reasons(read)).toEqual([['NV_BAD_CALL', `${M}t(…)`, refText('PROJECT', 't'), CALL.onlyBash]])
  expect(read.helps).toEqual(help)
  expect(reasons(await refused(S, 'Bash', bash(`echo ${M}w`)))).toEqual([['NV_BAD_CALL', `${M}t(…)`, refText('PROJECT', 'w'), CALL.inside(refText('PROJECT', 'w'))]])
  expect(reasons(await refused(S, 'Bash', bash(`${M}u(x=1)`)))).toEqual([['NV_BAD_CALL', `${M}t(…)`, refText('PROJECT', 'u'), CALL.inside(refText('PROJECT', 'u'))]])
  for (const bare of [`${M}t`, `${M}t@sh`]) {
    const r = await refused(S, 'Bash', bash(`echo ${bare}`))
    expect(reasons(r)).toEqual([['NV_BAD_CALL', bare, refText('PROJECT', 't'), CALL.bare('t')]])
    expect(r.helps).toEqual(help)
  }
  expect(reasons(await refused(S, 'Bash', bash(`echo ${M}PROJECT::t`)))[0]![3]).toBe(CALL.bare('PROJECT::t'))
  const plain = await refused(S, 'Bash', bash(`${M}v(a=1)`))
  expect(reasons(plain)).toEqual([['NV_BAD_CALL', `${M}v(…)`, refText('PROJECT', 'v'), CALL.notTemplate]])
  expect(plain.helps).toEqual([])
  // [SP_NVAL_DEC_23] after a backquote in the command — the agent's text or a pasted content — a call is refused; a quoted
  // an @sh content too (in double quotes its quotes are text); a template's own words and a backquote after the call are not
  const B = { ...S, SESSION: { tick: { content: 'echo `date`' }, q: { content: '`x`' } } }
  for (const cmd of [`echo \`${M}t(a=1)\``, `echo \`date\`; ${M}t(a=1)`, `${M}tick; ${M}t(a=1)`, `echo "${M}q@sh"; ${M}t(a=${M}q)`]) {
    const r = await refused(B, 'Bash', bash(cmd))
    expect(reasons(r)).toEqual([['NV_BAD_CALL', `${M}t(…)`, refText('PROJECT', 't'), CALL.backquote]])
    expect(r.helps).toEqual(help)
  }
  for (const cmd of [`${M}t(a=1); echo \`date\``, `${M}t(a=1); ${M}t(a=${M}q)`]) expect((await ok(B, cmd)).input.command).toContain('sh -c')
  // the description of Bash is not expanded: a call there stays as written
  expect((await ok(S, 'true')).input.command).toBe('true')
  const d = await expand('Bash', { command: 'true', description: `${M}t(a=1)` }, port(S), OWN)
  expect(d).toMatchObject({ kind: 'ok', changed: false })
})

test('[SP_NVAL_05_01] ExpandCall: CheckCall — невідомий, пропущений і повторений параметр однією причиною', async () => {
  const S = { SESSION: { t: { content: 'x', params: [p('a'), p('b'), p('c', '')], note: 'n' } } }
  const r = await refused(S, 'Bash', bash(`${M}t(x=1, a=1, a=2, y=3)`))
  expect(r.errors.map(e => e.reason)).toEqual([`${CALL.unknown(['x', 'y'])}; ${CALL.missing(['b'])}; ${CALL.twice(['a'])}`])
  expect(r.helps[0]).toBe(`${refText('SESSION', 't')}(a, b, c="") — n`)
})

test('[SP_NVAL_05_01] ExpandCall: значення-посилання — дані, не код; шаблон і @sh відмовлено; запасний вміст', async () => {
  const S = { SESSION: { t: T, v: { content: 'v' }, cap: { content: `$(x) ${M}v`, capture: true }, nest: { content: `<${M}v>` } } }
  const tref = refText('SESSION', 't')
  const one = async (value: string) => (await expand('Bash', bash(`${M}t(a=${value})`), port(S), OWN))
  const codes = (r: Awaited<ReturnType<typeof one>>) => (r.kind === 'refused' ? r.errors.map(e => [e.code, e.raw, e.ref, e.reason]) : r.input.command)
  expect(codes(await one(`${M}t`))).toEqual([['NV_BAD_CALL', `${M}t`, tref, CALL.templateValue(`${M}t`, 'a')]])
  expect(codes(await one(`${M}v@sh`))).toEqual([['NV_BAD_CALL', `${M}v@sh`, tref, CALL.valueSh('a')]])
  expect(codes(await one(`${M}none«x y»`))).toBe(call('a=${1} b=${2}; shift 2\necho "$a" "$b"', 't', "'x y'", "'d'"))
  expect(codes(await one(`${M}none`))).toEqual([['NV_UNKNOWN_NAME', `${M}none`, tref, null]])
  // a captured value is opaque: its mark stays; another value's nested references are put in, the result is data
  expect(codes(await one(`${M}cap`))).toBe(call('a=${1} b=${2}; shift 2\necho "$a" "$b"', 't', shellQuote(`$(x) ${M}v`), "'d'"))
  expect(codes(await one(`${M}nest`))).toBe(call('a=${1} b=${2}; shift 2\necho "$a" "$b"', 't', "'<v>'", "'d'"))
  // a failed value names the template's help
  const r = await one(`${M}none`)
  expect(r.kind === 'refused' ? r.helps[0] : '').toBe(`${tref}(a, b="d") — Echoes two words`)
})

test('[SP_NVAL_05_01] ExpandCall: тіло з посиланнями — вміст у тілі; виклик у тілі відмовлено', async () => {
  const S = { PROJECT: { up: { content: `rsync -a -- "$file" ${M}repo@sh/`, params: [p('file')], note: 'n' }, repo: { content: "/srv/it's" } } }
  const r = await ok(S, `${M}up(file=a.tgz)`)
  expect(r.input.command).toBe(call(`file=\${1}; shift 1\nrsync -a -- "$file" ${shellQuote("/srv/it's")}/`, 'up', "'a.tgz'"))
  expect(r.calls[0]!.body).toBe(`rsync -a -- "$file" ${shellQuote("/srv/it's")}/`)
})

test('[SP_NVAL_05_01] ExpandCall: межа роботи — виклики понад EXPAND_CHARS_MAX', async () => {
  const S = { SESSION: { big: { content: 'x'.repeat(VALUE_MAX - 8), params: [p('a', '')], note: 'n' } } }
  const r = await refused(S, 'Bash', bash(`${M}big() ; ${M}big() ; ${M}big()`))
  expect(r.errors.map(e => [e.code, e.raw, e.reason])).toEqual([['NV_TOO_BIG', `${M}big(…)`, EXPANSION_OVER_LIMIT]]) // the call's values never in it
})

test('[SP_NVAL_05_01] TemplateHelp і TemplateRow: підпис, рядок на параметр, тіло видимого й прихованого', () => {
  const long = 'z'.repeat(PREVIEW_MAX + 5)
  const ref = refText('PROJECT', 'deploy')
  const params = [p('target', null, 'target host: staging or prod'), p('note', long, 'note attached')]
  expect(templateHelp(ref, params, 'Uploads')).toEqual([
    `${ref}(target, note=${JSON.stringify(`${'z'.repeat(PREVIEW_MAX)}…`)}) — Uploads`,
    '  target: target host: staging or prod',
    '  note: note attached',
  ])
  const entry = { ref, note: 'Uploads', params, content: 'rsync "$target"', shadowedBy: 'SESSION' }
  expect(templateRow(entry, false).slice(-1)).toEqual(['  runs: "rsync \\"$target\\""'])
  expect(templateRow(entry, true)[0]!.endsWith('— Uploads  (shadowed by SESSION)')).toBe(true)
  expect(templateRow({ ...entry, content: null }, false).slice(-1)).toEqual(['  runs: (hidden)'])
  expect(templateRow({ ...entry, content: 'y'.repeat(310) }, false).slice(-1)[0]).toBe(`  runs: ${JSON.stringify('y'.repeat(300))} … 10 more chars`)
})

test('[SP_NVAL_05_01] TemplateLog: рядки — значення замасковано, змінна оболонки, типове, тіло до LOG_BODY_LINES_MAX', () => {
  const SECRET = 'tok-0123456789'
  const mask = (s: string) => s.split(SECRET).join(`${M}GLOBAL::tok`)
  const body = Array.from({ length: 30 }, (_, i) => `echo ${i} ${SECRET}`).join('\n') + '\n'
  const lines = templateLogLines(
    {
      raw: `${M}t(key=${M}tok, file="$f")`,
      ref: refText('PROJECT', 't'),
      hidden: false,
      values: [
        { param: 'key', shown: SECRET, kind: 'given', shell: [] },
        { param: 'file', shown: '$f', kind: 'given', shell: ['$f'] },
        { param: 'mode', shown: 'fast', kind: 'default', shell: [] },
      ],
      body,
    },
    mask,
  )
  expect(lines.slice(0, 5)).toEqual([
    `${M}t(key=${M}tok, file="$f") runs:`,
    `  key = ${JSON.stringify(`${M}GLOBAL::tok`)}`,
    '  file = "$f" (the shell sets $f when it runs)',
    '  mode = "fast" (default)',
    '  (sh runs the body below; each value is one argument)',
  ])
  expect(lines.length).toBe(5 + LOG_BODY_LINES_MAX + 1)
  expect(lines[5]).toBe(`  $ echo 0 ${M}GLOBAL::tok`)
  expect(lines[lines.length - 1]).toBe('  … 10 more lines')
  expect(lines.some(l => l.includes(SECRET))).toBe(false)
  // a hidden template: one line for its body; a newline in a value is one JSON string
  const hidden = templateLogLines({ raw: 'x', ref: refText('PROJECT', 'h'), hidden: true, values: [{ param: 'msg', shown: 'a\nb', kind: 'given', shell: [] }], body: 'secret body' }, s => s)
  expect(hidden).toEqual(['x runs:', '  msg = "a\\nb"', '  (sh runs the body below; each value is one argument)', `  $ (hidden body of ${refText('PROJECT', 'h')})`])
  // a call or a shell text over several lines: no line break in an entry (plugin-hooks 190)
  const multi = templateLogLines(
    { raw: `${M}t(\n  file="$f",\n\n)`, ref: refText('PROJECT', 't'), hidden: false, values: [{ param: 'file', shown: '$f', kind: 'given', shell: ['$f'] }], body: 'a\r\nb' },
    s => s,
  )
  expect(multi.filter(l => /[\r\n]/.test(l))).toEqual([])
  expect(multi[0]).toBe(`${M}t(   file="$f", ) runs:`) // each run of line breaks is one space
})

// [SP_NVAL_05_02] I8: the 11 hostile values of the spike (named_values_command_aliases, Q2) in three forms
const HOSTILE = ['a  b', '; touch PWNED', '$(touch PWNED)', '`touch PWNED`', "'; touch PWNED; '", '"; touch PWNED; "', 'x\ntouch PWNED', '*', '$HOME', 'a\\nb', '--version']

test('[SP_NVAL_05_02] I8: ворожі значення стоять у слові лише в лапках `…` — без лапок, у лапках, посиланням', async () => {
  const S = { SESSION: { t: { content: 'printf %s "$a"', params: [p('a')], note: 'n' } } }
  const script = 'a=${1}; shift 1\nprintf %s "$a"'
  // without quotes: every character escaped with a backslash (a newline goes in quotes: a backslash and a newline give nothing)
  const bare = (v: string) => [...v].map(c => (c === '\n' ? "'\n'" : `\\${c}`)).join('')
  for (const v of HOSTILE) {
    const forms = [`${M}t(a=${bare(v)})`, `${M}t(a=${shellQuote(v)})`, `${M}t(a=${M}hostile)`]
    for (const f of forms) {
      const r = await ok({ ...S, SESSION: { ...S.SESSION, hostile: { content: v } } }, f)
      expect(r.input.command).toBe(call(script, 't', shellQuote(v)))
      expect(r.calls[0]!.values[0]!.shown).toBe(v)
    }
  }
})

test('[SP_NVAL_05_02] I9: кожне місце з §02_17 відмовлено до виконання, з довідкою шаблону', async () => {
  const S = { PROJECT: { t: T, w: { content: `${M}t(a=1)` } } }
  const cases: [string, Record<string, unknown>][] = [
    ['Read', { file_path: `${M}t(a=1)` }],
    ['Bash', bash(`echo ${M}w`)],
    ['Bash', bash(`${M}t`)],
    ['Bash', bash(`${M}t(z=1)`)],
    ['Bash', bash(`${M}t(a=${M}t)`)],
    ['Bash', bash(`${M}t(a='x)`)], // a list that does not parse
    ['Bash', bash(`${M}t(a="$(cat ${M}w)")`)], // a shell expansion other than a variable ([SP_NVAL_DEC_22])
  ]
  const help = `${refText('PROJECT', 't')}(a, b="d") — Echoes two words`
  for (const [tool, input] of cases) {
    const r = await refused(S, tool, input)
    expect(r.errors.every(e => e.code === 'NV_BAD_CALL')).toBe(true)
    expect(r.helps[0]).toBe(help)
  }
  // a value reference that does not parse in a list that does: its own code, and the help too
  for (const [value, code] of [[`${M}PROJECT`, 'NV_RESERVED'], [`${M}PROJECT::`, 'NV_BAD_NAME'], [`${M}${'n'.repeat(65)}`, 'NV_BAD_NAME']]) {
    const r = await refused(S, 'Bash', bash(`${M}t(a=${value})`))
    expect(r.errors.map(e => e.code)).toEqual([code])
    expect(r.helps[0]).toBe(help)
  }
})

test('[SP_NVAL_05_04] Шаблони: дефіс на початку, виклик без параметрів, перенос у значенні, шаблон змінено між викликами', async () => {
  const S = { SESSION: { rm: { content: 'rm -- "$file"', params: [p('file')], note: 'n' }, all: { content: 'echo "$x"', params: [p('x', 'one')], note: 'n' } } }
  expect((await ok(S, `${M}rm(file=-rf)`)).input.command).toBe(call('file=${1}; shift 1\nrm -- "$file"', 'rm', "'-rf'"))
  expect((await ok(S, `${M}all()`)).input.command).toBe(call('x=${1}; shift 1\necho "$x"', 'all', "'one'"))
  const nl = await ok(S, `${M}all(x="a\nb")`)
  expect(nl.input.command).toBe(call('x=${1}; shift 1\necho "$x"', 'all', "'a\nb'"))
  expect(templateLogLines(nl.calls[0]!, s => s)[1]).toBe('  x = "a\\nb"')
  // each call takes the template as it stands at its moment: a new Expand resolves anew
  const changed = { SESSION: { all: { content: 'printf "$x"', params: [p('x', 'two')], note: 'n' } } }
  expect((await ok(changed, `${M}all()`)).input.command).toBe(call('x=${1}; shift 1\nprintf "$x"', 'all', "'two'"))
})

test('[SP_NVAL_01_12] Правила шаблону: перше порушене правило або null', () => {
  expect(templateRule([], '', false, false)).toBe(null)
  expect(templateRule([p('a')], 'n', true, false)).toBe(null)
  expect(templateRule(Array.from({ length: 21 }, (_, i) => p(`p${i}`)), 'n', true, false)).toBe(TEMPLATE_RULE.tooMany)
  expect(templateRule([p('Target')], 'n', true, false)).toBe(TEMPLATE_RULE.name('Target'))
  expect(templateRule([p('a'), p('a')], 'n', true, false)).toBe(TEMPLATE_RULE.twice('a'))
  expect(templateRule([p('a', null, '')], 'n', true, false)).toBe(TEMPLATE_RULE.description('a'))
  expect(templateRule([p('a', 'x\ny')], 'n', true, false)).toBe(TEMPLATE_RULE.default('a'))
  expect(templateRule([p('a')], '', true, false)).toBe(TEMPLATE_RULE.note)
  expect(templateRule([p('a')], 'n', false, false)).toBe(TEMPLATE_RULE.source)
  expect(templateRule([p('a')], 'n', true, true)).toBe(TEMPLATE_RULE.capture) // [SP_NVAL_03_02] I7
})
