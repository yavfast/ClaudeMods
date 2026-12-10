# Dev-Flow Active Context

A thin index over the task files in [`tasks/`](tasks/) — active and recently completed tasks only; per-task state lives in those files.

## Resume

- `/dev-flow resume task_20261126_113903_agent-messaging` — `concept` — next: специфікація SP_MAIL за погодженням розробника (концепт C_MAIL готовий) — branch `main` — 2026-11-26
- `/dev-flow resume task_C_CTX` — `plan` — next: вибір роботи з backlog PL_CTX (фази 1–48 закомічені; фаза 48 — заголовок сесії) — branch `main` — 2026-10-21
- `/dev-flow resume task_20261010_083402_stage-cleanup` — `verify` — next: практика — реальна довга задача з модом (≥150k, opus), потім розбір сесії → P26+ — branch `main` (= `feat/context-editor`) — 2026-10-11

## Active Tasks

| Task | Phase | Status | Contributors | Updated |
|------|-------|--------|--------------|---------|
| [task_20261205_090810_session-view-additions](tasks/task_20261205_090810_session-view-additions.md) — Сторінка «Сесія»: плани субагентів, нотатки викликів, крапки дії, лічильники токенів, заголовок | done | done | 311bda71 | 2026-12-05 |
| [task_20261126_113903_agent-messaging](tasks/task_20261126_113903_agent-messaging.md) — Обмін повідомленнями між агентами різних проєктів | concept | in-progress | a8d9cb89 | 2026-11-26 |
| [task_C_CTX](tasks/task_C_CTX.md) — Редактор контексту агента | plan (backlog PL_CTX; фази 1–48 закомічені) | in-progress | bd80217a, 8e44a3be, a3902d56, decd4bc6, d5614704, 4118db51, 4cdf50ec, 355660b2, af2d71e6, a477d71d | 2026-10-21 |
| [task_20261010_083402_stage-cleanup](tasks/task_20261010_083402_stage-cleanup.md) — Динамічна оптимізація частини контексту за етапами | verify (практика) | in-progress | decd4bc6, d5614704, 355660b2 | 2026-10-17 |

## Recently Completed

| Task | Phase | Completed | Contributors | Result |
|------|-------|-----------|--------------|--------|
| [task_20261210_083849_adopt-agent-recall-axi](tasks/task_20261210_083849_adopt-agent-recall-axi.md) — Аналіз запозичень з agent-recall-axi | adopt | 2026-12-10 | 8e67d943 | `docs/ext_adoption/agent-recall-axi*.md`: high 0; medium M1–M3 defer (пошук стиснутого по транскрипту, пакет після підсумку хоста, дайджест наглядача); похідні D1–D2 |
| [task_20261209_134449_narrator-command-request](tasks/task_20261209_134449_narrator-command-request.md) — Сторінка «Сесія»: запит оповідача, коли перший запит сесії — команда | done | 2026-12-09 | fc6780cb | SP_SESS_DEC_47, фаза 20 PL_SESS (план `completed`): для запиту-команди `narration.firstPrompt` — рядок команди без розмітки з описом зі списку команд хоста (`turnRequest`, межа `COMMAND_LIST_MS` 500 мс), рядок інструкції оповідача; рецензія — 1 раунд + confirm; L14 — план оповідача за роботою команди; project primer v1, вказівник dev-flow у CLAUDE.md |
| [task_20261209_120957_progress-statuses](tasks/task_20261209_120957_progress-statuses.md) — Сторінка «Сесія»: статуси прогресу за роботою (діагностика 4sharedFlutter) | done | 2026-12-09 | fc6780cb | SP_SESS_DEC_43–46, фаза 19 PL_SESS (план `completed`): рядок доручення ведучому в запиті людини й нагадування з етапами оповідача, подія дій та історія оповідача, план зі статусами одним викликом, план субагента закривається на кінці; L14 — рядок доходить до моделі; беклог `TD_20261209_133434_narrator-command-request` |
| [task_20261209_080438_map-tab](tasks/task_20261209_080438_map-tab.md) — Сторінка: карта проєкту окремою вкладкою з основною й інформаційною панелями | done | 2026-12-09 | 35c4c2d9 | C_SESS_DEC_33, SP_SESS_02_33, DEC_42, фаза 18 PL_SESS (план `completed`): вкладка «Карта проєкту» поряд із «Сесія» — мод малює `ObjectMap()` поза макетом у `mapTab` (ширина — сітка без панелі 40 rem, а у вкладці, вужчій за 76 rem, — уся сітка), інформаційна панель з деталями вибраного об'єкта сесії й зв'язками; спливну картку прибрано; типовий макет без карти, блок агентів без сталої висоти |
| [task_20261207_132048_adaptive-width](tasks/task_20261207_132048_adaptive-width.md) — Ширина малюнка в картці чату за шириною панелі | done | 2026-12-07 | 17c7b5a9 | C_VIS_DEC_21–22, SP_VIS_01_15, 02_22–02_23, DEC_19–20, фаза 19 PL_VIS: картка й панель розкладають малюнок на ширині свого місця (`e.viewport.columns`, крок 40, 400–1600, картка на повній смузі — щонайменше 720), перемальовування через `AbovePrompt` (хост сам картки не перепитує); таблиця — рідна Markdown хоста; результат агента, експорт, `save`, сторінка — на 720; C_VIS поділено на парасольку й три частини; рецензія — 1 раунд, тести задачі 68/68, живі прогони у VS Code 2.1.337 |
| [task_20261207_121413_page-width-type](tasks/task_20261207_121413_page-width-type.md) — Сторінка «Сесія»: вміст на всю ширину, текст у rem, дерево агентів без колонки стану, крапка, що блимає | done | 2026-12-07 | 53d04612 | SP_SESS_DEC_41, C_SESS_DEC_32, DEC_31 (доповнення): подія `sess.width` → `view.pageSize`, сітка — щоб основний текст мав 1 rem (800–3200, крок 40), `Section.height` в одиницях; блимає крапка на початку активного рядка замість трьох крапок; дерево — колонки часу й токенів, тон назви за станом; рецензія — 2 раунди (smoke.py, ширини на місці, вкладка у фокусі), тести набору задачі |

## Deferred (todos)

_[Реєстр todos](todos/_index.md): 5 candidate · 0 queued · 0 contested_
_7 candidate · 1 queued · 0 contested — у [backlog PL_CTX](../docs/context_editor.plan.md#PL_CTX_BACKLOG)_
_19 пунктів у [backlog PL_VIS](../docs/visual.plan.md#PL_VIS_BACKLOG) (3 узяті у фазу 8 — «Вигляд, обраний під час виклику `show`», «Рішення картки в `register.tsx`», «Дрібниці Verify фази 7 наживо»; 16 відкриті); нові 2026-11-27 після фази 8 — «Рецензія фази 8: відкладені знахідки», «Керування форм і галереї в терміналі», «Відгук першого натискання форми» (повернення — фаза 10); 2026-11-29 — «Зображення для агента», «Сторінка: форми, вузли й Ask», «Рецензія фази 9: відкладені знахідки»; оновлено `todo` розробника — темна схема малюнків з автоматичним вибором за темою IDE (повернення — планування фази 10); нові 2026-11-29 після фази 11 — «Залишок читабельності потоку», «Довгий підпис ребра» (повернення — фаза 12)_
_Backlog [PL_SESS](../docs/session_view.plan.md#PL_SESS_BACKLOG): 1 queued — `TD_20261202_085800_page-icons-motion` (іконки й анімації сторінки «Сесія»), додано 2026-12-02 08:59; 4 candidate — `TD_20261203_165141_stage-times` (час етапів з подій, не з виклику ведучого), `TD_20261203_165141_token-counters` (завищені лічильники токенів), додано 2026-12-03 16:51; `TD_20261209_081548_map-select-any` (вибір будь-якого елемента карти), `TD_20261209_081548_map-expand-groups` (розгортання згорнутих груп карти), додано 2026-12-09 08:15; 1 deferred — `TD_20261209_090330_p18-review` (відкладені знахідки рецензії фази 18), додано 2026-12-09 09:03_
- ⚠ backlog [PL_SESS](../docs/session_view.plan.md#PL_SESS_BACKLOG) прив'язаний до **завершеного** плану PL_SESS (`completed`) — бере наступне планування PL_SESS або `/dev-flow do` за записом
- ⚠ backlog CF-28…CF-53 ([план PL_AUD_CTX](audit/context-editor_20261011_182951.plan.md#PL_AUD_CTX_BACKLOG), кожен пункт з тригером) прив'язаний до **закритої** task_PL_AUD_CTX — бере `/dev-flow resume task_C_CTX`

## Notes

- Гілка: 2026-10-17 створено `main` на cda33b6; `feat/context-editor`, де йшла робота, вказує на той самий коміт — робота продовжується на `main`. Замінені записи `## Resume` — у [session_2026-10-17](session_history/session_2026-10-17.md).

---

*Dashboard maintained by dev-flow commands. Hygiene: keep under ~80 lines; any contributor may rebuild it from `tasks/*.md` when in doubt. See `phases/status.md` (dev-flow skill).*
