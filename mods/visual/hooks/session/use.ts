// [SP_SESS_02_36] [SP_SESS_DEC_57] What an agent used in a stage beyond the counts of the measurement: the main
// agent's calls by tool name, the distinct files read and changed, the skills opened. The main agent's use lives in
// the metric of the attempt active at the call (`main`), or — outside stages — in the running turn's account
// (`measure.turn.use`), which the first stage of the next mark takes along (claimSegment); a subagent's lives in its
// node, which belongs to one attempt. Files are kept as keys (a hash of the path): the summary shows numbers, and
// `measure.json` is written on every call. Pure; each reaction is a part of the reaction of its event.

import { MAIN, OTHER_KIND, SKILL_NAME_MAX, SKILL_TOOL, USE_FILES, USE_KINDS, USE_SKILLS } from './constants'
import { fileOf } from './focus'
import { activeStage, type Changed, metricOf, nodeOf, SESSION_TOOL_NAME, type ToolInput } from './measure'
import { firstLine, messageOf } from '../store'
import { cleanText, clipText } from './text'
import type { AgentId, FileKey, FileUse, MainUse, SessionState } from './types'

const NONE: Changed = { view: false, measure: false }
const MEASURE: Changed = { view: false, measure: true }

/** [SP_SESS_01_20] No files yet. */
export const noFiles = (): FileUse => ({ read: [], changed: [] })

/** [SP_SESS_01_20] No use yet. */
export const emptyUse = (): MainUse => ({ kinds: {}, files: noFiles(), skills: [] })

/**
 * [SP_SESS_01_20] The path a key stands for: a relative path taken from the project root (as it is without one),
 * `.` and `..` resolved; a `..` above the top of a relative path stays.
 */
function normalPath(root: string | null, raw: string): string {
  const absolute = raw.startsWith('/') || root !== null
  const parts: string[] = []
  for (const seg of (raw.startsWith('/') || root === null ? raw : `${root}/${raw}`).split('/')) {
    if (seg === '' || seg === '.') continue
    if (seg !== '..') parts.push(seg)
    else if (parts.length > 0 && parts[parts.length - 1] !== '..') parts.pop()
    else if (!absolute) parts.push(seg)
  }
  return `${absolute ? '/' : ''}${parts.join('/')}`
}

/** [SP_SESS_01_20] FileKey: FNV-1a (32 bits) over the UTF-16 units of the normalized path, in base 36. */
export function fileKey(root: string | null, raw: string): FileKey {
  const path = normalPath(root, raw)
  let hash = 0x811c9dc5
  for (let i = 0; i < path.length; i++) {
    const unit = path.charCodeAt(i)
    hash = Math.imul(hash ^ (unit & 0xff), 0x01000193)
    hash = Math.imul(hash ^ (unit >>> 8), 0x01000193)
  }
  return (hash >>> 0).toString(36)
}

/**
 * [SP_SESS_02_36] Step 1: `count` calls of `tool` in `kinds`. A name not there yet when USE_KINDS names are counts
 * under OTHER_KIND. The record is keyed by a tool's name (rule STRUCT-09): own keys only, never `__proto__`.
 */
export function addKind(kinds: Record<string, number>, tool: string, count = 1): void {
  let name = tool
  if (tool === '__proto__' || tool === OTHER_KIND) name = OTHER_KIND
  else if (!Object.hasOwn(kinds, tool) && Object.keys(kinds).filter(k => k !== OTHER_KIND).length >= USE_KINDS) name = OTHER_KIND
  kinds[name] = (Object.hasOwn(kinds, name) ? kinds[name]! : 0) + count
}

/** [SP_SESS_02_36] Step 2: a file's key in its list, once; a full list takes no key and sets `over`. True when the use changed. */
export function addFile(files: FileUse, key: FileKey, kind: 'read' | 'changed'): boolean {
  const list = files[kind]
  if (list.includes(key)) return false
  if (list.length >= USE_FILES) {
    if (files.over) return false
    files.over = true
    return true
  }
  list.push(key)
  return true
}

/** [SP_SESS_02_36] Step 3: a skill's name, cut to SKILL_NAME_MAX, once and while the list has room. True when it was added. */
export function addSkill(skills: string[], raw: unknown): boolean {
  if (typeof raw !== 'string') return false
  const name = clipText(cleanText(raw).trim(), SKILL_NAME_MAX)
  if (name === '' || skills.length >= USE_SKILLS || skills.includes(name)) return false
  skills.push(name)
  return true
}

/** The keys of `from` into `into`, each once, within USE_FILES; `over` carries (a set per list, rule PERF-03). */
export function mergeFiles(into: FileUse, from: FileUse): void {
  for (const kind of ['read', 'changed'] as const) {
    const have = new Set(into[kind])
    for (const key of from[kind]) {
      if (have.has(key)) continue
      if (into[kind].length >= USE_FILES) {
        into.over = true
        break
      }
      into[kind].push(key)
      have.add(key)
    }
  }
  if (from.over) into.over = true
}

/** [SP_SESS_02_36] «Робота перед позначкою»: the use `from` joins `into` — counts add up, files and skills once each, within their bounds. */
export function mergeUse(into: MainUse, from: MainUse): void {
  for (const [name, count] of Object.entries(from.kinds)) addKind(into.kinds, name, count)
  mergeFiles(into.files, from.files)
  for (const name of from.skills) addSkill(into.skills, name)
}

/**
 * [SP_SESS_02_36] UseTarget of the main agent: `main` of the active attempt of a stage of the keeper's plan; outside
 * stages, and under a stage of the narrator's plan (the keeper's first plan drops those stages and claims the turn's
 * account whole), the running turn's account; outside a turn nowhere (null).
 */
function mainTarget(s: SessionState): MainUse | null {
  const active = s.view.plan?.source === 'keeper' ? activeStage(s.view) : null
  if (active) return (metricOf(s.measure, active.id, active.attempt).main ??= emptyUse())
  const turn = s.measure.turn
  return turn ? (turn.use ??= emptyUse()) : null
}

/** The use of one call, without the guard of onUse. */
function countUse(s: SessionState, agent: AgentId, tool: string, input: ToolInput, root: string | null): Changed {
  const file = fileOf(tool, input)
  const skill = tool === SKILL_TOOL ? input.skill : undefined
  if (agent === MAIN) {
    const use = mainTarget(s)
    if (use === null) return NONE
    addKind(use.kinds, tool)
    if (file) addFile(use.files, fileKey(root, file.path), file.kind)
    if (skill !== undefined) addSkill(use.skills, skill)
    return MEASURE
  }
  // A subagent's tool names are its node's `toolKinds` already; its node is there since the call's count (onTool).
  const node = nodeOf(s.measure, agent)
  if (!node) return NONE
  let changed = false
  if (file) changed = addFile((node.files ??= noFiles()), fileKey(root, file.path), file.kind) || changed
  if (skill !== undefined) changed = addSkill((node.skills ??= []), skill) || changed
  return changed ? MEASURE : NONE
}

/**
 * [SP_SESS_02_36] «Виклик»: a `tool.call` of any agent but the keeper's tool, after the counts of the measurement
 * (onTool) — the tool's name for the main agent, the file of a file tool, the skill of SKILL_TOOL. The call is
 * counted, not its success. `root` — the project root of the session's maps, null without one. A failure leaves one
 * debug line and changes nothing more (rule ERR-01): the rest of the reaction goes on.
 */
export function onUse(s: SessionState, agent: AgentId, tool: string, input: ToolInput, root: string | null, debug: (text: string) => void): Changed {
  if (tool === SESSION_TOOL_NAME) return NONE
  try {
    return countUse(s, agent, tool, input, root)
  } catch (err) {
    debug(`visual: session view: the use of a call not counted: ${firstLine(messageOf(err))}`)
    return NONE
  }
}

/**
 * [SP_SESS_02_36] «Навичка командою людини» [SP_SESS_DEC_59]: the command a main turn began with (null: none) counts as a skill of the main agent, after the turn's account began (onTurnStart).
 */
export function onCommandSkill(s: SessionState, skill: string | null, debug: (text: string) => void): Changed {
  if (skill === null) return NONE
  try {
    const use = mainTarget(s)
    return use !== null && addSkill(use.skills, skill) ? MEASURE : NONE
  } catch (err) {
    debug(`visual: session view: the skill of a command not counted: ${firstLine(messageOf(err))}`)
    return NONE
  }
}
