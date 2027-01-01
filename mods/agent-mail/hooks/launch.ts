// [SP_MAIL_02_04] LaunchTriage: one triage session per project at a time, started in the project's folder as a
// windowless one-shot run of the host (C_MAIL_DEC_18 A). The mod sets no other limit (C_MAIL_DEC_17).

import { notify, refuses } from './live'
import type { Mail } from './memory'
import { requestTo, runTo } from './moves'
import { keyOf, shortName } from './project'
import { type Live, sessionAlive } from './registry'
import { appendNews, boxDir, ensureBox, errorText, listRequests, loadNews, newId, newNews, readRun, runLog, type StoreIO, writeBox, writeNews, writeRequest, writeRun } from './store'
import { BRIEF, LAUNCH_GRACE_MS, PERSON_PREFIX } from './texts'
import type { Box, Id, Moment, NewsItem, Path, Request, Run, Time } from './types'

export type Launch = { kind: 'launched'; run: Id } | { kind: 'running' } | { kind: 'none' } | { kind: 'waits'; reason: string }

/** [SP_MAIL_01_05] RunAlive: a launch within its grace, or a working one whose session is among the live. */
export function runAlive(run: Run, live: Live, now: Time): boolean {
  if (run.state === 'launched') return now - run.launchedAt <= LAUNCH_GRACE_MS
  if (run.state === 'working' || run.state === 'finishing') return run.session !== null && sessionAlive(live, run.session)
  return false
}

/**
 * Reclaim, under the box lock: a triage launch that is gone frees the triage lock, and every request a launch other
 * than the lock's holder keeps returns to `new`. Gives the box and news as they are after it (written when changed)
 * and the requests it read.
 */
export async function reclaim(io: StoreIO, dir: string, box: Box, live: Live): Promise<{ box: Box; requests: Request[]; failed: NewsItem | null }> {
  const now = io.now()
  let next = box
  let failed: NewsItem | null = null
  if (box.triageRun !== null) {
    const read = await readRun(io, dir, box.triageRun)
    if (read.kind !== 'ok' || !runAlive(read.value, live, now)) {
      if (read.kind === 'ok') {
        const run = read.value
        const ended = run.state === 'launched' ? runTo(run, 'failed', now, 'did not start') : runTo(run, run.results > 0 ? 'done' : 'failed', now, 'lost')
        if (ended !== null) await writeRun(io, dir, ended)
        if (run.state === 'launched') {
          failed = newNews(io, 'launchFailed', { run: run.id, text: 'the triage session did not start' })
          await writeNews(io, dir, appendNews(await loadNews(io, dir), failed))
        }
      }
      next = { ...box, triageRun: null }
      await writeBox(io, dir, next)
    }
  }
  const requests = await listRequests(io, dir)
  for (let i = 0; i < requests.length; i++) {
    const r = requests[i]
    if (r === undefined || r.state !== 'triage' || (r.takenBy !== null && r.takenBy.run === next.triageRun)) continue
    const back = requestTo(r, 'new', 'mod', now)
    if (back === null) continue
    await writeRequest(io, dir, back)
    requests[i] = back
  }
  return { box: next, requests, failed }
}

/**
 * [SP_MAIL_02_04] LaunchCommand: the folder is entered by a command of its own that exits on failure, then the run is
 * started detached in the background (probe h2c: a background list of both keeps the caller until the child ends).
 * The session variables of the launching host leave the environment, all but CLAUDE_CONFIG_DIR (plugin-hooks 90).
 */
const LAUNCH_SCRIPT = [
  'cd "$1" || exit 1',
  'command -v "$2" >/dev/null 2>&1 || exit 3',
  'for v in $(env | sed -n \'s/^\\(CLAUDE[A-Za-z0-9_]*\\)=.*/\\1/p; s/^\\(CC_[A-Za-z0-9_]*\\)=.*/\\1/p\'); do [ "$v" = CLAUDE_CONFIG_DIR ] || unset "$v"; done',
  'if [ -n "$6" ]; then set -- "$@" --model "$6"; fi',
  'run=$3 log=$4 exe=$2 brief=$5',
  'shift 6',
  'AGENT_MAIL_RUN="$run" setsid nohup "$exe" -p "$brief" --permission-mode default --permission-prompts none "$@" > "$log" 2>&1 < /dev/null &',
].join('\n')

export function launchCommand(folder: Path, exe: string, run: Id, log: string, model: string | null): string[] {
  return ['sh', '-c', LAUNCH_SCRIPT, 'sh', folder, exe, run, log, BRIEF, model ?? '']
}

const SPAWN_REASONS: Record<number, string> = { 1: 'the project folder is gone', 3: 'the host executable was not found' }

async function spawn(mail: Mail, folder: Path, run: Id, log: string): Promise<string | null> {
  try {
    const r = await mail.host.run(launchCommand(folder, await mail.host.exe(), run, log, mail.host.triageModel()))
    return r.exitCode === 0 ? null : (SPAWN_REASONS[r.exitCode] ?? `the launch command failed (${r.exitCode})`)
  } catch (e) {
    mail.host.debug(`agent-mail: launch: ${errorText(e)}`)
    return 'the launch command failed'
  }
}

/**
 * [SP_MAIL_02_04] LaunchTriage(box, moment): starts a triage session in `project` when its mailbox has new requests
 * and none works. The record of the launch and the triage lock are written under the box lock; the process is started
 * outside it.
 */
export async function launchTriage(mail: Mail, project: Path, moment: Moment, live: Live): Promise<Launch> {
  const { store, locks, host } = mail
  const dir = boxDir(mail.root, keyOf(project))
  const session = host.session()
  const told: { reclaimed: NewsItem | null; failed: NewsItem | null } = { reclaimed: null, failed: null }
  const taken = await locks.within(dir, session, async (): Promise<Launch> => {
    const ensured = await ensureBox(store, mail.root, project)
    if (!ensured.ok) return { kind: 'waits', reason: 'the mailbox folder belongs to another project' }
    const state = await reclaim(store, dir, ensured.box, live)
    told.reclaimed = state.failed
    const now = store.now()
    if (refuses(state.box, live, now)) return { kind: 'waits', reason: 'refuses' }
    if (!state.requests.some(r => r.state === 'new')) return { kind: 'none' }
    if (state.box.triageRun !== null) return { kind: 'running' }
    const run: Run = {
      id: await newId(store, dir, 'runs'), state: 'launched', launcher: { project: mail.own, session, moment }, session: null, pid: null,
      launchedAt: now, claimedAt: null, endedAt: null, results: 0, failure: null,
    }
    await writeRun(store, dir, run)
    await writeBox(store, dir, { ...state.box, triageRun: run.id })
    return { kind: 'launched', run: run.id }
  })
  if (told.reclaimed !== null) await notify(mail, dir, told.reclaimed, live)
  if (!taken.ok) return { kind: 'waits', reason: 'the mailbox is busy' }
  const launch = taken.value
  if (launch.kind !== 'launched') return launch
  const reason = await spawn(mail, project, launch.run, runLog(dir, launch.run))
  if (reason === null) {
    host.log(`${PERSON_PREFIX} mail triage of project ${shortName(project)} launched from this session — run ${launch.run}; once it starts, "claude --resume <session>" opens its conversation (the address book shows the session id)`)
    return launch
  }
  const closed = await locks.within(dir, session, async () => {
    const read = await readRun(store, dir, launch.run)
    const failed = read.kind === 'ok' ? runTo(read.value, 'failed', store.now(), reason) : null
    if (failed !== null) await writeRun(store, dir, failed)
    const ensured = await ensureBox(store, mail.root, project)
    if (ensured.ok && ensured.box.triageRun === launch.run) await writeBox(store, dir, { ...ensured.box, triageRun: null })
    told.failed = newNews(store, 'launchFailed', { run: launch.run, text: reason })
    await writeNews(store, dir, appendNews(await loadNews(store, dir), told.failed))
  })
  if (!closed.ok) host.debug('agent-mail: launch: failure not recorded, the mailbox is busy')
  if (told.failed !== null) await notify(mail, dir, told.failed, live)
  return { kind: 'waits', reason }
}

/** The second line of a request letter's answer, and the tail of an attached reply's (SP_MAIL_02_03 StatusLine). */
export function launchLine(launch: Launch): string {
  if (launch.kind === 'launched') return `triage launched (run ${launch.run})`
  if (launch.kind === 'running') return 'triage already running'
  if (launch.kind === 'none') return 'no new request waits'
  return `waiting: ${launch.reason}`
}
