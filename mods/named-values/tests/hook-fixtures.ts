// The world of the hook tests of named-values: one session over the storage fakes (FakeFs, FakeSources),
// the masking memory, the deps of OnToolCall/OnToolCheck and of the agent hooks, and helpers that write
// a session value, a person's file and a fake `next`.

import type { AgentDeps } from '../hooks/agents'
import type { CallDeps, CallEvent } from '../hooks/calls'
import type { AskRow } from '../hooks/skillask'
import { type CallResult, type MaskMemory, newMaskMemory } from '../hooks/mask'
import type { SourceRun } from '../hooks/resolve'
import { type Ids, isoTime, personFile, sessionFile, type SpaceIO, type Store, valueFile } from '../hooks/space'
import { codePoints } from '../hooks/measure'
import { SKILL } from '../hooks/texts'
import { FakeFs, FakeSources, ROOT, store } from './fs-fixtures'

export const SID = 'sess-1'
export const APP = '/home/me/src/app'
export const OWN = 'mcp__named-values__values'
export const GLOBAL = `${ROOT}/global.toml`
export const PROJECT = `${ROOT}/${personFile('PROJECT', APP)}`
export const SPACE_JSON = `${ROOT}/${sessionFile(SID)}`
export const SECRET = 'gho_SECRETvalue1234' // hidden content of at least HIDDEN_MIN characters

export class World {
  fs = new FakeFs()
  st: Store
  src: FakeSources
  mm: MaskMemory = newMaskMemory()
  rewritten = new Set<string>()
  hinted = new Map<string, number>() // [SP_NVAL_02_13] the constant hints given
  asked = new Set<string>() // [SP_NVAL_02_20] the sessions checked for the skill
  // [SP_NVAL_02_20] the main conversation, or the failure of its read; by default a session that opened the skill,
  // so the answers of the other tests carry no request
  rows: readonly AskRow[] | Error = [{ role: 'assistant', toolUses: [{ tool: 'Skill', input: { skill: SKILL } }] }]
  logged: string[] = [] // [SP_NVAL_02_19] the person's log lines (`$.ui.log`)
  logFails = false // the log port throws
  // the skill's documents the binding's port reads ([SP_NVAL_01_11]); a topic left out fails to read
  docs = new Map<string, string>([
    ['scenarios', '# Scenarios\n'],
    ['reference', '# Reference\n'],
  ])
  private seq = 0

  constructor(answers: Record<string, SourceRun> = {}) {
    this.st = store(this.fs)
    this.src = new FakeSources(answers)
  }

  ids = (agentId?: string): Ids => ({ session: SID, root: APP, agent: agentId ?? 'main', now: this.fs.clock })

  guide = (topic: string): Promise<string> => {
    const text = this.docs.get(topic)
    return text === undefined ? Promise.reject(new Error(`ENOENT: no such file ${topic}.md`)) : Promise.resolve(text)
  }

  call(): CallDeps {
    return {
      st: this.st,
      src: this.src,
      mm: this.mm,
      rewritten: this.rewritten,
      ownTool: OWN,
      ids: this.ids,
      callId: () => `nv-${++this.seq}`,
      guide: this.guide,
      hinted: this.hinted,
      asked: this.asked,
      rows: async () => {
        if (this.rows instanceof Error) throw this.rows
        return this.rows
      },
      log: line => {
        if (this.logFails) throw new Error('log failed')
        this.logged.push(line)
      },
    }
  }

  agents(): AgentDeps {
    return { st: this.st, src: this.src, mm: this.mm, ownTool: OWN, ids: this.ids }
  }

  // [SP_NVAL_01_06] The host's facts behind the built-ins scratchpad, git_root, transcripts_dir and memory_dir and the
  // person's config folder; null: the host gives none.
  host(scratchpad: string | null, gitRoot: string | null, transcript: string | null = null, configDir: string | null = null): void {
    this.st.host = {
      scratchpad: async () => scratchpad,
      workingCopy: async () => (gitRoot === null ? null : { vcs: 'git', root: gitRoot }),
      transcriptPath: async () => transcript,
      configDir: async () => configDir,
    }
  }

  // A value of the session space as StoreCapture or `write` leaves it.
  sessionValue(name: string, content: string, over: object = {}): void {
    this.fs.clock += 1
    const d = this.fs.text(SPACE_JSON) ? JSON.parse(this.fs.text(SPACE_JSON)!) : { version: 1, session: SID, values: {}, reserved: {}, used: [] }
    d.values[name] = {
      hidden: false,
      readonly: false,
      note: '',
      owner: `${SID}/main`,
      origin: 'agent',
      size: codePoints(content),
      lines: 1,
      truncated: false,
      updated: isoTime(this.fs.clock),
      ...over,
    }
    this.fs.put(SPACE_JSON, JSON.stringify(d))
    this.fs.put(`${ROOT}/${valueFile(SID, name)}`, content)
  }

  dropSessionValue(name: string): void {
    this.fs.clock += 1
    const d = JSON.parse(this.fs.text(SPACE_JSON)!)
    delete d.values[name]
    this.fs.put(SPACE_JSON, JSON.stringify(d))
    this.fs.files.delete(`${ROOT}/${valueFile(SID, name)}`)
  }

  // A person's file: the head (`version`, and `root` for PROJECT) and the tables of `body`.
  person(kind: 'GLOBAL' | 'PROJECT', body: string): void {
    this.fs.clock += 1
    const head = kind === 'GLOBAL' ? 'version = 1\n' : `version = 1\nroot = '${APP}'\n`
    this.fs.put(kind === 'GLOBAL' ? GLOBAL : PROJECT, head + body)
  }

  doc(): { values: Record<string, { hidden: boolean; size: number }>; reserved: Record<string, { tool_use_id: string }>; used: string[] } {
    return JSON.parse(this.fs.text(SPACE_JSON)!)
  }

  content(name: string): string | undefined {
    return this.fs.text(`${ROOT}/${valueFile(SID, name)}`)
  }

  // A new module: the process memory and the masking memory start anew.
  reload(): void {
    this.fs.clock += 1
    this.st = store(this.fs, this.fs.clock)
    this.mm = newMaskMemory()
  }
}

// The same store with some of its file operations replaced (a failing port).
export const withIo = (st: Store, over: Partial<SpaceIO>): Store => ({ ...st, io: { ...st.io, ...over } })

export const failing = (label: string) => async (): Promise<never> => {
  throw new Error(`${label} failed`)
}

// Lets the operations started together run until `done()` holds (every fake operation yields once).
export async function until(done: () => boolean): Promise<void> {
  for (let i = 0; i < 100_000 && !done(); i++) await Promise.resolve()
  if (!done()) throw new Error('until: the condition never held')
}

// A `next` that records each input it gets and answers with `make(input)`.
export function recorder(make: (e: CallEvent) => CallResult | Promise<CallResult>) {
  const seen: CallEvent[] = []
  const next = async (e: CallEvent): Promise<CallResult> => {
    seen.push(e)
    return make(e)
  }
  return { seen, next }
}

// What core gives for an answered Bash call.
export const bash = (stdout: string): CallResult => ({ result: { stdout, stderr: '', interrupted: false }, text: stdout, ref: 1 })

export const bashCall = (command: string, id = 'tu-1', agentId?: string): CallEvent => ({
  tool: 'Bash',
  tool_use_id: id,
  command,
  description: 'run',
  ...(agentId !== undefined ? { agentId } : {}),
})
