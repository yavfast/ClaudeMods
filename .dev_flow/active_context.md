# Dev-Flow Active Context

A thin index over the task files in [`tasks/`](tasks/) — active and recently completed tasks only; per-task state lives in those files.

## Resume

- `/dev-flow resume task_20261222_120853_lost-person-words` — `fix:analysis` — next: погодження дизайну, тоді код — branch `main` — 2026-12-22
- `/dev-flow resume task_20261222_115931_audit-decisions` — `do` — next: робота 1 черги — вада context-editor «два `drop`» і три дрібні правки (`fix`) — branch `main` — 2026-12-22
- `/dev-flow resume task_20261126_113903_agent-messaging` — `concept` — next: звірка каналу між сесіями з хостом 2.1.355 (робота 9 черги рішень); тоді специфікація SP_MAIL або закриття — branch `main` — 2026-12-22
- `/dev-flow resume task_20261010_083402_stage-cleanup` — `verify` — next: розбір сесії 02ede1f2 за журналами мода, висновки в беклог, закриття (робота 3 черги рішень) — branch `main` — 2026-12-22

## Active Tasks

| Task | Phase | Status | Contributors | Updated |
|------|-------|--------|--------------|---------|
| [task_20261222_120853_lost-person-words](tasks/task_20261222_120853_lost-person-words.md) — context-editor: повідомлення людини не зникає після двох `drop`; три дрібні правки | fix | in-progress | 02ede1f2 | 2026-12-22 |
| [task_20261222_115931_audit-decisions](tasks/task_20261222_115931_audit-decisions.md) — Рішення розробника за підсумками аудиту — черга з дев'яти робіт | do | in-progress | 02ede1f2 | 2026-12-22 |
| [task_20261126_113903_agent-messaging](tasks/task_20261126_113903_agent-messaging.md) — Обмін повідомленнями між агентами різних проєктів | concept | in-progress | a8d9cb89 | 2026-12-22 |
| [task_20261010_083402_stage-cleanup](tasks/task_20261010_083402_stage-cleanup.md) — Динамічна оптимізація частини контексту за етапами | verify (практика) | in-progress | decd4bc6, d5614704, 355660b2 | 2026-12-22 |

## Recently Completed

| Task | Phase | Completed | Contributors | Result |
|------|-------|-----------|--------------|--------|
| [task_20261215_113900_mcp-apps-host](tasks/task_20261215_113900_mcp-apps-host.md) — Хост застосунків MCP у моді показу (C_APPS) | done | 2026-12-22 | 0da8cc5e, 02ede1f2 | концепт C_APPS (draft, DEC_01–DEC_07); продовження відкладено розробником до появи HTTP-сервера MCP з інтерфейсом — TD_20261222_120315_mcp-apps-host |
| [task_20261222_082300_audit-all](tasks/task_20261222_082300_audit-all.md) — Аудит `.dev_flow/`, `docs/` і тестів — повний обхід | done | 2026-12-22 | 02ede1f2 | повний обхід `.dev_flow/`, `docs/` і тестів: 51 закриту задачу стиснуто, 10 перенесено в архів; журнал втручань — 25 записів, 61 дописане порушення, 9 перевірок результату; SP_CTX за кодом (дев'ять розбіжностей), глосарій, обидві карти; 14 суперечностей навички про хост; 9 тривіальних тестів видалено; рецензія: раунди 1–2 FAIL (12 і 4 should) → раунд 3 confirm PASS; вада коду «два `drop`» — беклог PL_CTX; рішення розробника — Deferred |
| [task_20261220_085852_named-values-context-mask](tasks/task_20261220_085852_named-values-context-mask.md) — Маскування `named-values` над чужим `context` результату (TD_20261219_143834) | done | 2026-12-20 | c15f6098 | SP_NVAL_DEC_24: Mask відповідає `{ deny }` із замаскованим результатом і нотатками хуків нижче, коли нотатка має приховане значення — хост бере записи `context` від `next` лише доповненими (plugin-hooks 207, зонд ctx-keep-probe c1; гіпотезу `ref` спростовано); живий прогін v1 pass; рецензія: раунд 1 WARNINGS (7 advisory) → раунд 2 confirm PASS; todo TD_20261220_092210_capture-notes |
| [task_20261218_103808_guarded-steps-mod](tasks/task_20261218_103808_guarded-steps-mod.md) — Мод `next-steps` (C_NEXT): кроки плану агента без запиту до моделі (M4 HarnessMM) | done | 2026-12-19 | 9aeb611f, 79f7c881 | мод `next-steps` реалізовано й встановлено (PL_NEXT completed, фази 1–9): інструмент `plan` зі скриптом підмножини JavaScript Code Mode, кроки без запиту до моделі з позначкою автора, дозвіл за SP_NEXT_DEC_18, навичка `next-steps:writing-plans`; серія S8 — у acceptEdits хід коротший на 1,8–3,9 с, злам кешу після довгого плану (6 кроків — влучав, 8 — ні), DEC_06 закрито розробником; user scope, `next-steps` вище `named-values` в `enabledPlugins`; todo TD_20261219_143834 |
| [task_20261218_083432_guarded-steps](tasks/task_20261218_083432_guarded-steps.md) — Спайк M4 HarnessMM: крок без запиту до моделі через `turn.step` | done | 2026-12-18 | 9aeb611f | спайк guarded_steps concluded (9 прогонів, sonnet 5.5, ≈ $1,67): хук `turn.step` без `next` — крок без запиту до API звичайним шляхом дозволу (auto — fail closed без `allow` плагіна); наступний запит з мисленням приймається; прибраний крок ≈ $0,012 з вагами кешу; plugin-hooks 191; рецензія: раунд 1 FAIL (4 should) → раунд 2 confirm PASS |

## Deferred (todos)

_[Реєстр todos](todos/_index.md): 11 candidate · 6 queued · 0 contested_
_Перевірки результату ([журнал](evidence/ledger.yaml), `outcomes`): 1 open — `narrator-command-request` чекає сесії, початої командою, з планом оповідача_
_Відкриті пункти беклогів: [PL_CTX](../docs/context_editor.plan.md#PL_CTX_BACKLOG) 46 · [PL_VIS](../docs/visual.plan.md#PL_VIS_BACKLOG) 25 · [PL_SESS](../docs/session_view.plan.md#PL_SESS_BACKLOG) 20 · [PL_FOLD](../docs/context_folds.plan.md#backlog) 16 · [PL_NVAL](../docs/named_values.plan.md#backlog) 14 · [PL_NEXT](../docs/next_steps.plan.md#backlog) 10 · [PL_ENV](../docs/context_environment.plan.md#backlog) 7 · [PL_HELP](../docs/context_helper.plan.md#backlog) 4. Усі ці плани `completed`: пункт бере наступне планування або `/dev-flow do` за записом_
- черга рішень розробника (2026-12-22): дев'ять робіт у [task_20261222_115931_audit-decisions](tasks/task_20261222_115931_audit-decisions.md); шість записів реєстру (`queued`) і сім пунктів беклогів PL_CTX, PL_SESS, PL_NEXT ведуть на неї

## Notes

- Гілка: 2026-10-17 створено `main` на cda33b6; `feat/context-editor`, де йшла робота, вказує на той самий коміт — робота продовжується на `main`.

---

*Dashboard maintained by dev-flow commands. Hygiene: keep under ~80 lines; any contributor may rebuild it from `tasks/*.md` when in doubt. See `phases/status.md` (dev-flow skill).*
