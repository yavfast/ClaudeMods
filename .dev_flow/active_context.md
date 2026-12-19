# Dev-Flow Active Context

A thin index over the task files in [`tasks/`](tasks/) — active and recently completed tasks only; per-task state lives in those files.

## Resume

- `/dev-flow resume task_20261126_113903_agent-messaging` — `concept` — next: специфікація SP_MAIL за погодженням розробника (концепт C_MAIL готовий) — branch `main` — 2026-11-26
- `/dev-flow resume task_C_CTX` — `plan` — next: вибір роботи з backlog PL_CTX (фази 1–48 закомічені; фаза 48 — заголовок сесії) — branch `main` — 2026-10-21
- `/dev-flow resume task_20261010_083402_stage-cleanup` — `verify` — next: практика — реальна довга задача з модом (≥150k, opus), потім розбір сесії → P26+ — branch `main` (= `feat/context-editor`) — 2026-10-11

## Active Tasks

| Task | Phase | Status | Contributors | Updated |
|------|-------|--------|--------------|---------|
| [task_20261218_103808_guarded-steps-mod](tasks/task_20261218_103808_guarded-steps-mod.md) — Концепт мода `next-steps` (C_NEXT): кроки плану агента без запиту до моделі (M4 HarnessMM) | implement: фази 1–8 PL_NEXT done (фаза 8 — живі сценарії S1–S7 у stream-json і терміналі, виправлення `.catch` хука `turn.step` і текстів відмови, пункти 202–204 навички хоста, правило SPEC-06; рецензія 2 раунди; коміт — за словом розробника); далі фаза 9 — серія verify S8 і встановлення | in-progress | 9aeb611f, 79f7c881 | 2026-12-19 |
| [task_20261205_090810_session-view-additions](tasks/task_20261205_090810_session-view-additions.md) — Сторінка «Сесія»: плани субагентів, нотатки викликів, крапки дії, лічильники токенів, заголовок | done | done | 311bda71 | 2026-12-05 |
| [task_20261215_113900_mcp-apps-host](tasks/task_20261215_113900_mcp-apps-host.md) — Хост застосунків MCP у моді показу (C_APPS) | concept | in-progress | 0da8cc5e | 2026-12-15 |
| [task_20261215_090057_widgets-api](tasks/task_20261215_090057_widgets-api.md) — Спайк: віджети Claude — API і доступність у чаті сесії | research (concluded) | in-progress | 0da8cc5e | 2026-12-15 |
| [task_20261126_113903_agent-messaging](tasks/task_20261126_113903_agent-messaging.md) — Обмін повідомленнями між агентами різних проєктів | concept | in-progress | a8d9cb89 | 2026-11-26 |
| [task_C_CTX](tasks/task_C_CTX.md) — Редактор контексту агента | plan (backlog PL_CTX; фази 1–48 закомічені) | in-progress | bd80217a, 8e44a3be, a3902d56, decd4bc6, d5614704, 4118db51, 4cdf50ec, 355660b2, af2d71e6, a477d71d | 2026-10-21 |
| [task_20261010_083402_stage-cleanup](tasks/task_20261010_083402_stage-cleanup.md) — Динамічна оптимізація частини контексту за етапами | verify (практика) | in-progress | decd4bc6, d5614704, 355660b2 | 2026-10-17 |

## Recently Completed

| Task | Phase | Completed | Contributors | Result |
|------|-------|-----------|--------------|--------|
| [task_20261218_083432_guarded-steps](tasks/task_20261218_083432_guarded-steps.md) — Спайк M4 HarnessMM: крок без запиту до моделі через `turn.step` | done | 2026-12-18 | 9aeb611f | спайк guarded_steps concluded (9 прогонів, sonnet 5.5, ≈ $1,67): хук `turn.step` без `next` — крок без запиту до API звичайним шляхом дозволу (auto — fail closed без `allow` плагіна); наступний запит з мисленням приймається; прибраний крок ≈ $0,012 з вагами кешу; plugin-hooks 191; рецензія: раунд 1 FAIL (4 should) → раунд 2 confirm PASS |
| [task_20261218_075408_adopt-harness-mm](tasks/task_20261218_075408_adopt-harness-mm.md) — Аналіз запозичень з YuhuaJiang2002/HarnessMM (adopt) | done | 2026-12-18 | 9aeb611f | HarnessMM @ `e6d4f52` (стаття arXiv 2610.32813 не читана): high 0; medium 4 — M1 дисципліна прогону A/B (take), M2–M4 defer; low 10 концептів; похідна D1; рецензія: раунд 1 FAIL (5 should) → раунд 2 confirm PASS |
| [task_20261217_162611_command-templates](tasks/task_20261217_162611_command-templates.md) — Шаблони команд named-values: специфікація, план, реалізація | done | 2026-12-17 | fc63a7c2 | фаза 13 PL_NVAL (план `completed`): шаблони команд — виклик `※ім'я(k=v, …)` у Bash, значення даними (`sh -c` з позиційними аргументами), лише змінна оболонки у значенні (SP_NVAL_DEC_22, розробник), довідка в `read`, переліку на старті й рядку субагента, рядок команди шаблону через `$.ui.log`, тема навички `templates`; специфікація `named_values.templates.sp.md` (DEC_16–DEC_23); рецензія: 7 раундів (1–6 FAIL → must закрито; 7 WARNINGS); verify: серія 1 pass (I8 наживо 44/44, §05_03), серія 2 — TD_20261217_221814 |
| [task_20261217_131039_param-aliases](tasks/task_20261217_131039_param-aliases.md) — Спайк і концепт: аліаси з іменованими аргументами (шаблони команд, C_NVAL) | done | 2026-12-17 | fc63a7c2 | спайк named_values_command_aliases (Q1–Q5, concluded) → концепт C_NVAL 3.11, DEC_22, DEC_23: шаблони команд — виклик `※ім'я(k=v, …)` у Bash, значення як дані (`sh -c` з аргументами), довідка окремими полями, рядок команди шаблону для людини; DEC_02, DEC_07, DEC_12, DEC_18 — Revised; навички NamedValuesEvidence, plugin-hooks 188–190; прототип `.dev_flow/proto/param-aliases/` чекає специфікації; рецензія: раунд 1 FAIL (3 should) → раунди 2–3 confirm PASS |
| [task_20261214_143612_skill-constants](tasks/task_20261214_143612_skill-constants.md) — Константи без кроку створення: теки навичок і сесії як вбудовані значення named-values | done | 2026-12-14 | a2a3a659 | фаза 12 PL_NVAL (план `completed`): вбудовані константи `skill_<ім'я>` тек навичок людини й проєкту, `transcripts_dir`, `memory_dir`; префікс `skill_` зарезервовано; C_NVAL_DEC_21, SP_NVAL_DEC_15; 1a — константи GLOBAL `dev_flow`, `jira_usage`; живий прогін двох серій pass; знак `※` — не перешкода (12 відмов на 1 747 викликів); перевірка результату OUT_20261214_01 |

## Deferred (todos)

_[Реєстр todos](todos/_index.md): 14 candidate · 0 queued · 0 contested_
_7 candidate · 1 queued · 0 contested — у [backlog PL_CTX](../docs/context_editor.plan.md#PL_CTX_BACKLOG)_
_19 пунктів у [backlog PL_VIS](../docs/visual.plan.md#PL_VIS_BACKLOG) (3 узяті у фазу 8 — «Вигляд, обраний під час виклику `show`», «Рішення картки в `register.tsx`», «Дрібниці Verify фази 7 наживо»; 16 відкриті); нові 2026-11-27 після фази 8 — «Рецензія фази 8: відкладені знахідки», «Керування форм і галереї в терміналі», «Відгук першого натискання форми» (повернення — фаза 10); 2026-11-29 — «Зображення для агента», «Сторінка: форми, вузли й Ask», «Рецензія фази 9: відкладені знахідки»; оновлено `todo` розробника — темна схема малюнків з автоматичним вибором за темою IDE (повернення — планування фази 10); нові 2026-11-29 після фази 11 — «Залишок читабельності потоку», «Довгий підпис ребра» (повернення — фаза 12)_
_Backlog [PL_SESS](../docs/session_view.plan.md#PL_SESS_BACKLOG): 1 queued — `TD_20261202_085800_page-icons-motion` (іконки й анімації сторінки «Сесія»), додано 2026-12-02 08:59; 4 candidate — `TD_20261203_165141_stage-times` (час етапів з подій, не з виклику ведучого), `TD_20261203_165141_token-counters` (завищені лічильники токенів), додано 2026-12-03 16:51; `TD_20261209_081548_map-select-any` (вибір будь-якого елемента карти), `TD_20261209_081548_map-expand-groups` (розгортання згорнутих груп карти), додано 2026-12-09 08:15; 1 deferred — `TD_20261209_090330_p18-review` (відкладені знахідки рецензії фази 18), додано 2026-12-09 09:03_
_3 outcome checks open — next trigger: 2026-12-18 — see [evidence/ledger.yaml](evidence/ledger.yaml)_
- ⚠ засів `journal-scan` відкладено до тригера [TD_20261214_133851_journal-scan-seed](todos/_index.md) (рішення розробника 2026-12-14) — збір досвіду його не засіває й не питає знову
- ⚠ backlog [PL_SESS](../docs/session_view.plan.md#PL_SESS_BACKLOG) прив'язаний до **завершеного** плану PL_SESS (`completed`) — бере наступне планування PL_SESS або `/dev-flow do` за записом
- ⚠ backlog CF-28…CF-53 ([план PL_AUD_CTX](audit/context-editor_20261011_182951.plan.md#PL_AUD_CTX_BACKLOG), кожен пункт з тригером) прив'язаний до **закритої** task_PL_AUD_CTX — бере `/dev-flow resume task_C_CTX`

## Notes

- Гілка: 2026-10-17 створено `main` на cda33b6; `feat/context-editor`, де йшла робота, вказує на той самий коміт — робота продовжується на `main`. Замінені записи `## Resume` — у [session_2026-10-17](session_history/session_2026-10-17.md).

---

*Dashboard maintained by dev-flow commands. Hygiene: keep under ~80 lines; any contributor may rebuild it from `tasks/*.md` when in doubt. See `phases/status.md` (dev-flow skill).*
