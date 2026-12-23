# Task: next-steps — рішення специфікації SP_NEXT в окремому файлі

> **Task ID:** `task_20261223_092818_next-decisions`
> **Created:** 2026-12-23 09:28
> **Last updated:** 2026-12-23 09:38
> **Status:** `done`
> **Contributors:** `claude-session-02ede1f2`
> **Autonomy:** `checkpoints`
> **Decision zone:** `concept` — always the developer's

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `docs/next_steps.sp.md` (§02 таблиця файлів, §07), новий `docs/next_steps.decisions.sp.md`, посилання в наборі SP_NEXT, `docs/next_steps.plan.md` (DEC_06, беклог), `docs/_index.md`, `docs/_framework.md`, `CLAUDE.md` |
| **Pipeline phase** | `done` |
| **Role style** | `deliberate` — default |
| **Stage** | `working` — моди встановлені й працюють у кожній сесії цієї машини, зовнішніх користувачів немає |
| **Traceable ID** | `SP_NEXT`, `PL_NEXT` |

## Intent

- **Goal (why):** парасолька SP_NEXT має 8 332 слова за порога `soft_split` 8 000, і 40 % з них — пояснення рішень; хто міняє код мода, читає їх щоразу разом із правилами.
- **Target state:** DEC_01–DEC_18 дослівно в дочірньому файлі, у §07 парасольки — покажчик; усі посилання ведуть на нове місце.
- **Expected result:** парасолька ≈ 5 300 слів; набір якорів і тексти рішень ті самі; жодного битого посилання.

## Description

Робота 7 черги [task_20261222_115931_audit-decisions](task_20261222_115931_audit-decisions.md): розробник обрав «D — Поділ специфікації next-steps» (2026-12-22), план погодив 2026-12-23: «Ok». — claude-session-02ede1f2

## Subtasks

### Subtask: поділ
> Author: `claude-session-02ede1f2` — Created: 09:28 — Last updated: 09:38 — Status: `done`

**Goal:** рішення — в окремому файлі, без жодної зміни їхнього змісту.

**Phase start:** `▶ spec · chat uk / docs uk · style deliberate · rules DOC-01, PROC-01 (SPEC-01–SPEC-06 — без нових контрактів, не застосовні) · skills — · tools — · stage working`

**Progress:**
- [x] Вимір і план, згода розробника
- [x] Поділ, посилання, карти документів
- [x] Перевірки скриптом
- [x] Рецензія: раунд 1 (formal) і confirm, PASS
- [x] Коміт — разом із записами роботи 6 черги

**Зроблено:**
- `docs/next_steps.decisions.sp.md` — DEC_01–DEC_18 дослівно; у §07 парасольки — покажчик зі станом рішень. Парасолька 8 332 → 5 288 слів, файл рішень — 3 567.
- 79 посилань на рішення переписано на новий файл: 69 в інших документах набору, 10 у парасольці. Код і тести називають лише ID.
- Скрипт порівняння з HEAD: з 1 250 якорів `docs/` жоден не зник і не подвоївся, додано один (`PL_NEXT_DEC_06`); тексти рішень однакові до байта; 443 посилання набору ведуть на наявні файли й якорі (`#backlog` — якір самого заголовка).
- `docs/_index.md`, `docs/_framework.md`, `CLAUDE.md` — новий файл набору; рядок Contents у `next_steps.verify.sp.md` казав, що рішення в парасольці, — виправлено.
- PL_NEXT_DEC_06 і примітка в DEC_05; пункт беклогу PL_NEXT прибрано.
- Чекліст фази `spec` оновлено: джерела навички й правил новіші за нього.

**Activity:**
- 09:33 — тертя рецензента: бриф не назвав скрипта, який рахував 443 посилання (рахує `docs/`, CLAUDE.md і README разом); один широкий grep обрізано на межі субагента
- 09:28 — у PL_NEXT_DEC_05 (2026-12-18, агент) винесення §07 було відхиленим варіантом: «рішення найкраще читати поруч зі структурами». Підстава стосувалась часу реалізації; її завершено. Нове рішення записується поруч — PL_NEXT_DEC_06

## Review Rounds

| Round | Mode | Scope | Level | Snapshot | Result | Carry-over |
|-------|------|-------|-------|----------|--------|------------|
| 1 | full (round 1) | full | formal — без виконуваного коду, жодного зміненого контракту; критичність `peripheral`; рецензент на sonnet | `b4d83df0d50bf08fb8e6d4934388d6224b09b794` (база 6a3f61f) | FAIL — 0 `must`, 1 `should`, 2 `prefer`; у самому поділі вад немає | W1 `should` (PROC-01), recurrence 1 — `Last updated` черги старіший за останній запис · P1 `prefer` — `Next` черги й рядок дашборду до поділу · P2 `prefer` — «його вже не доповнюють» про план, який ця зміна доповнює. Виправлено все, як приписано |
| 2 | confirm (D1–D4: не `must`, виправлення приписані, зміни лише в названих місцях; D5: тестів немає) | W1, P1, P2 | — | робоче дерево 09:33 | PASS — диф від знімка раунду 1 робить лише приписане | — |

## Coordination Notes

## Blocking Issues

## Proportionality

Не робимо: поділ завершеного плану PL_NEXT (9 157 слів) — далі в ньому з'являються лише записи рішень і пункти беклогу; винесення старих рядків історії змін — дало б ≈ 7 600 слів, і наступна зміна мода знову перейшла б поріг.

## Relevant Context

| Type | Name / Path | Note (added by) |
|------|-------------|-----------------|
| Doc | `docs/context_editor.sp.md` §07 | зразок: покажчик рішень і дочірні файли — `claude-session-02ede1f2` |

## Shared Activity Log

- 2026-12-23 09:38 [claude-session-02ede1f2] — done: рішення SP_NEXT — у дочірньому файлі, парасолька 5 288 слів; очікуване — `met` (скрипт порівняння з базою, рецензія); розробник погодив коміт: «Ok»
- 09:28 [claude-session-02ede1f2] — created task
