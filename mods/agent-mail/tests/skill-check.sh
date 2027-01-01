#!/bin/sh
# [SP_MAIL_02_13] The checks of the skill agent-mail:letters, which `claude plugin test` cannot read (no file system):
# its name is SKILL's, the description at most 250 chars and with the tool's full name (STRUCT-08), the file at most
# 9000 chars; the limits and the error codes it names are those of hooks/texts.ts.
#   sh mods/agent-mail/tests/skill-check.sh
export LC_ALL=C.UTF-8
here="$(dirname "$0")"
k="$here/../hooks/texts.ts"
f="$here/../skills/letters/SKILL.md"
[ -f "$k" ] && [ -f "$f" ] || { echo "skill-check: $k or $f not found"; exit 1; }
status=0
fail() { echo "skill-check: $1"; status=1; }
name=$(sed -n '2,/^---$/s/^name: //p' "$f" | head -n 1)
desc=$(sed -n '2,/^---$/s/^description: //p' "$f" | head -n 1)
grep -qF "SKILL = 'agent-mail:$name'" "$k" || fail "name '$name' is not SKILL's"
d=$(printf %s "$desc" | wc -m)
b=$(wc -m < "$f")
[ -n "$desc" ] && [ "$d" -le 250 ] || fail "description: $d chars, 1 to 250"
[ "$b" -le 9000 ] || fail "SKILL.md: $b chars > 9000"
full=$(sed -n "s/^export const TOOL = '\(.*\)'$/\1/p" "$k")
[ -n "$full" ] || fail "TOOL not found in texts.ts"
printf %s "$desc" | grep -qF "$full" || fail "the description does not name $full"
grep -q 'mcp__agent-mail__' "$f" && ! grep -o 'mcp__agent-mail__[a-z_]*' "$f" | grep -qvx "$full" || fail "a tool name in the skill is not $full"
num() { sed -n "s/^export const $1 = \([0-9_]*\)$/\1/p" "$k" | tr -d _; }
subject=$(num SUBJECT_MAX)
letter=$(num LETTER_MAX)
grep -qF "at most $subject characters" "$f" || fail "the subject limit is not SUBJECT_MAX, $subject"
grep -qF "at most $letter characters" "$f" || fail "the text limit is not LETTER_MAX, $letter"
decl=$(sed -n "s/^export const DECLARATION_FILE = '\(.*\)'$/\1/p" "$k")
grep -qF "$decl" "$f" || fail "the declaration file is not DECLARATION_FILE, $decl"
grep -qF '[agent-mail]' "$f" && grep -qF "PREFIX = '[agent-mail]'" "$k" || fail "the frame prefix differs from PREFIX"
for code in $(grep -o '`[A-Z][A-Z_]*[A-Z]`' "$f" | tr -d '`' | sort -u); do
  grep -qF "'$code'" "$k" || fail "the code $code is not in CODES of texts.ts"
done
for op in send book result take; do
  grep -qF "\"op\":\"$op\"" "$f" || grep -qF "\`$op\`" "$f" || fail "the op $op is not named"
done
[ $status -eq 0 ] && echo "skill-check: ok (description $d, file $b chars)"
exit $status
