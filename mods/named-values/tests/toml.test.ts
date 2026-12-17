// [SP_NVAL_01_03] [SP_NVAL_02_09] The TOML subset: the cases of the spike's prototype (q2-test.js, keys of
// the real schema), the WriteEntry rows of [SP_NVAL_05_01], I4 of [SP_NVAL_05_02] and the file rows of
// [SP_NVAL_05_04].

import { expect, test } from 'claude-code/testing'
import { COMMAND_ARGS_MAX, FILE_MAX, TEMPLATE_RULE, TOML, VALUES_MAX } from '../hooks/texts'
import { codePoints, cutCodePoints, lineCount, utf8Bytes } from '../hooks/measure'
import { parseSpaceFile, type PersonRecord, writeTable } from '../hooks/toml'

const SRC = `# Values of project /home/me/app  (hand-edited, keep this header)
version = 1
root = '/home/me/app'

# staging deploy key, rotate monthly
[deploy_key]
note = 'deploy key'   # trailing comment stays
hidden = true
# the secret comes from the manager, never stored
command = ['op', 'read', 'op://Dev/deploy/key']
owner = 'person'

[gh_token]
hidden = true
env = "GH_TOKEN"
readonly = true

# build script, multi-line, backslashes and quotes verbatim
[build_script]
value = '''
set -e
echo "it's $HOME" && C:\\path\\to\\x
# not a comment, a content line
'''
owner = '9b1d/main'
origin = 'agent'
updated = '2026-12-12T10:30:00Z'

[looks_typed]
value = 'no'
note = '0123'
`

const rec = (over: Partial<PersonRecord> & Pick<PersonRecord, 'def'>): PersonRecord => ({
  note: '',
  hidden: false,
  readonly: false,
  owner: 'person',
  origin: 'person',
  updated: null,
  params: [],
  ...over,
})

const entries = (text: string, kind: 'PROJECT' | 'GLOBAL' = 'PROJECT') => {
  const p = parseSpaceFile(text, kind)
  if (p.kind !== 'ok') throw new Error(`line ${p.line}: ${p.reason}`)
  return p.entries
}

const written = (text: string, name: string, r: PersonRecord | null, kind: 'PROJECT' | 'GLOBAL' = 'PROJECT'): string => {
  const w = writeTable(text, kind, name, r)
  if (w.kind !== 'ok') throw new Error(JSON.stringify(w))
  return w.text
}

const tableText = (text: string, name: string): string => {
  const lines = text.split(/(?<=\n)/)
  const start = lines.findIndex(l => l.startsWith(`[${name}]`))
  let end = start + 1
  while (end < lines.length && !lines[end]!.startsWith('[')) end++
  while (end > start + 1 && lines[end - 1]!.trim() === '') end-- // the blank line before a next table is not the table's
  return lines.slice(start, end).join('')
}

test('[SP_NVAL_01_03] TOML: the prototype file reads with its multi-line value, argv, env and quoted look-alikes', () => {
  const e = entries(SRC)
  expect([...e.keys()]).toEqual(['deploy_key', 'gh_token', 'build_script', 'looks_typed'])
  expect(e.get('build_script')!.def).toEqual({ content: 'set -e\necho "it\'s $HOME" && C:\\path\\to\\x\n# not a comment, a content line\n' })
  expect(e.get('deploy_key')!.def).toEqual({ command: ['op', 'read', 'op://Dev/deploy/key'] })
  expect(e.get('deploy_key')!.hidden).toBe(true)
  expect(e.get('gh_token')!.def).toEqual({ env: 'GH_TOKEN' })
  expect(e.get('gh_token')!.readonly).toBe(true)
  expect(e.get('looks_typed')!.def).toEqual({ content: 'no' })
  expect(e.get('looks_typed')!.note).toBe('0123')
  expect(e.get('build_script')!.origin).toBe('agent')
  expect(e.get('build_script')!.updated).toBe('2026-12-12T10:30:00Z')
})

test('[SP_NVAL_05_01] WriteEntry: хірургічний запис', () => {
  const tok = 'ghp_a#b\'c"d\\e$f`g\th'
  let o = written(SRC, 'deploy_key', rec({ def: { command: ['op', 'read', 'op://Dev/deploy/key'] }, note: 'rotated', hidden: true, updated: '2026-12-13T00:00:00Z' }))
  expect(o.includes("note = 'rotated'   # trailing comment stays")).toBe(true)
  expect(o.includes('# staging deploy key') && o.includes('# the secret comes from the manager')).toBe(true)
  expect(o.includes("owner = 'person'")).toBe(true) // an explicit default the person wrote stays
  o = written(o, 'api_token', rec({ def: { content: tok }, hidden: true, owner: '9b1d/sub-3', origin: 'agent' }))
  o = written(o, 'notes', rec({ def: { content: 'line1\nline2\n\nend' }, owner: '9b1d/main', origin: 'agent' }))
  const e = entries(o)
  expect(e.get('api_token')!.def).toEqual({ content: tok })
  expect(e.get('notes')!.def).toEqual({ content: 'line1\nline2\n\nend' })
  // everything before the changed table and every untouched table, byte for byte
  expect(o.startsWith(SRC.slice(0, SRC.indexOf('note = \'deploy key\'')))).toBe(true)
  for (const n of ['gh_token', 'build_script', 'looks_typed']) expect(tableText(o, n)).toBe(tableText(SRC, n))
})

test('[SP_NVAL_05_01] WriteEntry: a source becomes a value, a multi-line value one line, a table goes', () => {
  let o = written(SRC, 'gh_token', rec({ def: { content: 'a-token-value' }, hidden: true, readonly: true }))
  expect(o.includes('env =')).toBe(false)
  expect(entries(o).get('gh_token')!.def).toEqual({ content: 'a-token-value' })
  o = written(o, 'build_script', rec({ def: { content: 'echo hi' }, owner: '9b1d/main', origin: 'agent', updated: '2026-12-12T10:30:00Z' }))
  expect(entries(o).get('build_script')!.def).toEqual({ content: 'echo hi' })
  expect(o.includes('# build script, multi-line')).toBe(true)
  o = written(o, 'gh_token', null)
  expect(o.includes('gh_token')).toBe(false)
  expect(entries(o).size).toBe(3)
})

test('[SP_NVAL_05_01] WriteEntry: зіпсований файл', () => {
  const bad = "version = 1\n[a]\nvalue = abc\n"
  const w = writeTable(bad, 'GLOBAL', 'b', rec({ def: { content: 'x' } }))
  expect(w).toEqual({ kind: 'unreadable', line: 3, reason: TOML.unquoted })
})

test('[SP_NVAL_05_01] WriteEntry: файл понад FILE_MAX після запису', () => {
  const part = 'x'.repeat(FILE_MAX / 4 - 60)
  const big = `version = 1\n${[1, 2, 3, 4].map(i => `[big${i}]\nvalue = '${part}'\n`).join('')}`
  expect(utf8Bytes(big) < FILE_MAX).toBe(true)
  expect(writeTable(big, 'GLOBAL', 'more', rec({ def: { content: 'y'.repeat(1000) } }))).toEqual({ kind: 'too-big', root: null })
})

test('[SP_NVAL_05_02] I4: CRLF, a missing final newline and every byte outside the table hold', () => {
  const crlf = SRC.split('\n').join('\r\n')
  const c2 = written(crlf, 'gh_token', rec({ def: { env: 'GH_TOKEN' }, hidden: true, readonly: true, note: 'x' }))
  expect(/[^\r]\n/.test(c2)).toBe(false)
  expect(entries(c2).get('gh_token')!.note).toBe('x')
  const open = "version = 1\n[a]\nvalue = 'x'"
  const added = written(open, 'b', rec({ def: { content: 'y' } }), 'GLOBAL')
  expect(added).toBe("version = 1\n[a]\nvalue = 'x'\n\n[b]\nvalue = 'y'")
  const changed = written(open, 'a', rec({ def: { content: 'z' }, note: 'n' }), 'GLOBAL')
  expect(changed).toBe("version = 1\n[a]\nvalue = 'z'\nnote = 'n'")
  expect(written(open, 'nope', null, 'GLOBAL')).toBe(open)
  // the deleted table ends the file: the line before it stays byte for byte, its newline too (I4)
  expect(written("version = 1\n\n[a]\nvalue = 'x'", 'a', null, 'GLOBAL')).toBe('version = 1\n\n')
  expect(written("version = 1\n[a]\nvalue = 'x'\n\n[b]\nvalue = 'y'", 'b', null, 'GLOBAL')).toBe("version = 1\n[a]\nvalue = 'x'\n\n")
})

test('[SP_NVAL_01_03] TOML: every string survives the write and the read', () => {
  const values = ['', "'", "''", "a'''b", "end'", "x\n'", '\nlead', 'tab\there', '\u0001ctl', 'тест 🙂', '"""', 'a\r\nb', 'back\\slash\n\\', 'x\x7fy']
  for (const v of values) {
    const o = written('version = 1\n', 'k', rec({ def: { content: v } }), 'GLOBAL')
    expect(entries(o, 'GLOBAL').get('k')!.def).toEqual({ content: v })
  }
})

test('[SP_NVAL_01_03] TOML: what is outside the subset fails on its line', () => {
  const head = "version = 1\n"
  const bad: [string, number, string][] = [
    ["[a]\nvalue = abc\n", 3, TOML.unquoted],
    ["[a]\nvalue = 0123\n", 3, TOML.unquoted],
    ["[a]\nvalue = 2026-12-12T10:30:00Z\n", 3, TOML.unquoted],
    ["[a]\nvalue = 1.5\n", 3, TOML.unquoted],
    ["[a]\nvalue = '''\nfoo\n", 3, TOML.unterminatedMulti],
    ["[a]\nnote = 'x\n", 3, TOML.badString],
    ["[a]\nvalue='x'\n[a]\nvalue='y'\n", 4, TOML.duplicateTable('a')],
    ["[a]\nvalue='x'\nvalue='y'\n", 4, TOML.duplicateKey('value')],
    ["[a]\nvalue='x' y\n", 3, TOML.afterValue],
    ['[a]\nvalue="\\q"\n', 3, TOML.badString],
    ["[a]\nvalue\n", 3, TOML.keyValue],
    ["[a b]\n", 2, TOML.badHeader],
    ["[[a]]\n", 2, TOML.arrayOfTables],
    ["[a]\nenv = { v = 1 }\n", 3, TOML.unquoted],
    ["[a]\nvalue = 'x'\nhiden = true\n", 4, TOML.unknownKey('hiden')],
    ["[a]\nnote = 'x'\n", 2, TOML.oneDef],
    ["[a]\nvalue = 'x'\nenv = 'X'\n", 2, TOML.oneDef],
    ["[1a]\nvalue = 'x'\n", 2, TOML.badName('1a')],
    ["[SESSION]\nvalue = 'x'\n", 2, TOML.reservedName('SESSION')],
    ["[a]\nvalue = 'x'\nnote = '''\ntwo\nlines'''\n", 4, TOML.note],
    ["[a]\nenv = 'GH-TOKEN'\n", 3, TOML.env],
    ["[a]\nvalue = 'x'\nowner = 'me'\n", 4, TOML.owner],
    ["[a]\nvalue = 'x'\nhidden = 'yes'\n", 4, TOML.badType('hidden', 'true or false')],
    ["[a]\nvalue = 'x'\nupdated = 'soon'\n", 4, TOML.badType('updated', 'a quoted time')],
    ['[a]\nvalue = "a\\u0000b"\n', 3, TOML.valueNul],
  ]
  for (const [text, line, reason] of bad) expect(parseSpaceFile(head + text, 'GLOBAL')).toEqual({ kind: 'error', line, reason })
  // [SP_NVAL_03_01] a built-in name in a file is no parse error: a value written before the name became built-in
  // stays, RUNTIME shadows it ([SP_NVAL_01_06])
  expect(parseSpaceFile(head + "[date]\nvalue = 'x'\n", 'GLOBAL').kind).toBe('ok')
  expect(parseSpaceFile("[a]\nvalue = 'x'\n", 'GLOBAL')).toEqual({ kind: 'error', line: 1, reason: TOML.noVersion })
  expect(parseSpaceFile("version = 2\n", 'GLOBAL')).toEqual({ kind: 'error', line: 1, reason: TOML.badVersion })
  expect(parseSpaceFile("version = 1\nroot = '/x'\n", 'GLOBAL')).toEqual({ kind: 'error', line: 2, reason: TOML.rootInGlobal })
  expect(parseSpaceFile("version = 1\n[a]\nvalue = 'x'\n", 'PROJECT')).toEqual({ kind: 'error', line: 2, reason: TOML.noRoot })
  expect(writeTable(head + "[a]\nvalue='x'\nvalue='y'\n", 'GLOBAL', 'a', rec({ def: { content: 'z' } })).kind).toBe('unreadable')
})

test('[SP_NVAL_05_04] `command` понад межу і таблиць понад межу', () => {
  const argv = Array.from({ length: COMMAND_ARGS_MAX + 1 }, (_, i) => `'a${i}'`).join(', ')
  expect(parseSpaceFile(`version = 1\n[c]\ncommand = [${argv}]\n`, 'GLOBAL')).toEqual({ kind: 'error', line: 3, reason: TOML.command })
  let many = 'version = 1\n'
  for (let i = 0; i <= VALUES_MAX; i++) many += `[v${i}]\nvalue = 'x'\n`
  expect(parseSpaceFile(many, 'GLOBAL')).toEqual({ kind: 'error', line: 2 + 2 * VALUES_MAX, reason: TOML.tooMany })
})

test('[SP_NVAL_01_04] code points, UTF-8 bytes and lines', () => {
  expect(codePoints('a🙂б')).toBe(3)
  expect(cutCodePoints('a🙂б', 2)).toBe('a🙂')
  expect(utf8Bytes('a🙂б')).toBe(1 + 4 + 2)
  expect([lineCount(''), lineCount('a'), lineCount('a\n'), lineCount('a\nb'), lineCount('\n\n')]).toEqual([0, 1, 1, 2, 2])
})

// [SP_NVAL_DEC_16] a template of the person's file: an array of inline tables over many lines
const TPL = `version = 1
root = '/home/me/app'

[deploy]   # a template
value = '''
rsync -a -- "$file" "$target":/srv/releases/
'''
note = 'Uploads a release file to a host'
readonly = true
params = [   # in the order of the call's help
  { name = 'target', description = 'target host: staging or prod' },
  # the file comes second
  { name = 'file', description = "the release file" },   # a comment after an element
  { name = 'note', description = 'note attached to the upload', default = 'none' },
]   # the end
updated = '2026-12-17T10:00:00Z'

[short]
value = 'echo "$a"'
note = 'one line'
params = [{ name = 'a', description = 'a word' }]

[plain]
value = 'x'
params = []
`

test('[SP_NVAL_05_01] Файл людини: `params` у кількох рядках і в одному, коментарі, кома після останнього, помилки з рядком', () => {
  const e = entries(TPL)
  expect(e.get('deploy')!.params).toEqual([
    { name: 'target', description: 'target host: staging or prod', default: null },
    { name: 'file', description: 'the release file', default: null },
    { name: 'note', description: 'note attached to the upload', default: 'none' },
  ])
  expect(e.get('deploy')!.updated).toBe('2026-12-17T10:00:00Z')
  expect(e.get('short')!.params).toEqual([{ name: 'a', description: 'a word', default: null }])
  expect(e.get('plain')!.params).toEqual([])
  const head = "version = 1\n[t]\nvalue = 'x'\nnote = 'n'\n"
  const fails = (text: string) => parseSpaceFile(text, 'GLOBAL')
  // an element's error names its line; a template's rule names the line of `params`
  expect(fails(`${head}params = [\n  { name = 'a', description = 'b' },\n  { name = 'c', descr = 'd' },\n]\n`)).toEqual({ kind: 'error', line: 7, reason: TOML.paramsKey('descr') })
  expect(fails(`${head}params = [\n  { name = 'a', description = 'b', name = 'c' },\n]\n`)).toEqual({ kind: 'error', line: 6, reason: TOML.paramsDuplicate('name') })
  expect(fails(`${head}params = [\n  'a',\n]\n`)).toEqual({ kind: 'error', line: 6, reason: TOML.paramsElement })
  expect(fails(`${head}params = [\n  { name = 'a',\n    description = 'b' },\n]\n`)).toEqual({ kind: 'error', line: 6, reason: TOML.paramsElement })
  expect(fails(`${head}params = [\n  { name = 'a', description = 'b' }\n  { name = 'c', description = 'd' },\n]\n`)).toEqual({ kind: 'error', line: 7, reason: TOML.paramsSep })
  expect(fails(`${head}params = [\n  { name = 'a', description = 'b' },\n`)).toEqual({ kind: 'error', line: 5, reason: TOML.paramsUnclosed })
  expect(fails(`${head}params = [{ name = 'a' }]\n`)).toEqual({ kind: 'error', line: 5, reason: TOML.paramsNeeds })
  expect(fails(`${head}params = 'a'\n`)).toEqual({ kind: 'error', line: 5, reason: TOML.paramsType })
  expect(fails("version = 1\n[t]\nvalue = { a = 'b' }\n")).toEqual({ kind: 'error', line: 3, reason: TOML.unquoted }) // an inline table outside params
  expect(fails("version = 1\n[t]\nvalue = 'x'\nparams = [{ name = 'a', description = 'b' }]\n")).toEqual({ kind: 'error', line: 4, reason: TEMPLATE_RULE.note })
  expect(fails("version = 1\n[t]\nenv = 'HOME'\nnote = 'n'\nparams = [{ name = 'a', description = 'b' }]\n")).toEqual({ kind: 'error', line: 5, reason: TEMPLATE_RULE.source })
  expect(fails(`${head}params = [{ name = 'Target', description = 'b' }]\n`)).toEqual({ kind: 'error', line: 5, reason: TEMPLATE_RULE.name('Target') })
  expect(fails(`${head}params = [{ name = 'a', description = 'b' }, { name = 'a', description = 'c' }]\n`)).toEqual({ kind: 'error', line: 5, reason: TEMPLATE_RULE.twice('a') })
})

test('[SP_NVAL_05_01] WriteEntry: `params` — діапазон ключа замінено цілком, ключ і запис видаляються, інші байти незмінні', () => {
  const deploy = entries(TPL).get('deploy')!
  const others = (text: string) => text.replace(tableText(text, 'deploy'), '')
  // new parameters: the multi-line range from `params =` to its `]` goes whole, the comment after `]` stays
  const two = written(TPL, 'deploy', { ...deploy, params: [{ name: 'host', description: "it's the host", default: null }, { name: 'file', description: 'the file', default: '' }] })
  expect(tableText(two, 'deploy')).toContain(`params = [\n  { name = 'host', description = "it's the host" },\n  { name = 'file', description = 'the file', default = '' },\n]   # the end\nupdated = `)
  expect(others(two)).toBe(others(TPL))
  expect(entries(two).get('deploy')!.params[1]).toEqual({ name: 'file', description: 'the file', default: '' })
  // no parameters: the key goes, and the value is a plain one
  const plain = written(TPL, 'deploy', { ...deploy, params: [], note: '' })
  expect(tableText(plain, 'deploy')).not.toContain('params')
  expect(tableText(plain, 'deploy')).not.toContain("{ name = 'file'")
  expect(entries(plain).get('deploy')!.params).toEqual([])
  expect(others(plain)).toBe(others(TPL))
  // a new template: the key after readonly, in the order of the keys
  const added = written("version = 1\nroot = '/home/me/app'\n", 'up', rec({ def: { content: 'echo "$a"' }, note: 'n', readonly: true, params: [{ name: 'a', description: 'b', default: null }] }))
  expect(added).toBe("version = 1\nroot = '/home/me/app'\n\n[up]\nvalue = 'echo \"$a\"'\nnote = 'n'\nreadonly = true\nparams = [\n  { name = 'a', description = 'b' },\n]\n")
  // the record with `params` goes whole
  const gone = written(TPL, 'deploy', null)
  expect(gone).not.toContain('target host')
  expect([...entries(gone).keys()]).toEqual(['short', 'plain'])
  // an explicit `params = []` the person wrote stays, as other explicit defaults do
  expect(tableText(written(TPL, 'plain', { ...entries(TPL).get('plain')!, def: { content: 'y' } }), 'plain')).toBe("[plain]\nvalue = 'y'\nparams = []\n")
})
