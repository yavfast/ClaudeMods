// [PL_MAIL_P3] [SP_MAIL_05_01] [SP_MAIL_05_02] [SP_MAIL_05_04] LaunchTriage, Reclaim, Take and the end of a triage session.

import { expect, test } from 'claude-code/testing'
import { launchCommand, launchTriage } from '../hooks/launch'
import { result } from '../hooks/result'
import { send } from '../hooks/send'
import { boxFile } from '../hooks/store'
import { BRIEF, CHAIN_SHOW, LAUNCH_GRACE_MS, TAKE_NONE, THREAD_HEAD, THREAD_VIEW_MAX } from '../hooks/texts'
import { claimRun, take, takeView, triageEnd } from '../hooks/triage'
import type { Letter } from '../hooks/types'
import { A, B, idsOf, runOf, World } from './world'

const ask = (text = 'Which file holds the parser?') => ({ to: B, subject: 'Parser', text, replyTo: null, needsReply: null })

async function sentTo(w: World, n = 1) {
  w.session('sA', A)
  const a = w.mail(A, 'sA')
  const ids: string[] = []
  let run = ''
  for (let i = 0; i < n; i++) {
    w.disk.t += 10
    const answer = await send(a, ask(`question ${i}`))
    ids.push(idsOf(answer.text).letter)
    run ||= runOf(answer.text)
  }
  return { a, ids, run }
}

async function triage(w: World, run: string, session = 'tB') {
  w.session(session, B)
  const t = w.mail(B, session, 'triage')
  await claimRun(t, run, false, 7)
  return t
}

test('A launch that fails leaves a failed record, a free triage lock and a news item', async () => {
  const w = new World()
  w.session('sA', A)
  w.exitCode = 1
  const answer = await send(w.mail(A, 'sA'), ask())
  expect(answer.text.split('\n')[1]).toBe('waiting: the project folder is gone')
  const id = idsOf(answer.text).letter
  expect((await w.request(B, id)).state).toBe('new')
  expect((await w.box(B)).triageRun).toBe(null)
  const news = (await w.news(B)).items
  expect(news.map(n => n.kind)).toEqual(['launchFailed'])
  expect([(await w.run(B, news[0]?.run ?? '')).state, (await w.run(B, news[0]?.run ?? '')).failure]).toEqual(['failed', 'the project folder is gone'])
})

test('The launch command enters the folder, then starts the detached run with the launch in its environment', () => {
  const argv = launchCommand(B, '/bin/claude', 'aaaaaaaaaaa1', '/log', 'sonnet')
  expect(argv.slice(0, 2)).toEqual(['sh', '-c'])
  expect(argv.slice(3)).toEqual(['sh', B, '/bin/claude', 'aaaaaaaaaaa1', '/log', BRIEF, 'sonnet'])
  const script = argv[2] ?? ''
  expect(script.split('\n')[0]).toBe('cd "$1" || exit 1')
  expect(script.includes('AGENT_MAIL_RUN="$run" setsid nohup "$exe" -p "$brief" --permission-mode default --permission-prompts none "$@" > "$log" 2>&1 < /dev/null &')).toBe(true)
})

test('Reclaim: a launch that never started fails after its grace and the next moment launches anew', async () => {
  const w = new World()
  const { a, ids, run } = await sentTo(w)
  w.disk.t += LAUNCH_GRACE_MS + 1
  const launch = await launchTriage(a, B, 'turnEnd', await a.host.live())
  expect(launch.kind).toBe('launched')
  expect([(await w.run(B, run)).state, (await w.run(B, run)).failure]).toEqual(['failed', 'did not start'])
  expect((await w.news(B)).items.map(n => [n.kind, n.run])).toEqual([['launchFailed', run]])
  expect((await w.request(B, ids[0] ?? '')).state).toBe('new')
  expect(w.commands.length).toBe(2)
})

test('Reclaim: a triage session that is gone gives its request back; an unreadable registry gives nothing back', async () => {
  const w = new World()
  const { a, ids, run } = await sentTo(w)
  const t = await triage(w, run)
  await take(t)
  expect((await w.request(B, ids[0] ?? '')).state).toBe('triage')
  w.close('tB')
  w.registryUnreadable = true
  expect((await launchTriage(a, B, 'turnEnd', await a.host.live())).kind).toBe('none')
  expect((await w.request(B, ids[0] ?? '')).state).toBe('triage')
  w.registryUnreadable = false
  expect((await launchTriage(a, B, 'turnEnd', await a.host.live())).kind).toBe('launched')
  expect([(await w.run(B, run)).state, (await w.run(B, run)).failure]).toEqual(['failed', 'lost'])
  const back = await w.request(B, ids[0] ?? '')
  expect([back.state, back.takenBy]).toEqual(['new', null])
})

test('A spoiled box.json goes aside and its request in triage returns to new', async () => {
  const w = new World()
  const { a, ids, run } = await sentTo(w)
  await take(await triage(w, run))
  await w.disk.write(boxFile(w.dir(B)), '{oops')
  expect((await launchTriage(a, B, 'turnEnd', await a.host.live())).kind).toBe('launched')
  expect((await w.request(B, ids[0] ?? '')).state).toBe('new')
  expect([...w.disk.files.keys()].some(p => p.includes('box.json.bad-'))).toBe(true)
})

test('At most one triage session per project: launches in a row and between takes start one process', async () => {
  const w = new World()
  const { a, run } = await sentTo(w, 2)
  expect((await launchTriage(a, B, 'start', await a.host.live())).kind).toBe('running')
  const t = await triage(w, run)
  await take(t)
  expect((await launchTriage(a, B, 'turnEnd', await a.host.live())).kind).toBe('running')
  expect(w.commands.length).toBe(1)
})

test('Take gives the oldest new request, then the next only after a result', async () => {
  const w = new World()
  const { ids, run } = await sentTo(w, 2)
  const t = await triage(w, run)
  expect([(await w.run(B, run)).state, (await w.run(B, run)).session, (await w.run(B, run)).pid]).toEqual(['working', 'tB', 7])
  const first = await take(t)
  expect(first.text.split('\n')[0]).toBe(`[agent-mail] Request ${ids[0]} — from project a (${A}), session sA`)
  expect(first.text.includes('question 0')).toBe(true)
  expect(first.text.includes('Todo paths: none declared')).toBe(true)
  expect([(await w.request(B, ids[0] ?? '')).state, (await w.request(B, ids[0] ?? '')).takenBy?.run, (await w.letter(B, ids[0] ?? '')).state]).toEqual(['triage', run, 'read'])
  expect(await take(t)).toMatchObject({ ok: false, code: 'RESULT_FIRST' })
  await result(t, { request: null, outcome: 'noted', text: null, todoRef: null })
  expect((await take(t)).text.includes('question 1')).toBe(true)
  expect(await take(w.mail(B, 'sB'))).toMatchObject({ ok: false, code: 'TRIAGE_ONLY' })
})

test('An empty queue ends the triage in the same section: a request written after it gets a launch of its own', async () => {
  const w = new World()
  const { a, run } = await sentTo(w)
  const t = await triage(w, run)
  await take(t)
  await result(t, { request: null, outcome: 'noted', text: null, todoRef: null })
  expect((await take(t)).text).toBe(TAKE_NONE)
  expect([(await w.run(B, run)).state, (await w.box(B)).triageRun]).toEqual(['finishing', null])
  const later = await send(a, ask('later'))
  const next = runOf(later.text)
  expect(next !== '' && next !== run).toBe(true)
  // the session that saw the queue empty takes nothing more
  expect((await take(t)).text).toBe(TAKE_NONE)
  expect((await w.request(B, idsOf(later.text).letter)).state).toBe('new')
  await triageEnd(t)
  expect((await w.run(B, run)).state).toBe('done')
  expect((await w.box(B)).triageRun).toBe(next)
})

test('A launch the mailbox does not name has no work: it takes nothing', async () => {
  const w = new World()
  await sentTo(w)
  w.session('tX', B)
  const stray = w.mail(B, 'tX', 'triage')
  await claimRun(stray, '../x', false, 1)
  expect(stray.mem.run).toBe(null)
  await claimRun(stray, 'zzzzzzzzzzzz', false, 1)
  expect([stray.mem.role, stray.mem.run]).toEqual(['triage', null])
  expect((await take(stray)).text).toBe(TAKE_NONE)
})

test('A project that refuses letters ends the launch at once and keeps its requests new', async () => {
  const w = new World()
  const { ids, run } = await sentTo(w)
  w.session('tB', B)
  const t = w.mail(B, 'tB', 'triage')
  await claimRun(t, run, true, 7)
  expect((await take(t)).text).toBe(TAKE_NONE)
  const box = await w.box(B)
  expect([box.triageRun, box.refusesAt, box.refusesBy, (await w.run(B, run)).state]).toEqual([null, w.disk.t, 'tB', 'done'])
  expect((await w.request(B, ids[0] ?? '')).state).toBe('new')
})

test('The end of a triage turn: a request still held returns; no result is a failed launch, a result launches a successor', async () => {
  const w = new World()
  const { ids, run } = await sentTo(w, 2)
  const t = await triage(w, run)
  await take(t)
  await triageEnd(t)
  expect([(await w.request(B, ids[0] ?? '')).state, (await w.run(B, run)).state, (await w.run(B, run)).failure]).toEqual(['new', 'failed', 'no result'])
  expect((await w.news(B)).items.map(n => n.kind)).toEqual(['launchFailed'])
  expect([(await w.box(B)).triageRun, w.commands.length]).toEqual([null, 1])

  // a triage that moved the work on and left new requests launches the next one
  const a = w.mail(A, 'sA')
  const second = await launchTriage(a, B, 'turnEnd', await a.host.live())
  const t2 = await triage(w, second.kind === 'launched' ? second.run : '', 't2')
  await take(t2)
  await result(t2, { request: null, outcome: 'noted', text: null, todoRef: null })
  await take(t2)
  await triageEnd(t2)
  expect((await w.request(B, ids[1] ?? '')).state).toBe('new')
  expect(w.commands.length).toBe(3)
  const third = await w.run(B, (await w.box(B)).triageRun ?? '')
  expect([third.state, third.launcher.moment, third.launcher.session]).toEqual(['launched', 'successor', 't2'])
})

test('A long thread shows its first letter and the newest whole, older ones cut to their head', async () => {
  const w = new World()
  const { ids, run } = await sentTo(w)
  await take(await triage(w, run))
  const request = await w.request(B, ids[0] ?? '')
  const first = await w.letter(B, ids[0] ?? '')
  const big = (i: number): Letter => ({ ...first, id: `aaaaaaaaaaa${i}`, kind: 'reply', seq: i + 1, text: `${i}`.repeat(THREAD_VIEW_MAX / 2 + 100) })
  const view = takeView(request, [first, big(1), big(2), { box: 'k', letter: 'gonegonegone' }, big(3)], ['.dev_flow/todos/'])
  expect(view.includes('question 0')).toBe(true)
  expect(view.includes('3'.repeat(THREAD_VIEW_MAX / 2 + 100))).toBe(true)
  expect(view.includes('2'.repeat(THREAD_HEAD + 1))).toBe(false)
  expect(view.includes(`${'1'.repeat(THREAD_HEAD)}\n… letter cut; the whole letter: mcp__agent-mail__mail {"op":"book","letter":"aaaaaaaaaaa1"}`)).toBe(true)
  expect(view.includes('--- letter gonegonegone: removed or unreadable')).toBe(true)
  expect(view.includes('Todo paths this project declared (the only places you may write): .dev_flow/todos/')).toBe(true)
})

test('A chain longer than CHAIN_SHOW shows its newest links and counts the rest', async () => {
  const w = new World()
  const { ids, run } = await sentTo(w)
  await take(await triage(w, run))
  const first = await w.letter(B, ids[0] ?? '')
  const chain = Array.from({ length: CHAIN_SHOW + 2 }, (_, i) => ({ project: `/p/x${i}`, name: `x${i}`, request: 'bbbbbbbbbbbb', subject: `s${i}` }))
  const view = takeView(await w.request(B, ids[0] ?? ''), [{ ...first, chain, chainCut: 1 }], [])
  expect(view.includes('… 3 earlier not shown')).toBe(true)
  expect([view.includes('- x1 (/p/x1)'), view.includes('- x2 (/p/x2)'), view.includes(`- x${CHAIN_SHOW + 1} (`)]).toEqual([false, true, true])
})

test('Two takes of one step take one request', async () => {
  const w = new World()
  const { ids, run } = await sentTo(w, 2)
  const t = await triage(w, run)
  const both = await Promise.all([take(t), take(t)])
  expect(both.map(x => x.ok).sort()).toEqual([false, true])
  expect(both.find(x => !x.ok)).toMatchObject({ code: 'RESULT_FIRST' })
  expect([(await w.request(B, ids[0] ?? '')).state, (await w.request(B, ids[1] ?? '')).state, t.mem.held]).toEqual(['triage', 'new', ids[0]])
})

test('An unreadable declaration is told once, at a take', async () => {
  const w = new World()
  const { run } = await sentTo(w, 2)
  await w.disk.write(`${B}/.claude/agent-mail.json`, '{')
  const t = await triage(w, run)
  expect((await take(t)).text.includes('Todo paths: none declared')).toBe(true)
  await result(t, { request: null, outcome: 'person', text: 'x', todoRef: null })
  await take(t)
  expect((await w.news(B)).items.map(n => n.kind)).toEqual(['declaration', 'person'])
})
