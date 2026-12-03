// [PL_VIS_P16] The row of a `/visual` answer with the page's address (§02_17, C_VIS_DEC_17): the address it reads,
// the text without the host's prefix, `Copy` and its label, and the tree the plugin draws in place of the host's row.
// Keep-Test: a contract of `spec` (§05_01 «Рядок відповіді `/visual`»); the mounts are the only check of the
// tree each surface takes, short of a live run.

import { expect, test } from 'claude-code/testing'
import { addressOf, answerText, copyAddress, copyLabel, openAddress, openLabel } from '../hooks/places/command'
import { openerOf } from '../hooks/places/opener'
import { pageAddress } from '../hooks/places/page'
import { PlacesMemory } from '../hooks/places/port'
import { cmdPage, UI_COPY, UI_OPEN } from '../hooks/places/texts'
import { FakePlaces } from './fakehost'

const TOKEN = '0123456789abcdef0123456789abcdef'
const ADDRESS = pageAddress(40123, TOKEN)

test('the address of a row: the current and the old answer, none in a failure or another line; the text without the prefix [SP_VIS_02_17]', () => {
  expect(addressOf(`visual: ${cmdPage(ADDRESS)}`)).toBe(ADDRESS)
  expect(addressOf(`visual: page ${ADDRESS}`)).toBe(ADDRESS)
  expect([addressOf('visual: page failed: no READY in 15 s'), addressOf('visual: pane opened'), addressOf(`http://127.0.0.1:40123/?t=${TOKEN.slice(1)}`)]).toEqual([null, null, null])
  expect(answerText(`visual: ${cmdPage(ADDRESS)}`)).toBe(`page running\n${ADDRESS}`)
  expect(answerText('other: page')).toBe('other: page')
})

test('Copy: the address on the clipboard of the surface pressed, the label Copied, then Copy failed with a debug line; a redraw each time [SP_VIS_02_17]', async () => {
  const io = new FakePlaces()
  const mem = new PlacesMemory()
  let redraws = 0
  io.onInvalidate = () => { redraws += 1 }
  expect(copyLabel(mem, ADDRESS)).toBe(UI_COPY.idle)
  await copyAddress(io, mem, ADDRESS, 'vscode')
  expect([io.copies, copyLabel(mem, ADDRESS), redraws]).toEqual([[{ text: ADDRESS, surface: 'vscode' }], UI_COPY.copied, 1])
  io.copyAnswer = 'no-clipboard'
  await copyAddress(io, mem, ADDRESS, 'terminal')
  expect([copyLabel(mem, ADDRESS), redraws, io.host.debugs.filter(d => d.includes('not copied'))]).toEqual([UI_COPY.failed, 2, ['visual: page address not copied: no-clipboard']])
  expect(copyLabel(mem, ADDRESS.replace('40123', '40124'))).toBe(UI_COPY.idle)
})

test('Open: the system opener by platform, none in a hosted session or on an unknown one; a failure labels Open failed with a debug line, a success clears it [SP_VIS_02_17]', async () => {
  const sh = (openers: string) => ['sh', '-c', `for o in ${openers}; do command -v "$o" >/dev/null 2>&1 && { ("$o" "$1" >/dev/null 2>&1 &); exit 0; }; done; exit 127`, 'sh', ADDRESS]
  expect(openerOf('linux', false, ADDRESS)).toEqual(sh('xdg-open'))
  expect(openerOf('wsl', false, ADDRESS)).toEqual(sh('wslview xdg-open'))
  expect([openerOf('macos', false, ADDRESS), openerOf('windows', false, ADDRESS)]).toEqual([['open', ADDRESS], ['rundll32', 'url.dll,FileProtocolHandler', ADDRESS]])
  expect([openerOf('linux', true, ADDRESS), openerOf('unknown', false, ADDRESS)]).toEqual([null, null])

  const io = new FakePlaces()
  const mem = new PlacesMemory()
  let redraws = 0
  io.onInvalidate = () => { redraws += 1 }
  io.runAnswer = 'exit 127'
  await openAddress(io, mem, ADDRESS)
  expect([io.runs, openLabel(mem, ADDRESS), redraws, io.host.debugs.filter(d => d.includes('not opened'))]).toEqual([[sh('xdg-open')], UI_OPEN.failed, 1, ['visual: page address not opened: exit 127']])
  io.runAnswer = true
  await openAddress(io, mem, ADDRESS)
  expect([openLabel(mem, ADDRESS), redraws]).toEqual([UI_OPEN.idle, 2])
  io.where = { platform: 'linux', hosted: true }
  await openAddress(io, mem, ADDRESS)
  expect([io.runs.length, openLabel(mem, ADDRESS), io.host.debugs.at(-1)]).toEqual([2, UI_OPEN.failed, 'visual: page address not opened: a hosted session'])
  io.platform = async () => { throw new Error('no session') }
  await openAddress(io, mem, ADDRESS)
  expect([io.runs.length, openLabel(mem, ADDRESS), io.host.debugs.at(-1), redraws]).toEqual([2, UI_OPEN.failed, 'visual: page address not opened: no platform: no session', 4])
})

test('the plugin draws the answer row with an address on vscode and terminal: the text, the buttons Open and Copy; a row without an address and another command stay the host\'s [SP_VIS_02_17]', { timeoutMs: 20_000 }, async $ => {
  for (const surface of ['vscode', 'terminal'] as const) {
    const props = (command: string, text: string) => ({ command, args: 'page', text, isErrored: false })
    const ui = await $.ui.mount({ plugin: 'visual', surface, component: 'CommandOutput', props: props('visual', `visual: ${cmdPage(ADDRESS)}`) })
    expect((await ui.find({ key: 'cmd-text' }))?.text).toBe(`page running\n${ADDRESS}`)
    expect([await ui.find({ key: 'cmd-open' }) !== undefined, await ui.find({ key: 'cmd-copy' }) !== undefined]).toEqual([true, true])
    await ui.unmount()
    const old = await $.ui.mount({ plugin: 'visual', surface, component: 'CommandOutput', props: props('visual', `visual: page ${ADDRESS}`) })
    expect([(await old.find({ key: 'cmd-text' }))?.text, await old.find({ key: 'cmd-open' }) !== undefined, await old.find({ key: 'cmd-copy' }) !== undefined]).toEqual([`page ${ADDRESS}`, true, true])
    await old.unmount()
    for (const [command, text] of [['visual', 'visual: page failed: x'], ['foo', `foo: ${ADDRESS}`]] as const) {
      const plain = await $.ui.mount({ plugin: 'visual', surface, component: 'CommandOutput', props: props(command, text) })
      expect(await plain.find({ key: 'cmd-text' })).toBeUndefined()
      await plain.unmount()
    }
  }
})
