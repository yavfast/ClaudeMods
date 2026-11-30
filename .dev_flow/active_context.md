# Dev-Flow Active Context

A thin index over the task files in [`tasks/`](tasks/) — active and recently completed tasks only; per-task state lives in those files.

## Resume

- `/dev-flow resume task_20261126_113903_agent-messaging` — `concept` — next: специфікація SP_MAIL за погодженням розробника (концепт C_MAIL готовий) — branch `main` — 2026-11-26
- `/dev-flow resume task_20261125_093011_session-view` — `adopt` — next: коміт документів запозичень plannotator, LoopForge, A2UI (після рецензії); далі правка C_SESS 2.1/3.1 (повернення етапу) і `/dev-flow spec` SP_SESS — branch `main` — 2026-11-29
- `/dev-flow resume task_C_CTX` — `plan` — next: вибір роботи з backlog PL_CTX (фази 1–48 закомічені; фаза 48 — заголовок сесії) — branch `main` — 2026-10-21
- `/dev-flow resume task_20261010_083402_stage-cleanup` — `verify` — next: практика — реальна довга задача з модом (≥150k, opus), потім розбір сесії → P26+ — branch `main` (= `feat/context-editor`) — 2026-10-11

## Active Tasks

| Task | Phase | Status | Contributors | Updated |
|------|-------|--------|--------------|---------|
| [task_20261126_113903_agent-messaging](tasks/task_20261126_113903_agent-messaging.md) — Обмін повідомленнями між агентами різних проєктів | concept | in-progress | a8d9cb89 | 2026-11-26 |
| [task_20261125_093011_session-view](tasks/task_20261125_093011_session-view.md) — Концепт представлення сесії з фокусом на прогресі завдання | adopt (plannotator, LoopForge, A2UI) | in-progress | a8d9cb89, 353a45a5 | 2026-11-29 |
| [task_C_CTX](tasks/task_C_CTX.md) — Редактор контексту агента | plan (backlog PL_CTX; фази 1–48 закомічені) | in-progress | bd80217a, 8e44a3be, a3902d56, decd4bc6, d5614704, 4118db51, 4cdf50ec, 355660b2, af2d71e6, a477d71d | 2026-10-21 |
| [task_20261010_083402_stage-cleanup](tasks/task_20261010_083402_stage-cleanup.md) — Динамічна оптимізація частини контексту за етапами | verify (практика) | in-progress | decd4bc6, d5614704, 355660b2 | 2026-10-17 |

## Recently Completed

| Task | Phase | Completed | Contributors | Result |
|------|-------|-----------|--------------|--------|
| [task_20261124_163414_visual-concept](tasks/task_20261124_163414_visual-concept.md) — Мод графічного показу: концепт C_VIS, специфікація SP_VIS, план PL_VIS | done | 2026-11-29 | a8d9cb89 | C_VIS і SP_VIS active, PL_VIS completed: фази 1–12 — мод `mods/visual` (нотація, власна розкладка й SVG, картка під `show`, панель-галерея з формами, сторінка з локального сервера, `export`, темна палітра), живий прогін у VS Code і терміналі; пастки хоста 116–124; беклог PL_VIS |
| [task_20261124_141842_render-probe](tasks/task_20261124_141842_render-probe.md) — Що моди можуть малювати в чаті VS Code і терміналу (спайк) | done | 2026-11-25 | a8d9cb89 | Спайк `render_surfaces` concluded (Entries 1–5): поверхні VS Code 2.1.331 і термінала, інтерактивні панелі, сторінка мода в Simple Browser; пастки хоста 93–99 |
| [task_20261116_141010_helper-concept](tasks/task_20261116_141010_helper-concept.md) — Помічник мода (C_HELP → SP_HELP → PL_HELP) | done | 2026-11-17 | 9a12e9ac | C_HELP і SP_HELP active, PL_HELP completed: фази 1–9 — `context_helper` (питання до архіву згорток з перевіреними цитатами, доручення з умовою, пробудження), годинник кешу, відкладені пакети (`defer`) із застосуванням у простої й на старті нового процесу; живий прогін понад годину в терміналі й stream-json |
| [task_20261116_123729_helper](tasks/task_20261116_123729_helper.md) — Субагент-помічник для context-editor (спайк) | done | 2026-11-16 | 9a12e9ac | спайк `context_helper` concluded: мод питає sonnet без агента (`complete`, JSON 35 з 35); перший кандидат — питання до архіву згортки; пастки хоста 88–90; навичка `helper-evidence` |
| [task_20261116_102446_supervisor](tasks/task_20261116_102446_supervisor.md) — Субагент-наглядач за головним контекстом (спайк) | done | 2026-11-16 | 9a12e9ac | спайк `context_supervisor` concluded: окремий агент — найдорожча форма; дешевше правило → одне судження моделі → прихований контекст у безпечний момент; пастки хоста 84–87; навичка `supervisor-evidence` |
| [task_C_FOLD](tasks/task_C_FOLD.md) — Згортки й пам'ять завдань | done | 2026-11-15 | 90e21609, 85408971 | PL_FOLD фази 1–6: облік згорток, `context_recall` з поверненням, згортка зі словами людини, вкладені області й завдання з карткою, вставки `optimize`/`close`/`note`; фаза 4 переваги карток не виміряла (спайк, Entry 14–15) |
| [task_20261114_135602_service-info](tasks/task_20261114_135602_service-info.md) — Службова інформація в контексті чату (спайк) | done | 2026-11-14 | 90e21609 | спайк `context_service_info` concluded: 29 варіантів (10 варті концепту, 13 потребують даних, 6 відхилено); навичка `service-info-evidence` |

## Deferred (todos)

_[Реєстр todos](todos/_index.md): 4 candidate · 0 queued · 0 contested_
_7 candidate · 1 queued · 0 contested — у [backlog PL_CTX](../docs/context_editor.plan.md#PL_CTX_BACKLOG)_
_19 пунктів у [backlog PL_VIS](../docs/visual.plan.md#PL_VIS_BACKLOG) (3 узяті у фазу 8 — «Вигляд, обраний під час виклику `show`», «Рішення картки в `register.tsx`», «Дрібниці Verify фази 7 наживо»; 16 відкриті); нові 2026-11-27 після фази 8 — «Рецензія фази 8: відкладені знахідки», «Керування форм і галереї в терміналі», «Відгук першого натискання форми» (повернення — фаза 10); 2026-11-29 — «Зображення для агента», «Сторінка: форми, вузли й Ask», «Рецензія фази 9: відкладені знахідки»; оновлено `todo` розробника — темна схема малюнків з автоматичним вибором за темою IDE (повернення — планування фази 10); нові 2026-11-29 після фази 11 — «Залишок читабельності потоку», «Довгий підпис ребра» (повернення — фаза 12)_
- ⚠ backlog CF-28…CF-53 ([план PL_AUD_CTX](audit/context-editor_20261011_182951.plan.md#PL_AUD_CTX_BACKLOG), кожен пункт з тригером) прив'язаний до **закритої** task_PL_AUD_CTX — бере `/dev-flow resume task_C_CTX`

## Notes

- Гілка: 2026-10-17 створено `main` на cda33b6; `feat/context-editor`, де йшла робота, вказує на той самий коміт — робота продовжується на `main`. Замінені записи `## Resume` — у [session_2026-10-17](session_history/session_2026-10-17.md).

---

*Dashboard maintained by dev-flow commands. Hygiene: keep under ~80 lines; any contributor may rebuild it from `tasks/*.md` when in doubt. See `phases/status.md` (dev-flow skill).*
