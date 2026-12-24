#!/bin/sh
# [SP_LIM_02_11] The checks of the skill usage-limits:soft-stop, which `claude plugin test` cannot read (no file system):
# its name is SKILL_NAME's, the description at most 250 chars and with the tool's full name (STRUCT-08), the file at most
# 9000 chars; the numbers and the openings of the messages it names are those of hooks/texts.ts.
#   sh mods/usage-limits/tests/skill-check.sh
export LC_ALL=C.UTF-8
here="$(dirname "$0")"
k="$here/../hooks/texts.ts"
f="$here/../skills/soft-stop/SKILL.md"
[ -f "$k" ] && [ -f "$f" ] || { echo "skill-check: $k or $f not found"; exit 1; }
status=0
fail() { echo "skill-check: $1"; status=1; }
name=$(sed -n '2,/^---$/s/^name: //p' "$f" | head -n 1)
desc=$(sed -n '2,/^---$/s/^description: //p' "$f" | head -n 1)
grep -qF "SKILL_NAME = \`\${PLUGIN_NAME}:$name\`" "$k" || fail "name '$name' is not SKILL_NAME's"
d=$(printf %s "$desc" | wc -m)
b=$(wc -m < "$f")
[ -n "$desc" ] && [ "$d" -le 250 ] || fail "description: $d chars, 1 to 250"
[ "$b" -le 9000 ] || fail "SKILL.md: $b chars > 9000"
full="mcp__usage-limits__limits"
printf %s "$desc" | grep -qF "$full" || fail "the description does not name $full"
wait_min=$(sed -n 's/^export const SUB_WAIT_MS = \([0-9]*\) \* MIN$/\1/p' "$k")
streak=$(sed -n 's/^export const STREAK_MAX = \([0-9]*\)$/\1/p' "$k")
grep -qF "at most in $wait_min minutes" "$f" || fail "the wait is not '$wait_min minutes' of SUB_WAIT_MS"
grep -qF "at most $streak turns in a row" "$f" || fail "the turns in a row are not STREAK_MAX, $streak"
for words in 'at this pace the plan' 'is almost used up' 'Stop softly now' 'no longer runs out before its reset' \
  'the usage limit has reset and your task is not finished; go on with it' 'an unfinished task was stopped by the usage limit' 'usage-limits: stop signal'; do
  grep -qF "$words" "$f" && grep -qF "$words" "$k" || fail "a message differs from hooks/texts.ts: '$words'"
done
[ $status -eq 0 ] && echo "skill-check: ok (description $d, file $b chars)"
exit $status
