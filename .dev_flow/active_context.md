# Dev-Flow Active Context

A thin index over the task files in [`tasks/`](tasks/) — active and recently completed tasks only; per-task state lives in those files.

## Resume

- `/dev-flow resume task_20261126_113903_agent-messaging` — `concept` — next: специфікація SP_MAIL за погодженням розробника (концепт C_MAIL готовий) — branch `main` — 2026-11-26
- `/dev-flow resume task_20261125_093011_session-view` — `implement` — next: фаза 11 PL_SESS — термінальну частину прогону зроблено; чекає розробника: VS Code (L3–L5, Simple Browser, смужка), оцінка L9 і порогів, причина повернення в презентації — branch `main` — 2026-11-30
- `/dev-flow resume task_C_CTX` — `plan` — next: вибір роботи з backlog PL_CTX (фази 1–48 закомічені; фаза 48 — заголовок сесії) — branch `main` — 2026-10-21
- `/dev-flow resume task_20261010_083402_stage-cleanup` — `verify` — next: практика — реальна довга задача з модом (≥150k, opus), потім розбір сесії → P26+ — branch `main` (= `feat/context-editor`) — 2026-10-11

## Active Tasks

| Task | Phase | Status | Contributors | Updated |
|------|-------|--------|--------------|---------|
| [task_20261126_113903_agent-messaging](tasks/task_20261126_113903_agent-messaging.md) — Обмін повідомленнями між агентами різних проєктів | concept | in-progress | a8d9cb89 | 2026-11-26 |
| [task_20261125_093011_session-view](tasks/task_20261125_093011_session-view.md) — Концепт представлення сесії з фокусом на прогресі завдання | implement (PL_SESS P11, автономно) | in-progress | a8d9cb89, 353a45a5, 9e215f88 | 2026-11-30 |
| [task_C_CTX](tasks/task_C_CTX.md) — Редактор контексту агента | plan (backlog PL_CTX; фази 1–48 закомічені) | in-progress | bd80217a, 8e44a3be, a3902d56, decd4bc6, d5614704, 4118db51, 4cdf50ec, 355660b2, af2d71e6, a477d71d | 2026-10-21 |
| [task_20261010_083402_stage-cleanup](tasks/task_20261010_083402_stage-cleanup.md) — Динамічна оптимізація частини контексту за етапами | verify (практика) | in-progress | decd4bc6, d5614704, 355660b2 | 2026-10-17 |

## Recently Completed

| Task | Phase | Completed | Contributors | Result |
|------|-------|-----------|--------------|--------|
| [task_20261130_101053_vis-budget](tasks/task_20261130_101053_vis-budget.md) — Бюджет складності діаграм мода visual (PL_VIS фаза 13) | done | 2026-11-30 | 9e215f88 | Бюджет у словнику (`Flow` 9 вузлів / 8 з групами / 12 ребер, `Sequence` 5), суфікс і рядок поділу в TOOL_TEXT, `over-budget` у перевірці; живий прогін — агент ділить велику схему сам; розробник підтвердив числа; PL_VIS completed |
| [task_20261130_083922_adopt-diagram-design](tasks/task_20261130_083922_adopt-diagram-design.md) — Аналіз запозичень з diagram-design і рекомендації (C_VIS, C_SESS, SP_VIS, PL_VIS) | done | 2026-11-30 | 9e215f88 | C_VIS_DEC_12 — бюджет складності діаграм; SP_VIS: `budget` у словнику, `over-budget`, TOOL_TEXT; PL_VIS — фаза 13 (TODO), беклог M1–M3, план поділено по фазах; C_SESS поділено на набір, 3.3 — D1, M4 |
| [task_20261124_163414_visual-concept](tasks/task_20261124_163414_visual-concept.md) — Мод графічного показу: концепт C_VIS, специфікація SP_VIS, план PL_VIS | done | 2026-11-29 | a8d9cb89 | C_VIS і SP_VIS active, PL_VIS completed: фази 1–12 — мод `mods/visual` (нотація, власна розкладка й SVG, картка під `show`, панель-галерея з формами, сторінка з локального сервера, `export`, темна палітра), живий прогін у VS Code і терміналі; пастки хоста 116–124; беклог PL_VIS |
| [task_20261124_141842_render-probe](tasks/task_20261124_141842_render-probe.md) — Що моди можуть малювати в чаті VS Code і терміналу (спайк) | done | 2026-11-25 | a8d9cb89 | Спайк `render_surfaces` concluded (Entries 1–5): поверхні VS Code 2.1.331 і термінала, інтерактивні панелі, сторінка мода в Simple Browser; пастки хоста 93–99 |
| [task_20261116_141010_helper-concept](tasks/task_20261116_141010_helper-concept.md) — Помічник мода (C_HELP → SP_HELP → PL_HELP) | done | 2026-11-17 | 9a12e9ac | C_HELP і SP_HELP active, PL_HELP completed: фази 1–9 — `context_helper` (питання до архіву згорток з перевіреними цитатами, доручення з умовою, пробудження), годинник кешу, відкладені пакети (`defer`) із застосуванням у простої й на старті нового процесу; живий прогін понад годину в терміналі й stream-json |

## Deferred (todos)

_[Реєстр todos](todos/_index.md): 4 candidate · 0 queued · 0 contested_
_7 candidate · 1 queued · 0 contested — у [backlog PL_CTX](../docs/context_editor.plan.md#PL_CTX_BACKLOG)_
_19 пунктів у [backlog PL_VIS](../docs/visual.plan.md#PL_VIS_BACKLOG) (3 узяті у фазу 8 — «Вигляд, обраний під час виклику `show`», «Рішення картки в `register.tsx`», «Дрібниці Verify фази 7 наживо»; 16 відкриті); нові 2026-11-27 після фази 8 — «Рецензія фази 8: відкладені знахідки», «Керування форм і галереї в терміналі», «Відгук першого натискання форми» (повернення — фаза 10); 2026-11-29 — «Зображення для агента», «Сторінка: форми, вузли й Ask», «Рецензія фази 9: відкладені знахідки»; оновлено `todo` розробника — темна схема малюнків з автоматичним вибором за темою IDE (повернення — планування фази 10); нові 2026-11-29 після фази 11 — «Залишок читабельності потоку», «Довгий підпис ребра» (повернення — фаза 12)_
- ⚠ backlog CF-28…CF-53 ([план PL_AUD_CTX](audit/context-editor_20261011_182951.plan.md#PL_AUD_CTX_BACKLOG), кожен пункт з тригером) прив'язаний до **закритої** task_PL_AUD_CTX — бере `/dev-flow resume task_C_CTX`

## Notes

- Гілка: 2026-10-17 створено `main` на cda33b6; `feat/context-editor`, де йшла робота, вказує на той самий коміт — робота продовжується на `main`. Замінені записи `## Resume` — у [session_2026-10-17](session_history/session_2026-10-17.md).

---

*Dashboard maintained by dev-flow commands. Hygiene: keep under ~80 lines; any contributor may rebuild it from `tasks/*.md` when in doubt. See `phases/status.md` (dev-flow skill).*
