# Task: Константи без кроку створення: теки навичок і сесії як вбудовані значення named-values

> **Task ID:** `task_20261214_143612_skill-constants` (filename without `.md`)
> **Created:** 2026-12-14 14:36
> **Last updated:** 2026-12-14 15:50
> **Status:** `done`
> **Contributors:** `a2a3a659`
> **Autonomy:** `checkpoints`

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `plan` — фаза 12 PL_NVAL, `docs/named_values.p12.plan.md` |
| **Pipeline phase** | `done` |
| **Role style** | `meticulous` — review |
| **Stage** | `prototype` — мод named-values установлено на машині розробника в області user; зовнішніх користувачів немає |
| **Traceable ID** | `C_NVAL` / `SP_NVAL` / `PL_NVAL` |

## Intent

- **Goal (why):** агент пише повний шлях там, де немає константи; створити константу сам агент не здогадується (0 створених за 14 прогонів спайку named_values_aliases). Розробник: «1a, 1b» з рекомендацій агента — «Прибрати крок „створити аліас“ … Заздалегідь створені константи … Автоматичні константи від мода. Корінь навички, коли її завантажують …, сесійні теки, клони в ext_repos/».
- **Target state:** 1a — у GLOBAL записано константи RO тек навичок, якими користуються сесії машини; 1b — мод сам дає вбудовані константи тек навичок (і тек сесії), тож вони є з вмістом у переліку на початку сесії, у рядку субагента і в нагадуванні ConstantHint без жодного кроку агента.
- **Expected result:** у сесії, що працює з навичкою dev-flow, команди Bash з шляхами до теки навички йдуть через посилання; частку міряють скрипти аналізу транскриптів (`.dev_flow/cache/live-test/named-values-transcripts/`) так само, як до зміни.
- **Outcome check:** частка посилань серед шляхів теки навички dev-flow у Bash головного агента й субагентів — trigger: три сесії з dev-flow після коміту реалізації 1b (inferred)

## Outcome

фаза 12 PL_NVAL (план `completed`): вбудовані константи `skill_<ім'я>` тек навичок людини й проєкту, `transcripts_dir`, `memory_dir`; префікс `skill_` зарезервовано; C_NVAL_DEC_21, SP_NVAL_DEC_15; 1a — константи GLOBAL `dev_flow`, `jira_usage`; живий прогін двох серій pass; знак `※` — не перешкода (12 відмов на 1 747 викликів); перевірка результату OUT_20261214_01.

**Commits:** 3c19523 (2026-12-14)

## Relevant Context

| Type | Name / Path | Note (added by) |
|------|-------------|-----------------|
| Concept | `docs/named_values.concept.md` | DEC_14 вбудовані значення, DEC_18 протокол і V3, DEC_19–20 константи на старті — `a2a3a659` |
| Concept | `docs/named_values.mechanisms.concept.md` | 3.5 простори й вбудовані значення, 3.10 константи й перелік на початку сесії — `a2a3a659` |
| Spike | `docs/named_values_aliases.spike.md` | V0–V4: агенти не створюють констант; V1 константи з вмістом дають посилання — `a2a3a659` |
| Cache | `.dev_flow/cache/live-test/named-values-transcripts/` | скрипти аналізу транскриптів (посилання, шляхи, відмови, записи) — `a2a3a659` |
| Task | `tasks/task_20261213_133158_verify-aliases.md` | фаза 11: `scratchpad`, `git_root`, ConstantHint — `a2a3a659` |

---

Full history: ../session_history/session_2026-12-22.md (лише на машині розробника: git цієї теки не відстежує); повний файл до стиснення — `git show 76c87c2:.dev_flow/tasks/task_20261214_143612_skill-constants.md`.
