#!/bin/sh
# [SP_VIS_02_19] The checks of the picture-choice skill: its name and folder are SKILL_NAME
# (read from hooks/constants.ts), its description (always visible in the skill listing) at
# most SKILL_DESC_MAX (250) chars, the whole file at most SKILL_MAX_CHARS (9000) chars
# (SP_VIS_01_11), the edge label's limit in "Readable" is EDGE_LABEL_READABLE, and every word in backticks that looks like a component name is a row of
# the show vocabulary V1_ROWS (layout-only components of the session view are refused).
# `claude plugin test` runs *.test.ts without a file system, so no unit test can read
# SKILL.md: run this beside it.
# [SP_SESS_02_25] [SP_SESS_02_34] With no argument it also checks the session part's skills, project-map and
# session-plan: the name and folder of each are its constant (MAP_SKILL, PLAN_SKILL) without the `visual:` prefix
# (hooks/session/constants.ts), with the same limits; their component names are the layout's, so the vocabulary
# check is the picture skill's alone. The plan skill names the note's limit as NOTE_MAX gives it.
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
el=$(sed -n 's/^export const EDGE_LABEL_READABLE = \([0-9]*\)$/\1/p' "$k")
[ -n "$el" ] || { echo "skill-check: no EDGE_LABEL_READABLE in $k"; exit 1; }
sed -n '/^## Readable$/,/^## Size$/p' "$f" | grep -q "an edge label at most $el characters" || { echo "skill-check: Readable does not name the edge label's limit $el (EDGE_LABEL_READABLE)"; status=1; }
rows=$(sed -n '/^export const V1_ROWS/,/^]/p' "$v")
[ -n "$rows" ] || { echo "skill-check: no V1_ROWS in $v"; exit 1; }
n=0
for c in $(grep -o '`[A-Z][A-Za-z]*`' "$f" | tr -d '`' | sort -u); do
  n=$((n + 1))
  printf '%s\n' "$rows" | grep -q "^ *\['$c', " || { echo "skill-check: $c is not a component of the show vocabulary"; status=1; }
done
[ "$status" -eq 0 ] && echo "skill-check: description $d/250, SKILL.md $b/9000 chars, $n component names"
[ -z "$1" ] || exit "$status"
sc="$here/../hooks/session/constants.ts"
[ -f "$sc" ] || { echo "skill-check: $sc not found"; exit 1; }
# One skill of the session part by the name of its constant.
part_skill() {
  ck=$(sed -n "s/^export const $1 = 'visual:\(.*\)'$/\1/p" "$sc")
  [ -n "$ck" ] || { echo "skill-check: no $1 in hooks/session/constants.ts"; status=1; return; }
  cf="$here/../skills/$ck/SKILL.md"
  [ -f "$cf" ] || { echo "skill-check: $cf not found"; status=1; return; }
  cname=$(sed -n '2,/^---$/s/^name: //p' "$cf" | head -n 1)
  cdesc=$(sed -n '2,/^---$/s/^description: //p' "$cf" | head -n 1)
  dl=$(printf %s "$cdesc" | wc -m)
  cb=$(wc -m < "$cf")
  ok=0
  [ "$cname" = "$ck" ] || { echo "skill-check: name '$cname' is not $1 '$ck'"; ok=1; }
  [ -n "$cdesc" ] || { echo "skill-check: $ck has no description"; ok=1; }
  [ "$dl" -le 250 ] || { echo "skill-check: $ck description $dl chars > 250"; ok=1; }
  [ "$cb" -le 9000 ] || { echo "skill-check: $ck SKILL.md $cb chars > 9000"; ok=1; }
  [ "$ok" -eq 0 ] && echo "skill-check: $ck description $dl/250, SKILL.md $cb/9000 chars"
  [ "$ok" -eq 0 ] || status=1
}
part_skill MAP_SKILL
part_skill PLAN_SKILL
# [SP_SESS_02_34] The plan skill's notes: "up to NOTE_MAX characters".
nm=$(sed -n 's/^export const NOTE_MAX = \([0-9_]*\)$/\1/p' "$sc" | tr -d _)
pf="$here/../skills/$(sed -n "s/^export const PLAN_SKILL = 'visual:\(.*\)'$/\1/p" "$sc")/SKILL.md"
[ -n "$nm" ] || { echo "skill-check: no NOTE_MAX in hooks/session/constants.ts"; status=1; }
[ -z "$nm" ] || [ ! -f "$pf" ] || grep -q "up to $nm characters" "$pf" || { echo "skill-check: the plan skill does not name the note's limit $nm (NOTE_MAX)"; status=1; }
exit "$status"
