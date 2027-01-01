// A fake machine for the tests of the mail's operations: one disk, the host's registry of sessions, and a Mail per
// session over them. Each Mail has its own lock chain, as each host process does.

import { declarationReader } from '../hooks/declaration'
import { boxLocks } from '../hooks/lock'
import { type Mail, newMemory } from '../hooks/memory'
import { keyOf } from '../hooks/project'
import type { SessionRow } from '../hooks/registry'
import { boxDir, boxFile, ensureBox, fileText, loadNews, parseBox, readLetter, readRequest, readRun } from '../hooks/store'
import type { Box, Letter, News, Request, Role, Run } from '../hooks/types'
import { FakeDisk, ROOT } from './disk'

export const A = '/p/a'
export const B = '/p/b'
export const C = '/p/c'

export class World {
  disk = new FakeDisk()
  /** The live sessions of the machine. */
  rows: SessionRow[] = []
  registryUnreadable = false
  /** The folders that exist. */
  folders = new Set<string>([A, B, C])
  /** Every live send, in order. */
  sends: { from: string; to: string; text: string }[] = []
  /** The sessions whose host takes no message (no SendMessage tool on the sender's side, or the session is gone). */
  deaf = new Set<string>()
  /** Every command a Mail ran. */
  commands: string[][] = []
  exitCode = 0
  logs: string[] = []
  namedValues = false
  /** The `crossSessionInbound` setting by session; `accept` without an entry. */
  inbound = new Map<string, 'accept' | 'hold' | 'refuse'>()
  /** The order of what left the mailbox files: `send <session>` and `spawn <folder>`, beside the disk's own events. */
  events: string[] = []

  session(id: string, project: string, name: string | null = null): void {
    this.rows.push({ pid: 1000 + this.rows.length, session: id, project, name, status: 'idle', socket: `/run/cc/${id}.sock`, entrypoint: 'cli' })
  }

  close(id: string): void {
    this.rows = this.rows.filter(r => r.session !== id)
  }

  mail(own: string, session: string, role: Role = 'main'): Mail {
    const mem = newMemory()
    mem.role = role
    return {
      root: ROOT, own, store: this.disk, locks: boxLocks(this.disk), declaration: declarationReader(this.disk), mem,
      host: {
        session: () => session,
        sessionName: () => this.rows.find(r => r.session === session)?.name ?? null,
        live: async () => (this.registryUnreadable ? { unreadable: true } : { unreadable: false, sessions: [...this.rows] }),
        send: async (to, text) => {
          this.events.push(`send ${to} files=${this.disk.written.length}`)
          this.sends.push({ from: session, to, text })
          return !this.deaf.has(to) && this.rows.some(r => r.session === to)
        },
        namedValues: async () => this.namedValues,
        inbound: async () => this.inbound.get(session) ?? 'accept',
        run: async argv => {
          this.events.push(`spawn ${argv[4] ?? ''} files=${this.disk.written.length}`)
          this.commands.push(argv)
          return { exitCode: this.exitCode, stderr: '' }
        },
        exe: async () => '/bin/claude',
        folder: async path => (this.folders.has(path) ? path : null),
        triageModel: () => null,
        log: line => void this.logs.push(line),
        debug: line => void this.disk.debugs.push(line),
      },
    }
  }

  dir(project: string): string {
    return boxDir(ROOT, keyOf(project))
  }

  async box(project: string): Promise<Box> {
    const read = parseBox(await this.disk.read(boxFile(this.dir(project))))
    if (read.kind !== 'ok') throw new Error(`no box of ${project}`)
    return read.value
  }

  async setBox(project: string, change: (box: Box) => Box): Promise<void> {
    const ensured = await ensureBox(this.disk, ROOT, project)
    if (!ensured.ok) throw new Error('misplaced')
    await this.disk.write(boxFile(this.dir(project)), fileText(change(ensured.box)))
  }

  async letter(project: string, id: string): Promise<Letter> {
    const read = await readLetter(this.disk, this.dir(project), id)
    if (read.kind !== 'ok') throw new Error(`no letter ${id} in ${project}`)
    return read.value
  }

  async request(project: string, id: string): Promise<Request> {
    const read = await readRequest(this.disk, this.dir(project), id)
    if (read.kind !== 'ok') throw new Error(`no request ${id} in ${project}`)
    return read.value
  }

  async run(project: string, id: string): Promise<Run> {
    const read = await readRun(this.disk, this.dir(project), id)
    if (read.kind !== 'ok') throw new Error(`no run ${id} in ${project}`)
    return read.value
  }

  news(project: string): Promise<News> {
    return loadNews(this.disk, this.dir(project))
  }

  /** The requests of a mailbox by state, oldest first. */
  async requests(project: string): Promise<Request[]> {
    const names = await this.disk.list(`${this.dir(project)}/requests`)
    const all = await Promise.all(names.map(n => this.request(project, n.slice(0, -5))))
    return all.sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1))
  }
}

/** The ids of an answer's first line: `letter <id> thread <id>`. */
export function idsOf(text: string): { letter: string; thread: string } {
  const words = (text.split('\n')[0] ?? '').split(' ')
  return { letter: words[1] ?? '', thread: words[3] ?? '' }
}

/** The run id of a status line `triage launched (run <id>)`. */
export const runOf = (text: string): string => /\(run ([a-z0-9]+)\)/.exec(text)?.[1] ?? ''
