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

## Description

Беклог `TD_20261209_133434_narrator-command-request` з живого прогону L14 задачі `task_20261209_120957_progress-statuses`. Факти хоста (наживо): `turn.start` запиту-команди несе розмітку команди, розгорнутий текст — окремий рядок `user` за нею (plugin-hooks 150, VS Code 2.1.340); у сесії 4sharedFlutter `5ef52528` `narration.firstPrompt` = розмітка `/dev-flow` з аргументами `do https://jira.4shared.com/browse/ANDROID-8024`; розгорнута навичка приходить у `session.append` як `isMeta` (plugin-hooks 72) і для навички — це весь SKILL.md з `ARGUMENTS:` у кінці; `prompt.submit` має `command { name, args }` (типи хоста 2.1.339); `$.command.list()` дає `description` кожної команди (інвентар середовища context-editor: `dev-flow` — «Concept-driven pipeline … concept -&gt; spec -&gt; … -&gt; verify», `survey` — «Survey the project and report what it does and what is untested»). — `fc6780cb`

## Subtasks

### Subtask: Запит оповідача для запиту-команди
> Author: `fc6780cb` — Created: 13:44 — Last updated: 14:07 — Status: `done`

**Goal:** специфікувати й реалізувати `request` оповідача для запиту-команди (SP_SESS_02_04 «Вхід», SP_SESS_01_06), з тестами, рецензією й комітом.

**Phase start:** `▶ spec · chat uk / docs uk · style deliberate · rules STRUCT, CONC, ERR, PERF (mods/*/hooks/**), PROC (.dev_flow/tasks/**) · skills claude-code/plugin-hooks (current, 2.1.340) · tools phase-start (failing — by hand) · stage working`

**Progress:**
- [x] Факти хоста зібрано з наявних живих слідів (plugin-hooks 72, 150; `sess/view.json` сесії 5ef52528; інвентар середовища); новий зонд не потрібен
- [x] Рішення розробника: `request` запиту-команди — «Назва, аргументи й опис (Recommended)» → SP_SESS_DEC_47; project pointer у CLAUDE.md — «Так, додати»
- [x] Spec: SP_SESS_01_06, 02_03, 02_04 «Запит-команда» й рядок інструкції, 05_01, DEC_47; парасолька 01_04 (факт хоста), 01_05 `COMMAND_LIST_MS`, L14, покажчик рішень; gate spec → plan passed
- [x] План: фаза 20 PL_SESS (`docs/session_view.p20.plan.md`), план `active`, беклог узято; gate plan → code passed (без design sign-off)
- [x] Design sign-off — DEC_47 → «Назва, аргументи й опис (Recommended)»; project pointer → «Так, додати»; схвалено («Продовжуй»): фаза 20 PL_SESS, файли `hooks/session/{text,measure,requests,narrator,constants}.ts`, `register.tsx`, `tests/session.narrator.test.ts`
- [x] Код фази 20 PL_SESS кроки 1–6: `commandOf`/`requestOf` (text.ts), `turnRequest` (narrator.ts, межа `COMMAND_LIST_MS`), `turnStarted(…, request)`, хук `turn.start`, рядок інструкції; план фази уточнено (крок 3 — лише requests.ts, крок 4 — `turnRequest` у narrator.ts за STRUCT-02)
- [x] Тести набору задачі (narrator, requests, dialog) 12/12; `tsc` чистий; validate passed — на знімку `4d98f659`
- [x] Рецензія: раунд 1 (full, standard) WARNINGS — 1 `should` (`docs/_framework.md:93 · docs_in_sync`), виправлено за приписом; раунд 2 — confirm
- [x] Живий прогін легкої L14 (VS Code-хост 2.1.340, `.dev_flow/cache/live-test/sess-p20/l14cmd.py`): `firstPrompt` — `/survey tally — command: Survey the project and report what it does and what is untested`; план оповідача «з подій» — за роботою команди; запит-навичка — `unobserved` (прогін запустив би всю навичку)
- [x] Docs sync: фаза 20 `[DONE]`, PL_SESS `completed`, `docs/_index.md`, `docs/_framework.md`; harvest — доповнення plugin-hooks 150 (`$.command.list()` у `turn.start`), кеш `live-test/sess-p20/`
- [x] Commit sign-off — розробник: «commit» (push не підтверджено — не пушити)

**Activity:**
- 13:44 — upstream: 0 incoming · 1 unpushed (82e1d11, 5 хв); project primer: `.dev_flow/README.md` v1 written, `docs/_dev_flow.md` v1 written
- 14:07 — задачу закрито: DEC_47, фаза 20 PL_SESS (план `completed`), L14 — `firstPrompt` запиту-команди з описом; intent met — outcome pending (перша сесія розробника, почата командою)

## Review Rounds

| Round | Scope | Mode | Level | Baseline | Verdict | Carry-over (identity → severity, recurrence, prescribed fix[, bypassed list]) |
|-------|-------|------|-------|----------|---------|--------------------------------------------------------------------------------|
| 1 | full (round 1) | full | standard — малий diff, обмежене очікування в хуку `turn.start`, peripheral | `4d98f65973454c11d1f864bdb3fd650c057007f0` | WARNINGS | `docs/_framework.md:93 · docs_in_sync` → should, 1, доповнити `text` і `narrator` рядка `session/` («— з фази 20») |
| 2 | delta | confirm | — | — | PASS | — (виправлення — дослівно приписаний текст) |

## Coordination Notes

- 13:44 [fc6780cb] — upstream: 0 incoming · 1 unpushed (oldest 5 min, 82e1d11 — попередня задача, push відкладено розробником)

## Blocking Issues

No blockers yet.

## Proportionality

— (послаблень немає)

## Relevant Context

| Type | Name / Path | Note (added by) |
|------|-------------|-----------------|
| skill | `.dev_flow/skills/claude-code/plugin-hooks-commands.md#p150` | `turn.start` команди — розмітка (fc6780cb) |
| skill | `.dev_flow/skills/claude-code/plugin-hooks-views.md#p72` | розгорнута навичка — `isMeta` у `session.append` (fc6780cb) |
