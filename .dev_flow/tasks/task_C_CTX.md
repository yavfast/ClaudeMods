# Task: Редактор контексту агента — концепт і специфікація

> **Task ID:** `task_C_CTX`
> **Created:** 2026-10-08 20:00
> **Last updated:** 2026-12-22 08:30
> **Status:** `done`
> **Contributors:** `claude-session-bd80217a`, `claude-session-8e44a3be`, `claude-session-a3902d56`, `claude-session-decd4bc6`, `claude-session-d5614704`, `claude-session-4118db51`, `claude-session-4cdf50ec`, `claude-session-355660b2`, `claude-session-af2d71e6`, `claude-session-a477d71d`
> **Autonomy:** `checkpoints`

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | [PL_CTX](../../docs/context_editor.plan.md) — фази 1–48 `completed` |
| **Pipeline phase** | `done` |

## Intent

- **Goal (why):** задокументувати мод, що дає AI-агенту редагувати власний контекст, щоб розвивати його через dev-flow, а не лише як прототип.
- **Target state:** проєкт ~/Projects/ClaudeMods з концептом і специфікацією мода.
- **Expected result:** `docs/context_editor.concept.md` і `docs/context_editor.sp.md`, що описують перевірений прототип, його обмеження і відкриті рішення.

## Outcome

Мод `context-editor`: концепт C_CTX, специфікація SP_CTX і план PL_CTX (фази 1–48, усі `completed`) — від прототипу з двох розширень до одного плагіна, що сам запускає й обробляє компактизацію: правки, теги, етапи, нотатки, передача в нову сесію, ремонт після відновлення, рядки хоста, курування історії, архіви в проєкті, пакування старих сесій, зонд можливостей хоста, заголовок сесії. Кожна фаза — у своєму файлі плану (`docs/context_editor.p<NN>.plan.md`), відкрите — [backlog PL_CTX](../../docs/context_editor.plan.md#PL_CTX_BACKLOG) і пункти CF-28…CF-53 [плану аудиту коду](../audit/context-editor_20261011_182951.plan.md#PL_AUD_CTX_BACKLOG). Згортки (C_FOLD), помічник (C_HELP) і огляд середовища (C_ENV) — окремі набори документів і задачі.

**Commits:** 46 комітів, 7842616 (2026-10-08) … 1374f6c (2026-10-21) — `git log -- .dev_flow/tasks/task_C_CTX.md`

---

Full history: ../session_history/session_2026-12-22.md (лише на машині розробника: git цієї теки не відстежує); повний файл до стиснення — `git show 76c87c2:.dev_flow/tasks/task_C_CTX.md`.
