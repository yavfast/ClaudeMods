# Named values: command templates

A command template is a value with parameters: a shell body you call by name with named values, so the person reads what runs and what each value means, and the values never become code. The tool is `mcp__named-values__values`.

## What a template is

- **Parts.** `params`: each a `name` (lowercase letters, digits, `_`), a one-line `description` and, when the call may leave it out, a `default`. `note`: what the template does, required. The content: the body, POSIX `sh` lines that read each parameter as `"$name"`.
- **Its help.** `list` shows `※PROJECT::deploy(target, file, note="none")`; `read` gives the help (the signature with the note, a line per parameter), then `runs:` and the body; a hidden template shows `runs: (hidden)`. The first prompt and a subagent's prompt list every template with its help and body.

## Call one

`※deploy(target=staging, file="$f", note=※release_note)`

- **Where.** Only in a Bash command, where a command may stand: alone, after `&&` or `;`, in a loop, a subshell or `$(…)`. Never in another tool's field, inside a value's content or a template's body, bare (`※deploy`) or with `@sh`; after a backquote in the command it is refused: use `$(…)`, or call the template before what brings the backquote. The place counts in the command as expanded: a reference without `@sh` pastes command text, and inside double quotes the quotes of `@sh` and of a call are text. Text before the call that leaves a quote, an unquoted heredoc or a substitution open, and a call as an argument of `eval`, `sh -c` or `ssh`, make its values run as code; after a value you have not seen (a hidden one), call the template first or in its own Bash command (a separate Bash call).
- **Parameters.** By name, in any order, separated by commas or blanks, over several lines too; a comma after the last is fine. `※deploy()` takes every default.
- **Values.** Text, with the shell's quotes and escapes: `msg='it'\''s'`, `msg="a, b"`, `dir=a\ b`; commas, parentheses and blanks belong to a quoted value. A shell variable (`"$f"`, `${f}`, `$1`) is left to the outer shell, expanded once when the command runs, as one word (write `${f}` when text follows it: the mod reads `$10` as `$1` and `0`); any other expansion (`$(…)`, `${f%.tgz}`, backquotes, `$@`) is refused: set a variable before the call (`d=$(date +%F); ※deploy(file="$d.tgz")`). A reference `※other` (with `※other«text»` as a fallback) gives that value's content. `※※` is a literal mark.
- **How it runs.** The mod puts `sh -c '<prelude><body>' deploy '<value>' …` in its place: each value is one argument, assigned to its variable before the body runs, so at such a place no character of a value runs as code. The call's exit code is the body's. A value starting with `-` reaches the body as is: the body puts `--` before it.

## Checked before it runs

Every check runs before anything runs; a refusal of a template's call ends with `Help:` and its help (a value without parameters has none).

| Refusal | Fix |
|---------|-----|
| `NV_BAD_CALL (unknown parameter …; missing …; given twice …)` | the names of the help |
| `NV_BAD_CALL (… is a command template, not a value of …)` | a value, not a template |
| `NV_BAD_CALL (a value of … takes no @sh …)` | drop `@sh`: a value is data already |
| `NV_BAD_CALL (a command template is called only in a Bash command)` | move the call into Bash's command |
| `NV_BAD_CALL (called inside the content of …)` | call it in the command itself |
| `NV_BAD_CALL (a command template is called as …(param=value, …), without @sh)` | add the parameter list |
| `NV_BAD_CALL (not a command template: it takes no parameter list)` | the value has no parameters: use it as a reference |
| `NV_BAD_CALL (no closing ' in …)`, `(no closing ))`, `(expected name=value at …)` | close the quote or the list |
| `NV_BAD_CALL (a value of … takes only a shell variable …)` | set the variable before the call |
| `NV_BAD_CALL (… not called after a backquote …)` | write `$(…)` instead, or call the template before what brings the backquote |
| `NV_UNKNOWN_NAME` on a value | `list` names, or a fallback |

## Scenarios

**Call one from its help.** The person keeps `※PROJECT::deploy`; its help is in the first prompt, or `mcp__named-values__values` with `{"op": "read", "name": "deploy"}`. Bash `※deploy(target=staging, file=dist/app.tgz)`. You see the body's output.

**In a loop.** Bash `for f in dist/*.tgz; do ※deploy(target=staging, file="$f") || break; done`: the shell gives `$f` its value at each turn, one word each time.

**A value by name.** Bash `※deploy(target=※staging_host, file=dist/app.tgz)`: the content of `staging_host` goes in as one argument, a hidden one too; the result masks it.

**Fix a refused call.** Bash `※deploy(host=staging)` is refused before it runs:
`named-values: refused before running: ※deploy(…): NV_BAD_CALL at ※PROJECT::deploy (unknown parameter host; missing target, file). …`, then `Help:` and the lines of the help. Call again by the help: `※deploy(target=staging, file=dist/app.tgz)`.

**Write one when the person asks.** Agree the parameters and what the body does, then:
`mcp__named-values__values` with `{"op": "write", "name": "deploy", "space": "PROJECT", "readonly": true, "note": "Checks a release file, then uploads it", "params": [{"name": "target", "description": "host: staging or prod"}, {"name": "file", "description": "the release file"}, {"name": "note", "description": "note attached to the upload", "default": "none"}], "value": "test -f \"$file\" || exit 1\nscp -- \"$file\" \"$target\":/srv/releases/"}`.
Read each parameter in double quotes, put `--` before values a command could take for options, keep it read-only once checked. A write off the rules is `NV_BAD_PARAMS` with the rule. A write without `params` keeps the template's parameters (its answer names them); `"params": []` makes it a plain value.

## What the person sees

- **A log line** under the call before it runs: the call as you wrote it, each value on its own line (hidden content as its reference), `(sh runs the body below; each value is one argument)` and the body.
- **The dialog** of the person's own ask rule shows the full `sh -c …` command, hidden values too; a deny rule sees only `sh`, not the body's commands.
