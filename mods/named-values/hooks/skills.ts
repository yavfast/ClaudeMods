// [SP_NVAL_02_15] [C_NVAL_DEC_21] FindSkills: the skill folders of the person's skills folder and the project's that
// give the built-in constants skill_<name>. A skill is a folder (or a link to one) holding SKILL_FILE; its name is
// SKILL_PREFIX and the folder's name with every character outside [A-Za-z0-9_] turned into `_`. The project's folder
// is read second, so its name replaces the person's. Pure behind SpaceIO; reads no SKILL.md, writes and runs nothing.

// the cycle with space.ts is safe: neither module uses the other's exports at its top level
import { errorText, type FileEntry, type SpaceIO } from './space'
import { NAME_MAX, SKILL_FILE, SKILL_PREFIX, skillFolderUnread } from './texts'

export interface SkillFolder {
  name: string // SKILL_PREFIX + the folder's name in the name alphabet; ≤ NAME_MAX
  folder: string // absolute `<skills folder>/<folder name>`, no trailing slash, a link not resolved
  scope: 'person' | 'project'
}

const isWordChar = (c: string): boolean => (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c === '_'
const isAlnum = (c: string): boolean => c !== '_' && isWordChar(c)

// SkillName: null for a folder whose name gives no Latin letter or digit, or a name over NAME_MAX. One pass over the
// code points: a character outside the alphabet is one `_`, whatever its UTF-16 length.
export function skillName(folderName: string): string | null {
  let s = ''
  let any = false
  for (const c of folderName) {
    if (isWordChar(c)) {
      s += c
      if (isAlnum(c)) any = true
    } else s += '_'
  }
  if (!any) return null
  const name = SKILL_PREFIX + s
  return name.length <= NAME_MAX ? name : null
}

// Code point order (§02_15), not UTF-16 code units: an astral character (two code units from U+D800) sorts after
// U+E000–U+FFFF. Equal code points have equal lengths, so one index walks both strings.
function byCodePoints(a: string, b: string): number {
  for (let i = 0; i < a.length && i < b.length; ) {
    const x = a.codePointAt(i) ?? 0
    const y = b.codePointAt(i) ?? 0
    if (x !== y) return x - y
    i += x > 0xffff ? 2 : 1
  }
  return a.length - b.length
}

// One skills folder: its skill folders by name, the first folder by name winning a name inside it. A missing folder
// gives none; a folder the host did not read gives none, with one debug line (ERR-01); an entry the host failed on
// (a link it cannot follow, a refused stat) is skipped with the same line naming that entry, and the others stay.
async function readSkillsFolder(io: SpaceIO, folder: string, scope: SkillFolder['scope']): Promise<SkillFolder[]> {
  let entries: FileEntry[]
  try {
    entries = [...(await io.list(folder))].sort((a, b) => byCodePoints(a.name, b.name))
  } catch (err) {
    io.debug(skillFolderUnread(folder, errorText(err)))
    return []
  }
  const seen = new Set<string>()
  const out: SkillFolder[] = []
  for (const e of entries) {
    if (e.kind === 'file') continue
    const name = skillName(e.name)
    if (name === null || seen.has(name)) continue // a name an earlier skill folder won asks the host nothing
    const path = `${folder}/${e.name}`
    try {
      if (e.kind === 'other' && !(e.isLink && (await io.stat(path))?.kind === 'dir')) continue // a link to a folder is a folder
      if ((await io.stat(`${path}/${SKILL_FILE}`)) === undefined) continue
    } catch (err) {
      io.debug(skillFolderUnread(path, errorText(err)))
      continue
    }
    seen.add(name)
    out.push({ name, folder: path, scope })
  }
  return out
}

// FindSkills over the two skills folders: one folder per name, by name (code points). When the person's skills
// folder is the project's (the project root is the home folder), it is read once, as the project's.
export async function findSkills(io: SpaceIO, personFolder: string, projectFolder: string): Promise<SkillFolder[]> {
  const out = new Map<string, SkillFolder>() // STRUCT-09: a folder's name comes from a person or a repository
  const folders: [string, SkillFolder['scope']][] = personFolder === projectFolder ? [[projectFolder, 'project']] : [[personFolder, 'person'], [projectFolder, 'project']]
  for (const [folder, scope] of folders) for (const s of await readSkillsFolder(io, folder, scope)) out.set(s.name, s)
  return [...out.values()].sort((a, b) => byCodePoints(a.name, b.name))
}
