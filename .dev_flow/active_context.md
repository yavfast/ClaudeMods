# Dev-Flow Active Context

A thin index over the task files in [`tasks/`](tasks/) — active and recently completed tasks only; per-task state lives in those files.

## Resume

- `/dev-flow resume task_20261126_113903_agent-messaging` — `concept` — next: специфікація SP_MAIL за погодженням розробника (концепт C_MAIL готовий) — branch `main` — 2026-11-26
- `/dev-flow resume task_C_CTX` — `plan` — next: вибір роботи з backlog PL_CTX (фази 1–48 закомічені; фаза 48 — заголовок сесії) — branch `main` — 2026-10-21
- `/dev-flow resume task_20261010_083402_stage-cleanup` — `verify` — next: практика — реальна довга задача з модом (≥150k, opus), потім розбір сесії → P26+ — branch `main` (= `feat/context-editor`) — 2026-10-11

## Active Tasks

| Task | Phase | Status | Contributors | Updated |
|------|-------|--------|--------------|---------|
| [task_20261212_085424_named-values](tasks/task_20261212_085424_named-values.md) — Дослідження й концепт C_NVAL: іменовані значення (змінні, макроси) у контексті сесії агента | implement — PL_NVAL фаза 7 (наступна) | in-progress | a66b7f48 | 2026-12-12 |
| [task_20261205_090810_session-view-additions](tasks/task_20261205_090810_session-view-additions.md) — Сторінка «Сесія»: плани субагентів, нотатки викликів, крапки дії, лічильники токенів, заголовок | done | done | 311bda71 | 2026-12-05 |
| [task_20261126_113903_agent-messaging](tasks/task_20261126_113903_agent-messaging.md) — Обмін повідомленнями між агентами різних проєктів | concept | in-progress | a8d9cb89 | 2026-11-26 |
| [task_C_CTX](tasks/task_C_CTX.md) — Редактор контексту агента | plan (backlog PL_CTX; фази 1–48 закомічені) | in-progress | bd80217a, 8e44a3be, a3902d56, decd4bc6, d5614704, 4118db51, 4cdf50ec, 355660b2, af2d71e6, a477d71d | 2026-10-21 |
| [task_20261010_083402_stage-cleanup](tasks/task_20261010_083402_stage-cleanup.md) — Динамічна оптимізація частини контексту за етапами | verify (практика) | in-progress | decd4bc6, d5614704, 355660b2 | 2026-10-17 |

## Recently Completed

| Task | Phase | Completed | Contributors | Result |
|------|-------|-----------|--------------|--------|
| [task_20261211_133153_cost-ratios-average](tasks/task_20261211_133153_cost-ratios-average.md) — context-editor: ваги ціни кешу без прив'язки до версії моделі (H1 TokenEconomizer) | done | 2026-12-11 | 06f11eb4 | [SP_CTX_DEC_48](../docs/context_editor.decisions-21.sp.md#SP_CTX_DEC_48): CostRatios — одна стала 40 / 100 для будь-якої моделі (середнє геометричне читання кешу 0,025×–0,1× входу), без `$.session.model()`; backlog «Розбіжність цін Sonnet» закрито |
| [task_20261211_130524_bare-tool-names](tasks/task_20261211_130524_bare-tool-names.md) — context-editor: голі назви інструментів мода (`context_tag`) → «No such tool available» | done | 2026-12-11 | 9d6074af | SP_CTX_02_27, 02_64, 01_05: TOOL_NAMES у GUIDE_FRAME, INTRO_WITH_NAMES, слід і звіт — повні назви `mcp__context-editor__*`, слід обрізається цілими пунктами; правило STRUCT-08; outcome check до 2026-12-18 |
| [task_20261211_125855_adopt-token-economizer](tasks/task_20261211_125855_adopt-token-economizer.md) — Повторний аналіз запозичень з TokenEconomizer (UPDATE) | adopt | 2026-12-11 | 06f11eb4 | `docs/ext_adoption/token-economizer*.md` (UPDATE @ `7993da5`): high 1 — H1 ваги ціни кешу за точною версією моделі (CostRatios SP_CTX_01_12 застарілі для Fable 5.2 і Sonnet 5.5); medium M1–M5 defer; low 29; D1 `open`, D2 `partially`; §9 «застосування в простої» — уже в цілі (C_HELP_DEC_09) |
| [task_20261211_095253_stage-ids](tasks/task_20261211_095253_stage-ids.md) — Сторінка «Сесія»: поточний етап — навичка плану сесії, переприв'язка субагента | done | 2026-12-11 | 9d392dd0 | C_SESS_DEC_35–36, SP_SESS_DEC_53–54, фаза 22 PL_SESS (план `completed`): навичка `visual:session-plan` (межа тим самим кроком, етап до запуску субагента), субагент, запущений перед межею, переходить у новий етап з метриками (`moved to …`), без нагадування за віком відкритого плану, завершений план = немає (прохання про `new: true`); живий прогін L16; outcome check до 2026-12-18 |
| [task_20261210_110818_keeper-transitions](tasks/task_20261210_110818_keeper-transitions.md) — Сторінка «Сесія»: робочий список агента — стан, переходи, план живого субагента, нагадування без сторінки (звіт 4sharedFlutter) | done | 2026-12-10 | 2bb0282f | C_SESS_DEC_34, SP_SESS_DEC_48–52, фаза 21 PL_SESS: рядок стану й `state`, одна таблиця переходів з `restart`/`reset`, ходи в `plan`, `open_a`, нагадування без сторінки, за часом роботи й подіями |
| [task_20261210_083849_adopt-agent-recall-axi](tasks/task_20261210_083849_adopt-agent-recall-axi.md) — Аналіз запозичень з agent-recall-axi | adopt | 2026-12-10 | 8e67d943 | `docs/ext_adoption/agent-recall-axi*.md`: high 0; medium M1–M3 defer (пошук стиснутого по транскрипту, пакет після підсумку хоста, дайджест наглядача); похідні D1–D2 |
| [task_20261209_134449_narrator-command-request](tasks/task_20261209_134449_narrator-command-request.md) — Сторінка «Сесія»: запит оповідача, коли перший запит сесії — команда | done | 2026-12-09 | fc6780cb | SP_SESS_DEC_47, фаза 20 PL_SESS (план `completed`): для запиту-команди `narration.firstPrompt` — рядок команди без розмітки з описом зі списку команд хоста (`turnRequest`, межа `COMMAND_LIST_MS` 500 мс), рядок інструкції оповідача; рецензія — 1 раунд + confirm; L14 — план оповідача за роботою команди; project primer v1, вказівник dev-flow у CLAUDE.md |
| [task_20261209_120957_progress-statuses](tasks/task_20261209_120957_progress-statuses.md) — Сторінка «Сесія»: статуси прогресу за роботою (діагностика 4sharedFlutter) | done | 2026-12-09 | fc6780cb | SP_SESS_DEC_43–46, фаза 19 PL_SESS (план `completed`): рядок доручення ведучому в запиті людини й нагадування з етапами оповідача, подія дій та історія оповідача, план зі статусами одним викликом, план субагента закривається на кінці; L14 — рядок доходить до моделі; беклог `TD_20261209_133434_narrator-command-request` |

## Deferred (todos)

_[Реєстр todos](todos/_index.md): 5 candidate · 0 queued · 0 contested_
_7 candidate · 1 queued · 0 contested — у [backlog PL_CTX](../docs/context_editor.plan.md#PL_CTX_BACKLOG)_
_19 пунктів у [backlog PL_VIS](../docs/visual.plan.md#PL_VIS_BACKLOG) (3 узяті у фазу 8 — «Вигляд, обраний під час виклику `show`», «Рішення картки в `register.tsx`», «Дрібниці Verify фази 7 наживо»; 16 відкриті); нові 2026-11-27 після фази 8 — «Рецензія фази 8: відкладені знахідки», «Керування форм і галереї в терміналі», «Відгук першого натискання форми» (повернення — фаза 10); 2026-11-29 — «Зображення для агента», «Сторінка: форми, вузли й Ask», «Рецензія фази 9: відкладені знахідки»; оновлено `todo` розробника — темна схема малюнків з автоматичним вибором за темою IDE (повернення — планування фази 10); нові 2026-11-29 після фази 11 — «Залишок читабельності потоку», «Довгий підпис ребра» (повернення — фаза 12)_
_Backlog [PL_SESS](../docs/session_view.plan.md#PL_SESS_BACKLOG): 1 queued — `TD_20261202_085800_page-icons-motion` (іконки й анімації сторінки «Сесія»), додано 2026-12-02 08:59; 4 candidate — `TD_20261203_165141_stage-times` (час етапів з подій, не з виклику ведучого), `TD_20261203_165141_token-counters` (завищені лічильники токенів), додано 2026-12-03 16:51; `TD_20261209_081548_map-select-any` (вибір будь-якого елемента карти), `TD_20261209_081548_map-expand-groups` (розгортання згорнутих груп карти), додано 2026-12-09 08:15; 1 deferred — `TD_20261209_090330_p18-review` (відкладені знахідки рецензії фази 18), додано 2026-12-09 09:03_
_2 outcome checks open — next trigger: 2026-12-18 — see [evidence/ledger.yaml](evidence/ledger.yaml)_
- ⚠ backlog [PL_SESS](../docs/session_view.plan.md#PL_SESS_BACKLOG) прив'язаний до **завершеного** плану PL_SESS (`completed`) — бере наступне планування PL_SESS або `/dev-flow do` за записом
- ⚠ backlog CF-28…CF-53 ([план PL_AUD_CTX](audit/context-editor_20261011_182951.plan.md#PL_AUD_CTX_BACKLOG), кожен пункт з тригером) прив'язаний до **закритої** task_PL_AUD_CTX — бере `/dev-flow resume task_C_CTX`

## Notes

- Гілка: 2026-10-17 створено `main` на cda33b6; `feat/context-editor`, де йшла робота, вказує на той самий коміт — робота продовжується на `main`. Замінені записи `## Resume` — у [session_2026-10-17](session_history/session_2026-10-17.md).

---

*Dashboard maintained by dev-flow commands. Hygiene: keep under ~80 lines; any contributor may rebuild it from `tasks/*.md` when in doubt. See `phases/status.md` (dev-flow skill).*
