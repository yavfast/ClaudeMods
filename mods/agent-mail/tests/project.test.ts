// [PL_MAIL_P2] [SP_MAIL_05_01] Key and ResolveProject.

import { expect, test } from 'claude-code/testing'
import { keyOf, resolveProject, type ResolveIO, shortName } from '../hooks/project'

/** `folders`: the path as asked → its canonical form. */
const io = (folders: Record<string, string>, known: string[]): ResolveIO => ({
  folder: async path => folders[path] ?? null,
  known: async () => known,
})

test('Key: two projects with one folder name get two keys and one short name', () => {
  expect(keyOf('/a/app')).not.toBe(keyOf('/b/app'))
  expect([shortName('/a/app'), shortName('/b/app')]).toEqual(['app', 'app'])
  expect(keyOf('/a/app')).toMatch(/^app-[0-9a-f]{8}$/)
  expect(keyOf(`/x/мій проєкт ${'n'.repeat(60)}`)).toMatch(/^[A-Za-z0-9._-]{40}-[0-9a-f]{8}$/)
})

test('ResolveProject: a short name of two projects is AMBIGUOUS with both paths; of one it is the project; of none NO_PROJECT', async () => {
  const known = ['/a/app', '/b/app', '/a/app', '/c/lib']
  expect(await resolveProject(io({}, known), 'app', '/me')).toEqual({ ok: false, code: 'AMBIGUOUS', candidates: ['/a/app', '/b/app'] })
  expect(await resolveProject(io({}, known), 'lib', '/me')).toEqual({ ok: true, project: '/c/lib' })
  expect(await resolveProject(io({}, known), 'none', '/me')).toEqual({ ok: false, code: 'NO_PROJECT' })
})

test('ResolveProject: a folder no session ran in is a project; a path of a file is NO_PROJECT', async () => {
  const resolve = io({ '/p/new': '/p/new', '/me/../sib/': '/sib' }, [])
  expect(await resolveProject(resolve, '/p/new', '/me')).toEqual({ ok: true, project: '/p/new' })
  expect(await resolveProject(resolve, '../sib/', '/me')).toEqual({ ok: true, project: '/sib' }) // a relative path goes from the own project
  expect(await resolveProject(resolve, '/p/new/file.txt', '/me')).toEqual({ ok: false, code: 'NO_PROJECT' })
})
