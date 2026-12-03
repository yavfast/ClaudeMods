// [SP_VIS_02_17] [SP_SESS_01_16] The system's browser for a page address: the opener by the engine's platform and
// its run through the places' port. Pure: register.tsx binds the port (rule STRUCT-02).

import type { PlacesIO } from './port'

/**
 * [SP_VIS_02_17] The system opener of a URL on the engine's platform, as one argv, or null where none runs (a hosted
 * session: the machine is not the person's; an unknown platform). Linux and WSL start it in the background through
 * `sh`, so the call returns at once and a missing opener is exit 127; the URL is only ever `$1`.
 */
export function openerOf(platform: string, hosted: boolean, url: string): string[] | null {
  if (hosted) return null
  const viaShell = (openers: string[]): string[] =>
    ['sh', '-c', `for o in ${openers.join(' ')}; do command -v "$o" >/dev/null 2>&1 && { ("$o" "$1" >/dev/null 2>&1 &); exit 0; }; done; exit 127`, 'sh', url]
  switch (platform) {
    case 'linux': return viaShell(['xdg-open'])
    case 'wsl': return viaShell(['wslview', 'xdg-open'])
    case 'macos': return ['open', url]
    case 'windows': return ['rundll32', 'url.dll,FileProtocolHandler', url]
    default: return null
  }
}

/** [SP_VIS_02_17] [SP_SESS_01_16] The address in the system's browser by the engine's platform (never rejects). */
export async function openUrl(io: PlacesIO, address: string): Promise<{ ok: true } | { ok: false; reason: string }> {
  const where = await io.platform().catch((err: unknown) => ({ failed: err instanceof Error ? err.message : String(err) }))
  const argv = 'failed' in where ? null : openerOf(where.platform, where.hosted, address)
  return argv !== null ? io.run(argv)
    : { ok: false, reason: 'failed' in where ? `no platform: ${where.failed}` : where.hosted ? 'a hosted session' : `no opener on ${where.platform}` }
}
