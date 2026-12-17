#!/bin/sh
# [SP_NVAL_01_11] The checks of the skill named-values:using-values, beside the plugin tests (`claude plugin test`
# runs *.test.ts without a file system, so no unit test reads the skill's files). All limits and names come from
# hooks/texts.ts: the folder and the frontmatter name are SKILL_NAME; the description is non-empty and at most
# SKILL_DESC_MAX chars; SKILL.md at most SKILL_MAX chars; each GUIDE_TOPICS document exists and is at most
# GUIDE_MAX chars; every file names the tool by its full host name OWN_TOOL (STRUCT-08: the agent reads the skill
# where no call of the tool stands before it); every NV_ word is an ERROR_CODES code; every @word right after a
# reference is in MODIFIERS, and right after a capture mark in CAPTURE_MODIFIERS; every name before :: in a reference is in
# SPACES; reference.md names every op of OPS; SKILL.md and reference.md name every BUILTIN_CONSTANTS name and
# skill_<name> ([C_NVAL_DEC_21]); SKILL.md shows a guide call ("topic": "<topic>") for every topic of
# GUIDE_TOPICS; templates.md describes the call of a command template: its two codes and the refusal's `Help:`
# ([SP_NVAL_DEC_20]). Prints the counts; exits non-zero on any violation.
#   sh mods/named-values/tests/skill-check.sh
export LC_ALL=C.UTF-8
here="$(dirname "$0")"
k="$here/../hooks/texts.ts"
[ -f "$k" ] || { echo "skill-check: $k not found"; exit 1; }

str() { sed -n "s/^export const $1 = '\(.*\)'.*$/\1/p" "$k" | head -n 1; }
num() { sed -n "s/^export const $1 = \([0-9_]*\).*$/\1/p" "$k" | head -n 1 | tr -d _; }
# the items of a one-line array constant: quoted strings, or names of string constants
arr() {
  for i in $(sed -n "s/^export const $1 = \[\(.*\)\] as const.*$/\1/p" "$k" | tr -d " " | tr , " "); do
    case "$i" in
      \'*) printf '%s\n' "$i" | tr -d "'" ;;
      *) str "$i" ;;
    esac
  done
}

status=0
fail() { echo "skill-check: $1"; status=1; }

sk=$(str SKILL_NAME)
dmax=$(num SKILL_DESC_MAX)
smax=$(num SKILL_MAX)
gmax=$(num GUIDE_MAX)
tool="mcp__named-values__$(str TOOL_NAME)"
topics=$(arr GUIDE_TOPICS)
ops=$(arr OPS)
builtins=$(arr BUILTIN_CONSTANTS)
spaces=$(arr SPACES)
refmods=$(arr MODIFIERS)
capmods=$(arr CAPTURE_MODIFIERS)
codes=$(sed -n '/^export const ERROR_CODES = \[/,/^\] as const/p' "$k" | grep -o "'NV_[A-Z_]*'" | tr -d "'")
for v in sk dmax smax gmax topics ops builtins spaces codes refmods capmods; do
  eval "[ -n \"\$$v\" ]" || { echo "skill-check: cannot read $v from $k"; exit 1; }
done
grep -q "^export const OWN_TOOL = \`mcp__named-values__\${TOOL_NAME}\`" "$k" || fail "OWN_TOOL is no longer mcp__named-values__\${TOOL_NAME}"

dir="$here/../skills/$sk"
f="$dir/SKILL.md"
[ -f "$f" ] || { echo "skill-check: $f not found"; exit 1; }
name=$(sed -n '2,/^---$/s/^name: //p' "$f" | head -n 1)
desc=$(sed -n '2,/^---$/s/^description: //p' "$f" | head -n 1)
d=$(printf %s "$desc" | wc -m)
b=$(wc -m < "$f")
[ "$name" = "$sk" ] || fail "name '$name' is not SKILL_NAME '$sk'"
[ -n "$desc" ] || fail "no description"
[ "$d" -le "$dmax" ] || fail "description $d chars > SKILL_DESC_MAX $dmax"
[ "$b" -le "$smax" ] || fail "SKILL.md $b chars > SKILL_MAX $smax"
for t in $topics; do
  grep -qF "\"topic\": \"$t\"" "$f" || fail "SKILL.md shows no guide call with \"topic\": \"$t\""
done

files="$f"
counts="SKILL.md $b/$smax"
for t in $topics; do
  g="$dir/$t.md"
  if [ -f "$g" ]; then
    gb=$(wc -m < "$g")
    [ "$gb" -le "$gmax" ] || fail "$t.md $gb chars > GUIDE_MAX $gmax"
    files="$files $g"
    counts="$counts, $t.md $gb/$gmax"
  else
    fail "$t.md not found"
  fi
done
r="$dir/reference.md"
[ ! -f "$r" ] || for o in $ops; do
  grep -q "\`$o\`" "$r" || fail "reference.md does not name the op $o"
done
tp="$dir/templates.md"
[ ! -f "$tp" ] || for w in NV_BAD_CALL NV_BAD_PARAMS 'Help:' '"params"'; do
  grep -qF "$w" "$tp" || fail "templates.md does not name $w"
done
for g in "$f" "$r"; do
  [ -f "$g" ] || continue
  for n in $builtins 'skill_<name>'; do
    grep -qF "$n" "$g" || fail "$(basename "$g") does not name the built-in constant $n"
  done
done

nc=0
nm=0
ns=0
for g in $files; do
  base=$(basename "$g")
  grep -qF "$tool" "$g" || fail "$base does not name the tool $tool"
  for c in $(grep -oE 'NV_[A-Z_]+' "$g" | sort -u); do
    nc=$((nc + 1))
    printf '%s\n' "$codes" | grep -qx "$c" || fail "$base: $c is not a code of ERROR_CODES"
  done
  # an escape ※※ is no reference; fallbacks «…» are cut before the modifiers are read
  body=$(sed 's/※※//g' "$g")
  for m in $(printf '%s\n' "$body" | grep -oP '※(?!→)(?:[A-Za-z_]\w*::)?[A-Za-z_]\w*(?:@\w+)*(?:«[^»]*»)?(?:@\w+)*' | sed 's/«[^»]*»//g' | grep -oP '@\w+' | tr -d @ | sort -u); do
    nm=$((nm + 1))
    printf '%s\n' $refmods | grep -qx "$m" || fail "$base: @$m after a reference is not in MODIFIERS"
  done
  for m in $(printf '%s\n' "$body" | grep -oP '※→[A-Za-z_]\w*(?:@\w+)*' | grep -oP '@\w+' | tr -d @ | sort -u); do
    nm=$((nm + 1))
    printf '%s\n' $capmods | grep -qx "$m" || fail "$base: @$m after a capture mark is not in CAPTURE_MODIFIERS"
  done
  for s in $(printf '%s\n' "$body" | grep -oP '※\K[A-Za-z_]\w*(?=::)' | sort -u); do
    ns=$((ns + 1))
    printf '%s\n' $spaces | grep -qx "$s" || fail "$base: $s:: is not a space of SPACES"
  done
done

[ "$status" -eq 0 ] && echo "skill-check: description $d/$dmax, $counts chars; $nc codes, $nm modifiers, $ns space names checked"
exit "$status"
