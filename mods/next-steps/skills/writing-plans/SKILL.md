---
name: writing-plans
description: Open before your first mcp__next-steps__plan call: when a script of tool calls pays off, the plan language and what differs from REPL, how the mod's steps and the returned text look, stops and permissions, with examples.
---

# Plans: tool calls with no model request between them

`mcp__next-steps__plan` takes a short script. The mod runs each tool call of the script as a step of your turn, with no model request in between: each step carries the text `next-steps: call N of your plan.`, and the `description` of a Bash, PowerShell or Agent call reads `next-steps call N: <your description>`, or `next-steps call N of the plan` when the call gives none (every `` $`…` `` call). These calls are the mod's, made for your plan: do not repeat them. What the script returns or logs comes with the result of its last call (with the plan's own result when it made no call). The gain is time and requests (about 2 s per step saved), not tokens. When to use it is yours to decide.

## When a plan pays off

- A chain across tools whose next call follows a rule you can write now: edit, build, tests.
- The same change in many files.
- Search output to filter or count before you read it.
- A check after an action.

A long plan costs more: between the mod's steps no request is made, so no prompt-cache mark is written, and after a long plan the next request writes the whole conversation to the cache again (on sonnet 5.5 about $4 per million tokens of it, some 40 times a cache read). In our runs plans of six calls or fewer kept the cache and plans of eight or more did not; the count depends on what the host and plugins add after each result. Weigh the seconds a long plan saves against that price.

Not worth it when the next call needs your judgement of a result's content (read it, then decide), or when one shell command with `&&` already makes the chain.

## The language

A subset of Code Mode's JavaScript: the body of an async function, `await` at the top level, a top-level `return` ends the plan with its value (else the value of its last statement when that is an expression statement, otherwise nothing). There are `const`, `let`, functions (async and arrow too), destructuring, `if`, `for`, `for…of`, `for…in`, `while`, `try`/`catch`, template strings, regular expressions, `Map`, `Set`, `JSON`, `Math`, `Object.keys`, `Array.from`, `Promise.all`, and the usual string and array methods. Not there: classes, generators, `this`, `var`, `switch`, labels, `Date`, timers, `fetch`, `require`, bitwise operators, methods in object literals (`{ f() {} }`), tagged templates other than `$`. A name outside the language throws `<name> is not in the plan language`.

Calls:

- `tools.Name(input)` (or `tools["Name"]`) calls a tool of this session and gives a Receipt `{ text, isError, result }`: `text` as you would read it, `result` the tool's structured result or null. A tool's own error does not throw: check `isError`. A tool the session does not list stops the plan: main sessions of recent hosts often have no `Grep` or `Glob` (search through Bash).
- `` $`command ${x}` `` (or `$(commandString, timeoutMs)`) calls Bash and gives `{ stdout, exitCode }` with `.text()`, `.lines()`, `.json()`. `stdout` holds stderr too. A nonzero exit throws ShellError (with `stdout` and `exitCode`) unless you add `.nothrow()`; exit 1 of `grep`, `rg`, `find`, `diff`, `test`, `git diff` and `git grep` is a result, not an error. `.timeout(ms)` sets the call's timeout.
- `file(path).text()`, `.lines()`, `.json()` call Read; a relative path is taken from the project root.
- `log(...)` and `console.log(...)` add a line to the returned text; `preview(value, n)` gives the first `n` characters of a value on one line.

A call starts when its expression is evaluated, not at `await`; each call is still its own step, in order. `await Promise.all(files.map(f => file(f).text()))` reads several files in one plan.

## What differs from REPL

If you know Code Mode's `REPL`, these differ:

- `tools.Name` gives a Receipt; there are no `edit`, `write`, `sleep`, `searchTools`, `describeTool` or `running`: change files with `tools.Edit` and `tools.Write`.
- `$` has no `cwd()` or `env()`; its output has no separate `stderr`, `output`, `truncated` or `running`; without `.timeout()` the Bash tool's default timeout holds.
- `log` and `console.log` reach you in the returned text.
- A relative `file()` path is taken from the project root, not the working folder, and `~` is not expanded. `file().text()` of a partly read file throws: use `tools.Read` with `offset` and `limit`.
- `.nothrow()`, `.timeout()`, `.text()` and the other `$` methods work only right after the `$`, before its step runs.
- Write `${x}` bare in `` $`…` ``: the mod quotes the value as one word, and inside quotes of your own that quoting no longer protects it (shell syntax in the value could run).
- `matchAll`, `keys`, `values` and `entries` give arrays.
- Calls that different async functions create between two results may run in another order than in REPL: order them with `await`. Functions that wait on each other throw instead of hanging.
- A failed step that asked the person, was denied, or had no permission verdict of the mod stops the plan even after the person said yes: `.nothrow()` and `catch` cover only steps that passed without asking.

## Stops

A refused step, a failed step whose verdict was not `allow` (see above), or a limit stops the plan past any `catch`; the returned text says where and why, and the rest of the plan does not run. Limits: 20000 characters of script, 50 calls, 10 minutes per plan, 1000 ms of the script's own work between two calls; the returned text is cut at 20000 characters, the log at 200 lines. Some stops leave no text: a message from the person, the person's "No" in a step's permission dialog (the turn ends too), the end of the turn, or a plugin above the mod that answered a call itself. Then the conversation holds the steps that ran: look at them before you go on.

## Permission

In auto mode the classifier judges the plan as a whole, before any step runs: a plan it refuses ran nothing, and the same plan may be refused once and allowed another time. Do not write a plan to go around the person's rules. Each step still passes the person's rules under its own tool's name.

## Named values

With the `named-values` mod, write a hidden value's reference in a script with a doubled mark, `※※name`: the script then holds `※name`, and the mod puts the value into the step's call, not into the script.

## Code Mode

If you have the `REPL` tool, write the same script for `REPL` instead. Once you have called `REPL`, `mcp__next-steps__plan` refuses.

## Examples

Build, then tests; only the tail of a failure comes back:

```js
const build = await $`npm run build`.nothrow()
if (build.exitCode !== 0) return { failed: 'build', tail: build.lines().slice(-30) }
const test = await $`npm test`.nothrow()
if (test.exitCode !== 0) return { failed: 'test', tail: test.lines().slice(-40) }
return 'build and tests pass'
```

The same edit in every file that holds a name (absolute paths, as Edit wants them):

```js
const files = await $`grep -rlF 'oldName(' "$PWD/src"`.lines()
const failed = []
for (const f of files) {
  await tools.Read({ file_path: f })
  const r = await tools.Edit({ file_path: f, old_string: 'oldName(', new_string: 'newName(', replace_all: true })
  if (r.isError) failed.push(`${f}: ${r.text}`)
}
return { changed: files.length - failed.length, failed }
```

Search output counted before you read any of it:

```js
const hits = await $`grep -rn 'TODO' src`.lines()
const count = new Map()
for (const h of hits) {
  const f = h.slice(0, h.indexOf(':'))
  count.set(f, (count.get(f) ?? 0) + 1)
}
return [...count.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10)
```

A check after an action:

```js
await $`npx prettier --write src/config.ts`
const diff = await $`git diff --stat`.text()
const tsc = await $`npx tsc --noEmit`.nothrow()
return { diff, types: tsc.exitCode === 0 ? 'ok' : tsc.lines().slice(0, 20) }
```
