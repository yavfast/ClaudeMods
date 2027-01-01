// [PL_MAIL_P2] [SP_MAIL_05_01] SessionAlive over the host's registry.

import { expect, test } from 'claude-code/testing'
import { liveSessions, type RegistryIO, sessionAlive, sessionsOf } from '../hooks/registry'

const row = (pid: number, sessionId: string, cwd: string) => ({ pid, sessionId, cwd, name: `n${pid}`, status: 'idle', kind: 'interactive', entrypoint: 'cli', messagingSocketPath: `/run/user/1000/cc-socks/${pid}.sock` })

test('SessionAlive: a registry that cannot be read says alive for every session', async () => {
  const debugs: string[] = []
  const debug = (line: string) => void debugs.push(line)
  const none: RegistryIO = { rows: async () => null, alive: async () => new Set(), debug }
  const live = await liveSessions(none)
  expect([sessionAlive(live, 'anything'), sessionsOf(live, '/p')]).toEqual([true, []])
  const throws: RegistryIO = { rows: async () => { throw new Error('EACCES') }, alive: async () => new Set(), debug }
  expect(sessionAlive(await liveSessions(throws), 'anything')).toBe(true)
  expect(debugs).toEqual(['agent-mail: registry: unreadable: EACCES'])
  const changed: RegistryIO = { rows: async () => [{ process: 10, id: 's10' }], alive: async () => new Set(), debug }
  expect(sessionAlive(await liveSessions(changed), 's99')).toBe(true) // rows of another form
})

test('SessionAlive: a row whose process exists; a dead process and a row no reader takes are not alive', async () => {
  const io: RegistryIO = {
    rows: async () => [row(10, 's10', '/p'), row(11, 's11', '/p/'), row(12, 's12', '/q'), null, { pid: 'x', sessionId: 's13', cwd: '/p' }, { pid: 14, sessionId: 's14' }],
    alive: async pids => new Set(pids.filter(p => p !== 12)),
    debug: () => undefined,
  }
  const live = await liveSessions(io)
  expect(['s10', 's11', 's12', 's13', 's14'].map(s => sessionAlive(live, s))).toEqual([true, true, false, false, false])
  expect(sessionsOf(live, '/p').map(r => [r.session, r.name, r.socket, r.entrypoint])).toEqual([
    ['s10', 'n10', '/run/user/1000/cc-socks/10.sock', 'cli'], ['s11', 'n11', '/run/user/1000/cc-socks/11.sock', 'cli'],
  ])
})
