#!/bin/sh
# [SP_NEXT_02_11] [SP_NEXT_05_01] The checks of the skill next-steps:writing-plans. `claude plugin test` runs
# *.test.ts without a file system, so no unit test can read SKILL.md: run this beside it.
# - its name and folder are SKILL_NAME without the `next-steps:` prefix (hooks/texts.ts; the folder by the path the
#   script reads, skills/<folder>/SKILL.md: not found is exit 1), its description (always visible in the skill
#   listing) at most 250 chars, the whole file at most 9000 chars;
# - the description and the body name the tool by its full host name, mcp__<PLUGIN_NAME>__<TOOL_NAME> (STRUCT-08);
# - the limits the body names are the constants' (MAX_SCRIPT_CHARS, MAX_CALLS, PLAN_TOTAL_MS, SLICE_MS,
#   MAX_RETURN_CHARS, MAX_LOG_LINES);
# - every name the ```js examples use is in the plan language (SP_NEXT_01_02): a free name (not after `.` or `new`,
#   not an object literal's key) is a global of hooks/builtins.ts (GLOBALS) or of the calls (callGlobals in
#   hooks/calls.ts: tools, $, file) unless the example declares it (const, let, function and its parameters, arrow
#   parameters, catch, destructuring); a member of a global host (JSON.parse, Math.max, console.log) is
#   one of that host's; every method called is in a method table (builtins.ts), a $ call's or FileValue's methods
#   (calls.ts) or ShellOutput's (settle.ts); `new` takes only NEW_NAMES (texts.ts). Tool names after `tools.` are
#   the session's, not checked.
#   sh mods/next-steps/tests/skill-check.sh [path/to/SKILL.md]
export LC_ALL=C.UTF-8
here="$(dirname "$0")"
k="$here/../hooks/texts.ts"
[ -f "$k" ] || { echo "skill-check: $k not found"; exit 1; }
const() { sed -n "s/^export const $1 = \(.*\)$/\1/p" "$k" | head -n 1; }
plugin=$(const PLUGIN_NAME | tr -d "'")
tool=$(const TOOL_NAME | tr -d "'")
sk=$(const SKILL_NAME | tr -d "'")
[ -n "$plugin" ] && [ -n "$tool" ] && [ -n "$sk" ] || { echo "skill-check: no PLUGIN_NAME, TOOL_NAME or SKILL_NAME in $k"; exit 1; }
case "$sk" in "$plugin":*) ;; *) echo "skill-check: SKILL_NAME '$sk' does not start with '$plugin:'"; exit 1 ;; esac
folder=${sk#"$plugin":}
f="${1:-$here/../skills/$folder/SKILL.md}"
[ -f "$f" ] || { echo "skill-check: $f not found"; exit 1; }
name=$(sed -n '2,/^---$/s/^name: //p' "$f" | head -n 1)
desc=$(sed -n '2,/^---$/s/^description: //p' "$f" | head -n 1)
d=$(printf %s "$desc" | wc -m)
b=$(wc -m < "$f")
status=0
[ "$name" = "$folder" ] || { echo "skill-check: name '$name' is not '$folder' (SKILL_NAME '$sk')"; status=1; }
[ -n "$desc" ] || { echo "skill-check: no description"; status=1; }
[ "$d" -le 250 ] || { echo "skill-check: description $d chars > 250"; status=1; }
[ "$b" -le 9000 ] || { echo "skill-check: SKILL.md $b chars > 9000"; status=1; }
full="mcp__${plugin}__${tool}"
printf %s "$desc" | grep -qF "$full" || { echo "skill-check: the description does not name $full"; status=1; }
[ "$(grep -cF "$full" "$f")" -ge 2 ] || { echo "skill-check: the body does not name $full"; status=1; }
# The limits as the body words them, each from its constant.
num() { const "$1" | tr -d _; }
ms=$(num MAX_SCRIPT_CHARS); mc=$(num MAX_CALLS); pt=$(num PLAN_TOTAL_MS); sl=$(num SLICE_MS); mr=$(num MAX_RETURN_CHARS); ml=$(num MAX_LOG_LINES)
for want in "$ms characters of script" "$mc calls" "$((pt / 60000)) minutes per plan" "$sl ms of the script's own work" "cut at $mr characters" "log at $ml lines"; do
  grep -qF "$want" "$f" || { echo "skill-check: the body does not say '$want' (hooks/texts.ts)"; status=1; }
done
# The vocabulary of the examples.
python3 -I - "$f" "$here/../hooks" <<'EOF' || status=1
import re, sys
skill, hooks = sys.argv[1], sys.argv[2]
text = open(skill, encoding='utf-8').read()
src = {m: open(f'{hooks}/{m}.ts', encoding='utf-8').read() for m in ('builtins', 'calls', 'settle', 'texts')}

def block(s, start, end='\n])'):
    i = s.find(start)
    if i < 0:
        sys.exit(f'skill-check: no "{start}" in hooks/')
    return s[i:s.find(end, i)]

g = block(src['builtins'], 'export const GLOBALS')
globals_ = set(re.findall(r"^  \['(\w+)'", g, re.M)) | set(re.findall(r"^    '(\w+)',$", g, re.M))
cg = block(src['calls'], 'export function callGlobals', '\n}')
globals_ |= set(re.findall(r"^    \['([\w$]+)', ", cg, re.M))
members = {}
for host, member in re.findall(r"fn\('(\w+)\.(\w+)'", g):
    members.setdefault(host, set()).add(member)
members.setdefault('Math', set()).update(re.findall(r"mathFn\('(\w+)'\)", g))
for host, member in re.findall(r"host\('(\w+)', \[\['(\w+)'", g):
    members.setdefault(host, set()).add(member)
methods = set()
for table in ('STRING', 'ARRAY', 'MAP', 'SET', 'REGEXP'):
    t = block(src['builtins'], f'const {table}: Table')
    methods |= set(re.findall(r"^  \['(\w+)'", t, re.M)) | set(re.findall(r"^    '(\w+)',$", t, re.M))
methods |= set(re.findall(r"method\('(\w+)'", src['calls']))
methods |= set(re.findall(r"^  \['(\w+)'", block(src['settle'], 'const SHELL_OUTPUT_METHODS'), re.M))
new_names = set(re.findall(r"'(\w+)'", block(src['texts'], 'export const NEW_NAMES', '\n')))
if not (globals_ and methods and new_names and members):
    sys.exit('skill-check: a table of hooks/ came out empty')
KEYWORDS = {'if', 'for', 'while', 'catch', 'function', 'return', 'typeof', 'await', 'async', 'of', 'in', 'new',
            'const', 'let', 'else', 'try', 'finally', 'throw', 'do', 'break', 'continue', 'true', 'false', 'null',
            'undefined', 'instanceof', 'delete'}

OPERAND_AFTER = {'return', 'typeof', 'in', 'of', 'await'}

def starts_operand(out):
    """Whether a `/` here starts a regular expression: no token before it, punctuation other than `)` and `]`, or a
    keyword that an operand follows."""
    if not out:
        return True
    kind, w = out[-1]
    return (kind == 'p' and w not in ')]') or (kind == 'id' and w in OPERAND_AFTER)

def tokens(code):
    """Identifiers and punctuation of code outside strings and the raw text of templates (their ${} are code)."""
    out, i, n, depth = [], 0, len(code), []
    while i < n:
        c = code[i]
        if depth and depth[-1] == 'tpl':
            if c == '\\':
                i += 2
                continue
            if c == '`':
                depth.pop()
                i += 1
                continue
            if code.startswith('${', i):
                depth.append('expr')
                i += 2
                continue
            i += 1
            continue
        if code.startswith('//', i):
            i = code.find('\n', i) if '\n' in code[i:] else n
            continue
        if c in '\'"':
            j = i + 1
            while j < n and code[j] != c:
                j += 2 if code[j] == '\\' else 1
            out.append(('str', ''))
            i = j + 1
            continue
        if c == '`':
            out.append(('tpl', ''))
            depth.append('tpl')
            i += 1
            continue
        if c == '{' and depth:
            depth.append('brace')
        if c == '}' and depth:
            top = depth.pop()
            if top == 'expr':
                i += 1
                continue
        if c == '/' and starts_operand(out):
            j, in_class = i + 1, False
            while j < n and (in_class or code[j] != '/'):
                if code[j] == '\\':
                    j += 1
                elif code[j] == '[':
                    in_class = True
                elif code[j] == ']':
                    in_class = False
                j += 1
            j += 1
            while j < n and code[j].isalpha():
                j += 1
            out.append(('re', ''))
            i = j
            continue
        m = re.match(r'[A-Za-z_$][\w$]*', code[i:])
        if m:
            out.append(('id', m.group()))
            i += m.end()
            continue
        m = re.match(r'\d[\w.]*', code[i:])
        if m:
            out.append(('num', ''))
            i += m.end()
            continue
        if not c.isspace():
            out.append(('p', c))
        i += 1
    return out

def group(ts, k):
    """The identifiers of the bracketed group that opens at ts[k], and the index of its closing token."""
    pairs = {'(': ')', '[': ']', '{': '}'}
    close, depth, ids = pairs[ts[k][1]], 0, []
    for j in range(k, len(ts)):
        if ts[j] == ('p', ts[k][1]):
            depth += 1
        elif ts[j] == ('p', close):
            depth -= 1
            if depth == 0:
                return ids, j
        elif ts[j][0] == 'id':
            ids.append(ts[j][1])
    return ids, len(ts) - 1

def declarations(ts):
    """The names an example declares: after const, let and function, the parameters of a function or an arrow
    function, a catch's name and the names of a destructuring pattern."""
    names = set()
    for k, t in enumerate(ts):
        nxt = ts[k + 1] if k + 1 < len(ts) else ('p', '')
        if t in (('id', 'const'), ('id', 'let')):
            if nxt[0] == 'id':
                names.add(nxt[1])
            elif nxt in (('p', '{'), ('p', '[')):
                names.update(group(ts, k + 1)[0])
        elif t == ('id', 'function'):
            j = k + 1
            if nxt[0] == 'id':
                names.add(nxt[1])
                j += 1
            if j < len(ts) and ts[j] == ('p', '('):
                names.update(group(ts, j)[0])
        elif t == ('id', 'catch') and nxt == ('p', '('):
            names.update(group(ts, k + 1)[0])
        elif t == ('p', '(') :
            ids, j = group(ts, k)
            if ts[j + 1:j + 3] == [('p', '='), ('p', '>')]:
                names.update(ids)
        elif t[0] == 'id' and ts[k + 1:k + 3] == [('p', '='), ('p', '>')]:
            names.add(t[1])
    return names

bad = []
codes = re.findall(r'^```js\n(.*?)^```$', text, re.S | re.M)
if not codes:
    sys.exit('skill-check: no ```js example')
for no, code in enumerate(codes, 1):
    ts = tokens(code)
    declared = declarations(ts)
    for k, (kind, w) in enumerate(ts):
        if kind != 'id' or w in KEYWORDS:
            continue
        prev = ts[k - 1] if k else ('p', '')
        nxt = ts[k + 1] if k + 1 < len(ts) else ('p', '')
        if prev == ('p', '.'):
            obj = ts[k - 2] if k >= 2 else ('p', '')
            if obj == ('id', 'tools'):
                continue
            if obj[0] == 'id' and obj[1] in members and obj[1] not in declared:
                if w not in members[obj[1]]:
                    bad.append(f'example {no}: {obj[1]}.{w} is not a member of {obj[1]}')
            elif nxt == ('p', '(') and w not in methods:
                bad.append(f'example {no}: .{w}() is not a method of the plan language')
            continue
        if prev == ('id', 'new'):
            if w not in new_names:
                bad.append(f'example {no}: new {w} is not in the plan language')
            continue
        if nxt == ('p', ':') and prev in (('p', '{'), ('p', ',')):
            continue
        if w not in declared and w not in globals_:
            bad.append(f'example {no}: {w} is not a global of the plan language')
for line in bad:
    print('skill-check:', line)
if not bad:
    print(f'skill-check: {len(codes)} examples, every name in the plan language')
sys.exit(1 if bad else 0)
EOF
[ "$status" -eq 0 ] && echo "skill-check: description $d/250, SKILL.md $b/9000 chars, $full named, limits as the constants"
exit "$status"
