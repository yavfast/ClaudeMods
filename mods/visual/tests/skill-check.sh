#!/bin/sh
# [SP_VIS_02_19] The checks of the picture-choice skill: its name and folder are SKILL_NAME
# (read from hooks/constants.ts), its description (always visible in the skill listing) at
# most SKILL_DESC_MAX (250) chars, the whole file at most SKILL_MAX_CHARS (9000) chars
# (SP_VIS_01_11), and every word in backticks that looks like a component name is a row of
# the show vocabulary V1_ROWS (layout-only components of the session view are refused).
# `claude plugin test` runs *.test.ts without a file system, so no unit test can read
# SKILL.md: run this beside it.
#   sh mods/visual/tests/skill-check.sh [path/to/SKILL.md]
export LC_ALL=C.UTF-8
here="$(dirname "$0")"
v="$here/../hooks/notation/vocab.ts"
k="$here/../hooks/constants.ts"
[ -f "$v" ] || { echo "skill-check: $v not found"; exit 1; }
[ -f "$k" ] || { echo "skill-check: $k not found"; exit 1; }
sk=$(sed -n "s/^export const SKILL_NAME = '\(.*\)'$/\1/p" "$k")
[ -n "$sk" ] || { echo "skill-check: no SKILL_NAME in $k"; exit 1; }
f="${1:-$here/../skills/$sk/SKILL.md}"
[ -f "$f" ] || { echo "skill-check: $f not found"; exit 1; }
name=$(sed -n '2,/^---$/s/^name: //p' "$f" | head -n 1)
desc=$(sed -n '2,/^---$/s/^description: //p' "$f" | head -n 1)
d=$(printf %s "$desc" | wc -m)
b=$(wc -m < "$f")
status=0
[ "$name" = "$sk" ] || { echo "skill-check: name '$name' is not SKILL_NAME '$sk'"; status=1; }
[ -n "$1" ] || [ "$(basename "$(dirname "$f")")" = "$sk" ] || { echo "skill-check: folder is not SKILL_NAME '$sk'"; status=1; }
[ -n "$desc" ] || { echo "skill-check: no description"; status=1; }
[ "$d" -le 250 ] || { echo "skill-check: description $d chars > 250"; status=1; }
[ "$b" -le 9000 ] || { echo "skill-check: SKILL.md $b chars > 9000"; status=1; }
rows=$(sed -n '/^export const V1_ROWS/,/^]/p' "$v")
[ -n "$rows" ] || { echo "skill-check: no V1_ROWS in $v"; exit 1; }
n=0
for c in $(grep -o '`[A-Z][A-Za-z]*`' "$f" | tr -d '`' | sort -u); do
  n=$((n + 1))
  printf '%s\n' "$rows" | grep -q "^ *\['$c', " || { echo "skill-check: $c is not a component of the show vocabulary"; status=1; }
done
[ "$status" -eq 0 ] && echo "skill-check: description $d/250, SKILL.md $b/9000 chars, $n component names"
exit "$status"
