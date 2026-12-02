// [SP_SESS_01_02] [SP_SESS_03_01] [SP_SESS_DEC_02] The files of `.session-view/` in the project root: the mod only
// reads them, within a size limit, and opens no file whose real path leads outside the project root
// (`LAYOUT_OUTSIDE`): `realpath -m` of the root and of the file in one process, before the read. PL_SESS phase 3
// reads `map.json`; phase 7 reads the layout and the scripts the same way; PL_VIS phase 18 reads the project theme
// (`theme.json`) with it, so the reader lives in the core and works with the session view part off (PL_VIS_DEC_05).

import { PROJECT_RUN_MS } from './constants'
import { firstLine, type HostIO } from './store'

/** [SP_SESS_01_02] The project's folder of the session view, under the project root. */
export const PROJECT_DIR = '.session-view'

/** What a read of a project file gave. */
export type ProjectFile =
  | { kind: 'missing' }
  | { kind: 'ok'; text: string }
  | { kind: 'error'; code: 'LAYOUT_OUTSIDE' | 'TOO_BIG' | 'UNREADABLE'; reason: string }

/** The number of UTF-8 bytes of a text (the modules have no TextEncoder). */
export function utf8Length(text: string): number {
  let n = 0
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    if (code < 0x80) n += 1
    else if (code < 0x800) n += 2
    else if (code >= 0xd800 && code <= 0xdbff) {
      n += 4
      i++
    } else n += 3
  }
  return n
}

/** A path without a trailing slash (the root `/` stays). */
export function trimSlash(path: string): string {
  return path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path
}

/**
 * [SP_SESS_03_01] Reads `<root>/.session-view/<rel>`: missing (no such name in the folder, or no file); outside the
 * project root by its real path (`LAYOUT_OUTSIDE`: a symbolic link out of the root) — decided by `realpath -m` of
 * the root and the file in one process before anything is read, so a file outside the root is never opened; too
 * big (over `maxBytes`); unreadable (with the reason: a failed `realpath` or read); or its text.
 */
export async function readProjectFile(host: HostIO, root: string, rel: string, maxBytes: number): Promise<ProjectFile> {
  const base = trimSlash(root)
  const dir = `${base}/${PROJECT_DIR}`
  const path = `${dir}/${rel}`
  const unreadable = (why: string): ProjectFile => ({ kind: 'error', code: 'UNREADABLE', reason: `${PROJECT_DIR}/${rel}: ${why}` })
  // Most projects have no such folder: two listings (the folder, then the root), no process.
  const names = await host.list(dir)
  if (!names.includes(rel.split('/')[0]!)) {
    // The port lists a folder it cannot read, or a file, as empty: a folder that is there and lists nothing is
    // named in the debug log, so «no map» has a trace (rule ERR-01).
    if (names.length === 0 && (await host.list(base)).includes(PROJECT_DIR)) {
      host.debug(`visual: session view: ${PROJECT_DIR} lists nothing (empty, not a folder, or unreadable); ${rel} is taken as missing`)
    }
    return { kind: 'missing' }
  }
  let real: { exitCode: number; stdout: string; stderr: string }
  try {
    real = await host.run(['realpath', '-m', '--', base, path], { timeoutMs: PROJECT_RUN_MS })
  } catch (err) {
    return unreadable(`realpath failed: ${err instanceof Error ? err.message : String(err)}`)
  }
  if (real.exitCode !== 0) return unreadable(`realpath exited ${real.exitCode}: ${firstLine(real.stderr)}`)
  const [realRoot, realFile] = real.stdout.split('\n')
  if (!realRoot || !realFile || !realFile.startsWith(`${trimSlash(realRoot)}/`)) {
    return { kind: 'error', code: 'LAYOUT_OUTSIDE', reason: `${PROJECT_DIR}/${rel} leads outside the project root` }
  }
  let text: string | null
  try {
    text = await host.read(path, maxBytes + 1)
  } catch (err) {
    return unreadable(`cannot be read: ${err instanceof Error ? err.message : String(err)}`)
  }
  if (text === null) return { kind: 'missing' }
  const bytes = utf8Length(text)
  if (bytes > maxBytes) return { kind: 'error', code: 'TOO_BIG', reason: `${PROJECT_DIR}/${rel} is over ${maxBytes} bytes` }
  return { kind: 'ok', text }
}
