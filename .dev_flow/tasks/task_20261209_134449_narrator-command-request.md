# Task: Сторінка «Сесія»: запит оповідача, коли перший запит сесії — команда

> **Task ID:** `task_20261209_134449_narrator-command-request`
> **Created:** 2026-12-09 13:44
> **Last updated:** 2026-12-09 14:07
> **Status:** `done`
> **Contributors:** `fc6780cb`
> **Autonomy:** `checkpoints`

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | spec `SP_SESS_02_04` (оповідач, «Вхід»), `SP_SESS_01_06` (`narration.firstPrompt`) — `docs/session_view.core.sp.md`; код `mods/visual/hooks/session/{measure,narrator}.ts`, `register.tsx` |
| **Pipeline phase** | `done` — do: факти хоста, spec, план, код, тести, рецензія (1 раунд + confirm), L14, коміт |
| **Role style** | `spec` = `deliberate` — default |
| **Stage** | `working` — мод працює щодня на машині розробника, зовнішніх користувачів немає |
| **Traceable ID** | `PL_SESS_P20`; `SP_SESS_02_04`, `SP_SESS_01_06`, `SP_SESS_02_03`, `SP_SESS_DEC_47`; беклог `TD_20261209_133434_narrator-command-request` ([PL_SESS_BACKLOG](../../docs/session_view.plan.md#PL_SESS_BACKLOG)) |

## Intent

- **Goal (why):** розробник погодив наступну задачу з беклогу («Так, далі (/dev-flow do)»): коли сесію почато командою (`/dev-flow do <URL>` у 4sharedFlutter), оповідач будує план не з розмітки команди (`<command-name>/dev-flow</command-name> <command-args>do …</command-args>`), а зі змісту запиту.
- **Target state:** для запиту-команди `narration.firstPrompt` несе назву й аргументи команди без розмітки разом з тим, що команда робить (inferred: опис зі списку команд хоста); інструкція оповідача пояснює, що слова після команди — слова людини.
- **Expected result:** у сесії, почату `/dev-flow do …` чи `/survey tally`, план оповідача «з подій» відповідає роботі команди, а не її назві (inferred).
- **Outcome check:** у наступній сесії розробника, почату командою, з відкритою сторінкою й без плану ведучого `narration.firstPrompt` у `sess/view.json` — без розмітки `<command-…>`, а етапи плану оповідача відповідають роботі команди — trigger: перша така сесія після коміту

## Outcome

SP_SESS_DEC_47, фаза 20 PL_SESS (план `completed`): для запиту-команди `narration.firstPrompt` — рядок команди без розмітки з описом зі списку команд хоста (`turnRequest`, межа `COMMAND_LIST_MS` 500 мс), рядок інструкції оповідача; рецензія — 1 раунд + confirm; L14 — план оповідача за роботою команди; project primer v1, вказівник dev-flow у CLAUDE.md.

**Commits:** 7d357dd (2026-12-09)

## Relevant Context

| Type | Name / Path | Note (added by) |
|------|-------------|-----------------|
| skill | `.dev_flow/skills/claude-code/plugin-hooks-commands.md#p150` | `turn.start` команди — розмітка (fc6780cb) |
| skill | `.dev_flow/skills/claude-code/plugin-hooks-views.md#p72` | розгорнута навичка — `isMeta` у `session.append` (fc6780cb) |

---

Full history: ../session_history/session_2026-12-22.md (лише на машині розробника: git цієї теки не відстежує); повний файл до стиснення — `git show 76c87c2:.dev_flow/tasks/task_20261209_134449_narrator-command-request.md`.
