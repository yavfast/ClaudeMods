// [PL_MAIL_P2] [SP_MAIL_05_02] [SP_MAIL_05_04] The mailbox lock: abandoned, busy, and never two at once in a process.

import { expect, test } from 'claude-code/testing'
import { boxLocks, LOCK_DIR } from '../hooks/lock'
import { LOCK_STALE_MS, LOCK_WAIT_MS } from '../hooks/texts'
import { FakeDisk, T0 } from './disk'

test('An abandoned lock, older than LOCK_STALE_MS, is taken; the work runs and the lock is released', async () => {
  const disk = new FakeDisk()
  disk.folders.set(`/r/a/${LOCK_DIR}`, T0 - LOCK_STALE_MS)
  const r = await boxLocks(disk).within('/r/a', 's1', async () => 7)
  expect(r).toEqual({ ok: true, value: 7 })
  expect([...disk.folders.keys()]).toEqual([])
})

test('A lock somebody holds is not taken: busy after LOCK_WAIT_MS, and the work did not run', async () => {
  const disk = new FakeDisk()
  disk.folders.set(`/r/a/${LOCK_DIR}`, T0 - 1000)
  let ran = false
  const r = await boxLocks(disk).within('/r/a', 's1', async () => (ran = true))
  expect([r, ran]).toEqual([{ ok: false, reason: 'busy' }, false])
  expect(disk.t - T0).toBeGreaterThanOrEqual(LOCK_WAIT_MS)
  expect(disk.folders.has(`/r/a/${LOCK_DIR}`)).toBe(true)
})

test('A lock released within the wait is taken', async () => {
  const disk = new FakeDisk()
  disk.folders.set(`/r/a/${LOCK_DIR}`, T0)
  const sleep = disk.sleep
  disk.sleep = async ms => {
    await sleep(ms)
    if (disk.t - T0 >= 500) disk.folders.delete(`/r/a/${LOCK_DIR}`)
  }
  expect(await boxLocks(disk).within('/r/a', 's1', async () => 'ok')).toEqual({ ok: true, value: 'ok' })
})

test('The wait is counted from the call: two works queued on a held lock are both busy within one LOCK_WAIT_MS', async () => {
  const disk = new FakeDisk()
  disk.folders.set(`/r/a/${LOCK_DIR}`, T0)
  const locks = boxLocks(disk)
  const results = await Promise.all([locks.within('/r/a', 's', async () => 1), locks.within('/r/a', 's', async () => 2)])
  expect(results.map(r => r.ok)).toEqual([false, false])
  expect(disk.t - T0).toBeLessThan(LOCK_WAIT_MS + 1000)
})

test('One process never holds two mailbox locks: work on two mailboxes runs one after the other, and a failure releases', async () => {
  const disk = new FakeDisk()
  const locks = boxLocks(disk)
  let held = 0
  let most = 0
  const work = (fail: boolean) => async () => {
    most = Math.max(most, ++held)
    await Promise.resolve()
    await Promise.resolve()
    held--
    if (fail) throw new Error('boom')
    return true
  }
  const results = await Promise.allSettled([locks.within('/r/a', 's', work(false)), locks.within('/r/b', 's', work(true)), locks.within('/r/a', 's', work(false))])
  expect(results.map(r => r.status)).toEqual(['fulfilled', 'rejected', 'fulfilled'])
  expect(most).toBe(1)
  expect(disk.events).toEqual(['lock /r/a/box.lock', 'unlock /r/a/box.lock', 'lock /r/b/box.lock', 'unlock /r/b/box.lock', 'lock /r/a/box.lock', 'unlock /r/a/box.lock'])
})
