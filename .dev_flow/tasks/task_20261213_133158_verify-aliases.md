# Task: Перевірка — чи вживають агенти аліаси (константи) у викликах Bash і скриптах

> **Task ID:** `task_20261213_133158_verify-aliases`
> **Created:** 2026-12-13 13:31
> **Last updated:** 2026-12-14 08:44
> **Status:** `done`
> **Contributors:** `claude-session-a66b7f48`, `claude-session-c5a0168e`
> **Autonomy:** `checkpoints`
> **Stage:** `working`

## Intent

- **Goal (why):** фаза 10 PL_NVAL дала агентам інструкції записувати шлях чи команду, що повторюються, константою (значення `readonly`) і писати її ім'я в командах і скриптах; чи працює це в справжній роботі (розробник: «запусти субагента на цьому проєкті із завданням пошуку або аудиту та перевір, що у викликах bash та скриптах використовуються аліаси.», «Та й сам теж себе перевір, що ними користуєшся»).
- **Target state:** вердикт за двома спостереженнями — субагент із завданням аудиту в цьому проєкті і головний агент цієї сесії (від `/reload-plugins` із модом) — зі свідченнями з транскриптів: скільки викликів Bash, Grep і записів скриптів, скільки в них посилань, які шляхи повторено буквально, які константи створено.
- **Expected result:** протокол у `.dev_flow/cache/live-test/named-values-aliases/`; вердикт за кожним спостереженням (pass / partly / fail) з числами; пропозиції, якщо інструкцій мало (пункт беклогу C_NVAL_DEC_18 B2 — нагадування мода).

## Current Work Item

| Field | Value |
|-------|-------|
| Document | [named_values.p11.plan.md](../../docs/named_values.p11.plan.md) (PL_NVAL_P11), SP_NVAL, C_NVAL_DEC_20 |
| Pipeline phase | done — фаза 11 PL_NVAL закомічена за згодою розробника (2026-12-14) |
| Role style | `meticulous` |
| Change class | standard — концепт, специфікація, код мода (фаза 11 PL_NVAL) |

## Outcome

спайк named_values_aliases (V0: посилань 0 з 12) → фаза 11 PL_NVAL: вбудовані константи `scratchpad` і `git_root` (робоча копія кореня проєкту), константи з вмістом у переліку на старті й рядку субагента, нагадування ConstantHint, обов'язковий протокол аліасів в описі `values`; серія 1 — посилання в 14 з 15 команд Bash і 6 з 6 шляхів; рецензія: 3 раунди.

**Commits:** 85ff027 (2026-12-14)

## Relevant Context

| Document / file | Why |
|---|---|
| [named_values.p11.plan.md](../../docs/named_values.p11.plan.md) | фаза 11: кроки, Result за хостом і серією |
| [named_values_aliases.spike.md](../../docs/named_values_aliases.spike.md) | спайк: варіанти V0–V4, числа, висновок |
| [named_values.mechanisms.concept.md](../../docs/named_values.mechanisms.concept.md) §3.10, [named_values.concept.md](../../docs/named_values.concept.md) DEC_20 | константи з вмістом, нагадування, протокол аліасів |
| [named_values.hooks.sp.md](../../docs/named_values.hooks.sp.md) §02_12–§02_13, [named_values.storage.sp.md](../../docs/named_values.storage.sp.md) §01_06, §02_14, [named_values.data.sp.md](../../docs/named_values.data.sp.md) §01_08–§01_10 | StartList, ConstantHint, вбудовані константи, ListConstants, тексти |
| `mods/named-values/hooks/` (`calls.ts`, `space.ts`, `register.ts`, `resolve.ts`, `start.ts`, `agents.ts`, `tool.ts`, `texts.ts`), `tests/constants.test.ts` | код фази 11 |
| `.dev_flow/cache/live-test/named-values-constants2/protocol.md` | протокол кроку H (git-ignored) |
| Review Rounds нижче і [беклог PL_NVAL](../../docs/named_values.plan.md) | знахідки раундів 1–2 і відкладене |

---

Full history: ../session_history/session_2026-12-22.md (лише на машині розробника: git цієї теки не відстежує); повний файл до стиснення — `git show 76c87c2:.dev_flow/tasks/task_20261213_133158_verify-aliases.md`.
