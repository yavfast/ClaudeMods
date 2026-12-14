// [SP_NVAL_02_15] [SP_NVAL_01_06] [SP_NVAL_02_02] [SP_NVAL_02_14] [C_NVAL_DEC_21] Phase 12 of PL_NVAL: the built-in
// constants of the skill folders and of the session's folders — FindSkills, Resolve, ListConstants, the reserved
// prefix, and the rows of [SP_NVAL_05_04] about a skill installed mid-process, a project root that is the home
// folder and a space constant with the content of a built-in one.

import { expect, test } from 'claude-code/testing'
import { onToolCall, valuesNext } from '../hooks/calls'
import type { CallResult } from '../hooks/mask'
import { parseItems, refText } from '../hooks/refs'
import { listConstants, type ResolveDeps, resolve } from '../hooks/resolve'
import { findSkills, skillName } from '../hooks/skills'
import { operation } from '../hooks/space'
import { startList } from '../hooks/start'
import { ARROW, BUILTIN_ABSENT, constantHint, MARK, NAME_MAX, refusal, SKILL_ABSENT, valuesError } from '../hooks/texts'
import { HOME } from './fs-fixtures'
import { APP, bash, bashCall, OWN, recorder, World } from './hook-fixtures'

const PERSON = `${HOME}/.claude/skills`
const PROJECT_SKILLS = `${APP}/.claude/skills`
const TRANSCRIPT = '/c/projects/k/s.jsonl'
const skill = (w: World, folder: string): void => w.fs.put(`${folder}/SKILL.md`, '# skill\n')
const rdOf = (w: World, agent?: string): ResolveDeps => ({ op: operation(w.st, w.ids(agent)), mem: w.st.mem, src: w.src, retire: () => {} })
const run = (w: World, a: Record<string, unknown>): Promise<CallResult> => valuesNext(w.call())({ tool: OWN, tool_use_id: 'tu-v', ...a })
const unknown = (name: string, reason: string) => ({ deny: refusal(OWN, [`${MARK}${name}: NV_UNKNOWN_NAME (${reason})`]) })
const refsOf = async (w: World): Promise<string[]> => (await listConstants(operation(w.st, w.ids()), ['SESSION', 'PROJECT', 'GLOBAL'])).map(c => c.ref)

test('[SP_NVAL_05_01] FindSkills: імена й теки — folders with SKILL.md, links to folders, names in the alphabet, the project wins a name', async () => {
  const w = new World()
  for (const f of ['dev-flow', 'jira-usage', 'навичка', 'x'.repeat(60), 'a-b', 'a_b']) skill(w, `${PERSON}/${f}`)
  w.fs.put(`${PERSON}/synced/notes.txt`, 'no skill file')
  w.fs.put(`${PERSON}/jira-usage.zip`, 'a file')
  w.fs.links.add(`${PERSON}/linked`) // a link to a folder with SKILL.md
  skill(w, `${PERSON}/linked`)
  w.fs.links.add(`${PERSON}/filelink`) // a link to a file
  w.fs.put(`${PERSON}/filelink`, 'a file')
  w.fs.links.add(`${PERSON}/broken`) // a link that leads nowhere
  skill(w, `${PROJECT_SKILLS}/dev-flow`)
  expect(await findSkills(w.fs.io, PERSON, PROJECT_SKILLS)).toEqual([
    { name: 'skill_a_b', folder: `${PERSON}/a-b`, scope: 'person' }, // the first folder by name wins the name
    { name: 'skill_dev_flow', folder: `${PROJECT_SKILLS}/dev-flow`, scope: 'project' },
    { name: 'skill_jira_usage', folder: `${PERSON}/jira-usage`, scope: 'person' },
    { name: 'skill_linked', folder: `${PERSON}/linked`, scope: 'person' }, // the link's own path
  ])
  expect([skillName('навичка'), skillName('x'.repeat(NAME_MAX)), skillName('my skill.2')]).toEqual([null, null, 'skill_my_skill_2'])
  expect(skillName('😀a')).toBe('skill__a') // one `_` per character outside the alphabet, whatever its UTF-16 length

  const o = new World() // two folders of one name: the first by code points wins (U+FF01 before U+1F600)
  for (const f of ['\u{1F600}x', '\uFF01x']) skill(o, `${PERSON}/${f}`)
  expect(await findSkills(o.fs.io, PERSON, PROJECT_SKILLS)).toEqual([{ name: 'skill__x', folder: `${PERSON}/\uFF01x`, scope: 'person' }])
})

test('[SP_NVAL_05_01] FindSkills: один пошук і збої — one search per process, the other folder on a failure, the config folder', async () => {
  const w = new World()
  const lists: string[] = []
  const io = w.st.io
  w.st.io = { ...io, list: p => (lists.push(p), io.list(p)) }
  skill(w, `${PROJECT_SKILLS}/proj`) // no person skills folder at all
  const [a, b] = await Promise.all([refsOf(w), refsOf(w)])
  await refsOf(w)
  expect(a).toEqual(b)
  expect(a.includes(refText('RUNTIME', 'skill_proj'))).toBe(true)
  expect(lists.filter(p => p.endsWith('/skills'))).toEqual([PERSON, PROJECT_SKILLS]) // each skills folder asked once

  const u = new World()
  skill(u, `${PERSON}/mine`)
  skill(u, `${PROJECT_SKILLS}/proj`)
  u.fs.failList = p => p === PROJECT_SKILLS
  expect((await operation(u.st, u.ids()).skills()).map(s => s.name)).toEqual(['skill_mine'])
  expect(u.fs.debug).toEqual([`named-values: skill folder unread: ${PROJECT_SKILLS}: EACCES: ${PROJECT_SKILLS}`])

  const c = new World()
  c.host(null, null, null, '/c')
  skill(c, '/c/skills/conf')
  skill(c, `${PERSON}/home`)
  expect(await operation(c.st, c.ids()).skills()).toEqual([{ name: 'skill_conf', folder: '/c/skills/conf', scope: 'person' }])
  const t = new World()
  t.host(null, null, null, '/c//') // trailing slashes cut
  skill(t, '/c/skills/conf')
  expect((await operation(t.st, t.ids()).skills()).map(s => s.folder)).toEqual(['/c/skills/conf'])
  const r = new World()
  r.host(null, null, null, 'rel/c') // not absolute: the home folder's
  skill(r, `${PERSON}/home`)
  expect((await operation(r.st, r.ids()).skills()).map(s => s.name)).toEqual(['skill_home'])

  const e = new World() // one entry the host fails on: skipped with a debug line, the others stay
  skill(e, `${PERSON}/ok`)
  e.fs.links.add(`${PERSON}/loop`)
  e.fs.failStat = p => p === `${PERSON}/loop`
  expect((await operation(e.st, e.ids()).skills()).map(s => s.name)).toEqual(['skill_ok'])
  expect(e.fs.debug).toEqual([`named-values: skill folder unread: ${PERSON}/loop: ELOOP: ${PERSON}/loop`])
})

test('[SP_NVAL_05_01] Resolve: теки навичок і сесії — skill folders, the reserved prefix, transcripts_dir and memory_dir', async () => {
  const w = new World()
  w.host(null, null, TRANSCRIPT)
  w.fs.put('/c/projects/k/memory/MEMORY.md', '- index\n')
  skill(w, `${PERSON}/dev-flow`)
  w.person('GLOBAL', "[skill_old]\nvalue = '/legacy'\n")
  const d = rdOf(w)
  expect(await resolve(d, 'skill_dev_flow', null)).toMatchObject({ kind: 'found', space: 'RUNTIME', content: `${PERSON}/dev-flow`, readonly: true })
  expect(await resolve(d, 'skill_old', null)).toMatchObject({ kind: 'found', space: 'GLOBAL', content: '/legacy' }) // no folder gives it
  expect(await resolve(d, 'transcripts_dir', null)).toMatchObject({ kind: 'found', content: '/c/projects/k' })
  expect(await resolve(d, 'memory_dir', null)).toMatchObject({ kind: 'found', content: '/c/projects/k/memory' })
  expect(await resolve(rdOf(w, 'agent-7'), 'memory_dir', null)).toMatchObject({ kind: 'found', content: '/c/projects/k/memory' }) // a subagent's event
  const { next } = recorder(() => bash('ok'))
  expect(await onToolCall(w.call(), bashCall(`ls ${MARK}skill_nope`), next)).toEqual(unknown('skill_nope', SKILL_ABSENT))
  expect(await run(w, { op: 'read', name: 'skill_nope' })).toEqual({ deny: valuesError('read', 'NV_NOT_FOUND', SKILL_ABSENT) })
  for (const op of ['write', 'delete'] as const) expect(await run(w, { op, name: 'skill_x', value: '/x' })).toEqual({ deny: valuesError(op, 'NV_RESERVED', 'skill_x') })
  expect(parseItems(`id ${MARK}${ARROW}skill_x`, false).errors.map(e => [e.code, e.raw])).toEqual([['NV_RESERVED', `${MARK}${ARROW}skill_x`]])

  // a module reload finds the folder `old`: the built-in shadows the person's value
  skill(w, `${PERSON}/old`)
  w.reload()
  expect(await resolve(rdOf(w), 'skill_old', null)).toMatchObject({ kind: 'found', space: 'RUNTIME', content: `${PERSON}/old` })
  const list = ((await run(w, { op: 'list' })).result as string).split('\n')
  expect(list.includes(`${refText('GLOBAL', 'skill_old')}  visible RW  7 chars  person  "/legacy"  (shadowed by RUNTIME)`)).toBe(true)
  expect(list.some(l => l.startsWith(`${refText('RUNTIME', 'skill_old')}  visible RO`))).toBe(true)

  const m = new World() // a transcript folder without a memory folder
  m.host(null, null, TRANSCRIPT)
  expect(await resolve(rdOf(m), 'memory_dir', null)).toEqual({ kind: 'missing', reason: BUILTIN_ABSENT.memory_dir })
  expect(await onToolCall(m.call(), bashCall(`ls ${MARK}memory_dir`), next)).toEqual(unknown('memory_dir', 'this project has no memory folder'))
  const t = new World() // no transcript kept
  t.host(null, null, null)
  for (const n of ['transcripts_dir', 'memory_dir']) expect(await onToolCall(t.call(), bashCall(`ls ${MARK}${n}`), next)).toEqual(unknown(n, 'this session keeps no transcript on this machine'))
})

test('[SP_NVAL_05_01] ListConstants: теки навичок і сесії — built-ins, then skill folders by name, then the spaces; the hint names the built-in', async () => {
  const w = new World()
  w.host('/tmp/sp', null, TRANSCRIPT)
  w.fs.put('/c/projects/k/memory/MEMORY.md', '- index\n')
  for (const f of ['b', 'a', 'dev-flow']) skill(w, `${PERSON}/${f}`)
  w.person('GLOBAL', `[dev_flow]\nvalue = '${PERSON}/dev-flow'\nreadonly = true\n`)
  expect(await refsOf(w)).toEqual(
    ['project_root', 'scratchpad', 'transcripts_dir', 'memory_dir', 'skill_a', 'skill_b', 'skill_dev_flow'].map(n => refText('RUNTIME', n)).concat(refText('GLOBAL', 'dev_flow')),
  )
  const r = await onToolCall(w.call(), bashCall(`cat ${PERSON}/dev-flow/phases/todo.md`), async () => bash('ok'))
  expect(r).toEqual({ ...bash('ok'), context: [constantHint([refText('RUNTIME', 'skill_dev_flow')])] })
})

test('[SP_NVAL_05_04] Навичка посеред процесу — a folder that appears after the first operation gives no constant until a reload', async () => {
  const w = new World()
  await refsOf(w)
  skill(w, `${PERSON}/new`)
  const { seen, next } = recorder(() => bash('ok'))
  expect(await onToolCall(w.call(), bashCall(`ls ${MARK}skill_new`), next)).toEqual(unknown('skill_new', SKILL_ABSENT))
  w.reload() // a module reload or a new process
  await onToolCall(w.call(), bashCall(`ls ${MARK}skill_new`, 'tu-2'), next)
  expect(seen[0]!.command).toBe(`ls ${PERSON}/new`)
})

test('[SP_NVAL_05_04] Корінь проєкту — домашня тека — the project skills folder is the person one: each skill once, scope project', async () => {
  const w = new World()
  skill(w, `${PERSON}/dev-flow`)
  expect(await operation(w.st, { ...w.ids(), root: HOME }).skills()).toEqual([{ name: 'skill_dev_flow', folder: `${PERSON}/dev-flow`, scope: 'project' }])
})

test('[SP_NVAL_05_04] Константа простору з тим самим вмістом — both expand, the start list shows both, the hint names the built-in', async () => {
  const w = new World()
  skill(w, `${PERSON}/dev-flow`)
  w.person('GLOBAL', `[dev_flow]\nvalue = '${PERSON}/dev-flow'\nreadonly = true\nowner = 'person'\norigin = 'person'\n`)
  const { seen, next } = recorder(() => bash('ok'))
  await onToolCall(w.call(), bashCall(`ls ${MARK}dev_flow ${MARK}skill_dev_flow`), next)
  expect(seen[0]!.command).toBe(`ls ${PERSON}/dev-flow ${PERSON}/dev-flow`)
  const start = (await startList(w.agents(), { text: 'hi' }, new Set()))!
  expect([start.includes(refText('RUNTIME', 'skill_dev_flow')), start.includes(refText('GLOBAL', 'dev_flow'))]).toEqual([true, true])
  const r = await onToolCall(w.call(), bashCall(`ls ${PERSON}/dev-flow`, 'tu-2'), async () => bash('ok'))
  expect(r.context).toEqual([constantHint([refText('RUNTIME', 'skill_dev_flow')])])
})
