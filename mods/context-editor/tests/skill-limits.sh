#!/bin/sh
# [SP_CTX_02_27] [SP_ENV_02_09] The limits of the mod's skill files: the
# frontmatter description (always visible in the skill listing) at most 250
# chars, the whole file at most 9000 chars; each skill: context-stages and
# environment. [SP_CTX_02_69] The curation rules file at most CURATION_MAX
# (6000) chars. [SP_CTX_02_86] context-stages names the tools in full and has no start mark. [SP_ENV_01_08] The environment skill's description and body
# are ENV_SKILL_DESCRIPTION and ENV_SKILL_BODY of hooks/environment.ts.
# `claude plugin test` runs *.test.ts without a file system, so no unit test
# can read SKILL.md: run this beside it.
#   sh mods/context-editor/tests/skill-limits.sh
export LC_ALL=C.UTF-8
base="$(dirname "$0")/.."
r="$base/skills/context-stages/curation.md"
status=0
report=""
for skill in context-stages environment; do
  f="$base/skills/$skill/SKILL.md"
  [ -f "$f" ] || { echo "skill-limits: $f not found"; status=1; continue; }
  desc=$(sed -n '2,/^---$/s/^description: //p' "$f" | head -n 1)
  d=$(printf %s "$desc" | wc -m)
  b=$(wc -m < "$f")
  [ -n "$desc" ] || { echo "skill-limits: $skill: no description"; status=1; }
  [ "$d" -le 250 ] || { echo "skill-limits: $skill: description $d chars > 250"; status=1; }
  [ "$b" -le 9000 ] || { echo "skill-limits: $skill: SKILL.md $b chars > 9000"; status=1; }
  report="$report $skill: description $d/250, SKILL.md $b/9000;"
done
# [SP_CTX_02_86] the skill no longer rides with a prompt: no start mark line,
# and its first sentence names the tools in full
g="$base/skills/context-stages/SKILL.md"
grep -qF -- '<!-- start text ends here -->' "$g" && { echo "skill-limits: context-stages: the start mark line is back"; status=1; }
first=$(sed '1,/^---$/d' "$g" | grep -m 1 -F 'mcp__context-editor__context_tag')
[ -n "$first" ] || { echo "skill-limits: context-stages: the sentence with the tools' full names is missing"; status=1; }
for t in $(grep -ohE "'context_[a-z]+'" "$base"/hooks/*.ts | tr -d "'" | sort -u); do
  printf '%s' "$first" | grep -qF "$t" || { echo "skill-limits: context-stages: the first sentence does not name $t"; status=1; }
done
e="$base/skills/environment/SKILL.md"
if [ -f "$e" ]; then
  desc=$(sed -n '2,/^---$/s/^description: //p' "$e" | head -n 1)
  body=$(sed '1,/^---$/d' "$e" | sed '/^$/d')
  grep -qF "\"$desc\"" "$base/hooks/environment.ts" || { echo "skill-limits: environment: description differs from ENV_SKILL_DESCRIPTION"; status=1; }
  grep -qF "\"$body\"" "$base/hooks/environment.ts" || { echo "skill-limits: environment: body differs from ENV_SKILL_BODY"; status=1; }
fi
# [SP_ENV_02_09] [SP_ENV_02_11] the matchers of register.ts are literals (the
# validator's rule): they spell ENV_SKILL_KEY and ENV_COMMAND_NAME
cmd=$(sed -n "s/^export const ENV_COMMAND_NAME = '\(.*\)'$/\1/p" "$base/hooks/environment.ts")
skill=$(sed -n "s/^export const ENV_SKILL = '\(.*\)'$/\1/p" "$base/hooks/environment.ts")
grep -qF "{ command: '$cmd' }" "$base/hooks/register.ts" || { echo "skill-limits: register.ts has no command.run matcher '$cmd' (ENV_COMMAND_NAME)"; status=1; }
grep -qF "{ skill: 'context-editor:$skill' }" "$base/hooks/register.ts" || { echo "skill-limits: register.ts has no skill.prompt matcher 'context-editor:$skill' (ENV_SKILL_KEY)"; status=1; }
[ -f "$r" ] || { echo "skill-limits: $r not found"; exit 1; }
c=$(wc -m < "$r")
[ "$c" -le 6000 ] || { echo "skill-limits: curation.md $c chars > 6000"; status=1; }
[ "$status" -eq 0 ] && echo "skill-limits:$report curation.md $c/6000 chars"
exit "$status"
