// [SP_NVAL_02_10] [SP_NVAL_DEC_08] SweepSessions: once a day, the session folders without changes for
// SESSION_KEEP_DAYS days go, except the current one; a failure is a debug line.

import { expect, test } from 'claude-code/testing'
import { DAY_MS, SESSION_KEEP_DAYS } from '../hooks/texts'
import { sweepSessions } from '../hooks/sweep'
import { FakeFs, ROOT } from './fs-fixtures'

test('[SP_NVAL_DEC_08] SweepSessions: old folders go, fresh and current stay, at most once a day, a failure goes on', async () => {
  const fs = new FakeFs()
  const old = fs.clock - (SESSION_KEEP_DAYS + 1) * DAY_MS
  fs.put(`${ROOT}/sessions/old/space.json`, '{}', old)
  fs.put(`${ROOT}/sessions/old/values/a`, 'x', old)
  fs.put(`${ROOT}/sessions/kept/space.json`, '{}', old)
  fs.put(`${ROOT}/sessions/kept/values/b`, 'y', fs.clock - DAY_MS) // one fresh file keeps the folder
  fs.put(`${ROOT}/sessions/current/space.json`, '{}', old)
  expect(await sweepSessions(fs.io, ROOT, 'current')).toEqual(['old'])
  expect(fs.text(`${ROOT}/sessions/old/space.json`)).toBeUndefined()
  expect(fs.text(`${ROOT}/sessions/kept/space.json`)).toBe('{}')
  expect(fs.text(`${ROOT}/sessions/current/space.json`)).toBe('{}')
  expect(fs.text(`${ROOT}/.sweep`)).toBeDefined()
  fs.put(`${ROOT}/sessions/later/space.json`, '{}', old)
  fs.clock += DAY_MS - 1
  expect(await sweepSessions(fs.io, ROOT, 'current')).toEqual([]) // not twice a day
  fs.clock += 2
  expect(await sweepSessions(fs.io, ROOT, 'current')).toEqual(['later'])
  // a failure is a debug line with its label, and the sweep goes on (ERR-01)
  fs.clock += DAY_MS
  const stale = fs.clock - (SESSION_KEEP_DAYS + 1) * DAY_MS
  fs.put(`${ROOT}/sessions/a/space.json`, '{}', stale)
  fs.put(`${ROOT}/sessions/b/space.json`, '{}', stale)
  const remove = fs.io.remove
  fs.io.remove = async path => {
    if (path.endsWith('/a')) throw new Error('permission denied')
    return remove(path)
  }
  expect(await sweepSessions(fs.io, ROOT, 'current')).toEqual(['b'])
  expect(fs.debug).toEqual(['named-values: sweep: a: permission denied'])
})
