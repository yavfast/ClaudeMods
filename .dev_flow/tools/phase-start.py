#!/usr/bin/env python3
# dev-flow:tool-contract v1
# name: phase-start
# purpose: Print the project facts of phase start checklist items 1, 2, 4, 6, 7 and the fields of the start record in one run
# kind: operation
# range_of_use:
#   - {case: continuing-task, description: "a task id is given: its dashboard row and task file facts; the upstream look is skipped"}
#   - {case: new-task, description: "no task id: the upstream look fetches the branch's upstream and reports incoming, overlap and unpushed"}
#   - {case: no-upstream, description: "a git directory whose current branch has no upstream: the look reports none"}
#   - {case: detached-head, description: "a git directory with no branch checked out: the look reports none"}
#   - {case: linked-worktree, description: "the git directory is a linked worktree's .git file: facts as for a directory; the fetch writes in the main repository's git directory"}
#   - {case: fetch-failed, description: "the upstream fetch fails: the look reports the failure and the last fetched state"}
#   - {case: relevant-set, description: "touched paths given: rules, skills and tools matched by path globs and by phase"}
#   - {case: phase-only, description: "no paths: rules, skills and tools matched by the phase and the always-on selectors"}
#   - {case: no-catalogue, description: "a project with no .dev_flow/ and no git: every catalogue fact is none"}
#   - {case: unparsable-index, description: "an index that does not parse as YAML: its fact is not established, the others print"}
#   - {case: profile-unprotected, description: "a profile store git does not ignore: reported, values never printed"}
#   - {case: seeds, description: "the skill's shipped cards against the project's router"}
# not_for:
#   - "choosing the role style"
#   - "reading the phase file"
#   - "deciding trust in a tool"
#   - "judging a gate"
#   - "writing the task file, the dashboard or the catalog"
# applies_to: {paths: [], phases: []}
# limits:
#   - "facts as of the run; a file changed after it is not seen"
#   - "reads only the files the phase start checklist names; prints no profile value, so the chat language a profile records is the agent's to read"
#   - "skills with no applies_to on their entry or domain are matched by topic, which is the agent's judgement: they are listed with their topics, never chosen"
#   - "the machine's git configuration applies (excludes, credential helpers, core.sshCommand, core.alternateRefsCommand, proxies, http.sslCAInfo); the caller's environment reaches git only through the allow-list in behavior, so a CA given only by the caller's GIT_SSL_CAINFO is not seen"
#   - "phase- or condition-scoped style profiles are named, never resolved: which of them applies is the agent's to decide"
#   - "the upstream fetch needs the network and the remote's credentials without a prompt; a failed fetch reports the last fetched state"
#   - "with no upstream input the fetch follows the remote's configured refspecs: a refspec that maps outside refs/remotes/ writes there"
#   - "the 30-second fetch stop and the missing-YAML-parser exit are not pinned by a sample"
#   - "code the interpreter runs at its own start-up, before the realization's first line (a Python user site .pth file, a sitecustomize or usercustomize module on PYTHONPATH), is outside the module-path rule"
# inputs:
#   - {name: root, type: path, required: true, description: "project root"}
#   - {name: skill, type: path, required: true, description: "dev-flow skill root; holds SKILL.md"}
#   - {name: phase, type: enum, required: true, values: [onboard, research, concept, spec, plan, implement, test, review, verify, propagate, fix, rule, skill, tool, ask, todo, do, subtask, status, audit, adopt], description: "the starting phase"}
#   - {name: key, type: string, required: false, description: "step key of the phase, e.g. analysis for fix; printed in the start fields only"}
#   - {name: paths, type: string, required: false, description: "project-relative paths the phase touches, comma-separated (a string, never resolved against the caller's directory); a directory ends with /"}
#   - {name: task, type: string, required: false, description: "id of the continued task, ^task_[A-Za-z0-9_-]+$ (another value prints task: ? not a task id); absent = a new task"}
#   - {name: git_dir, type: path, required: false, description: "git directory, or a linked worktree's or submodule's .git file; absent = <root>/.git"}
#   - {name: upstream, type: path, required: false, description: "a repository to fetch from in place of the upstream remote's URL (samples)"}
# invocation: [python3, .dev_flow/tools/phase-start.py, '{root}', '{skill}', '--phase={phase}', '--key={key}', '--paths={paths}', '--task={task}', '--git-dir={git_dir}', '--upstream={upstream}']
# output:
#   format: lines
#   shape: "one fact per line, `<key>: <value>`, keys tasks, task, upstream, rules, skills, tools, budget, styles, profile, docs, seeds, start in this order"
#   size_class: small
# behavior: >
#   Exit 2 with `cannot-decide: <reason>` on stderr and nothing on stdout when, checked in this order: root is not
#   a directory (`root is not a directory`); skill holds no SKILL.md (`skill root holds no SKILL.md`); phase is not
#   one of the enum values (`unknown phase <phase>`); no YAML parser is available to the realization (`no YAML
#   parser`). A usage error (an unknown, value-less or repeated option; not exactly two positional arguments; no
#   --phase) prints a usage line on stderr and exits 3. Otherwise print the twelve lines below, in order, and exit
#   0; an error outside the facts exits 3 with `phase-start: failure: <error type>: <message>` on stderr. The
#   realization loads no code from the directory it lies in or from the working directory, so a sibling file never
#   shadows a module it uses: before any import it removes from its module path every entry that came from
#   PYTHONPATH (or its equivalent) and every entry that resolves to its own directory or to the working directory
#   (an empty entry, `.`).
#
#   Grammar of every line: `<key>: <value>`; a list value joins its elements with `; `, fields inside an element
#   with ` · `; `—` means none; `? <reason>` means the fact was not established — the agent answers that item by
#   hand. A failure to read or parse one source never stops the others; an unexpected error inside one fact prints
#   `? <error type>: <message>` as that fact. A value taken from a file, from git's output or from an input (a
#   cell, a heading, a status, a Next text, a name, a summary, a stamp, a path, a stderr line, the task and key
#   inputs) is copied as found, never interpreted, except that each line break becomes a space, every `;` is
#   written `,` and every `·` is written `-`, so a copied value never splits an element or a field — a value
#   ending in `;` or ` ·` would otherwise join the next separator. Paths below are relative to root. A file is read as UTF-8, a leading byte-order mark
#   dropped and an invalid byte replaced; a line ends at \r\n, \r or \n. An optional input given empty counts as
#   omitted. paths is split at `,`, each element trimmed, empty elements dropped, never normalized.
#
#   GIT. The git directory is git_dir when given, else <root>/.git; it is used only when that path exists — a
#   directory, or the `.git` file of a linked worktree or submodule, which git follows — and the tool never
#   searches parent directories. No git directory → "no git". Every git command runs from root as
#   `git -c core.hooksPath=<the null device> -c core.fsmonitor=false --git-dir=<git dir> --work-tree=<root> …`,
#   in a child environment of only: the caller's `PATH`, `HOME` and `XDG_CONFIG_HOME`, those that are set (the
#   fetch adds more, below); `LC_ALL=C`, `GIT_TERMINAL_PROMPT=0`, `GIT_ASKPASS` empty, `GIT_TRACE2=0`,
#   `GIT_TRACE2_EVENT=0`, `GIT_TRACE2_PERF=0`; and `hook.<name>.enabled=false` for each name the configuration
#   gives a `hook.<name>.*` key (the names from `config -z --name-only --get-regexp ^hook\.`, run first under
#   the same rules), passed as `GIT_CONFIG_COUNT`, `GIT_CONFIG_KEY_<n>`, `GIT_CONFIG_VALUE_<n>` — never as `-c`,
#   which splits a name holding `=` at its first `=`. No other caller variable reaches git — `GIT_*` and
#   `SSH_ASKPASS` included: no hook of any kind runs, no fsmonitor starts, no trace is written, no prompt program
#   runs and git's messages are not translated, while the machine's and the repository's git configuration apply
#   (`HOME` and `XDG_CONFIG_HOME` are read by git). No git command of the tool runs inside a submodule. A list of paths from git is read NUL-separated (`-z`), so a path outside ASCII compares and
#   prints as written. A
#   git command a fact needs that exits non-zero → `? git <subcommand> failed: <its first non-empty stderr line,
#   else exit <code>>` as that fact.
#
#   tasks — the rows of the table under `## Active Tasks` in .dev_flow/active_context.md, in file order, each
#   `<task id> · <phase> · <status> · <contributors> · <updated>`: the task id is the link text of the first
#   cell (`[task_X](…)` → `task_X`; a cell with no link → the cell trimmed), the other fields are cells 2–5
#   trimmed, a missing or empty cell `—`. File or section absent → `—`.
#
#   task — no task input → `—`. A task input that does not match `^task_[A-Za-z0-9_-]+$` → `? not a task id
#   <value>`, and no file is read for it. Else read .dev_flow/tasks/<task>.md; missing → `? no task file
#   <task>.md`. Print `<task> · status <s> · phase <p> · stage <g> · style <y> · autonomy <a> · next <n>`: s from
#   the header line `> **Status:** …`, a from `> **Autonomy:** …`, p, g, y from the rows `**Pipeline phase**`,
#   `**Stage**`, `**Role style**` of the `## Current Work Item` table — each the first backtick-quoted token of the
#   value, else the value trimmed, `—` when the line or row is missing; n is the text after `**Next:** ` on the
#   first Next line of the last `### Subtask:` block whose `> Author:` line does not carry `Status: \`done\`` (a
#   block ends at the next heading of level 1–3; a block with no Author line counts as not done), trimmed; none →
#   `—`.
#
#   upstream — task input given, valid or not → `skipped (continuing task)`. No git → `none (not a git
#   repository)`. Current branch from `symbolic-ref -q --short HEAD`; none → `none (detached HEAD)`. Upstream from
#   `rev-parse --abbrev-ref --symbolic-full-name @{u}`; none → `none (no upstream)`. <remote> is the value of
#   `config branch.<branch>.remote`. Fetch: git older than 2.29 (the first `<major>.<minor>` of `git --version`)
#   → no fetch, and the fetch counts as failed with the reason `git older than 2.29`. Else run
#   `-c fetch.writeCommitGraph=false -c fetch.bundleURI= fetch -q --no-tags --no-prune --no-prune-tags
#   --no-recurse-submodules --no-write-fetch-head --no-auto-maintenance`, then, when the repository is local,
#   `--upload-pack=git -c uploadpack.packObjectsHook=env upload-pack` (so a configured pack-objects hook does not
#   run), then `--end-of-options`, then `<upstream> +refs/heads/*:refs/remotes/<remote>/*` when the upstream input
#   is given, else `<remote>`; the fetch's environment adds `GIT_SSH_COMMAND=<ssh> -o BatchMode=yes`, <ssh> being
#   the value of `config core.sshCommand`, else `ssh`, and passes on, when the caller has them set, `SSH_AUTH_SOCK`
#   (ssh), `http_proxy`, `https_proxy`, `all_proxy`, `no_proxy` and their upper-case forms, and
#   `DBUS_SESSION_BUS_ADDRESS`, `XDG_RUNTIME_DIR`, `XDG_CACHE_HOME`, `SSL_CERT_FILE`, `SSL_CERT_DIR` (credential
#   helpers and a custom CA). The repository — the upstream input, else the URL
#   `ls-remote --get-url --end-of-options <remote>` prints — is local when it is a `file://` URL or a path: no
#   `<scheme>://`, and no `:` or a `/` before its first `:` (`host:path` is a remote). The fetch therefore writes
#   only in the common git directory (`rev-parse
#   --git-common-dir`: the git directory, or the main repository's for a linked worktree): the remote-tracking refs
#   (under `reftable/` in a reftable repository), their reflog when the repository keeps one, and the fetched
#   objects — no tag, no FETCH_HEAD, no pruned ref, no packed-refs rewrite, no submodule, no commit-graph, no
#   maintenance. The fetch gets 30 seconds; past
#   that its process group is stopped (SIGTERM, SIGKILL 5 seconds later) and it counts as failed with the reason
#   `timeout after 30 s`; any other failure's reason is the fetch's first non-empty stderr line, else `exit
#   <code>`. Then N = `rev-list --count HEAD..@{u}`, the incoming files = `diff -z --name-only HEAD...@{u}` in
#   git's order, M = `rev-list --count @{u}..HEAD`. With paths given, the task's files are the incoming files equal
#   to a path or lying under a path ending in `/`; the value is
#   `<N> incoming (<K> touch the task: <files joined by ", " or —>) · <M> unpushed`; without paths it is
#   `<N> incoming (task files unknown: <commits joined by ", " or —>) · <M> unpushed`, one commit element per
#   incoming commit, newest first, `<short hash> <file count> files`, the files from `log --no-mailmap -z
#   --name-only --diff-merges=first-parent HEAD..@{u}` (a merge counted against its first parent). When M > 0
#   append ` (oldest <age>)`, the age of the oldest outgoing commit's committer date (`log --no-mailmap
#   --format=%ct @{u}..HEAD`) as `<d>d`, `<h>h` or `<m>m`, rounded down; a date in the future → `0m`. Every `log`
#   runs with `--no-mailmap`, so no .mailmap is read. A failed fetch prefixes the value with
#   `? fetch failed: <reason> — last fetched state: `.
#
#   rules — .dev_flow/rules/_index.yaml absent → `—`; not YAML, or YAML that is not a mapping → `? unparsable
#   .dev_flow/rules/_index.yaml`. The relevant set of Knowledge Scaling's activation protocol: a category selector
#   is its `applies_to`, absent or null = always-on; a rule entry with `moved_to` is skipped; a rule's selector is
#   its own `applies_to`, else its category's. A selector matches when it is always-on, or the phase is in its
#   `phases`, or one of its `paths` globs covers one of the input paths (`**` = zero or more segments, `*`, `?` and
#   `[…]` inside one segment; a path ending in `/` names a directory and is covered by a glob whose text before
#   its first `*`, `?` or `[` starts with that path, or is a prefix of it ending at a `/`, or is empty while the
#   glob holds a `/` or `**`); a selector that is not a mapping matches nothing. Each matched rule:
#   `<name> · <severity> · <summary> · <category file>#<name>`, ordered must, should, prefer, any other severity
#   after prefer, then index order. No match → `—`.
#
#   skills — .dev_flow/skills/_index.yaml absent → `—`; not YAML or not a mapping → `? unparsable
#   .dev_flow/skills/_index.yaml`. For each domain (`path`; one without a trailing `/` gets one) read
#   .dev_flow/skills/<path>_index.yaml (missing, not YAML or not a mapping → that domain's element is
#   `? <path>_index.yaml unreadable`) and each skill entry. A domain path, or an entry `file`, that is absolute by
#   the running platform's rule or holds a `..` segment between `/` → `? <path> outside .dev_flow/skills/` (for an
#   entry <path> is the domain path joined with the file), and nothing under it is read; any other path, `c:ops/`
#   on a POSIX platform among them, lies inside. An entry's selector is its own `applies_to`, else its domain's (the
#   domain index's own `applies_to`, else the `domains` entry's), else none. An entry with a selector is printed
#   only when the selector matches (as for rules): `<path><file> · <skill> · <freshness>`. An entry with no
#   selector is printed with its topics, for the agent's topic match: `<path><file> · <skill> · <freshness> ·
#   topics <topics joined by ", ">`. An entry outside the directory prints its `? … outside` element in the place
#   its element would take. freshness comes from the YAML front matter of the skill file (the lines between a
#   first line `---` and the next `---` or `...`): `freshness.state` and `freshness.written_against` →
#   `<state> <written_against>`, either one missing → `—` for it; no or unparsable front matter, or a freshness
#   with neither field → `no stamp`; file missing or unreadable → `missing`. Order: selector-matched entries, then
#   topic entries, each in index order, then the elements of unreadable domains and of domains outside the
#   directory, in index order. None → `—`.
#
#   tools — .dev_flow/tools/_index.yaml absent → `—`; not YAML or not a mapping → `? unparsable
#   .dev_flow/tools/_index.yaml`. Each entry of `tools` whose `state` is not `retired` and whose `applies_to`
#   matches (absent or null = always-on): `<name> · <when_to_use> · <run joined by spaces> · <state, else the
#   regime, else —>`, in index order. None → `—`.
#
#   budget — n = the number of rule elements, selector-matched skill elements (a `?` element not counted) and tool
#   elements printed above. The budget is the first integer in the value cell of the `activation_budget` row of
#   the Thresholds table in <skill>/references/docs-scaling.md; file, row or integer missing → `no budget set`.
#   Else value `<n> of <budget>`, or `over — knowledge-overload phase=<phase> n=<n>` when n exceeds it.
#
#   styles — .dev_flow/output_styles.md absent → `absent`. A profile is a `## Profile: <name>` section, ending at
#   the next level-1 or level-2 heading; its register is the first run of letters after `**Applies to:**`,
#   lowercased; a profile whose `**Applies to:**` line holds `phases:` or `when:` is narrower, the others are base
#   profiles. Value `present · documentation <l> · chat <l>`: per register the first base profile gives the
#   language — the first capitalized word (a run of letters whose first letter is upper case), other than the
#   line's first word, of its first directive line (`- …`) containing `language` in any case; none → `—`. When a
#   narrower profile exists, append ` · narrower <names joined by ", ">` in file order; a narrower profile is named,
#   never resolved.
#
#   profile — .dev_flow/profile/ absent → `absent`. Else `<files> · ignored <yes|no|no git> · <entries>`: files =
#   the names of user.md and environment.md that exist, joined by ", "; ignored = `check-ignore -q
#   .dev_flow/profile/` exit 0 → yes, 1 → no, other → `? <its first non-empty stderr line, else exit <code>>`; no
#   git → `no git`. Entries, joined by ", ": per `## <category>` section (a `#` heading ends it; lines before the
#   first section are not entries), `<category> consent <value>` for a `> **Consent:** <value> — …` line (the
#   value is the text before ` — `), and per bullet "- `<key>` — …" `<category>/<key> <state>` with the bullet's
#   last `state: <state>` field, else `—`. Never a value.
#
#   docs — `_index <yes|no> · _glossary <yes|no> · _framework <yes|no>` for docs/_index.md, docs/_glossary.md,
#   docs/_framework.md.
#
#   seeds — <skill>/tools/_index.yaml absent → `—`; not YAML or not a mapping → `? unparsable shipped index`. Per
#   entry of `shipped_cards`, in name order: `<name> <router state or absent> seeded v<seeded_from.version or —> /
#   shipped v<version>`, the router being .dev_flow/tools/_index.yaml (absent or unparsable = no entries; an
#   entry's state as in tools).
#
#   start — `rules <category>: <names joined by ", ">; … · skills <path><file> (<state or no stamp>), … · tools
#   <name> (<state>), … · stage <g>` from the rules, the selector-matched skills and the tools printed above, the
#   categories in order of their first rule printed, and the task's stage (`—` with no task input, `?` when the
#   task fact was not established); an empty part reads `rules —`, `skills —`, `tools —`, a part whose fact was
#   not established `rules ?`, `skills ?`, `tools ?`. With the key input, the value starts `phase <phase>:<key> · `.
# effects:
#   reads: ["{root}/.dev_flow/**", "{root}/docs/_index.md", "{root}/docs/_glossary.md", "{root}/docs/_framework.md", "{skill}/SKILL.md", "{skill}/tools/_index.yaml", "{skill}/references/docs-scaling.md", "the git directory and, for a .git file, the common git directory", "the git configuration, ignore and attributes files git reads: the system and global configuration (~/.gitconfig, $XDG_CONFIG_HOME/git/config), the repository's, $XDG_CONFIG_HOME/git/ignore or ~/.config/git/ignore, the file core.excludesFile names, the .gitignore files under {root}; a local upstream's pack-objects reads the system and XDG attributes files"]
#   writes: ["<common git dir>/refs/remotes/** — new task only; <common git dir> = rev-parse --git-common-dir: the git directory, or the main repository's for a linked worktree", "<common git dir>/reftable/** — in place of refs/ in a reftable repository", "<common git dir>/logs/refs/remotes/** — when the repository keeps reflogs", "<common git dir>/objects/**"]
#   network: ["the remote of the current branch's upstream — new task only"]
#   env: [PATH, HOME, XDG_CONFIG_HOME, SSH_AUTH_SOCK, http_proxy, https_proxy, all_proxy, no_proxy, HTTP_PROXY, HTTPS_PROXY, ALL_PROXY, NO_PROXY, DBUS_SESSION_BUS_ADDRESS, XDG_RUNTIME_DIR, XDG_CACHE_HOME, SSL_CERT_FILE, SSL_CERT_DIR]
#   replay_input: upstream
# environment: {platforms: [linux], requires: [{program: python3, version_cmd: [python3, --version]}, {program: git, version_cmd: [git, --version]}, {program: pyyaml, version_cmd: [python3, -I, -c, "import yaml; print(yaml.__version__)"]}]}
# provenance: {task: task_20261122_194700_tool-findings-fix.md, promoted: 2026-11-22}
# dev-flow:end
"""phase-start: the project facts of the dev-flow phase start checklist in one run.

Seeded from the dev-flow shipped card phase-start v2; the header contract above is the
card's contract plus this machine's environment and the invocation prefix.
"""
import sys


def _strip_module_path():
    # Before any other import: drop PYTHONPATH entries and entries that resolve to this
    # file's directory or to the working directory, so no sibling file shadows a module.
    import os  # frozen/builtin at start-up: no path search
    raw_pp = os.environ.get('PYTHONPATH')
    pp = raw_pp.split(os.pathsep) if raw_pp is not None else []

    def real(entry):
        try:
            return os.path.realpath(entry if entry else os.curdir)
        except Exception:
            return None

    bad_raw = set(pp)
    bad_real = {r for r in (real(e) for e in pp) if r}
    try:
        here = real(os.path.dirname(os.path.abspath(__file__)))
    except Exception:
        here = None
    try:
        cwd = real(os.getcwd())
    except Exception:
        cwd = None
    keep = []
    for entry in sys.path:
        r = real(entry)
        if entry in ('', '.') or entry in bad_raw:
            continue
        if r is not None and (r in bad_real or r == here or r == cwd):
            continue
        keep.append(entry)
    sys.path[:] = keep


_strip_module_path()

import fnmatch  # noqa: E402
import os  # noqa: E402
import re  # noqa: E402
import signal  # noqa: E402
import subprocess  # noqa: E402
import time  # noqa: E402

PHASES = ('onboard', 'research', 'concept', 'spec', 'plan', 'implement', 'test', 'review', 'verify',
          'propagate', 'fix', 'rule', 'skill', 'tool', 'ask', 'todo', 'do', 'subtask', 'status', 'audit',
          'adopt')
OPTIONS = ('phase', 'key', 'paths', 'task', 'git-dir', 'upstream')
USAGE = ('usage: phase-start.py <root> <skill> --phase=<phase> [--key=<key>] [--paths=<p1,p2,...>] '
         '[--task=<task id>] [--git-dir=<git dir>] [--upstream=<repository>]')
NONE = '—'
KEYS = ('tasks', 'task', 'upstream', 'rules', 'skills', 'tools', 'budget', 'styles', 'profile', 'docs',
        'seeds', 'start')
TASK_RE = re.compile(r'task_[A-Za-z0-9_-]+')
LINE_RE = re.compile(r'\r\n|\r|\n')
SEP_RE = re.compile(r'^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$')
WORD_RE = re.compile(r'[^\W\d_]+')
FETCH_TIMEOUT = 30
KILL_GRACE = 5
PASS_ENV = ('PATH', 'HOME', 'XDG_CONFIG_HOME')
FETCH_PASS_ENV = ('SSH_AUTH_SOCK', 'http_proxy', 'https_proxy', 'all_proxy', 'no_proxy', 'HTTP_PROXY',
                  'HTTPS_PROXY', 'ALL_PROXY', 'NO_PROXY', 'DBUS_SESSION_BUS_ADDRESS', 'XDG_RUNTIME_DIR',
                  'XDG_CACHE_HOME', 'SSL_CERT_FILE', 'SSL_CERT_DIR')
SEVERITY_RANK = {'must': 0, 'should': 1, 'prefer': 2}

yaml = None  # bound after the cannot-decide checks


class Usage(Exception):
    pass


class CannotDecide(Exception):
    pass


class Unestablished(Exception):
    """A fact that was not established; its message is the whole `? ...` value."""


# ---------------------------------------------------------------- values and files

def clean(value):
    s = '' if value is None else str(value)
    s = s.replace('\r\n', ' ').replace('\r', ' ').replace('\n', ' ')
    return s.replace(';', ',').replace('·', '-')


def val(value):
    if value is None:
        return NONE
    s = clean(value)
    return s if s != '' else NONE


def read_text(path):
    with open(path, 'rb') as f:
        data = f.read()
    text = data.decode('utf-8', errors='replace')
    if text.startswith('\ufeff'):
        text = text[1:]
    return text


def lines_of(text):
    lines = LINE_RE.split(text)
    if lines and lines[-1] == '':
        lines.pop()
    return lines


def load_yaml(path):
    """('absent', None) | ('bad', None) | ('ok', mapping)."""
    if not os.path.exists(path):
        return 'absent', None
    try:
        data = yaml.safe_load(read_text(path))
    except Exception:
        return 'bad', None
    if not isinstance(data, dict):
        return 'bad', None
    return 'ok', data


def as_list(value):
    return value if isinstance(value, list) else []


def split_row(line):
    s = line.strip()
    if s.startswith('|'):
        s = s[1:]
    if s.endswith('|') and not s.endswith('\\|'):
        s = s[:-1]
    return [c.strip() for c in re.split(r'(?<!\\)\|', s)]


def table_rows(lines):
    """Data rows (cells) of the first table in lines; the header row and separators skipped.
    Returns (header cells, rows)."""
    block = []
    for line in lines:
        if line.lstrip().startswith('|'):
            block.append(line)
        elif block:
            break
    if not block:
        return [], []
    header = split_row(block[0])
    rows = [split_row(r) for r in block[1:] if not SEP_RE.match(r)]
    return header, rows


def section(lines, heading_re, end_level):
    """Lines after the first heading matching heading_re up to the next heading of level <= end_level."""
    end_re = re.compile(r'^#{1,%d}\s' % end_level)
    for i, line in enumerate(lines):
        if heading_re.match(line):
            out = []
            for nxt in lines[i + 1:]:
                if end_re.match(nxt):
                    break
                out.append(nxt)
            return out
    return None


def first_token(value):
    m = re.search(r'`([^`]+)`', value)
    if m:
        return m.group(1)
    return value.strip()


# ---------------------------------------------------------------- selectors

def glob_match(glob, path):
    g = glob.split('/')
    p = path.split('/')
    memo = {}

    def m(i, j):
        key = (i, j)
        if key in memo:
            return memo[key]
        if i == len(g):
            r = j == len(p)
        elif g[i] == '**':
            r = any(m(i + 1, k) for k in range(j, len(p) + 1))
        elif j == len(p):
            r = False
        else:
            r = fnmatch.fnmatchcase(p[j], g[i]) and m(i + 1, j + 1)
        memo[key] = r
        return r

    return m(0, 0)


def covers(glob, path):
    if path.endswith('/'):
        w = re.search(r'[*?\[]', glob)
        lit = glob[:w.start()] if w else glob
        if lit.startswith(path):
            return True
        if lit and lit.endswith('/') and path.startswith(lit):
            return True
        if lit == '' and ('/' in glob or '**' in glob):
            return True
        return False
    return glob_match(glob, path)


def selector_matches(sel, phase, paths):
    """sel is not None here; None (always-on) is the caller's decision."""
    if not isinstance(sel, dict):
        return False
    if phase in [str(x) for x in as_list(sel.get('phases'))]:
        return True
    for g in as_list(sel.get('paths')):
        if isinstance(g, str) and any(covers(g, p) for p in paths):
            return True
    return False


# ---------------------------------------------------------------- git

class Git:
    def __init__(self, root, git_dir):
        self.root = root
        self.git_dir = git_dir
        base = {k: os.environ[k] for k in PASS_ENV if k in os.environ}
        base.update({'LC_ALL': 'C', 'GIT_TERMINAL_PROMPT': '0', 'GIT_ASKPASS': '', 'GIT_TRACE2': '0',
                     'GIT_TRACE2_EVENT': '0', 'GIT_TRACE2_PERF': '0'})
        self.base = base
        self._env = None

    def argv(self, args):
        return ['git', '-c', 'core.hooksPath=' + os.devnull, '-c', 'core.fsmonitor=false',
                '--git-dir=' + self.git_dir, '--work-tree=' + self.root] + list(args)

    def env(self):
        if self._env is None:
            names = []
            code, out, _ = self._exec(['config', '-z', '--name-only', '--get-regexp', r'^hook\.'], self.base)
            if code == 0:
                for k in out.decode('utf-8', errors='replace').split('\0'):
                    if k.count('.') >= 2:
                        name = k[len('hook.'):k.rindex('.')]
                        if name not in names:
                            names.append(name)
            env = dict(self.base)
            if names:
                env['GIT_CONFIG_COUNT'] = str(len(names))
                for n, name in enumerate(names):
                    env['GIT_CONFIG_KEY_%d' % n] = 'hook.%s.enabled' % name
                    env['GIT_CONFIG_VALUE_%d' % n] = 'false'
            self._env = env
        return self._env

    def _exec(self, args, env):
        p = subprocess.run(self.argv(args), cwd=self.root, env=env, stdin=subprocess.DEVNULL,
                           stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        return p.returncode, p.stdout, p.stderr

    def run(self, args):
        return self._exec(args, self.env())

    def out(self, args):
        """stdout text of a git command a fact needs; Unestablished on a non-zero exit."""
        code, out, err = self.run(args)
        if code != 0:
            raise Unestablished(git_failed(args, code, err))
        return out.decode('utf-8', errors='replace')

    def fetch(self, args, extra_env):
        env = dict(self.env())
        env.update(extra_env)
        p = subprocess.Popen(self.argv(args), cwd=self.root, env=env, stdin=subprocess.DEVNULL,
                             stdout=subprocess.PIPE, stderr=subprocess.PIPE, start_new_session=True)
        try:
            _, err = p.communicate(timeout=FETCH_TIMEOUT)
        except subprocess.TimeoutExpired:
            _killpg(p.pid, signal.SIGTERM)
            try:
                p.communicate(timeout=KILL_GRACE)
            except subprocess.TimeoutExpired:
                pass
            _killpg(p.pid, signal.SIGKILL)
            p.communicate()
            return 'timeout after %d s' % FETCH_TIMEOUT
        if p.returncode != 0:
            return first_line(err) or 'exit %d' % p.returncode
        return None


def _killpg(pid, sig):
    try:
        os.killpg(pid, sig)
    except (ProcessLookupError, PermissionError):
        pass


def first_line(err):
    for line in lines_of(err.decode('utf-8', errors='replace')):
        if line.strip():
            return line
    return ''


def git_failed(args, code, err):
    sub = next((a for a in args if not a.startswith('-')), args[0] if args else 'git')
    return '? git %s failed: %s' % (clean(sub), clean(first_line(err) or 'exit %d' % code))


def strip_nl(text):
    return text[:-1] if text.endswith('\n') else text


def is_local(url):
    if url.startswith('file://'):
        return True
    if re.match(r'^[A-Za-z][A-Za-z0-9+.-]*://', url):
        return False
    i = url.find(':')
    return i < 0 or '/' in url[:i]


def age_text(seconds):
    if seconds < 0:
        return '0m'
    if seconds >= 86400:
        return '%dd' % (seconds // 86400)
    if seconds >= 3600:
        return '%dh' % (seconds // 3600)
    return '%dm' % (seconds // 60)


# ---------------------------------------------------------------- facts

class Ctx:
    def __init__(self, root, skill, phase, key, paths, task, git_dir, upstream):
        self.root, self.skill, self.phase, self.key = root, skill, phase, key
        self.paths, self.task, self.upstream = paths, task, upstream
        gd = git_dir if git_dir is not None else os.path.join(root, '.git')
        self.git = Git(root, gd) if os.path.exists(gd) else None
        self.stage = NONE
        self.rules = None   # list of (category, name) printed; None = not established
        self.skills = None  # list of (path, state) selector-matched; None = not established
        self.tools = None   # list of (name, state); None = not established

    def p(self, *parts):
        return os.path.join(self.root, *parts)


def fact_tasks(ctx):
    path = ctx.p('.dev_flow', 'active_context.md')
    if not os.path.exists(path):
        return NONE
    sec = section(lines_of(read_text(path)), re.compile(r'^##\s+Active Tasks\s*$'), 2)
    if sec is None:
        return NONE
    _, rows = table_rows(sec)
    elements = []
    for cells in rows:
        first = cells[0] if cells else ''
        m = re.search(r'\[([^\]]*)\]\(', first)
        tid = m.group(1) if m else first.strip()
        fields = [val(tid)]
        for i in (1, 2, 3, 4):
            fields.append(val(cells[i].strip()) if i < len(cells) else NONE)
        elements.append(' · '.join(fields))
    return '; '.join(elements) or NONE


def fact_task(ctx):
    if ctx.task is None:
        ctx.stage = NONE
        return NONE
    ctx.stage = '?'
    if not TASK_RE.fullmatch(ctx.task):
        return '? not a task id ' + clean(ctx.task)
    path = ctx.p('.dev_flow', 'tasks', ctx.task + '.md')
    if not os.path.exists(path):
        return '? no task file %s.md' % ctx.task
    lines = lines_of(read_text(path))

    def header(name):
        rx = re.compile(r'^>\s*\*\*%s:\*\*(.*)$' % name)
        for line in lines:
            m = rx.match(line)
            if m:
                return val(first_token(m.group(1)))
        return NONE

    work = section(lines, re.compile(r'^##\s+Current Work Item\s*$'), 2) or []
    _, rows = table_rows(work)

    def row(name):
        for cells in rows:
            if cells and cells[0].strip() == '**%s**' % name:
                return val(first_token(cells[1])) if len(cells) > 1 else NONE
        return NONE

    nxt = NONE
    blocks = []
    cur = None
    for line in lines:
        if re.match(r'^###\s+Subtask:', line):
            cur = []
            blocks.append(cur)
            continue
        if re.match(r'^#{1,3}\s', line):
            cur = None
            continue
        if cur is not None:
            cur.append(line)
    open_blocks = []
    for b in blocks:
        author = next((ln for ln in b if re.match(r'^>\s*Author:', ln)), None)
        if author is None or 'Status: `done`' not in author:
            open_blocks.append(b)
    if open_blocks:
        for ln in open_blocks[-1]:
            i = ln.find('**Next:** ')
            if i >= 0:
                nxt = val(ln[i + len('**Next:** '):].strip())
                break
    stage = row('Stage')
    ctx.stage = stage
    return '%s · status %s · phase %s · stage %s · style %s · autonomy %s · next %s' % (
        ctx.task, header('Status'), row('Pipeline phase'), stage, row('Role style'), header('Autonomy'), nxt)


def fact_upstream(ctx):
    if ctx.task is not None:
        return 'skipped (continuing task)'
    g = ctx.git
    if g is None:
        return 'none (not a git repository)'
    code, out, err = g.run(['symbolic-ref', '-q', '--short', 'HEAD'])
    if code == 1:
        return 'none (detached HEAD)'
    if code != 0:
        return git_failed(['symbolic-ref'], code, err)
    branch = strip_nl(out.decode('utf-8', errors='replace'))
    if not branch:
        return 'none (detached HEAD)'
    code, out, _ = g.run(['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'])
    if code != 0 or not out.strip():
        return 'none (no upstream)'
    try:
        remote = strip_nl(g.out(['config', 'branch.%s.remote' % branch]))
    except Unestablished as e:
        return str(e)

    failed = None
    code, out, _ = g.run(['--version'])
    m = re.search(r'(\d+)\.(\d+)', out.decode('utf-8', errors='replace')) if code == 0 else None
    if m and (int(m.group(1)), int(m.group(2))) < (2, 29):
        failed = 'git older than 2.29'
    else:
        if ctx.upstream is not None:
            repo = ctx.upstream
        else:
            code, out, err = g.run(['ls-remote', '--get-url', '--end-of-options', remote])
            repo = strip_nl(out.decode('utf-8', errors='replace')) if code == 0 else None
            if repo is None:
                failed = 'ls-remote --get-url failed: ' + (first_line(err) or 'exit %d' % code)
        if failed is None:
            code, out, _ = g.run(['config', 'core.sshCommand'])
            ssh = strip_nl(out.decode('utf-8', errors='replace')) if code == 0 and out.strip() else 'ssh'
            extra = {'GIT_SSH_COMMAND': ssh + ' -o BatchMode=yes'}
            for k in FETCH_PASS_ENV:
                if k in os.environ:
                    extra[k] = os.environ[k]
            args = ['-c', 'fetch.writeCommitGraph=false', '-c', 'fetch.bundleURI=', 'fetch', '-q', '--no-tags',
                    '--no-prune', '--no-prune-tags', '--no-recurse-submodules', '--no-write-fetch-head',
                    '--no-auto-maintenance']
            if is_local(repo):
                args.append('--upload-pack=git -c uploadpack.packObjectsHook=env upload-pack')
            args.append('--end-of-options')
            if ctx.upstream is not None:
                args += [ctx.upstream, '+refs/heads/*:refs/remotes/%s/*' % remote]
            else:
                args.append(remote)
            failed = g.fetch(args, extra)

    prefix = '? fetch failed: %s — last fetched state: ' % clean(failed) if failed is not None else ''
    try:
        n = g.out(['rev-list', '--count', 'HEAD..@{u}']).strip()
        incoming = [f for f in g.out(['diff', '-z', '--name-only', 'HEAD...@{u}']).split('\0') if f != '']
        mo = g.out(['rev-list', '--count', '@{u}..HEAD']).strip()
        if ctx.paths:
            touched = [f for f in incoming
                       if any(f == p or (p.endswith('/') and f.startswith(p)) for p in ctx.paths)]
            value = '%s incoming (%d touch the task: %s) · %s unpushed' % (
                clean(n), len(touched), ', '.join(clean(f) for f in touched) or NONE, clean(mo))
        else:
            tokens = g.out(['log', '--no-mailmap', '-z', '--name-only', '--diff-merges=first-parent',
                            '--format=%x00%h', 'HEAD..@{u}']).split('\0')
            commits = []
            i = 0
            while i < len(tokens):
                if tokens[i] == '' and i + 1 < len(tokens) and tokens[i + 1] != '':
                    commits.append([tokens[i + 1], 0])
                    i += 2
                    continue
                if tokens[i] != '' and commits:
                    commits[-1][1] += 1
                i += 1
            value = '%s incoming (task files unknown: %s) · %s unpushed' % (
                clean(n), ', '.join('%s %d files' % (clean(h), c) for h, c in commits) or NONE, clean(mo))
        if mo.isdigit() and int(mo) > 0:
            stamps = [int(s) for s in g.out(['log', '--no-mailmap', '--format=%ct', '@{u}..HEAD']).split()
                      if s.lstrip('-').isdigit()]
            if stamps:
                value += ' (oldest %s)' % age_text(int(time.time()) - min(stamps))
    except Unestablished as e:
        value = str(e)
    return prefix + value


def fact_rules(ctx):
    status, data = load_yaml(ctx.p('.dev_flow', 'rules', '_index.yaml'))
    if status == 'absent':
        ctx.rules = []
        return NONE
    if status == 'bad':
        return '? unparsable .dev_flow/rules/_index.yaml'
    items = []
    idx = 0
    for cat in as_list(data.get('categories')):
        if not isinstance(cat, dict):
            continue
        csel = cat.get('applies_to')
        for rule in as_list(cat.get('rules')):
            if not isinstance(rule, dict):
                continue
            idx += 1
            if rule.get('moved_to') is not None:
                continue
            sel = rule.get('applies_to')
            if sel is None:
                sel = csel
            if sel is not None and not selector_matches(sel, ctx.phase, ctx.paths):
                continue
            sev = rule.get('severity')
            rank = SEVERITY_RANK.get(sev, 3) if isinstance(sev, str) else 3
            name = val(rule.get('name'))
            element = '%s · %s · %s · %s#%s' % (name, val(sev), val(rule.get('summary')), val(cat.get('file')),
                                                name)
            items.append((rank, idx, element, val(cat.get('category')), name))
    items.sort(key=lambda t: (t[0], t[1]))
    ctx.rules = [(t[3], t[4]) for t in items]
    return '; '.join(t[2] for t in items) or NONE


def freshness(path):
    """(text, start state)."""
    try:
        text = read_text(path)
    except OSError:
        return 'missing', 'missing'
    lines = lines_of(text)
    if not lines or lines[0].rstrip() != '---':
        return 'no stamp', 'no stamp'
    end = next((i for i in range(1, len(lines)) if lines[i].rstrip() in ('---', '...')), None)
    if end is None:
        return 'no stamp', 'no stamp'
    try:
        fm = yaml.safe_load('\n'.join(lines[1:end]))
    except Exception:
        return 'no stamp', 'no stamp'
    fr = fm.get('freshness') if isinstance(fm, dict) else None
    if not isinstance(fr, dict) or (fr.get('state') is None and fr.get('written_against') is None):
        return 'no stamp', 'no stamp'
    state = val(fr.get('state'))
    return '%s %s' % (state, val(fr.get('written_against'))), state


def outside(rel):
    return os.path.isabs(rel) or '..' in rel.split('/')


def fact_skills(ctx):
    base = ctx.p('.dev_flow', 'skills')
    status, data = load_yaml(os.path.join(base, '_index.yaml'))
    if status == 'absent':
        ctx.skills = []
        return NONE
    if status == 'bad':
        return '? unparsable .dev_flow/skills/_index.yaml'
    matched, topical, tail, counted = [], [], [], []
    for dom in as_list(data.get('domains')):
        if not isinstance(dom, dict):
            continue
        dpath = '' if dom.get('path') is None else str(dom.get('path'))
        if not dpath.endswith('/'):
            dpath += '/'
        if outside(dpath):
            tail.append('? %s outside .dev_flow/skills/' % clean(dpath))
            continue
        st, di = load_yaml(os.path.join(base, dpath + '_index.yaml'))
        if st != 'ok':
            tail.append('? %s_index.yaml unreadable' % clean(dpath))
            continue
        for entry in as_list(di.get('skills')):
            if not isinstance(entry, dict):
                continue
            rel = dpath + ('' if entry.get('file') is None else str(entry.get('file')))
            sel = entry.get('applies_to')
            if sel is None:
                sel = di.get('applies_to')
            if sel is None:
                sel = dom.get('applies_to')
            if sel is not None and not selector_matches(sel, ctx.phase, ctx.paths):
                continue
            if outside(rel):
                element = '? %s outside .dev_flow/skills/' % clean(rel)
                (matched if sel is not None else topical).append(element)
                continue
            fresh, state = freshness(os.path.join(base, rel))
            element = '%s · %s · %s' % (clean(rel), val(entry.get('skill')), fresh)
            if sel is not None:
                matched.append(element)
                counted.append((clean(rel), state))
            else:
                topics = ', '.join(clean(t) for t in as_list(entry.get('topics'))) or NONE
                topical.append('%s · topics %s' % (element, topics))
    ctx.skills = counted
    return '; '.join(matched + topical + tail) or NONE


def tool_state(entry):
    for k in ('state', 'regime'):
        if entry.get(k) is not None and str(entry.get(k)) != '':
            return clean(entry.get(k))
    return NONE


def fact_tools(ctx):
    status, data = load_yaml(ctx.p('.dev_flow', 'tools', '_index.yaml'))
    if status == 'absent':
        ctx.tools = []
        return NONE
    if status == 'bad':
        return '? unparsable .dev_flow/tools/_index.yaml'
    elements, printed = [], []
    for t in as_list(data.get('tools')):
        if not isinstance(t, dict) or t.get('state') == 'retired':
            continue
        sel = t.get('applies_to')
        if sel is not None and not selector_matches(sel, ctx.phase, ctx.paths):
            continue
        run = t.get('run')
        run_s = ' '.join(clean(x) for x in run) if isinstance(run, list) else val(run)
        state = tool_state(t)
        name = val(t.get('name'))
        elements.append('%s · %s · %s · %s' % (name, val(t.get('when_to_use')), run_s or NONE, state))
        printed.append((name, state))
    ctx.tools = printed
    return '; '.join(elements) or NONE


def fact_budget(ctx):
    n = len(ctx.rules or []) + len(ctx.skills or []) + len(ctx.tools or [])
    path = os.path.join(ctx.skill, 'references', 'docs-scaling.md')
    if not os.path.exists(path):
        return 'no budget set'
    sec = section(lines_of(read_text(path)), re.compile(r'^#{1,6}\s+Thresholds\s*$'), 6)
    budget = None
    if sec is not None:
        header, rows = table_rows(sec)
        vi = next((i for i, h in enumerate(header) if h.strip().lower() == 'value'), 1)
        for cells in rows:
            if cells and cells[0].strip().strip('`').strip() == 'activation_budget':
                m = re.search(r'\d+', cells[vi]) if vi < len(cells) else None
                budget = int(m.group(0)) if m else None
                break
    if budget is None:
        return 'no budget set'
    if n > budget:
        return 'over — knowledge-overload phase=%s n=%d' % (ctx.phase, n)
    return '%d of %d' % (n, budget)


def fact_styles(ctx):
    path = ctx.p('.dev_flow', 'output_styles.md')
    if not os.path.exists(path):
        return 'absent'
    profiles = []
    cur = None
    for line in lines_of(read_text(path)):
        m = re.match(r'^##\s+Profile:\s*(.*?)\s*$', line)
        if m:
            cur = {'name': m.group(1), 'lines': []}
            profiles.append(cur)
            continue
        if re.match(r'^#{1,2}\s', line):
            cur = None
            continue
        if cur is not None:
            cur['lines'].append(line)
    lang = {}
    narrower = []
    for prof in profiles:
        applies = next((ln for ln in prof['lines'] if '**Applies to:**' in ln), None)
        register = None
        is_narrow = False
        if applies is not None:
            after = applies.split('**Applies to:**', 1)[1]
            w = WORD_RE.search(after)
            register = w.group(0).lower() if w else None
            is_narrow = 'phases:' in applies or 'when:' in applies
        if is_narrow:
            narrower.append(clean(prof['name']))
            continue
        if register is None or register in lang:
            continue
        found = NONE
        for ln in prof['lines']:
            if ln.lstrip().startswith('- ') and 'language' in ln.lower():
                words = WORD_RE.findall(ln)
                cap = next((wd for wd in words[1:] if wd[0].isupper()), None)
                if cap:
                    found = clean(cap)
                break
        lang[register] = found
    value = 'present · documentation %s · chat %s' % (lang.get('documentation', NONE), lang.get('chat', NONE))
    if narrower:
        value += ' · narrower ' + ', '.join(narrower)
    return value


def fact_profile(ctx):
    d = ctx.p('.dev_flow', 'profile')
    if not os.path.exists(d):
        return 'absent'
    files = [n for n in ('user.md', 'environment.md') if os.path.isfile(os.path.join(d, n))]
    if ctx.git is None:
        ignored = 'no git'
    else:
        code, _, err = ctx.git.run(['check-ignore', '-q', '.dev_flow/profile/'])
        ignored = {0: 'yes', 1: 'no'}.get(code) or '? ' + clean(first_line(err) or 'exit %d' % code)
    entries = []
    for name in files:
        cat = None
        for line in lines_of(read_text(os.path.join(d, name))):
            m = re.match(r'^##\s+(.*?)\s*$', line)
            if m:
                cat = m.group(1)
                continue
            if re.match(r'^#\s', line):
                cat = None
                continue
            if cat is None:
                continue
            mc = re.match(r'^>\s*\*\*Consent:\*\*\s*(.*)$', line)
            if mc:
                entries.append('%s consent %s' % (clean(cat), val(mc.group(1).split(' — ', 1)[0].strip())))
                continue
            mb = re.match(r'^\s*-\s+`([^`]+)`\s+—\s*(.*)$', line)
            if mb:
                states = [f.strip()[len('state:'):].strip() for f in mb.group(2).split(' · ')
                          if f.strip().startswith('state:')]
                entries.append('%s/%s %s' % (clean(cat), clean(mb.group(1)), val(states[-1]) if states else NONE))
    return '%s · ignored %s · %s' % (', '.join(files) or NONE, ignored, ', '.join(entries) or NONE)


def fact_docs(ctx):
    yn = lambda name: 'yes' if os.path.exists(ctx.p('docs', name)) else 'no'  # noqa: E731
    return '_index %s · _glossary %s · _framework %s' % (yn('_index.md'), yn('_glossary.md'), yn('_framework.md'))


def fact_seeds(ctx):
    status, data = load_yaml(os.path.join(ctx.skill, 'tools', '_index.yaml'))
    if status == 'absent':
        return NONE
    if status == 'bad':
        return '? unparsable shipped index'
    rst, router = load_yaml(ctx.p('.dev_flow', 'tools', '_index.yaml'))
    entries = {}
    if rst == 'ok':
        for t in as_list(router.get('tools')):
            if isinstance(t, dict) and t.get('name') is not None and str(t.get('name')) not in entries:
                entries[str(t.get('name'))] = t
    cards = [c for c in as_list(data.get('shipped_cards')) if isinstance(c, dict)]
    cards.sort(key=lambda c: '' if c.get('name') is None else str(c.get('name')))
    elements = []
    for c in cards:
        name = '' if c.get('name') is None else str(c.get('name'))
        e = entries.get(name)
        state = tool_state(e) if e is not None else 'absent'
        sf = e.get('seeded_from') if e is not None else None
        seeded = val(sf.get('version')) if isinstance(sf, dict) else NONE
        elements.append('%s %s seeded v%s / shipped v%s' % (val(name), state, seeded, val(c.get('version'))))
    return '; '.join(elements) or NONE


def fact_start(ctx):
    parts = []
    if ctx.key is not None:
        parts.append('phase %s:%s' % (ctx.phase, clean(ctx.key)))
    if ctx.rules is None:
        parts.append('rules ?')
    elif not ctx.rules:
        parts.append('rules —')
    else:
        order, names = [], {}
        for cat, name in ctx.rules:
            if cat not in names:
                order.append(cat)
                names[cat] = []
            names[cat].append(name)
        parts.append('rules ' + '; '.join('%s: %s' % (c, ', '.join(names[c])) for c in order))
    if ctx.skills is None:
        parts.append('skills ?')
    else:
        parts.append('skills ' + (', '.join('%s (%s)' % s for s in ctx.skills) or NONE))
    if ctx.tools is None:
        parts.append('tools ?')
    else:
        parts.append('tools ' + (', '.join('%s (%s)' % t for t in ctx.tools) or NONE))
    parts.append('stage ' + ctx.stage)
    return ' · '.join(parts)


FACTS = (('tasks', fact_tasks), ('task', fact_task), ('upstream', fact_upstream), ('rules', fact_rules),
         ('skills', fact_skills), ('tools', fact_tools), ('budget', fact_budget), ('styles', fact_styles),
         ('profile', fact_profile), ('docs', fact_docs), ('seeds', fact_seeds), ('start', fact_start))


# ---------------------------------------------------------------- entry

def parse_args(argv):
    positional, opts = [], {}
    for a in argv:
        if a.startswith('--'):
            name, eq, value = a[2:].partition('=')
            if name not in OPTIONS:
                raise Usage('unknown option ' + a)
            if not eq:
                raise Usage('option --%s needs a value' % name)
            if name in opts:
                raise Usage('repeated option --' + name)
            opts[name] = value
        else:
            positional.append(a)
    if len(positional) != 2:
        raise Usage('expected exactly two positional arguments')
    if 'phase' not in opts:
        raise Usage('missing --phase')
    return positional, opts


def main(argv):
    global yaml
    try:
        positional, opts = parse_args(argv)
    except Usage as e:
        sys.stderr.write('phase-start: %s\n%s\n' % (e, USAGE))
        return 3
    root_in, skill_in = positional
    phase = opts['phase']
    opt = lambda k: opts.get(k) or None  # noqa: E731  an optional input given empty counts as omitted
    try:
        if root_in == '' or not os.path.isdir(root_in):
            raise CannotDecide('root is not a directory')
        if skill_in == '' or not os.path.isfile(os.path.join(skill_in, 'SKILL.md')):
            raise CannotDecide('skill root holds no SKILL.md')
        if phase not in PHASES:
            raise CannotDecide('unknown phase ' + clean(phase))
        try:
            import yaml as _yaml
        except ImportError:
            raise CannotDecide('no YAML parser')
    except CannotDecide as e:
        sys.stderr.write('cannot-decide: %s\n' % e)
        return 2
    yaml = _yaml
    try:
        root = os.path.abspath(root_in)
        skill = os.path.abspath(skill_in)
        paths = [p.strip() for p in (opt('paths') or '').split(',') if p.strip()]
        git_dir = opt('git-dir')
        upstream = opt('upstream')
        if upstream is not None and is_local(upstream) and not upstream.startswith('file://'):
            upstream = os.path.abspath(upstream)
        ctx = Ctx(root, skill, phase, opt('key'), paths, opt('task'),
                  os.path.abspath(git_dir) if git_dir is not None else None, upstream)
        out = []
        for key, fn in FACTS:
            try:
                value = fn(ctx)
            except Unestablished as e:
                value = str(e)
            except Exception as e:  # one fact's failure never stops the others
                value = '? %s: %s' % (type(e).__name__, clean(e))
            out.append('%s: %s' % (key, value))
        sys.stdout.buffer.write(('\n'.join(out) + '\n').encode('utf-8', errors='replace'))
        sys.stdout.flush()
        return 0
    except Exception as e:
        sys.stderr.write('phase-start: failure: %s: %s\n' % (type(e).__name__, clean(e)))
        return 3


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
