#!/usr/bin/env python3
# dev-flow:tool-contract v1
# name: phase-start
# purpose: Print the project facts of phase start checklist items 1, 2, 4, 6, 7 and the fields of the start record in one run
# kind: operation
# range_of_use:
#   - {case: continuing-task, description: "a task id is given: its dashboard row and task file facts; the upstream look is skipped"}
#   - {case: new-task, description: "no task id: the upstream look fetches the branch's upstream and reports incoming, overlap and unpushed"}
#   - {case: no-upstream, description: "a git directory whose current branch, born or unborn, has no upstream: the look reports none"}
#   - {case: detached-head, description: "a git directory with no branch checked out: the look reports none"}
#   - {case: linked-worktree, description: "the git directory is a linked worktree's .git file: facts as for a directory; the fetch writes in the main repository's git directory"}
#   - {case: fetch-failed, description: "the upstream fetch fails: the look reports the failure and the last fetched state"}
#   - {case: relevant-set, description: "touched paths given: rules, skills and tools matched by path globs and by phase"}
#   - {case: phase-only, description: "no paths: rules, skills and tools matched by the phase and the always-on selectors"}
#   - {case: no-catalogue, description: "a project with no .dev_flow/ and no git: every catalogue fact is none"}
#   - {case: unparsable-index, description: "an index that does not parse as YAML: its fact is not established, the others print"}
#   - {case: profile-unprotected, description: "a profile store git does not ignore: reported, values never printed"}
#   - {case: seeds, description: "the skill's shipped cards against the project's router"}
#   - {case: submodule, description: "the git directory is a submodule's .git file: facts as for a directory; the fetch writes in the submodule's git directory under the superproject's modules/"}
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
#   - "the machine's and the repository's git configuration apply — excludes, include files, core.sshCommand and ssh's own configuration (the ProxyCommand, ProxyJump, Match exec and KnownHostsCommand programs it names run), credential helpers (credential.interactive=false asks them for no window; a helper may ignore it), a remote helper for a `<transport>::` URL or remote.<name>.vcs, core.gitProxy, core.alternateRefsCommand, proxies, redirects, url.<base>.insteadOf, the http.* files; the caller's environment reaches git only through the allow-list in behavior, so a CA given only by the caller's GIT_SSL_CAINFO is not seen"
#   - "an upstream input is tested for local as written: a url.<base>.insteadOf that rewrites it into a remote URL is not seen by that test, so its fetch keeps the local --upload-pack string"
#   - "a local upstream that is itself a partial clone may fetch lazily from its own promisor remote during upload-pack with git older than 2.45.1"
#   - "phase- or condition-scoped style profiles are named, never resolved: which of them applies is the agent's to decide"
#   - "the upstream fetch needs the network and the remote's credentials without a prompt; a failed fetch reports the last fetched state"
#   - "with no upstream input the fetch takes only the upstream branch, into the ref @{u} names; an upstream whose ref lies outside refs/remotes/ is not fetched and counts as a failed fetch"
#   - "no sample pins a reftable repository, git older than 2.29 or a git --version with no version, the 30-second fetch stop, a failed ls-remote --get-url (whatever breaks it breaks the upstream lookup first), outgoing commits whose committer dates disagree with their order, a missing YAML parser or git program, an upstream input given as a URL, the fetch without the upstream input (every sample gives one), a signed commit under log.showSignature, a configured diff.orderFile, an alternates object store, a partial clone with git older than 2.45.1, an incoming rename, a remote reached over ssh or http(s), a credential, ssh or remote helper, a promisor remote the server advertises, a caller's runtime variable, a path holding a line feed, or a usage error (an empty --phase= among them; a sample's exit follows the exit-code contract): no sample builds them, behavior pins them"
#   - "a local upstream's fetch runs env through sh (uploadpack.packObjectsHook=env): both must be on PATH"
#   - "code the runtime's own installation runs at its start-up (a .pth file or a sitecustomize module in the interpreter's own site-packages) belongs to the installation environment.requires names"
#   - "the upstream value without paths has one element per incoming commit: a branch far behind its upstream prints one long line"
#   - "in phase `tool` only always-on and path selectors match: the Selector's phase set (references/knowledge-scaling.md) has no `tool`"
#   - "the start line is one value, not split by the list grammar (its parts hold `; ` and ` · `); a copied value that begins with `? ` reads like a fact not established"
#   - "special files are read as files: a FIFO under .dev_flow/ blocks the run, and a symbolic link is followed — the outside rule tests paths as written, so a link under .dev_flow/skills/ to a file elsewhere is read"
#   - "an upstream configured whose remote-tracking ref is missing (pruned, or never fetched) answers `? git rev-parse failed: …`, and no fetch restores the ref"
#   - "a locale whose encoding is not UTF-8 is outside the range of use: a path or an argument outside ASCII may fail or print altered (the samples run under C.UTF-8)"
#   - "a relative root or skill whose name starts with `--` reads as an option: give it as `./<name>` or as an absolute path"
# inputs:
#   - {name: root, type: path, required: true, description: "project root"}
#   - {name: skill, type: path, required: true, description: "dev-flow skill root; holds SKILL.md"}
#   - {name: phase, type: enum, required: true, values: [onboard, research, concept, spec, plan, implement, test, review, verify, propagate, fix, rule, skill, tool, ask, todo, do, subtask, status, audit, adopt], description: "the starting phase"}
#   - {name: key, type: string, required: false, description: "step key of the phase, e.g. analysis for fix; printed in the start fields only"}
#   - {name: paths, type: string, required: false, description: "project-relative paths the phase touches, comma-separated (a string, never resolved against the caller's directory); a directory ends with /"}
#   - {name: task, type: string, required: false, description: "id of the continued task, ^task_[A-Za-z0-9_-]+$ (another value prints task: ? not a task id); absent = a new task"}
#   - {name: git_dir, type: path, required: false, description: "git directory, or a linked worktree's or submodule's .git file; absent = <root>/.git"}
#   - {name: upstream, type: path, required: false, description: "a repository to fetch from in place of the upstream remote's URL (samples)"}
# invocation: [python3, -I, -B, .dev_flow/tools/phase-start.py, '{root}', '{skill}', '--phase={phase}', '--key={key}', '--paths={paths}', '--task={task}', '--git-dir={git_dir}', '--upstream={upstream}']
# output:
#   format: lines
#   shape: "one fact per line, `<key>: <value>`, keys tasks, task, upstream, rules, skills, tools, budget, styles, profile, docs, seeds, start in this order"
#   size_class: small
# behavior: >
#   Exit 2 with `cannot-decide: <reason>` on stderr and nothing on stdout when, checked in this order: root is not
#   a directory (`root is not a directory`); skill holds no SKILL.md (`skill root holds no SKILL.md`); phase is not
#   one of the enum values (`unknown phase <phase>`); no YAML parser is available to the realization (`no YAML
#   parser`). A usage error (an unknown, value-less or repeated option; not exactly two positional arguments; no
#   --phase, or --phase= with an empty value) prints a usage line on stderr and exits 3. Otherwise print the twelve lines below, in order, and exit
#   0; an error outside the facts exits 3 with `phase-start: failure: <error type>: <message>` on stderr. The
#   realization's runtime runs isolated from the caller's: it reads none of its own variables from the caller's
#   environment (module path, home, compiled-file cache, warnings, inspection, I/O encoding, user base among
#   them) but the locale's (LC_ALL, LC_CTYPE, LANG), loads no code from a user site, from the directory the
#   realization lies in or from the working directory, and writes no compiled module file, from its start-up
#   on — for python3 the invocation prefix is `[python3, -I, -B, <realization>]` (isolated mode, no bytecode);
#   another runtime takes its own equivalent, and a runtime with none cannot realize the card.
#
#   Grammar of every line: `<key>: <value>`; a list value joins its elements with `; `, fields inside an element
#   with ` · `; `—` means none; `? <reason>` means the fact was not established — the agent answers that item by
#   hand; a list value holding `? …` elements among its elements is an established fact. A failure to read or parse one source never stops the others; an unexpected error inside one fact prints
#   `? <error type>: <message>` as that fact. A value taken from a file, from git's output or from an input (a
#   cell, a heading, a status, a Next text, a name, a summary, a stamp, a path, a stderr line, the task and key
#   inputs) is copied as found, never interpreted, except that each line break becomes a space, every `;` is
#   written `,` and every `·` is written `-`, so a copied value never splits an element or a field — a value
#   ending in `;` or ` ·` would otherwise join the next separator; a value copied into a `cannot-decide:` reason or
#   a usage line follows the same rule. Paths below are relative to root. A file is read as UTF-8, a leading byte-order mark
#   dropped and an invalid byte replaced; a line ends at \r\n, \r or \n. YAML the parser rejects — a value it
#   cannot construct, such as the date 2026-02-30, included — is not YAML (unparsable) wherever a fact below says
#   so; front matter the parser rejects is unparsable front matter. A value read from YAML prints as the scalar's
#   text in the file — `on`, `1.10`, `0x1F`, `2026-11-20 14:30:00` and an explicitly tagged `!!binary aGk=` stay so —
#   never as the type the parser resolves it to; a null (`~`, `null`, an empty value) reads as absent — a null field
#   prints as a missing one, a null list element is left out. In Markdown, a fenced code block runs from a
#   line whose text after at most three spaces starts with three or more backticks or tildes to the next line
#   that starts so with at least as many of the same character, else to the end of the file; its lines, the
#   fence lines included, are never a heading, a table row, a `>` field line, a bullet or a Next line of any fact. An optional input given empty counts as
#   omitted. paths is split at `,`, each element trimmed, empty elements dropped, never normalized.
#
#   GIT. The git directory is git_dir when given, else <root>/.git; it is used only when that path exists — a
#   directory, or the `.git` file of a linked worktree or submodule, which git follows — and the tool never
#   searches parent directories. No git directory → "no git". Every git command runs from root as
#   `git -c core.hooksPath=<the null device> -c core.fsmonitor=false --git-dir=<git dir> --work-tree=<root> …`,
#   in a child environment of only: the caller's `PATH`, `HOME` and `XDG_CONFIG_HOME`, those that are set (the
#   fetch adds more, below); `LC_ALL=C`, `GIT_TERMINAL_PROMPT=0`, `GIT_ASKPASS` empty, `GIT_NO_LAZY_FETCH=1`,
#   `GIT_TRACE2=0`,
#   `GIT_TRACE2_EVENT=0`, `GIT_TRACE2_PERF=0`; and `hook.<name>.enabled=false` for each name the configuration
#   gives a `hook.<name>.*` key (the names from `config -z --name-only --get-regexp ^hook\.`, run first under
#   the same rules; a name is the text between the first and the last dot of its key, `=` and dots included),
#   passed as `GIT_CONFIG_COUNT`, `GIT_CONFIG_KEY_<n>`, `GIT_CONFIG_VALUE_<n>` — never as `-c`,
#   which splits a name holding `=` at its first `=`. The same variables carry `log.showSignature=false`,
#   `diff.orderFile=<the null device>`, `maintenance.auto=false` and `gc.auto=0`, so no `log` starts a signature
#   verifier, no order file is read and no command leaves a maintenance run behind. No
#   other caller variable reaches git — `GIT_*` and
#   `SSH_ASKPASS` included: no hook of any kind runs, no signature verifier or fsmonitor starts, no trace is written, no prompt program
#   runs and git's messages are not translated, while the machine's and the repository's git configuration apply
#   (`HOME` and `XDG_CONFIG_HOME` are read by git). No git command of the tool runs inside a submodule. A partial clone — `config --get extensions.partialClone` prints a value, or `config --type=bool --get-regexp ^remote\..*\.promisor$` prints a `true` — with a git older than 2.45.1, the first release whose every git command honours GIT_NO_LAZY_FETCH, or a `git --version` with no `<major>.<minor>.<patch>`: the fetch, rev-list, diff, log and check-ignore do not run, and what they serve reads `? git <the version, else the output's first line> may fetch lazily (2.45.1 or later)` — the upstream value of a new task, the profile's ignored part. A list of paths from git is read NUL-separated (`-z`), so a path outside ASCII compares and
#   prints as written. A single path git prints (`rev-parse --git-common-dir`, `--git-path …`) comes from a call that
#   prints only that path, minus one trailing line feed, so a path holding a line feed stays whole. A
#   git command a fact needs that exits non-zero → `? git <subcommand> failed: <its first non-empty stderr line,
#   else exit <code>>` as that fact — except a `config` lookup's exit 1, which means no such key.
#
#   tasks — the rows of the table under `## Active Tasks` in .dev_flow/active_context.md, in file order, each
#   `<task id> · <phase> · <status> · <contributors> · <updated>`: the task id is the link text of the first
#   cell (`[task_X](…)` → `task_X`; a cell with no link → the cell trimmed), the other fields are cells 2–5
#   trimmed, a missing or empty cell `—`. File or section absent → `—`.
#
#   task — no task input → `—`. A task input that does not match `^task_[A-Za-z0-9_-]+$` as a whole (one holding a
#   line feed does not) → `? not a task id <value>`, and no file is read for it. Else read .dev_flow/tasks/<task>.md; missing → `? no task file
#   <task>.md`. Print `<task> · status <s> · phase <p> · stage <g> · style <y> · autonomy <a> · next <n>`: s from
#   the header line `> **Status:** …`, a from `> **Autonomy:** …`, p, g, y from the rows `**Pipeline phase**`,
#   `**Stage**`, `**Role style**` of the `## Current Work Item` table — each the first backtick-quoted token of the
#   value, else the value trimmed, `—` when the line or row is missing or its value is empty; n is the text after
#   `**Next:** ` on the
#   first Next line of the last `### Subtask:` block whose `> Author:` line does not carry `Status: \`done\`` (a
#   block ends at the next heading of level 1–3; a block with no Author line counts as not done), trimmed; no such
#   block, no Next line in it or an empty text → `—`, and no earlier block is read.
#
#   upstream — task input given, valid or not → `skipped (continuing task)`. No git → `none (not a git
#   repository)`. Current branch from `symbolic-ref -q HEAD`, its leading `refs/heads/` removed (`--short` would
#   print `heads/<branch>` when a tag has the branch's name); none → `none (detached HEAD)`. No
#   `branch.<branch>.merge` key (its `config` lookup exits 1), the branch born or unborn → `none (no upstream)`;
#   else the upstream from `rev-parse --abbrev-ref --symbolic-full-name @{u}`, a failure there by the rule above
#   (an upstream whose remote-tracking ref is missing among them). <remote> is the value of
#   `config branch.<branch>.remote`. Fetch: git older than 2.29 (the first `<major>.<minor>` of `git --version`)
#   → no fetch, and the fetch counts as failed with the reason `git older than 2.29`; an output with no
#   `<major>.<minor>` → the fetch runs. Else run
#   `-c fetch.writeCommitGraph=false -c fetch.bundleURI= -c credential.interactive=false -c http.saveCookies=false
#   fetch -q --no-tags --no-prune --no-prune-tags
#   --no-recurse-submodules --no-write-fetch-head --no-auto-maintenance --refmap=` (no configured refspec maps
#   a fetched ref), then, when the repository is local,
#   `--upload-pack=git -c uploadpack.packObjectsHook=env upload-pack` (so a configured pack-objects hook does not
#   run), then `--end-of-options`, then `<upstream> +refs/heads/*:refs/remotes/<remote>/*` when the upstream input
#   is given, else `<remote> +<merge>:<tracking>` — the remote's name, never the URL `ls-remote --get-url`
#   prints (that URL serves the local test only), so git applies the remote's settings and url.<base>.insteadOf
#   once — <merge> the first value `config --get-all branch.<branch>.merge` prints (the one @{u} follows),
#   <tracking> what `rev-parse --symbolic-full-name @{u}` prints; a <tracking> outside `refs/remotes/` → no
#   fetch, and the fetch counts as failed with the reason `upstream ref outside refs/remotes/: <tracking>`;
#   the fetch's environment adds `GIT_COMMITTER_NAME=phase-start` and `GIT_COMMITTER_EMAIL=phase-start@localhost` (the
#   identity of the remote-tracking reflog entry, so git builds none from the system: no account, mail-name or
#   host-name lookup), `GIT_SSH_COMMAND=<ssh> -o BatchMode=yes -o UpdateHostKeys=no -o ControlMaster=no
#   -o ClearAllForwardings=yes` (no prompt, no host key rewritten, no master or forwarding left open), <ssh> being
#   the value of `config core.sshCommand`, else `ssh`, and passes on, when the caller has them set, `SSH_AUTH_SOCK`
#   (ssh), `http_proxy`, `https_proxy`, `all_proxy`, `no_proxy` and their upper-case forms, and
#   `DBUS_SESSION_BUS_ADDRESS`, `XDG_RUNTIME_DIR`, `XDG_CACHE_HOME`, `SSL_CERT_FILE`, `SSL_CERT_DIR` (credential
#   helpers and a custom CA). The repository — the upstream input, else the URL
#   `ls-remote --get-url --end-of-options <remote>` prints (it reads only the configuration and runs in the general
#   environment above, without the fetch's additions; when it fails, no fetch runs and the fetch counts as failed
#   with the reason `ls-remote --get-url failed: <its first non-empty stderr line, else exit <code>>`) — is local
#   when it is a `file://` URL or a path: no
#   `<scheme>://`, and no `:` or a `/` before its first `:` (`host:path` is a remote). The fetch therefore writes
#   only in the common git directory (`rev-parse
#   --git-common-dir`: the git directory — for a submodule's .git file the submodule's git directory under the
#   superproject's `modules/` — or the main repository's for a linked worktree): the remote-tracking refs
#   (under `reftable/` in a reftable repository), their reflog when the repository keeps one, and the fetched
#   objects — no tag, no FETCH_HEAD, no pruned ref, no packed-refs rewrite, no submodule, no commit-graph, no
#   maintenance — except a remote helper's private refs and marks, and the common git directory's config when
#   promisor.acceptFromServerUrl, or promisor.acceptFromServer with promisor.storeFields, accepts a promisor remote
#   the server advertises. Its transport is the configuration's — ssh with its own configuration, libcurl for
#   http(s), the configured credential helpers (asked for no window by credential.interactive=false), a remote
#   helper `git-remote-<transport>` for a `<transport>::` URL or remote.<remote>.vcs, a proxy, url.<base>.insteadOf;
#   with an alternates object store the fetch also starts `git for-each-ref` in each alternate's repository, or the
#   command core.alternateRefsCommand names — and effects names what they read, write and reach. A local
#   upstream's upload-pack runs without the GIT_CONFIG_ variables, which git clears for it; its own `-c` is the
#   `--upload-pack` string's. The fetch gets 30 seconds; past
#   that its process group gets SIGTERM, then SIGKILL as soon as the fetch has exited or 5 seconds have passed,
#   whichever comes first, and it counts as failed with the reason
#   `timeout after 30 s`; any other failure's reason is the fetch's first non-empty stderr line, else `exit
#   <code>`. Then N = `rev-list --count HEAD..@{u}`, the incoming files = `diff --no-renames -z --name-only HEAD...@{u}` in
#   git's order, M = `rev-list --count @{u}..HEAD`. With paths given, the task's files are the incoming files equal
#   to a path or lying under a path ending in `/`; the value is
#   `<N> incoming (<K> touch the task: <files joined by ", " or —>) · <M> unpushed`; without paths it is
#   `<N> incoming (task files unknown: <commits joined by ", " or —>) · <M> unpushed`, one commit element per
#   incoming commit, newest first, `<short hash> <file count> files`, the files from `log --no-mailmap --no-renames
#   --format=%x00%h -z --name-only --diff-merges=first-parent HEAD..@{u}` (a merge counted against its first parent;
#   each commit starts with a NUL, so a commit without files is never taken for a file). When M > 0
#   append ` (oldest <age>)`, the age of the oldest outgoing commit — the smallest committer date among the
#   outgoing commits (`log --no-mailmap --format=%ct @{u}..HEAD`) — as `<d>d`, `<h>h` or `<m>m`, rounded down; a date in the future → `0m`. Every `log`
#   runs with `--no-mailmap` and its own `--format`, and the `diff` and that `log` with `--no-renames`, so no
#   .mailmap is read, no configured format.pretty applies (a `%G?` in one would start a signature verifier), and
#   no attribute file or file content is read for rename detection — a renamed file lists both names. The `diff` and that `log` also take `--ignore-submodules=none`, so no
#   submodule setting is read (the work tree's .gitmodules among them) and a changed gitlink lists as its path;
#   every `rev-list`, `diff` and `log` ends its revisions with `--`, so git never looks for one as a path in the
#   work tree. A failed
#   fetch prefixes the value with
#   `? fetch failed: <reason> — last fetched state: `; when a later git command of the look fails too, the prefix
#   stays and the rest of the value is that command's `? git <subcommand> failed: …` value.
#
#   rules — .dev_flow/rules/_index.yaml absent → `—`; not YAML, or YAML that is not a mapping → `? unparsable
#   .dev_flow/rules/_index.yaml`. The relevant set of Knowledge Scaling's activation protocol: a category selector
#   is its `applies_to`, absent or null = always-on; a rule entry with `moved_to` is skipped; a rule's selector is
#   its own `applies_to`, else its category's. A selector matches when it is always-on, or the phase is in its
#   `phases`, or one of its `paths` globs covers one of the input paths (`**` = zero or more segments, `*`, `?` and
#   `[…]` inside one segment, a class read as fnmatch reads it — `!` right after `[` negates, a `]` right after `[`
#   or `[!` is a member, a `-` first or last is a member, a `[` with no closing `]` is literal; a path ending in `/` names a directory and is covered by a glob whose text before
#   its first `*`, `?` or `[` starts with that path, or is a prefix of it ending at a `/`, or is empty while the
#   glob holds a `/` or `**`); a selector that is not a mapping matches nothing. Each matched rule:
#   `<name> · <severity> · <summary> · <category file>#<name>`, ordered must, should, prefer — severities compared
#   exactly, case-sensitive, so `Must` is another severity — any other severity after prefer, then index order. No match → `—`.
#
#   skills — .dev_flow/skills/_index.yaml absent → `—`; not YAML or not a mapping → `? unparsable
#   .dev_flow/skills/_index.yaml`. For each domain (`path`; one without a trailing `/` gets one) read
#   .dev_flow/skills/<path>_index.yaml (missing, unreadable — a directory among them —, not YAML or not a mapping →
#   that domain's element is
#   `? <path>_index.yaml unreadable`) and each skill entry. A domain path, or an entry `file`, that is absolute by
#   the running platform's rule, starts with `/` or `\`, or holds a `..` segment between `/` — tested as written,
#   before any joining → `? <path> outside .dev_flow/skills/` (for an entry <path> is the domain path joined with
#   the file; a `file` absolute or starting with `/` or `\` is printed as written), and nothing under it is read; any other path, `c:ops/`
#   on a POSIX platform among them, lies inside. An entry's selector is its own `applies_to`, else its domain's (the
#   domain index's own `applies_to`, else the `domains` entry's), else none. An entry with a selector is printed
#   only when the selector matches (as for rules): `<path><file> · <skill> · <freshness>`. An entry with no
#   selector is printed with its topics, for the agent's topic match: `<path><file> · <skill> · <freshness> ·
#   topics <topics joined by ", ">`. An entry outside the directory prints its `? … outside` element in the place
#   its element would take. freshness comes from the YAML front matter of the skill file (the lines between a
#   first line `---` and the next `---` or `...`): `freshness.state` and `freshness.written_against` →
#   `<state> <written_against>`, either one missing → `—` for it; no or unparsable front matter, or a freshness
#   with neither field → `no stamp`; file missing, unreadable or not a name a file can have (a NUL in it) → `missing`. Order: selector-matched entries, then
#   topic entries, each in index order, then the elements of unreadable domains and of domains outside the
#   directory, in index order. None → `—`.
#
#   tools — .dev_flow/tools/_index.yaml absent → `—`; not YAML or not a mapping → `? unparsable
#   .dev_flow/tools/_index.yaml`. Each entry of `tools` whose `state` is not `retired` and whose `applies_to`
#   matches (absent or null = always-on): `<name> · <when_to_use> · <run joined by spaces> · <state, else the
#   regime, else —>`, in index order. None → `—`.
#
#   budget — n = the number of rule elements, selector-matched skill elements (a `?` element not counted) and tool
#   elements printed above. The budget is the first integer in the cell under the `Value` header (column 2 when no
#   header names it) of the `activation_budget` row of the Thresholds table in <skill>/references/docs-scaling.md; file, row or integer missing → `no budget set`.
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
#   git → `no git`. Entries, joined by ", ": per `## <category>` section (ending at the next level-1 or level-2
#   heading, as a styles profile does — a `###` heading inside it does not end it; lines before the first section
#   are not entries), `<category> consent <value>` for a `> **Consent:** <value> — …` line (the
#   value is the text before ` — `), and per bullet "- `<key>` — …" `<category>/<key> <state>`: the bullet split at ` · `, its
#   first part holding the key and the value, <state> is the rest of the last later part that starts with
#   `state: `, else `—` — a `state:` inside the value or inside another field is no state field. Never a value.
#
#   docs — `_index <yes|no> · _glossary <yes|no> · _framework <yes|no>` for docs/_index.md, docs/_glossary.md,
#   docs/_framework.md.
#
#   seeds — <skill>/tools/_index.yaml absent → `—`; not YAML or not a mapping → `? unparsable shipped index`. Per
#   entry of `shipped_cards`, in name order: `<name> <router state or absent> seeded v<seeded_from.version or —> /
#   shipped v<version>`, the router being .dev_flow/tools/_index.yaml (absent or unparsable = no entries; an
#   entry's state as in tools).
#
#   start — `rules <category>: <names joined by ", ">; … · skills <path><file> (<freshness.state>; `no stamp` or
#   `missing` as in skills; `—` when the stamp has no state), … · tools
#   <name> (<state>), … · stage <g>` from the rules, the selector-matched skills and the tools printed above (their `? …` elements left out), the
#   categories in order of their first rule printed, and the task's stage (`—` with no task input, `?` when the
#   task fact was not established); an empty part reads `rules —`, `skills —`, `tools —`, a part whose fact was
#   not established `rules ?`, `skills ?`, `tools ?`. With the key input, the value starts `phase <phase>:<key> · `.
# effects:
#   reads: ["{root}/.dev_flow/**", "{root}/docs/_index.md", "{root}/docs/_glossary.md", "{root}/docs/_framework.md", "{skill}/SKILL.md", "{skill}/tools/_index.yaml", "{skill}/references/docs-scaling.md", "the git directory and, for a .git file, the common git directory; the object stores objects/info/alternates names there, recursively", "the git configuration files: the system's, the global ones (~/.gitconfig, $XDG_CONFIG_HOME/git/config, else ~/.config/git/config), the repository's, and every file an include.path or includeIf.<condition>.path in one of them names, recursively; the ignore files: $XDG_CONFIG_HOME/git/ignore (else ~/.config/git/ignore), the file core.excludesFile names, <common git dir>/info/exclude, the .gitignore files under {root}; the file fetch.fsck.skipList names", "the fetch, new task only — a local upstream (the upstream input, a path or file:// URL the remote names, or a bundle file it names), read by upload-pack: its git directory (a .git file followed, and its common git directory), its configuration with the files that includes, HEAD, refs, packed-refs, shallow, objects with its alternates, and the attributes files its pack-objects reads (the system's, the file core.attributesFile names, else $XDG_CONFIG_HOME/git/attributes or ~/.config/git/attributes, its info/attributes)", "the fetch, new task only — for each alternate object store, its repository's configuration with the files that includes, refs and packed-refs, read by the git for-each-ref the fetch starts there", "the fetch's transport, new task only, in its own places: ssh's configuration, keys and known_hosts; for http(s) the files the http.* configuration names (sslCert, sslKey, sslCAInfo, sslCAPath, pinnedPubkey, cookieFile, proxySSLCert, proxySSLKey, proxySSLCAInfo) and libcurl's own (~/.netrc, the TLS library's configuration and CA store, a Kerberos credential cache); the configured credential helpers' stores; what a remote helper reads", "the runtime's installation — the interpreter, its standard library and site-packages (PyYAML) — and the terminal sh opens (the loader's, the C library's and the name service's part is the platform's: references/project-tools.md § Header contract)"]
#   writes: ["<common git dir>/refs/remotes/** — new task only; <common git dir> = rev-parse --git-common-dir: the git directory, the main repository's for a linked worktree, the submodule's git directory under the superproject's modules/ for a submodule", "<common git dir>/reftable/** — in place of refs/ in a reftable repository", "<common git dir>/logs/refs/remotes/** — when the repository keeps reflogs", "<common git dir>/objects/**", "<common git dir>/config — new task only: a promisor remote the server advertises, when promisor.acceptFromServerUrl, or promisor.acceptFromServer with promisor.storeFields, accepts it; and under <common git dir> a remote helper's private refs and marks", "the fetch's transport, new task only, in its own places outside the project: the configured credential helpers' stores (a credential used is stored again after success and erased when the server rejects it — ~/.git-credentials, $XDG_CONFIG_HOME/git/credentials, a keyring; credential-cache may start a daemon that outlives the run, its socket under $XDG_CACHE_HOME/git/credential/), ssh's known_hosts when its configuration sets StrictHostKeyChecking accept-new or no, and what a remote helper writes"]
#   network: ["the remote of the current branch's upstream — new task only — at its URL after url.<base>.insteadOf, through the proxy the configuration or the environment names (core.gitProxy's command for a git:// remote), and the host its first redirect names (every redirect under http.followRedirects=true)", "the hosts the fetch's transport contacts on its own, new task only: a Kerberos KDC when the server offers Negotiate, a jump host or proxy command ssh's configuration names, the service a credential helper uses, the hosts a remote helper reaches"]
#   env: [PATH, HOME, XDG_CONFIG_HOME, LC_ALL, LC_CTYPE, LANG, SSH_AUTH_SOCK, http_proxy, https_proxy, all_proxy, no_proxy, HTTP_PROXY, HTTPS_PROXY, ALL_PROXY, NO_PROXY, DBUS_SESSION_BUS_ADDRESS, XDG_RUNTIME_DIR, XDG_CACHE_HOME, SSL_CERT_FILE, SSL_CERT_DIR]
#   replay_input: upstream
# environment: {platforms: [linux], requires: [{program: python3, version_cmd: [python3, --version]}, {program: git, version_cmd: [git, --version], min: "2.29"}]}
# provenance: {task: task_20261126_112949_phase-start-v3.md, promoted: 2026-11-26}
# dev-flow:end
"""phase-start: the project facts of the phase start checklist in one run.

Realization of the dev-flow skill's shipped card phase-start v3, written from the card alone
(references/project-tools.md, Seeding from shipped cards). Standard library plus PyYAML, the
YAML parser the card names in effects.reads. Every rule below cites the card part it realizes.
"""
import functools
import os
import re
import signal
import subprocess
import sys
import time

# card: inputs.phase
PHASES = ('onboard', 'research', 'concept', 'spec', 'plan', 'implement', 'test', 'review', 'verify',
          'propagate', 'fix', 'rule', 'skill', 'tool', 'ask', 'todo', 'do', 'subtask', 'status', 'audit',
          'adopt')
OPTIONS = ('phase', 'key', 'paths', 'task', 'git-dir', 'upstream')
USAGE = ('usage: phase-start <root> <skill> --phase=<phase> [--key=<key>] [--paths=<paths>] '
         '[--task=<task>] [--git-dir=<git_dir>] [--upstream=<upstream>]')
NONE = '—'
SEP = ' · '
FETCH_TIMEOUT = 30   # card: behavior, upstream — the fetch gets 30 seconds
KILL_GRACE = 5       # card: SIGKILL once the fetch exited or 5 seconds passed
TASK_ID = re.compile(r'task_[A-Za-z0-9_-]+')
SEVERITY = {'must': 0, 'should': 1, 'prefer': 2}
# card: effects.env — what the fetch passes on from the caller, when set
FETCH_PASS = ('SSH_AUTH_SOCK', 'http_proxy', 'https_proxy', 'all_proxy', 'no_proxy', 'HTTP_PROXY',
              'HTTPS_PROXY', 'ALL_PROXY', 'NO_PROXY', 'DBUS_SESSION_BUS_ADDRESS', 'XDG_RUNTIME_DIR',
              'XDG_CACHE_HOME', 'SSL_CERT_FILE', 'SSL_CERT_DIR')
LINE_BREAK = re.compile(r'\r\n|\r|\n')
FENCE = re.compile(r'^ {0,3}(`{3,}|~{3,})')
HEADING = re.compile(r'^ {0,3}(#{1,6})(?=[ \t]|$)(.*)$')
LETTERS = re.compile(r'[^\W\d_]+')


class Stop(Exception):
    """An exit before the facts: a usage error (3) or cannot decide (2)."""

    def __init__(self, code, message):
        super().__init__(message)
        self.code = code
        self.message = message


class Unparsable(Exception):
    """YAML the parser rejects, a value it cannot construct included."""


class GitFail(Exception):
    """A git command a fact needs exited non-zero."""

    def __init__(self, sub, why):
        super().__init__(why)
        self.value = '? git %s failed: %s' % (sub, copy(why))


def emit(stream, text):
    enc = getattr(stream, 'encoding', None) or 'utf-8'
    try:
        data = text.encode(enc, 'surrogateescape')
    except UnicodeEncodeError:
        data = text.encode(enc, 'replace')
    stream.flush()
    stream.buffer.write(data)
    stream.buffer.flush()


def copy(value):
    """card: behavior — a copied value: each line break a space, ';' written ',', '·' written '-'."""
    text = value if isinstance(value, str) else str(value)
    return LINE_BREAK.sub(' ', text).replace(';', ',').replace('·', '-')


def field(value):
    """A YAML scalar as a copied field; absent, null or not a scalar prints as none."""
    return copy(value) if isinstance(value, str) else NONE


def scalar(value):
    return value if isinstance(value, str) else None


def as_seq(value):
    return value if isinstance(value, list) else []


def as_list(value):
    if isinstance(value, list):
        return value
    return [value] if isinstance(value, str) else []


def unexpected(exc):
    return '? ' + copy('%s: %s' % (type(exc).__name__, exc))


# ---------------------------------------------------------------- files, Markdown, YAML

def read_text(path):
    """card: a file is read as UTF-8, a leading BOM dropped, an invalid byte replaced."""
    with open(path, 'rb') as handle:
        data = handle.read()
    text = data.decode('utf-8', 'replace')
    return text[1:] if text.startswith('\ufeff') else text


def split_lines(text):
    """card: a line ends at \\r\\n, \\r or \\n."""
    return LINE_BREAK.split(text)


def md_lines(text):
    """(line, fenced) pairs; card: a fenced block runs from a fence of >= 3 backticks or tildes
    to the next line starting so with at least as many of the same character, else to the end."""
    out = []
    fence = None
    for line in split_lines(text):
        found = FENCE.match(line)
        if fence is None:
            if found:
                fence = (found.group(1)[0], len(found.group(1)))
                out.append((line, True))
            else:
                out.append((line, False))
        else:
            if found and found.group(1)[0] == fence[0] and len(found.group(1)) >= fence[1]:
                fence = None
            out.append((line, True))
    return out


def heading(line, fenced=False):
    """(level, text) of an ATX heading outside a fence, else None."""
    if fenced:
        return None
    found = HEADING.match(line)
    if not found:
        return None
    text = found.group(2).strip()
    text = re.sub(r'(?:^|[ \t]+)#+[ \t]*$', '', text).strip()
    return len(found.group(1)), text


def is_row(line, fenced):
    return not fenced and line.lstrip().startswith('|')


def cells(line):
    text = line.strip()
    if text.startswith('|'):
        text = text[1:]
    if text.endswith('|') and not text.endswith('\\|'):
        text = text[:-1]
    return [part.strip().replace('\\|', '|') for part in re.split(r'(?<!\\)\|', text)]


def is_delimiter(row):
    return bool(row) and all(re.fullmatch(r':?-+:?', c) for c in row)


def section(lines, level, title):
    """The lines under the first heading of that level and text, up to the next heading of
    level <= level; None when there is no such heading."""
    start = None
    for i, (line, fenced) in enumerate(lines):
        h = heading(line, fenced)
        if h and h[0] == level and h[1] == title:
            start = i + 1
            break
    if start is None:
        return None
    out = []
    for line, fenced in lines[start:]:
        h = heading(line, fenced)
        if h and h[0] <= level:
            break
        out.append((line, fenced))
    return out


def first_table(lines):
    """Header cells and body rows of the first table in lines (a run of '|' lines whose second
    line is a delimiter row); (None, []) when there is none."""
    run = []
    for line, fenced in lines:
        if is_row(line, fenced):
            run.append(cells(line))
        elif run:
            break
    if len(run) < 2 or not is_delimiter(run[1]):
        return None, []
    return run[0], [r for r in run[2:] if not is_delimiter(r)]


def to_raw(yaml, node):
    """card: a value read from YAML prints as the scalar's text in the file; a null reads as
    absent — a null field is left out of its mapping, a null list element out of its list."""
    if node is None:
        return None
    if isinstance(node, yaml.ScalarNode):
        return None if node.tag == 'tag:yaml.org,2002:null' else node.value
    if isinstance(node, yaml.SequenceNode):
        out = []
        for child in node.value:
            value = to_raw(yaml, child)
            if value is not None:
                out.append(value)
        return out
    if isinstance(node, yaml.MappingNode):
        out = {}
        for key_node, value_node in node.value:
            key = to_raw(yaml, key_node)
            value = to_raw(yaml, value_node)
            if isinstance(key, str) and value is not None:
                out[key] = value
        return out
    return None


# ---------------------------------------------------------------- selectors and globs

def segment_regex(seg):
    """One glob segment: '*' and '?' inside the segment, '[...]' read as fnmatch reads it."""
    out = []
    i = 0
    n = len(seg)
    while i < n:
        c = seg[i]
        if c == '*':
            out.append('.*')
        elif c == '?':
            out.append('.')
        elif c == '[':
            j = i + 1
            if j < n and seg[j] == '!':
                j += 1
            if j < n and seg[j] == ']':
                j += 1
            close = seg.find(']', j)
            if close < 0:
                out.append(re.escape('['))   # a '[' with no closing ']' is literal
            else:
                body = seg[i + 1:close]
                negate = body.startswith('!')
                out.append(class_regex(body[1:] if negate else body, negate))
                i = close + 1
                continue
        else:
            out.append(re.escape(c))
        i += 1
    return re.compile('(?s:%s)\\Z' % ''.join(out))


def class_regex(body, negate):
    """A '-' first or last is a member; 'a-z' a range; a ']' first is a member."""
    items = []
    i = 0
    while i < len(body):
        c = body[i]
        if i + 2 < len(body) and body[i + 1] == '-':
            d = body[i + 2]
            if c <= d:
                items.append('%s-%s' % (re.escape(c), re.escape(d)))
            i += 3
        else:
            items.append(re.escape(c))
            i += 1
    if not items:
        return '.' if negate else '(?!)'
    return '[%s%s]' % ('^' if negate else '', ''.join(items))


@functools.lru_cache(maxsize=None)
def compiled(seg):
    return segment_regex(seg)


def glob_matches(glob, path):
    """card: '**' = zero or more segments; '*', '?', '[...]' inside one segment."""
    gs = glob.split('/')
    ps = path.split('/')

    @functools.lru_cache(maxsize=None)
    def at(i, j):
        if i == len(gs):
            return j == len(ps)
        if gs[i] == '**':
            return at(i + 1, j) or (j < len(ps) and at(i, j + 1))
        return j < len(ps) and bool(compiled(gs[i]).match(ps[j])) and at(i + 1, j + 1)

    return at(0, 0)


def covers(glob, path):
    """card: a path ending in '/' names a directory, covered by a glob whose text before its first
    '*', '?' or '[' starts with that path, or is a prefix of it ending at a '/', or is empty while
    the glob holds a '/' or '**'; any other path is matched by the glob."""
    if path.endswith('/'):
        found = re.search(r'[*?\[]', glob)
        head = glob[:found.start()] if found else glob
        return (head.startswith(path)
                or (head.endswith('/') and path.startswith(head))
                or (head == '' and ('/' in glob or '**' in glob)))
    return glob_matches(glob, path)


def selector_matches(selector, phase, paths):
    """card: a selector matches when the phase is in its phases or one of its paths globs covers
    one of the input paths; a selector that is not a mapping matches nothing. The caller treats
    an absent or null selector as always-on."""
    if not isinstance(selector, dict):
        return False
    if phase in [p for p in as_list(selector.get('phases')) if isinstance(p, str)]:
        return True
    for glob in as_list(selector.get('paths')):
        if isinstance(glob, str) and any(covers(glob, p) for p in paths):
            return True
    return False


def outside(path):
    """card: absolute by the platform's rule, starting with '/' or '\\', or holding a '..'
    segment between '/' — tested as written, before any joining."""
    return os.path.isabs(path) or path.startswith(('/', '\\')) or '..' in path.split('/')


# ---------------------------------------------------------------- git

def first_line(raw):
    for line in raw.decode('utf-8', 'replace').splitlines():
        if line.strip():
            return line.strip()
    return None


def why(code, err):
    """card: the command's first non-empty stderr line, else exit <code>."""
    return first_line(err) or 'exit %d' % code


def one_path(raw):
    """A single path git prints, minus one trailing line feed."""
    text = raw.decode('utf-8', 'surrogateescape')
    return text[:-1] if text.endswith('\n') else text


def is_local(url):
    """card: local when a file:// URL or a path — no <scheme>://, and no ':' or a '/' before
    its first ':' (host:path is a remote)."""
    if url.startswith('file://'):
        return True
    if re.match(r'[A-Za-z][A-Za-z0-9+.-]*://', url):
        return False
    colon = url.find(':')
    return colon < 0 or '/' in url[:colon]


def age(stamp):
    """card: <d>d, <h>h or <m>m, rounded down; a date in the future is 0m."""
    delta = time.time() - stamp
    if delta < 0:
        return '0m'
    if delta >= 86400:
        return '%dd' % (delta // 86400)
    if delta >= 3600:
        return '%dh' % (delta // 3600)
    return '%dm' % (delta // 60)


def parse_log(raw):
    """Commits of `log --format=%x00%h -z --name-only`: each commit starts with a NUL, then its
    short hash, then its files NUL-separated (the first one after a line feed)."""
    commits = []
    expect_hash = False
    first = False
    for token in raw.split(b'\0'):
        if token == b'':
            expect_hash = True
            continue
        if expect_hash or not commits:
            commits.append([token.decode('utf-8', 'surrogateescape').strip(), 0])
            expect_hash = False
            first = True
            continue
        if first and token.startswith(b'\n'):
            token = token[1:]
        first = False
        if token:
            commits[-1][1] += 1
    return commits


class Git:
    """card: behavior, GIT — every command from root as git -c core.hooksPath=<null device>
    -c core.fsmonitor=false --git-dir=<git dir> --work-tree=<root> …, in a child environment of
    only the listed variables; configuration passed through GIT_CONFIG_COUNT/KEY/VALUE."""

    BASE = (('log.showSignature', 'false'), ('diff.orderFile', os.devnull),
            ('maintenance.auto', 'false'), ('gc.auto', '0'))

    def __init__(self, root, git_dir):
        self.root = root
        self.dir = git_dir
        self.env = {k: os.environ[k] for k in ('PATH', 'HOME', 'XDG_CONFIG_HOME') if k in os.environ}
        self.env.update({'LC_ALL': 'C', 'GIT_TERMINAL_PROMPT': '0', 'GIT_ASKPASS': '',
                         'GIT_NO_LAZY_FETCH': '1', 'GIT_TRACE2': '0', 'GIT_TRACE2_EVENT': '0',
                         'GIT_TRACE2_PERF': '0'})
        self._pairs = None
        self._pairs_fail = None
        self._version = None
        self._lazy = None

    def argv(self, args):
        return (['git', '-c', 'core.hooksPath=' + os.devnull, '-c', 'core.fsmonitor=false',
                 '--git-dir=' + self.dir, '--work-tree=' + self.root] + list(args))

    def environ(self, pairs, extra=None):
        env = dict(self.env)
        env['GIT_CONFIG_COUNT'] = str(len(pairs))
        for i, (key, value) in enumerate(pairs):
            env['GIT_CONFIG_KEY_%d' % i] = key
            env['GIT_CONFIG_VALUE_%d' % i] = value
        if extra:
            env.update(extra)
        return env

    def raw_run(self, args, pairs, extra=None):
        proc = subprocess.run(self.argv(args), cwd=self.root, env=self.environ(pairs, extra),
                              stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        return proc.returncode, proc.stdout, proc.stderr

    def pairs(self):
        """card: hook.<name>.enabled=false for each name a hook.<name>.* key gives (the text
        between the first and the last dot), plus the fixed settings."""
        if self._pairs_fail is not None:
            raise self._pairs_fail
        if self._pairs is None:
            code, out, err = self.raw_run(['config', '-z', '--name-only', '--get-regexp', r'^hook\.'],
                                          list(self.BASE))
            if code not in (0, 1):
                self._pairs_fail = GitFail('config', why(code, err))
                raise self._pairs_fail
            names = []
            for raw in out.split(b'\0'):
                key = raw.decode('utf-8', 'surrogateescape').strip('\n')
                first, last = key.find('.'), key.rfind('.')
                if key and last > first >= 0:
                    name = key[first + 1:last]
                    if name not in names:
                        names.append(name)
            self._pairs = [('hook.%s.enabled' % n, 'false') for n in names] + list(self.BASE)
        return self._pairs

    def run(self, args, extra=None):
        return self.raw_run(args, self.pairs(), extra)

    def need(self, sub, args):
        code, out, err = self.run(args)
        if code != 0:
            raise GitFail(sub, why(code, err))
        return out

    def config(self, *args):
        """A config lookup: None on exit 1 (no such key), its output on 0."""
        code, out, err = self.run(['config'] + list(args))
        if code == 1:
            return None
        if code != 0:
            raise GitFail('config', why(code, err))
        return out

    def version(self):
        """(major, minor, patch) or None, the label for messages, (major, minor) or None."""
        if self._version is None:
            code, out, err = self.raw_run(['--version'], list(self.BASE))
            text = out.decode('utf-8', 'replace')
            full = re.search(r'(\d+)\.(\d+)\.(\d+)', text)
            short = re.search(r'(\d+)\.(\d+)', text)
            lines = [line for line in text.splitlines() if line.strip()]
            label = full.group(0) if full else (lines[0].strip() if lines else 'exit %d' % code)
            self._version = (tuple(int(x) for x in full.groups()) if full else None, label,
                             tuple(int(x) for x in short.groups()) if short else None)
        return self._version

    def lazy(self):
        """card: a partial clone with git older than 2.45.1, or a version with no
        <major>.<minor>.<patch>: the fetch, rev-list, diff, log and check-ignore do not run."""
        if self._lazy is None:
            full, label, _ = self.version()
            partial = False
            if full is None or full < (2, 45, 1):
                if self.config('--get', 'extensions.partialClone') is not None:
                    partial = True
                else:
                    out = self.config('-z', '--type=bool', '--get-regexp', r'^remote\..*\.promisor$')
                    for record in (out or b'').split(b'\0'):
                        if record.partition(b'\n')[2] == b'true':
                            partial = True
            self._lazy = ('? git %s may fetch lazily (2.45.1 or later)' % copy(label)) if partial else ''
        return self._lazy

    def fetch(self, args, extra):
        """card: 30 seconds; past that the process group gets SIGTERM, then SIGKILL as soon as
        the fetch has exited or 5 seconds have passed. None on success, else the reason."""
        proc = subprocess.Popen(self.argv(args), cwd=self.root, env=self.environ(self.pairs(), extra),
                                stdin=subprocess.DEVNULL, stdout=subprocess.PIPE,
                                stderr=subprocess.PIPE, start_new_session=True)
        try:
            _, err = proc.communicate(timeout=FETCH_TIMEOUT)
        except subprocess.TimeoutExpired:
            self.signal(proc, signal.SIGTERM)
            try:
                proc.wait(timeout=KILL_GRACE)
            except subprocess.TimeoutExpired:
                pass
            self.signal(proc, signal.SIGKILL)
            try:
                proc.communicate(timeout=KILL_GRACE)
            except subprocess.TimeoutExpired:
                for pipe in (proc.stdout, proc.stderr):
                    pipe.close()
                proc.wait()
            return 'timeout after %d s' % FETCH_TIMEOUT
        if proc.returncode != 0:
            return why(proc.returncode, err)
        return None

    @staticmethod
    def signal(proc, sig):
        try:
            os.killpg(proc.pid, sig)
        except (ProcessLookupError, PermissionError):
            pass


# ---------------------------------------------------------------- the facts

class Facts:
    ORDER = ('tasks', 'task', 'upstream', 'rules', 'skills', 'tools', 'budget', 'styles', 'profile',
             'docs', 'seeds', 'start')

    def __init__(self, yaml, root, skill, phase, key, paths, task, git_dir, upstream):
        self.yaml = yaml
        self.root = os.path.abspath(root)
        self.skill = os.path.abspath(skill)
        self.phase = phase
        self.key = key
        # card: paths is split at ',', each element trimmed, empty elements dropped, never normalized
        self.paths = [p.strip() for p in paths.split(',') if p.strip()] if paths else []
        self.task = task
        self.upstream = upstream
        gd = os.path.abspath(git_dir) if git_dir is not None else os.path.join(self.root, '.git')
        self.git = Git(self.root, gd) if os.path.exists(gd) else None
        # facts the budget and start values read; None = the fact was not established
        self.rule_items = None
        self.skill_items = None
        self.tool_items = None
        self.stage = '?'

    def path(self, *parts):
        return os.path.join(self.root, *parts)

    def lines(self):
        out = []
        for name in self.ORDER:
            try:
                value = getattr(self, 'fact_' + name)()
            except Exception as exc:  # card: an unexpected error inside one fact is that fact
                value = unexpected(exc)
            out.append('%s: %s' % (name, value))
        return out

    def load_yaml(self, path):
        """The raw tree of a YAML file; OSError when unreadable, Unparsable when not YAML."""
        return self.parse_yaml(read_text(path))

    def parse_yaml(self, text):
        yaml = self.yaml
        try:
            yaml.load(text, Loader=yaml.SafeLoader)   # a value the parser cannot construct
            node = yaml.compose(text, Loader=yaml.SafeLoader)
        except Exception as exc:
            raise Unparsable(str(exc)) from exc
        return to_raw(yaml, node)

    def index(self, rel):
        """A project index: 'absent', or its mapping; Unparsable when not YAML or not a mapping."""
        try:
            data = self.load_yaml(self.path(rel))
        except (FileNotFoundError, NotADirectoryError):
            return 'absent'
        except (OSError, ValueError) as exc:
            raise Unparsable(str(exc)) from exc
        if not isinstance(data, dict):
            raise Unparsable('not a mapping')
        return data

    # -- tasks
    def fact_tasks(self):
        """card: the rows of the table under '## Active Tasks' in .dev_flow/active_context.md."""
        try:
            text = read_text(self.path('.dev_flow', 'active_context.md'))
        except (FileNotFoundError, NotADirectoryError):
            return NONE
        lines = section(md_lines(text), 2, 'Active Tasks')
        if lines is None:
            return NONE
        _, rows = first_table(lines)
        elements = []
        for row in rows:
            first = row[0] if row else ''
            link = re.search(r'\[([^\]]*)\]\(', first)
            task_id = link.group(1) if link else first.strip()
            fields = [task_id] + [row[i] if i < len(row) else '' for i in range(1, 5)]
            elements.append(SEP.join(copy(f) if f.strip() else NONE for f in fields))
        return '; '.join(elements) or NONE

    # -- task
    def fact_task(self):
        if self.task is None:
            self.stage = NONE
            return NONE
        if not TASK_ID.fullmatch(self.task):
            return '? not a task id ' + copy(self.task)
        try:
            text = read_text(self.path('.dev_flow', 'tasks', self.task + '.md'))
        except (FileNotFoundError, NotADirectoryError):
            return '? no task file %s.md' % copy(self.task)
        lines = md_lines(text)
        status = autonomy = None
        for line, fenced in lines:
            if fenced:
                continue
            found = re.match(r' {0,3}>\s*\*\*Status:\*\*(.*)$', line)
            if found and status is None:
                status = found.group(1)
            found = re.match(r' {0,3}>\s*\*\*Autonomy:\*\*(.*)$', line)
            if found and autonomy is None:
                autonomy = found.group(1)
        work = section(lines, 2, 'Current Work Item') or []
        _, rows = first_table(work)
        row_values = {}
        for row in rows:
            if row and row[0] not in row_values:
                row_values[row[0]] = row[1] if len(row) > 1 else ''
        phase = row_values.get('**Pipeline phase**')
        stage = row_values.get('**Stage**')
        style = row_values.get('**Role style**')
        values = [token(v) for v in (status, phase, stage, style, autonomy)]
        nxt = next_text(lines)
        self.stage = values[2]
        return '%s · status %s · phase %s · stage %s · style %s · autonomy %s · next %s' % (
            copy(self.task), values[0], values[1], values[2], values[3], values[4], nxt)

    # -- upstream
    def fact_upstream(self):
        if self.task is not None:
            return 'skipped (continuing task)'
        if self.git is None:
            return 'none (not a git repository)'
        try:
            return self.look()
        except GitFail as fail:
            return fail.value

    def look(self):
        git = self.git
        code, out, err = git.run(['symbolic-ref', '-q', 'HEAD'])
        if code == 1:
            return 'none (detached HEAD)'
        if code != 0:
            raise GitFail('symbolic-ref', why(code, err))
        ref = one_path(out)
        branch = ref[len('refs/heads/'):] if ref.startswith('refs/heads/') else ref
        merges = git.config('-z', '--get-all', 'branch.%s.merge' % branch)
        if merges is None:
            return 'none (no upstream)'
        merge = merges.split(b'\0')[0].decode('utf-8', 'surrogateescape')
        git.need('rev-parse', ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'])
        remote = git.config('-z', '--get', 'branch.%s.remote' % branch)
        if remote is None:
            return 'none (no upstream)'
        remote = remote.split(b'\0')[0].decode('utf-8', 'surrogateescape')
        lazy = git.lazy()
        if lazy:
            return lazy
        failure = self.fetch(remote, merge)
        try:
            state = self.state()
        except GitFail as fail:
            state = fail.value
        if failure is not None:
            return '? fetch failed: %s — last fetched state: %s' % (copy(failure), state)
        return state

    def fetch(self, remote, merge):
        """card: the upstream fetch; None when it succeeded, else the failure's reason."""
        git = self.git
        short = git.version()[2]
        if short is not None and short < (2, 29):
            return 'git older than 2.29'
        if self.upstream is not None:
            repo = self.upstream
            target = repo
            if is_local(repo) and not repo.startswith('file://'):
                target = os.path.abspath(repo)
            refspec = '+refs/heads/*:refs/remotes/%s/*' % remote
        else:
            tracking = one_path(git.need('rev-parse', ['rev-parse', '--symbolic-full-name', '@{u}']))
            if not tracking.startswith('refs/remotes/'):
                return 'upstream ref outside refs/remotes/: ' + tracking
            code, out, err = git.run(['ls-remote', '--get-url', '--end-of-options', remote])
            if code != 0:
                return 'ls-remote --get-url failed: ' + why(code, err)
            repo = one_path(out)
            target = remote
            refspec = '+%s:%s' % (merge, tracking)
        ssh = git.config('-z', '--get', 'core.sshCommand')
        ssh = ssh.split(b'\0')[0].decode('utf-8', 'surrogateescape') if ssh is not None else 'ssh'
        args = ['-c', 'fetch.writeCommitGraph=false', '-c', 'fetch.bundleURI=',
                '-c', 'credential.interactive=false', '-c', 'http.saveCookies=false',
                'fetch', '-q', '--no-tags', '--no-prune', '--no-prune-tags', '--no-recurse-submodules',
                '--no-write-fetch-head', '--no-auto-maintenance', '--refmap=']
        if is_local(repo):
            args.append('--upload-pack=git -c uploadpack.packObjectsHook=env upload-pack')
        args += ['--end-of-options', target, refspec]
        extra = {'GIT_COMMITTER_NAME': 'phase-start', 'GIT_COMMITTER_EMAIL': 'phase-start@localhost',
                 'GIT_SSH_COMMAND': ssh + ' -o BatchMode=yes -o UpdateHostKeys=no -o ControlMaster=no'
                                          ' -o ClearAllForwardings=yes'}
        for name in FETCH_PASS:
            if name in os.environ:
                extra[name] = os.environ[name]
        return git.fetch(args, extra)

    def state(self):
        """card: N incoming, the incoming files, M unpushed, and the age of the oldest outgoing."""
        git = self.git
        incoming = int(git.need('rev-list', ['rev-list', '--count', 'HEAD..@{u}', '--']).strip() or 0)
        raw = git.need('diff', ['diff', '--no-renames', '-z', '--name-only', '--ignore-submodules=none',
                                'HEAD...@{u}', '--'])
        files = [f.decode('utf-8', 'surrogateescape') for f in raw.split(b'\0') if f]
        unpushed = int(git.need('rev-list', ['rev-list', '--count', '@{u}..HEAD', '--']).strip() or 0)
        if self.paths:
            touch = [f for f in files
                     if any(f == p or (p.endswith('/') and f.startswith(p)) for p in self.paths)]
            inner = '%d touch the task: %s' % (len(touch), ', '.join(copy(f) for f in touch) or NONE)
        else:
            raw = git.need('log', ['log', '--no-mailmap', '--no-renames', '--format=%x00%h', '-z',
                                   '--name-only', '--diff-merges=first-parent',
                                   '--ignore-submodules=none', 'HEAD..@{u}', '--'])
            commits = parse_log(raw)
            inner = 'task files unknown: ' + (
                ', '.join('%s %d files' % (copy(h), n) for h, n in commits) or NONE)
        value = '%d incoming (%s) · %d unpushed' % (incoming, inner, unpushed)
        if unpushed > 0:
            raw = git.need('log', ['log', '--no-mailmap', '--format=%ct', '@{u}..HEAD', '--'])
            stamps = [int(x) for x in raw.split() if x.isdigit()]
            if stamps:
                value += ' (oldest %s)' % age(min(stamps))
        return value

    # -- rules
    def fact_rules(self):
        rel = '.dev_flow/rules/_index.yaml'
        try:
            data = self.index(rel)
        except Unparsable:
            return '? unparsable ' + rel
        if data == 'absent':
            self.rule_items = []
            return NONE
        items = []
        for category in as_seq(data.get('categories')):
            if not isinstance(category, dict):
                continue
            for rule in as_seq(category.get('rules')):
                if not isinstance(rule, dict) or 'moved_to' in rule:
                    continue
                selector = rule['applies_to'] if 'applies_to' in rule else category.get('applies_to')
                if selector is not None and not selector_matches(selector, self.phase, self.paths):
                    continue
                items.append((rule, category))
        items.sort(key=lambda item: SEVERITY.get(scalar(item[0].get('severity')), 3))
        elements = []
        self.rule_items = []
        for rule, category in items:
            name = field(rule.get('name'))
            elements.append(SEP.join([name, field(rule.get('severity')), field(rule.get('summary')),
                                      '%s#%s' % (field(category.get('file')), name)]))
            self.rule_items.append((field(category.get('category')), name))
        return '; '.join(elements) or NONE

    # -- skills
    def fact_skills(self):
        rel = '.dev_flow/skills/_index.yaml'
        try:
            data = self.index(rel)
        except Unparsable:
            return '? unparsable ' + rel
        if data == 'absent':
            self.skill_items = []
            return NONE
        base = self.path('.dev_flow', 'skills')
        matched, topical, tail = [], [], []
        items = []
        for domain in as_seq(data.get('domains')):
            if not isinstance(domain, dict) or scalar(domain.get('path')) is None:
                continue
            dpath = domain['path'] if domain['path'].endswith('/') else domain['path'] + '/'
            if outside(dpath):
                tail.append('? %s outside .dev_flow/skills/' % copy(dpath))
                continue
            try:
                index = self.load_yaml(os.path.join(base, dpath + '_index.yaml'))
            except (OSError, ValueError, Unparsable):
                index = None
            if not isinstance(index, dict):
                tail.append('? %s_index.yaml unreadable' % copy(dpath))
                continue
            dsel = index['applies_to'] if 'applies_to' in index else domain.get('applies_to')
            for entry in as_seq(index.get('skills')):
                if not isinstance(entry, dict) or scalar(entry.get('file')) is None:
                    continue
                name = entry['file']
                selector = entry['applies_to'] if 'applies_to' in entry else dsel
                if outside(name):
                    shown = name if (os.path.isabs(name) or name.startswith(('/', '\\'))) else dpath + name
                    element, start = '? %s outside .dev_flow/skills/' % copy(shown), None
                else:
                    stamp, state = freshness(self, os.path.join(base, dpath + name))
                    element = SEP.join([copy(dpath + name), field(entry.get('skill')), stamp])
                    start = (copy(dpath + name), state)
                if selector is not None:
                    if selector_matches(selector, self.phase, self.paths):
                        matched.append(element)
                        if start is not None:
                            items.append(start)
                else:
                    if start is not None:
                        topics = ', '.join(copy(t) for t in as_list(entry.get('topics'))
                                           if isinstance(t, str)) or NONE
                        element += ' · topics ' + topics
                    topical.append(element)
        self.skill_items = items
        return '; '.join(matched + topical + tail) or NONE

    # -- tools
    def fact_tools(self):
        rel = '.dev_flow/tools/_index.yaml'
        try:
            data = self.index(rel)
        except Unparsable:
            return '? unparsable ' + rel
        if data == 'absent':
            self.tool_items = []
            return NONE
        elements, items = [], []
        for entry in as_seq(data.get('tools')):
            if not isinstance(entry, dict) or scalar(entry.get('state')) == 'retired':
                continue
            selector = entry.get('applies_to')
            if selector is not None and not selector_matches(selector, self.phase, self.paths):
                continue
            run = entry.get('run')
            if isinstance(run, list):
                run = ' '.join(x for x in run if isinstance(x, str))
            state = state_of(entry)
            elements.append(SEP.join([field(entry.get('name')), field(entry.get('when_to_use')),
                                      field(run), state]))
            items.append((field(entry.get('name')), state))
        self.tool_items = items
        return '; '.join(elements) or NONE

    # -- budget
    def fact_budget(self):
        n = sum(len(x or []) for x in (self.rule_items, self.skill_items, self.tool_items))
        budget = self.budget()
        if budget is None:
            return 'no budget set'
        if n > budget:
            return 'over — knowledge-overload phase=%s n=%d' % (copy(self.phase), n)
        return '%d of %d' % (n, budget)

    def budget(self):
        """card: the first integer in the Value cell (column 2 when no header names it) of the
        activation_budget row of the Thresholds table in <skill>/references/docs-scaling.md."""
        try:
            text = read_text(os.path.join(self.skill, 'references', 'docs-scaling.md'))
        except (OSError, ValueError):
            return None
        lines = md_lines(text)
        for i, (line, fenced) in enumerate(lines):
            h = heading(line, fenced)
            if h and h[1] == 'Thresholds':
                header, rows = first_table(section(lines, h[0], 'Thresholds') or [])
                if header is None:
                    return None
                column = header.index('Value') if 'Value' in header else 1
                for row in rows:
                    if row and row[0].strip('`').strip() == 'activation_budget':
                        found = re.search(r'\d+', row[column]) if column < len(row) else None
                        return int(found.group(0)) if found else None
                return None
        return None

    # -- styles
    def fact_styles(self):
        try:
            text = read_text(self.path('.dev_flow', 'output_styles.md'))
        except (FileNotFoundError, NotADirectoryError):
            return 'absent'
        profiles = []
        current = None
        for line, fenced in md_lines(text):
            h = heading(line, fenced)
            if h and h[0] <= 2:
                current = None
                if h[0] == 2 and h[1].startswith('Profile:'):
                    current = {'name': h[1][len('Profile:'):].strip(), 'lines': []}
                    profiles.append(current)
                continue
            if current is not None and not fenced:
                current['lines'].append(line)
        base = {}
        narrower = []
        for profile in profiles:
            applies = next((l for l in profile['lines'] if '**Applies to:**' in l), None)
            if applies is not None and ('phases:' in applies or 'when:' in applies):
                narrower.append(copy(profile['name']))
                continue
            if applies is None:
                continue
            found = LETTERS.search(applies.split('**Applies to:**', 1)[1])
            register = found.group(0).lower() if found else None
            if register is not None and register not in base:
                base[register] = language(profile['lines'])
        value = 'present · documentation %s · chat %s' % (base.get('documentation') or NONE,
                                                          base.get('chat') or NONE)
        if narrower:
            value += ' · narrower ' + ', '.join(narrower)
        return value

    # -- profile
    def fact_profile(self):
        folder = self.path('.dev_flow', 'profile')
        if not os.path.isdir(folder):
            return 'absent'
        files = [n for n in ('user.md', 'environment.md') if os.path.exists(os.path.join(folder, n))]
        entries = []
        for name in files:
            try:
                text = read_text(os.path.join(folder, name))
            except (OSError, ValueError):
                continue
            entries.extend(profile_entries(text))
        return SEP.join([', '.join(files) or NONE, 'ignored ' + self.ignored(),
                         ', '.join(entries) or NONE])

    def ignored(self):
        if self.git is None:
            return 'no git'
        try:
            lazy = self.git.lazy()
            if lazy:
                return lazy
            code, _, err = self.git.run(['check-ignore', '-q', '.dev_flow/profile/'])
        except GitFail as fail:
            return fail.value
        if code == 0:
            return 'yes'
        if code == 1:
            return 'no'
        return '? ' + copy(why(code, err))

    # -- docs
    def fact_docs(self):
        return SEP.join('%s %s' % (n, 'yes' if os.path.exists(self.path('docs', n + '.md')) else 'no')
                        for n in ('_index', '_glossary', '_framework'))

    # -- seeds
    def fact_seeds(self):
        try:
            data = self.load_yaml(os.path.join(self.skill, 'tools', '_index.yaml'))
        except (FileNotFoundError, NotADirectoryError):
            return NONE
        except (OSError, ValueError, Unparsable):
            return '? unparsable shipped index'
        if not isinstance(data, dict):
            return '? unparsable shipped index'
        router = {}
        try:
            routed = self.index('.dev_flow/tools/_index.yaml')
        except Unparsable:
            routed = 'absent'
        if routed != 'absent':
            for entry in as_seq(routed.get('tools')):
                if isinstance(entry, dict) and scalar(entry.get('name')) is not None:
                    router.setdefault(entry['name'], entry)
        cards = [c for c in as_seq(data.get('shipped_cards'))
                 if isinstance(c, dict) and scalar(c.get('name')) is not None]
        elements = []
        for card in sorted(cards, key=lambda c: c['name']):
            entry = router.get(card['name'])
            seeded = entry.get('seeded_from') if entry is not None else None
            version = scalar(seeded.get('version')) if isinstance(seeded, dict) else None
            elements.append('%s %s seeded v%s / shipped v%s' % (
                copy(card['name']), state_of(entry) if entry is not None else 'absent',
                copy(version) if version is not None else NONE, field(card.get('version'))))
        return '; '.join(elements) or NONE

    # -- start
    def fact_start(self):
        parts = []
        if self.key is not None:
            parts.append('phase %s:%s' % (copy(self.phase), copy(self.key)))
        if self.rule_items is None:
            parts.append('rules ?')
        elif not self.rule_items:
            parts.append('rules —')
        else:
            groups = {}
            for category, name in self.rule_items:
                groups.setdefault(category, []).append(name)
            parts.append('rules ' + '; '.join('%s: %s' % (c, ', '.join(n)) for c, n in groups.items()))
        for label, items in (('skills', self.skill_items), ('tools', self.tool_items)):
            if items is None:
                parts.append(label + ' ?')
            elif not items:
                parts.append(label + ' —')
            else:
                parts.append(label + ' ' + ', '.join('%s (%s)' % item for item in items))
        parts.append('stage ' + self.stage)
        return SEP.join(parts)


def token(raw):
    """card: the first backtick-quoted token of the value, else the value trimmed; none when the
    line or row is missing or its value is empty."""
    if raw is None:
        return NONE
    found = re.search(r'`([^`]*)`', raw)
    value = found.group(1) if found else raw.strip()
    return copy(value) if value.strip() else NONE


def next_text(lines):
    """card: the text after '**Next:** ' on the first Next line of the last '### Subtask:' block
    whose '> Author:' line does not carry Status: `done` (a block ends at the next heading of
    level 1-3; no Author line = not done); no earlier block is read."""
    blocks = []
    current = None
    for line, fenced in lines:
        h = heading(line, fenced)
        if h and h[0] <= 3:
            current = None
            if h[0] == 3 and h[1].startswith('Subtask:'):
                current = {'author': None, 'next': None}
                blocks.append(current)
            continue
        if current is None or fenced:
            continue
        if current['author'] is None and re.match(r' {0,3}>\s*Author:', line):
            current['author'] = line
        if current['next'] is None and '**Next:**' in line:
            current['next'] = line.split('**Next:**', 1)[1].strip()
    open_blocks = [b for b in blocks if b['author'] is None or 'Status: `done`' not in b['author']]
    if not open_blocks or not open_blocks[-1]['next']:
        return NONE
    return copy(open_blocks[-1]['next'])


def freshness(facts, path):
    """card: the stamp of a skill file's front matter: '<state> <written_against>', 'no stamp'
    or 'missing'; with the label start prints for it."""
    try:
        text = read_text(path)
    except (OSError, ValueError):
        return 'missing', 'missing'
    lines = split_lines(text)
    if not lines or lines[0].rstrip() != '---':
        return 'no stamp', 'no stamp'
    end = next((i for i in range(1, len(lines)) if lines[i].rstrip() in ('---', '...')), None)
    if end is None:
        return 'no stamp', 'no stamp'
    try:
        data = facts.parse_yaml('\n'.join(lines[1:end]))
    except Unparsable:
        return 'no stamp', 'no stamp'
    stamp = data.get('freshness') if isinstance(data, dict) else None
    if not isinstance(stamp, dict):
        return 'no stamp', 'no stamp'
    state, against = scalar(stamp.get('state')), scalar(stamp.get('written_against'))
    if state is None and against is None:
        return 'no stamp', 'no stamp'
    return '%s %s' % (field(state), field(against)), field(state)


def state_of(entry):
    """card: <state, else the regime, else —>."""
    for key in ('state', 'regime'):
        if scalar(entry.get(key)) is not None:
            return copy(entry[key])
    return NONE


def language(lines):
    """card: the first capitalized word, other than the line's first word, of the first
    directive line ('- …') containing 'language' in any case; none -> —."""
    for line in lines:
        if re.match(r'\s*- ', line) and 'language' in line.lower():
            words = LETTERS.findall(line)
            for word in words[1:]:
                if word[0].isupper():
                    return copy(word)
            return None
    return None


def profile_entries(text):
    """card: per '## <category>' section, '<category> consent <value>' and per bullet
    '- `<key>` — …' '<category>/<key> <state>'; never a value."""
    entries = []
    category = None
    for line, fenced in md_lines(text):
        if fenced:
            continue
        h = heading(line)
        if h:
            if h[0] <= 2:
                category = h[1] if h[0] == 2 else None
            continue
        if category is None:
            continue
        found = re.match(r' {0,3}>\s*\*\*Consent:\*\*(.*)$', line)
        if found:
            value = found.group(1).split(' — ', 1)[0].strip()
            entries.append('%s consent %s' % (copy(category), copy(value) if value else NONE))
            continue
        found = re.match(r' {0,3}- `([^`]+)`', line)
        if found:
            state = NONE
            for part in line.split(' · ')[1:]:
                if part.startswith('state: '):
                    state = copy(part[len('state: '):].strip()) or NONE
            entries.append('%s/%s %s' % (copy(category), copy(found.group(1)), state))
    return entries


# ---------------------------------------------------------------- entry

def parse_args(argv):
    """card: a usage error — an unknown, value-less or repeated option; not exactly two
    positional arguments; no --phase, or --phase= with an empty value — exits 3."""
    positional, options = [], {}
    for arg in argv:
        if arg.startswith('--'):
            name, eq, value = arg[2:].partition('=')
            if name not in OPTIONS:
                raise Stop(3, usage('unknown option ' + arg.partition('=')[0]))
            if not eq:
                raise Stop(3, usage('option without a value ' + arg))
            if name in options:
                raise Stop(3, usage('repeated option --' + name))
            options[name] = value
        else:
            positional.append(arg)
    if len(positional) != 2:
        raise Stop(3, usage('expected two positional arguments, got %d' % len(positional)))
    if not options.get('phase'):
        raise Stop(3, usage('--phase is required'))
    return positional, options


def usage(problem):
    return '%s (%s)' % (USAGE, copy(problem))


def cannot(reason):
    return Stop(2, 'cannot-decide: ' + reason)


def main(argv):
    try:
        (root, skill), options = parse_args(argv)
        phase = options['phase']
        # card: exit 2, checked in this order
        if not os.path.isdir(root):
            raise cannot('root is not a directory')
        if not os.path.isfile(os.path.join(skill, 'SKILL.md')):
            raise cannot('skill root holds no SKILL.md')
        if phase not in PHASES:
            raise cannot('unknown phase ' + copy(phase))
        try:
            import yaml
            yaml.SafeLoader
        except Exception:
            raise cannot('no YAML parser')
    except Stop as stop:
        emit(sys.stderr, stop.message + '\n')
        return stop.code

    def given(name):   # card: an optional input given empty counts as omitted
        return options.get(name) or None

    try:
        facts = Facts(yaml, root, skill, phase, given('key'), given('paths'), given('task'),
                      given('git-dir'), given('upstream'))
        lines = facts.lines()
    except Exception as exc:
        emit(sys.stderr, 'phase-start: failure: %s: %s\n' % (type(exc).__name__, copy(str(exc))))
        return 3
    emit(sys.stdout, ''.join(line + '\n' for line in lines))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
