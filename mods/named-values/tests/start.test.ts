// [SP_NVAL_02_12] StartList: the StartList rows of [SP_NVAL_05_01] — the first prompt of a session, only once,
// the prompts that take no list, the bound START_LIST_MAX, masking and a failure.

import { expect, test } from 'claude-code/testing'
import type { SubmitEvent } from '../hooks/agents'
import { refText } from '../hooks/refs'
import { constantValue } from '../hooks/texts'
import { afterSubmit, startList, withStartList } from '../hooks/start'
import { START_LIST_MAX, startHead, startTail } from '../hooks/texts'
import { codePoints } from '../hooks/toml'
import { APP, failing, OWN, SECRET, SID, withIo, World } from './hook-fixtures'

const first: SubmitEvent = { text: 'hello' }
const ROOT_ROW = refText('RUNTIME', 'project_root') + constantValue(JSON.stringify(APP), 0) // [C_NVAL_DEC_20]

test('[SP_NVAL_05_01] StartList: перший промпт сесії — START_LIST and the rows of PROJECT and GLOBAL only, nothing of a hidden value', async () => {
  const w = new World()
  w.sessionValue('scratch', '/tmp/s') // SESSION: not listed
  w.person('PROJECT', "[repo_dir]\nvalue = '/home/me/src/app'\nreadonly = true\nnote = 'the repo'\n[build]\nvalue = 'make -j8 test'\n")
  w.person('GLOBAL', `[tok]\nvalue = '${SECRET}'\nhidden = true\n`)
  const listed = new Set<string>()
  const text = await startList(w.agents(), first, listed)
  expect(text).toBe(
    [
      startHead(OWN),
      ROOT_ROW,
      `${refText('PROJECT', 'repo_dir')}${constantValue(JSON.stringify('/home/me/src/app'), 0)}  — the repo`,
      `${refText('PROJECT', 'build')}  visible RW  13 chars  person  "make -j8 test"`,
      `${refText('GLOBAL', 'tok')}  hidden RW  19 chars  person`,
    ].join('\n'),
  )
  expect(text!.includes(SECRET)).toBe(false)
  expect([...listed]).toEqual([SID])
  // one element after the context other hooks attached
  expect(withStartList({ ...first, context: ['other'] }, text).context).toEqual(['other', text])
  expect(withStartList(first, null)).toBe(first)
})

test('[SP_NVAL_05_01] StartList: лише раз — the second prompt of the session gets none, another session its own', async () => {
  const w = new World()
  w.person('PROJECT', "[repo_dir]\nvalue = '/r'\n")
  const listed = new Set<string>()
  expect(await startList(w.agents(), first, listed)).not.toBeNull()
  expect(await startList(w.agents(), first, listed)).toBeNull()
  const other = { ...w.agents(), ids: (a?: string) => ({ ...w.ids(a), session: 'sess-2' }) }
  expect((await startList(other, first, listed))!.startsWith(startHead(OWN))).toBe(true)
  expect([...listed]).toEqual([SID, 'sess-2'])
})

test('[SP_NVAL_05_01] StartList: не той промпт — a running turn and a peer take none and stay unlisted; empty spaces give the built-in constants', async () => {
  const w = new World()
  const listed = new Set<string>()
  expect(await startList(w.agents(), { text: 'x', turnId: 't-1' }, listed)).toBeNull()
  expect(await startList(w.agents(), { text: 'x', origin: { kind: 'peer' } }, listed)).toBeNull()
  expect(listed.size).toBe(0)
  expect(await startList(w.agents(), first, listed)).toBe([startHead(OWN), ROOT_ROW].join('\n')) // no value in PROJECT and GLOBAL
  expect([...listed]).toEqual([SID])
  w.person('PROJECT', "[repo_dir]\nvalue = '/r'\n")
  expect(await startList(w.agents(), first, listed)).toBeNull() // values that came later: no list
})

test('[SP_NVAL_05_01] StartList: межа — whole rows within START_LIST_MAX, START_TAIL counts the rest', async () => {
  const long = (n: number): string =>
    Array.from({ length: n }, (_, i) => `[v${String(i).padStart(2, '0')}]\nvalue = '/p/${i}'\nnote = '${'n'.repeat(400)}'\n`).join('')
  const listOf = async (body: string): Promise<string[]> => {
    const w = new World()
    w.person('PROJECT', body)
    return (await startList(w.agents(), first, new Set()))!.split('\n')
  }
  const lines = await listOf(long(60))
  const shown = lines.length - 2 // the head and the tail; the rows: project_root and the PROJECT values
  expect(lines.at(-1)).toBe(startTail(OWN, 61 - shown))
  expect(codePoints(lines.slice(0, -1).join('\n')) <= START_LIST_MAX).toBe(true)
  // the next row would not have fitted
  expect(codePoints(lines.slice(0, -1).join('\n')) + 1 + codePoints(lines[2]!) > START_LIST_MAX).toBe(true)
  expect(shown > 1 && shown < 61).toBe(true)
  // one row past the bound is counted too
  expect((await listOf(long(shown))).at(-1)).toBe(startTail(OWN, 1))
  // the rows stop at the first that does not fit: a short row after it is counted, not shown
  const cut = await listOf(`${long(shown)}[zz]\nvalue = '/z'\n`)
  expect([cut.at(-1), cut.some(l => l.startsWith(refText('PROJECT', 'zz')))]).toEqual([startTail(OWN, 2), false])
})

test('[SP_NVAL_05_01] StartList: межа після маскування — a reference longer than the hidden content it masks counts in START_LIST_MAX', async () => {
  const short = 'Zq8xW2pL' // HIDDEN_MIN characters; its reference is three times longer
  const w = new World()
  w.person('GLOBAL', `[a_long_hidden_name]\nvalue = '${short}'\nhidden = true\n`)
  w.person('PROJECT', Array.from({ length: 40 }, (_, i) => `[v${String(i).padStart(2, '0')}]\nvalue = '/p/${i}'\nnote = '${`${short} `.repeat(40)}'\n`).join(''))
  const lines = (await startList(w.agents(), first, new Set()))!.split('\n')
  const body = lines.slice(0, -1).join('\n')
  expect(body.includes(short)).toBe(false)
  expect(body.includes(refText('GLOBAL', 'a_long_hidden_name'))).toBe(true)
  expect(codePoints(body) <= START_LIST_MAX).toBe(true)
  const rest = 42 - (lines.length - 2) // project_root, 40 PROJECT rows and the GLOBAL one, less the head and the tail
  expect(lines.at(-1)).toBe(startTail(OWN, rest))
})

test('[SP_NVAL_05_01] StartList: маскування й збій — a preview masked by a hidden person value; a failure gives a debug line and no list', async () => {
  const w = new World()
  w.person('PROJECT', `[cfg]\nvalue = 'token=${SECRET}'\n[s]\nvalue = '${SECRET}'\nhidden = true\n`)
  const text = (await startList(w.agents(), first, new Set()))!
  expect(text.includes(JSON.stringify(`token=${refText('PROJECT', 's')}`))).toBe(true)
  expect(text.includes(SECRET)).toBe(false)
  const broken = { ...w.agents(), st: withIo(w.st, { stat: failing('stat') }) }
  const listed = new Set<string>()
  expect(await startList(broken, first, listed)).toBeNull()
  expect(w.fs.debug.at(-1)!.startsWith('named-values: start list failed: ')).toBe(true)
  expect([...listed]).toEqual([SID]) // not tried again on the next prompts
})

test('[SP_NVAL_05_01] StartList: маскування примітки — hidden content in a visible value\'s note is masked in its row', async () => {
  const w = new World()
  w.person('PROJECT', `[repo_dir]\nvalue = '/r'\nnote = 'token ${SECRET} for ci'\n`)
  w.person('GLOBAL', `[tok]\nvalue = '${SECRET}'\nhidden = true\n`)
  const text = (await startList(w.agents(), first, new Set()))!
  expect(text.includes(SECRET)).toBe(false)
  expect(text.includes(`— token ${refText('GLOBAL', 'tok')} for ci`)).toBe(true)
})

test('[SP_NVAL_05_01] StartList: відкинутий промпт — a dropped prompt takes the session out of listed; an empty list stays listed', async () => {
  const w = new World()
  w.person('PROJECT', "[repo_dir]\nvalue = '/r'\n")
  const listed = new Set<string>()
  const text = await startList(w.agents(), first, listed)
  afterSubmit(w.agents(), listed, text, { text: 'hello' })
  expect([...listed]).toEqual([SID])
  afterSubmit(w.agents(), listed, text, { text: 'hello', drop: undefined }) // an entered prompt, by the host's type
  expect([...listed]).toEqual([SID])
  afterSubmit(w.agents(), listed, text, { drop: 'refused' })
  expect([...listed]).toEqual([])
  expect(await startList(w.agents(), first, listed)).toBe(text) // the next prompt takes it
  afterSubmit(w.agents(), listed, null, { drop: 'refused' })
  expect([...listed]).toEqual([SID])
})
