// [SP_VIS_02_17] [C_VIS_DEC_17] The row of a `/visual` answer that carries the page's address, drawn by the mod
// in place of the host's row (`CommandOutput`): the answer's text and the buttons `Open` and `Copy`.
// A row without an address stays the host's. [SP_SESS_02_28] The same row for the mod's own chat row `visual.page`,
// the address of a start nobody asked for. Pure: register.tsx binds the hooks and the port (rule STRUCT-02).

import type { BoxProps, ButtonProps, ElementConstructor, MarkdownProps, RenderElement, RenderSurface } from 'claude-code'
import { addressIn } from './page'
import type { PlacesIO, PlacesMemory } from './port'
import { openUrl } from './opener'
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

/** [SP_VIS_02_17] `Open`: the address in the system's browser; a failure turns the label to `Open failed` and leaves a debug line (rule ERR-01). */
export async function openAddress(io: PlacesIO, mem: PlacesMemory, address: string): Promise<void> {
  const done = await openUrl(io, address)
  if (!done.ok) io.debug(`visual: page address not opened: ${done.reason}`)
  if (done.ok) mem.openFailed.delete(address)
  else mem.openFailed.add(address)
  io.invalidate()
}

/** [SP_SESS_02_28] The text of the address in the chat (the mod's row `visual.page`, the log line). */
export function announceText(address: string): string {
  return `Session page: ${address}`
}

/** [SP_SESS_02_28] The text of the mod's row as it draws it: the words and the address on a line of its own. */
export function pageRowText(address: string): string {
  return `Session page:\n${address}`
}

/**
 * [SP_SESS_02_28] The address of the mod's row from its props: `data.address`, else the first address in its text;
 * null — the host draws the row.
 */
export function rowAddress(props: { text?: unknown; data?: unknown }): string | null {
  const data = props.data
  const given = typeof data === 'object' && data !== null && typeof (data as { address?: unknown }).address === 'string'
    ? addressIn((data as { address: string }).address)
    : null
  return given ?? (typeof props.text === 'string' ? addressIn(props.text) : null)
}

/**
 * [SP_SESS_02_28] The mod's row `visual.page` (keys of commandBody): the words, the address, `Open` and `Copy` with
 * the labels and the presses of a `/visual page` answer; null for a row without an address (the host draws it). A
 * press that fails leaves a debug line (rule ERR-01).
 */
export function pageRowBody(kit: CommandKit, props: { text?: unknown; data?: unknown }, io: PlacesIO, mem: PlacesMemory): RenderElement | null {
  const address = rowAddress(props)
  if (address === null) return null
  const fail = (what: string) => (err: unknown) => io.debug(`visual: page row ${what} failed: ${err instanceof Error ? err.message : String(err)}`)
  return commandBody(kit, pageRowText(address), { open: openLabel(mem, address), copy: copyLabel(mem, address) }, {
    open: () => void openAddress(io, mem, address).catch(fail('open')),
    copy: surface => void copyAddress(io, mem, address, surface).catch(fail('copy')),
  })
}
