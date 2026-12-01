// [SP_VIS_02_17] [C_VIS_DEC_17] The row of a `/visual` answer that carries the page's address, drawn by the mod
// in place of the host's row (`CommandOutput`): the answer's text and the buttons `Open` and `Copy`.
// A row without an address stays the host's. Pure: register.tsx binds the hook and the port (rule STRUCT-02).

import type { BoxProps, ButtonProps, ElementConstructor, MarkdownProps, RenderElement, RenderSurface } from 'claude-code'
import { addressIn } from './page'
import type { PlacesIO, PlacesMemory } from './port'
import { UI_COPY, UI_OPEN } from './texts'

/** [SP_VIS_02_17] The elements the row takes from the surface's table. */
export type CommandKit = {
  Box: ElementConstructor<BoxProps>
  Markdown: ElementConstructor<MarkdownProps>
  Button: ElementConstructor<ButtonProps>
}

/** [SP_VIS_02_17] The host writes a hook's answer after the plugin's name (plugin-hooks 60). */
const PREFIX = 'visual: '

/** [SP_VIS_02_17] The page address a row's text carries (the first one), or null. */
export function addressOf(text: string): string | null {
  return addressIn(text)
}

/** [SP_VIS_02_17] The row's text without the host's prefix `visual: `: the frame of the row names the plugin. */
export function answerText(text: string): string {
  return text.startsWith(PREFIX) ? text.slice(PREFIX.length) : text
}

/** [SP_VIS_02_17] UI_COPY of the address: what its last copy did, in this module instance. */
export function copyLabel(mem: PlacesMemory, address: string): string {
  const done = mem.copied.get(address)
  return done === 'copied' ? UI_COPY.copied : done === 'failed' ? UI_COPY.failed : UI_COPY.idle
}

/** [SP_VIS_02_17] UI_OPEN of the address: `Open failed` after its last open failed, in this module instance. */
export function openLabel(mem: PlacesMemory, address: string): string {
  return mem.openFailed.has(address) ? UI_OPEN.failed : UI_OPEN.idle
}

/** [SP_VIS_02_17] What the row's buttons do: open the address, copy it to the clipboard of the surface pressed. */
export type CommandActions = { open: () => void; copy: (surface: RenderSurface) => void }

/** [SP_VIS_02_17] The row: keys `cmd-text`, `cmd-actions`, `cmd-open`, `cmd-copy`. */
export function commandBody(kit: CommandKit, text: string, labels: { open: string; copy: string }, on: CommandActions): RenderElement {
  const { Box, Markdown, Button } = kit
  return (
    <Box flexDirection="column">
      <Markdown key="cmd-text" text={answerText(text)} />
      <Box key="cmd-actions" flexDirection="row" gap={1}>
        <Button key="cmd-open" label={labels.open} variant="secondary" onPress={() => on.open()} />
        <Button key="cmd-copy" label={labels.copy} variant="secondary" onPress={press => on.copy(press.surface)} />
      </Box>
    </Box>
  )
}

/** [SP_VIS_02_17] `Copy`: the address on the clipboard of the surface pressed; the label follows; a refusal leaves a debug line (rule ERR-01). */
export async function copyAddress(io: PlacesIO, mem: PlacesMemory, address: string, surface: RenderSurface): Promise<void> {
  const done = await io.copy(address, surface)
  if (!done.copied) io.debug(`visual: page address not copied: ${done.reason}`)
  mem.copied.set(address, done.copied ? 'copied' : 'failed')
  io.invalidate()
}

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

/** [SP_VIS_02_17] `Open`: the address in the system's browser; a failure turns the label to `Open failed` and leaves a debug line (rule ERR-01). */
export async function openAddress(io: PlacesIO, mem: PlacesMemory, address: string): Promise<void> {
  const where = await io.platform().catch((err: unknown) => ({ failed: err instanceof Error ? err.message : String(err) }))
  const argv = 'failed' in where ? null : openerOf(where.platform, where.hosted, address)
  const done = argv !== null ? await io.run(argv)
    : { ok: false as const, reason: 'failed' in where ? `no platform: ${where.failed}` : where.hosted ? 'a hosted session' : `no opener on ${where.platform}` }
  if (!done.ok) io.debug(`visual: page address not opened: ${done.reason}`)
  if (done.ok) mem.openFailed.delete(address)
  else mem.openFailed.add(address)
  io.invalidate()
}
