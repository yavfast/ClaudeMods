# Task: Хост застосунків MCP у моді показу (C_APPS)

> **Task ID:** `task_20261215_113900_mcp-apps-host`
> **Created:** 2026-12-15 11:39
> **Last updated:** 2026-12-22 09:48
> **Status:** `in-progress`
> **Contributors:** `claude-session-0da8cc5e`
> **Autonomy:** `checkpoints`

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `concept` — Хост застосунків MCP у моді показу, [docs/mcp_apps.concept.md](../../docs/mcp_apps.concept.md) |
| **Pipeline phase** | `concept` |
| **Role style** | `deliberate` — default — see `references/role-styles.md` (dev-flow skill) |
| **Stage** | `working` — моди встановлені й працюють у кожній сесії цієї машини (CLAUDE.md, «Live testing») |
| **Traceable ID** | `C_APPS` |

## Intent

- **Goal (why):** чат Claude Code не малює вигляди застосунків MCP (MCP Apps). Розробник спитав у спайку віджетів (Q6): «Чи можна зробити мод, який буде виступати у ролі сервера, який необхідний для роботи MCP app?», а на пропозицію агента «**Концепт мода-хоста для `visual`.** Робимо?» відповів «1».
- **Target state:** людина бачить вигляди застосунків MCP серверів сесії поза чатом — на сторінці мода показу, з карткою під викликом у чаті. Вигляд працює: отримує вхід і результат, кличе інструменти свого сервера, пише агентові через зовнішні запити.
- **Expected result:** концепт C_APPS з рішеннями розробника; далі специфікація, план і код у `mods/visual`.

## Description

Нова частина мода `visual` за спайком [claude_widgets.spike.md](../../docs/claude_widgets.spike.md) (Entries 4–8, альтернатива 6). Обмеження хоста 2.1.346: без `_meta` інструментів і без інструментів вигляду для мода. Тому мод тримає власне з'єднання з HTTP-серверами, а решту робить через з'єднання сесії. — claude-session-0da8cc5e

## Subtasks

### Subtask: Концепт C_APPS
> Author: `claude-session-0da8cc5e` — Created: 11:39 — Last updated: 11:40 — Status: `in-progress`

**Goal:** концепт хоста застосунків MCP із рішеннями розробника про з'єднання, сервери й місце показу.

**Phase start:** `▶ concept · chat українська / docs українська · style deliberate · rules DOC-01, DOC-02 (docs/**), PROC-01 (.dev_flow/tasks/**) · skills session-view/progress-view-evidence (свіжа, 2026-12-11) · tools — · stage working`

**Progress:**
- [x] Старт: чеклист `concept` оновлено (новіші індекси навичок і `docs/_index.md`, вміст той самий); profile — environment.md; docs — _index, _glossary, _framework є
- [x] Reuse Check:
  - C_VIS — сторінка, картка виклику, системне відкриття;
  - C_SESS — вкладки 3.3, зовнішні запити 3.6, рівні взаємодії 3.5;
  - `a2ui.md` §2.17 — повертатися, коли хост малює MCP Apps; тут інший шлях: хост — сам мод.

  Код: `mods/visual/page/server.py`, `session/requests.ts`. Новий концепт, а не розширення C_VIS чи C_SESS: окрема відповідальність — протокол хоста й з'єднання з серверами.
- [x] Факти API 2.1.346 (типи хоста):
  - `ui.render` `ToolUse` малює рядок виклику будь-якого інструмента;
  - `$.http.fetch` — мережевий запит через хост;
  - `$.mcp.connect` / `McpConnectResult` інструментів не дають, `ToolDescribeInput` без `_meta`;
  - `claude mcp get <name>` друкує конфігурацію текстом, env відкрито.
- [x] Інтерв'ю: DEC_01 «B — Лише HTTP» (рекомендація була A), DEC_02 «A — У всіх, з кешем», DEC_03 «A — Вкладка сторінки й картка в чаті»
- [x] Концепт `docs/mcp_apps.concept.md` (draft, DEC_01–DEC_07) і зв'язки:
  - рядки в `docs/_index.md`;
  - 4 терміни й неоднозначність «Вигляд» у `docs/_glossary.md`;
  - четверта вкладка в `session_view.page.concept.md` §3.3;
  - Used by у C_VIS і C_SESS.
- [x] Ворота Concept → Specification пройдено.
- [ ] **Next:** слово розробника про концепт; далі специфікація SP_APPS — `phases/specification.md`. Погодження дизайну — після плану (`references/developer-checkpoints.md`).

**Activity:**
- 2026-12-15 11:40 — DEC_01: розробник обрав B (лише HTTP) проти рекомендації A. stdio-сервери, сервери з OAuth і конектори claude.ai — поза межами концепту.
- 2026-12-15 11:40 — картку каналу доступу не створено: канали dev-flow — це доступ агента через запускач. Секрети заголовків HTTP-сервера використовує код мода, тож правило для них записано обмеженням концепту (1.2).

## Coordination Notes

Спайк віджетів — задача `task_20261215_090057_widgets-api`, `in-progress`: чекає слова розробника про коміт. Цей концепт спирається на спайк, тож коміти обох задач можна робити разом або спайк першим.

- 2026-12-22 09:48 [claude-session-02ede1f2] — аудит: спайк, цей концепт і обидві задачі закомічено в ae2f831 (2026-12-15); `task_20261215_090057_widgets-api` — `done`. Тут лишається слово розробника про концепт.

## Blocking Issues

## Relevant Context

| Kind | Path | Added by |
|------|------|----------|
| Concept | [docs/mcp_apps.concept.md](../../docs/mcp_apps.concept.md) | claude-session-0da8cc5e |
| Spike | [docs/claude_widgets.spike.md](../../docs/claude_widgets.spike.md) | claude-session-0da8cc5e |
| Skill | [plugin-hooks-ui.md#p187](../skills/claude-code/plugin-hooks-ui.md#p187) | claude-session-0da8cc5e |

## Shared Activity Log

- 2026-12-15 11:39 [claude-session-0da8cc5e] — задачу відкрито з відповіді розробника «1» на пропозицію концепту після Q6 спайку віджетів
