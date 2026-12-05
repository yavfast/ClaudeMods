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
| [task_20261203_160950_new-task-stages](tasks/task_20261203_160950_new-task-stages.md) — Сторінка «Сесія»: статуси етапів попереднього завдання не скидались | done | 2026-12-03 | 21643c58 | C_SESS_DEC_27, SP_SESS_DEC_33: `plan` з `new: true` починає нове завдання — етапи `planned`, нотатки, метрики й фокус етапів попереднього завдання прибрано; відповідь називає збережені статуси, попередження при новій назві без `new`; правило STRUCT-07; рецензія — 3 раунди, тести 192/192 |
| [task_20261203_152135_summary-limit](tasks/task_20261203_152135_summary-limit.md) — Ліміт тексту правки `context_edit`: порада в схемі, не відмова | done | 2026-12-03 | e8e0a15f | SP_CTX_DEC_47: довгі summary/text/description приймаються, поле схеми радить 8000 символів (MAX_TEXT — запобіжник прототипу без функції для правок); Fit брифу `/compact` хоста пропускає пункт, що не влазить; правило STRUCT-06; рецензія — 2 раунди, тести 205/205 |
| [task_20261203_125424_strip-page-waiting](tasks/task_20261203_125424_strip-page-waiting.md) — Смужка з кнопкою сторінки, очікування сесії на сторінці, адреса в чаті на старті | done | 2026-12-03 | 3a2dfc47 | Фаза 16 PL_SESS (C_SESS_DEC_24–26, SP_SESS_02_27, 02_28, DEC_30–32): кнопки «Open page»/«Copy address» і закриття смужки, «чекає на вас»/«ваш хід» на сторінці, сервер стартує сам, адреса в чаті (рядок мода в терміналі, журнал у VS Code); план PL_SESS completed |
| [task_20261202_141831_dataviz-project-theme](tasks/task_20261202_141831_dataviz-project-theme.md) — Методи dataviz у моді visual: навичка, палітра, тема й рецепти проєкту | done | 2026-12-02 | 5f52d0ac | Фаза 18 PL_VIS (C_VIS_DEC_18–20, SP_VIS_01_14, SP_VIS_02_21, DEC_17–18): палітра мода — еталонна `dataviz`; тема проєкту `.session-view/theme.json` з перевірками `dataviz` і звітом агентові в першому `show`/`export` сесії й після зміни; навичка `visual:picture-design` — розділи `Charts` і `Project` (рецепти `.session-view/recipes.md`); план PL_VIS — completed |
| [task_20261202_142500_stage-descriptions](tasks/task_20261202_142500_stage-descriptions.md) — План на сторінці «Сесія»: без прийняття етапів, опис під назвою з розгортанням | done | 2026-12-02 | 05cdb6f3 | Фаза 15 PL_SESS (C_SESS_DEC_18 переглянуто, C_SESS_DEC_23, SP_SESS_02_26, DEC_28–29): позначку «прийнято» з її запитом до агента прибрано; опис етапу під назвою до двох рядків, етап розгортається натисканням до повного опису (подія `sess.stageopen`, стан `view.openStages`); рецензія — 3 раунди; тести 177 з 177 |
| [task_20261202_084109_card-toolbar-icons](tasks/task_20261202_084109_card-toolbar-icons.md) — Кнопки картки й панелі: над малюнком, іконка й слово, група видів | done | 2026-12-02 | 0add5ec7 | Фаза 17 PL_VIS (SP_VIS_02_12–02_13): рядок кнопок над малюнком, мітки «іконка + слово», поточний вид — жирні літери Unicode, роздільник `│` між видами й діями, «Show as» окремим рядком (`Box` REPS_CELLS = 25); висоту й стиль тексту кнопки у VS Code мод не задає |

## Deferred (todos)

_[Реєстр todos](todos/_index.md): 5 candidate · 0 queued · 0 contested_
_7 candidate · 1 queued · 0 contested — у [backlog PL_CTX](../docs/context_editor.plan.md#PL_CTX_BACKLOG)_
_19 пунктів у [backlog PL_VIS](../docs/visual.plan.md#PL_VIS_BACKLOG) (3 узяті у фазу 8 — «Вигляд, обраний під час виклику `show`», «Рішення картки в `register.tsx`», «Дрібниці Verify фази 7 наживо»; 16 відкриті); нові 2026-11-27 після фази 8 — «Рецензія фази 8: відкладені знахідки», «Керування форм і галереї в терміналі», «Відгук першого натискання форми» (повернення — фаза 10); 2026-11-29 — «Зображення для агента», «Сторінка: форми, вузли й Ask», «Рецензія фази 9: відкладені знахідки»; оновлено `todo` розробника — темна схема малюнків з автоматичним вибором за темою IDE (повернення — планування фази 10); нові 2026-11-29 після фази 11 — «Залишок читабельності потоку», «Довгий підпис ребра» (повернення — фаза 12)_
_Backlog [PL_SESS](../docs/session_view.plan.md#PL_SESS_BACKLOG): 1 queued — `TD_20261202_085800_page-icons-motion` (іконки й анімації сторінки «Сесія»), додано 2026-12-02 08:59; 2 candidate — `TD_20261203_165141_stage-times` (час етапів з подій, не з виклику ведучого), `TD_20261203_165141_token-counters` (завищені лічильники токенів), додано 2026-12-03 16:51_
- ⚠ backlog [PL_SESS](../docs/session_view.plan.md#PL_SESS_BACKLOG) прив'язаний до **завершеного** плану PL_SESS (`completed`) — бере наступне планування PL_SESS або `/dev-flow do` за записом
- ⚠ backlog CF-28…CF-53 ([план PL_AUD_CTX](audit/context-editor_20261011_182951.plan.md#PL_AUD_CTX_BACKLOG), кожен пункт з тригером) прив'язаний до **закритої** task_PL_AUD_CTX — бере `/dev-flow resume task_C_CTX`

## Notes

- Гілка: 2026-10-17 створено `main` на cda33b6; `feat/context-editor`, де йшла робота, вказує на той самий коміт — робота продовжується на `main`. Замінені записи `## Resume` — у [session_2026-10-17](session_history/session_2026-10-17.md).

---

*Dashboard maintained by dev-flow commands. Hygiene: keep under ~80 lines; any contributor may rebuild it from `tasks/*.md` when in doubt. See `phases/status.md` (dev-flow skill).*
