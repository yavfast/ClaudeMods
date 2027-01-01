// [PL_MAIL_P2] [SP_MAIL_05_01] [SP_MAIL_05_04] Pattern and Declaration.

import { expect, test } from 'claude-code/testing'
import { declarationNews, declarationReader, matchPattern, parseDeclaration, patternActs, todoPathAllowed } from '../hooks/declaration'
import { newBox } from '../hooks/store'
import { PATH_MAX } from '../hooks/texts'
import { FakeDisk, T0 } from './disk'

test('Pattern: `**`, `*` and a trailing slash match as the language says', () => {
  const yes: [string, string][] = [
    ['.dev_flow/todos/', '.dev_flow/todos/_index.md'], ['.dev_flow/todos/', '.dev_flow/todos/a/b.md'], ['docs/*.md', 'docs/a.md'], ['docs/*.md', 'docs/.md'],
    ['a/**/b', 'a/x/y/b'], ['a/**/b', 'a//b'], ['**', 'any/thing'], ['a?b', 'a?b'], ['todo.md', 'todo.md'],
  ]
  const no: [string, string][] = [
    ['.dev_flow/todos/', '.dev_flow/todos'], ['.dev_flow/todos/', 'x/.dev_flow/todos/a'], ['docs/*.md', 'docs/a/b.md'], ['docs/*.md', 'docs/a.mdx'],
    ['a/**/b', 'a/b'], ['a?b', 'axb'], ['todo.md', 'todo.md/x'],
  ]
  for (const [p, path] of yes) expect([p, path, matchPattern(p, path)]).toEqual([p, path, true])
  for (const [p, path] of no) expect([p, path, matchPattern(p, path)]).toEqual([p, path, false])
})

test('Pattern: empty, a leading slash, a `..` part and a backslash do not act; a path over PATH_MAX matches nothing', () => {
  for (const p of ['', '/abs/**', '../x', 'a/../b', 'a\\b', 'x'.repeat(201)]) expect([p, patternActs(p)]).toEqual([p, false])
  expect(patternActs('a..b/c')).toBe(true)
  expect(matchPattern('../**', '../x')).toBe(false)
  expect(matchPattern('**', 'a'.repeat(PATH_MAX))).toBe(true)
  expect(matchPattern('**', 'a'.repeat(PATH_MAX + 1))).toBe(false)
})

test('Declaration: the reading rule', () => {
  expect(parseDeclaration(null, 0)).toEqual({ kind: 'missing' })
  expect(parseDeclaration('{}', 2)).toEqual({ kind: 'ok', patterns: [] })
  expect(parseDeclaration('{"todoPaths": ["todo/", 7, "/abs", "../x", "notes.md"]}', 60)).toEqual({ kind: 'ok', patterns: ['todo/', 'notes.md'] })
  for (const text of ['{oops', '[]', '{"todoPaths": "todo/"}']) expect(parseDeclaration(text, text.length).kind).toBe('bad')
  expect(parseDeclaration('{}', 16_385).kind).toBe('bad')
})

test('Declaration: a file that is no JSON gives no paths and one news item per print of the file', async () => {
  const disk = new FakeDisk()
  const read = declarationReader(disk)
  expect(await read('/p')).toEqual({ patterns: [], bad: null })
  await disk.write('/p/.claude/agent-mail.json', '{oops')
  const first = await read('/p')
  expect(first.patterns).toEqual([])
  const noted = declarationNews(newBox('/p', T0), first.bad!, 'aaaaaaaaaaa1', T0)!
  expect([noted.item.kind, noted.item.state, noted.box.declarationSeen]).toEqual(['declaration', 'pending', first.bad!.print])
  expect(declarationNews(noted.box, (await read('/p')).bad!, 'aaaaaaaaaaa2', T0)).toBe(null)
  disk.t += 1000
  await disk.write('/p/.claude/agent-mail.json', '{"todoPaths": ["todo/"]}')
  expect(await read('/p')).toEqual({ patterns: ['todo/'], bad: null }) // a change acts from the next check
})

test('A todo path: under the root, by a declared pattern, never the declaration itself', () => {
  const patterns = ['todo/', '.claude/**']
  expect(todoPathAllowed(patterns, '/p', '/p/todo/list.md')).toBe(true)
  expect(todoPathAllowed(patterns, '/p', '/p/src/a.ts')).toBe(false)
  expect(todoPathAllowed(patterns, '/p', '/q/todo/list.md')).toBe(false)
  expect(todoPathAllowed(patterns, '/p', '/p2/todo/list.md')).toBe(false)
  expect(todoPathAllowed(patterns, '/p', '/p/.claude/other.json')).toBe(true)
  expect(todoPathAllowed(patterns, '/p', '/p/.claude/agent-mail.json')).toBe(false)
  expect(todoPathAllowed([], '/p', '/p/todo/list.md')).toBe(false)
})
