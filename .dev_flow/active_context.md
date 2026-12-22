# Dev-Flow Active Context

A thin index over the task files in [`tasks/`](tasks/) — active and recently completed tasks only; per-task state lives in those files.

## Resume

- `/dev-flow resume task_20261126_113903_agent-messaging` — `concept` — next: специфікація SP_MAIL за погодженням розробника (концепт C_MAIL готовий) — branch `main` — 2026-11-26
- `/dev-flow resume task_20261010_083402_stage-cleanup` — `verify` — next: практика — реальна довга задача з модом (≥150k, opus), потім розбір сесії → P26+ — branch `main` (= `feat/context-editor`) — 2026-10-11

## Active Tasks

| Task | Phase | Status | Contributors | Updated |
|------|-------|--------|--------------|---------|
| [task_20261215_113900_mcp-apps-host](tasks/task_20261215_113900_mcp-apps-host.md) — Хост застосунків MCP у моді показу (C_APPS) | concept | in-progress | 0da8cc5e | 2026-12-15 |
| [task_20261126_113903_agent-messaging](tasks/task_20261126_113903_agent-messaging.md) — Обмін повідомленнями між агентами різних проєктів | concept | in-progress | a8d9cb89 | 2026-11-26 |
| [task_20261010_083402_stage-cleanup](tasks/task_20261010_083402_stage-cleanup.md) — Динамічна оптимізація частини контексту за етапами | verify (практика) | in-progress | decd4bc6, d5614704, 355660b2 | 2026-10-17 |

## Recently Completed

| Task | Phase | Completed | Contributors | Result |
|------|-------|-----------|--------------|--------|
| [task_20261222_082300_audit-all](tasks/task_20261222_082300_audit-all.md) — Аудит `.dev_flow/`, `docs/` і тестів — повний обхід | done | 2026-12-22 | 02ede1f2 | повний обхід `.dev_flow/`, `docs/` і тестів: 51 закриту задачу стиснуто, 10 перенесено в архів; журнал втручань — 25 записів, 61 дописане порушення, 9 перевірок результату; SP_CTX за кодом (дев'ять розбіжностей), глосарій, обидві карти; 14 суперечностей навички про хост; 9 тривіальних тестів видалено; рецензія: раунди 1–2 FAIL (12 і 4 should) → раунд 3 confirm PASS; вада коду «два `drop`» — беклог PL_CTX; рішення розробника — Deferred |
| [task_20261220_085852_named-values-context-mask](tasks/task_20261220_085852_named-values-context-mask.md) — Маскування `named-values` над чужим `context` результату (TD_20261219_143834) | done | 2026-12-20 | c15f6098 | SP_NVAL_DEC_24: Mask відповідає `{ deny }` із замаскованим результатом і нотатками хуків нижче, коли нотатка має приховане значення — хост бере записи `context` від `next` лише доповненими (plugin-hooks 207, зонд ctx-keep-probe c1; гіпотезу `ref` спростовано); живий прогін v1 pass; рецензія: раунд 1 WARNINGS (7 advisory) → раунд 2 confirm PASS; todo TD_20261220_092210_capture-notes |
| [task_20261218_103808_guarded-steps-mod](tasks/task_20261218_103808_guarded-steps-mod.md) — Мод `next-steps` (C_NEXT): кроки плану агента без запиту до моделі (M4 HarnessMM) | done | 2026-12-19 | 9aeb611f, 79f7c881 | мод `next-steps` реалізовано й встановлено (PL_NEXT completed, фази 1–9): інструмент `plan` зі скриптом підмножини JavaScript Code Mode, кроки без запиту до моделі з позначкою автора, дозвіл за SP_NEXT_DEC_18, навичка `next-steps:writing-plans`; серія S8 — у acceptEdits хід коротший на 1,8–3,9 с, злам кешу після довгого плану (6 кроків — влучав, 8 — ні), DEC_06 закрито розробником; user scope, `next-steps` вище `named-values` в `enabledPlugins`; todo TD_20261219_143834 |
| [task_20261218_083432_guarded-steps](tasks/task_20261218_083432_guarded-steps.md) — Спайк M4 HarnessMM: крок без запиту до моделі через `turn.step` | done | 2026-12-18 | 9aeb611f | спайк guarded_steps concluded (9 прогонів, sonnet 5.5, ≈ $1,67): хук `turn.step` без `next` — крок без запиту до API звичайним шляхом дозволу (auto — fail closed без `allow` плагіна); наступний запит з мисленням приймається; прибраний крок ≈ $0,012 з вагами кешу; plugin-hooks 191; рецензія: раунд 1 FAIL (4 should) → раунд 2 confirm PASS |
| [task_20261218_075408_adopt-harness-mm](tasks/task_20261218_075408_adopt-harness-mm.md) — Аналіз запозичень з YuhuaJiang2002/HarnessMM (adopt) | done | 2026-12-18 | 9aeb611f | HarnessMM @ `e6d4f52` (стаття arXiv 2610.32813 не читана): high 0; medium 4 — M1 дисципліна прогону A/B (take), M2–M4 defer; low 10 концептів; похідна D1; рецензія: раунд 1 FAIL (5 should) → раунд 2 confirm PASS |

## Deferred (todos)

_[Реєстр todos](todos/_index.md): 15 candidate · 0 queued · 0 contested_
_Перевірки результату ([журнал](evidence/ledger.yaml), `outcomes`): 3 open — `page-width-type` і `map-block` чекають слова розробника, `narrator-command-request` — сесії, початої командою, з планом оповідача_
_Відкриті пункти беклогів: [PL_CTX](../docs/context_editor.plan.md#PL_CTX_BACKLOG) 45 · [PL_VIS](../docs/visual.plan.md#PL_VIS_BACKLOG) 25 · [PL_SESS](../docs/session_view.plan.md#PL_SESS_BACKLOG) 20 · [PL_FOLD](../docs/context_folds.plan.md#backlog) 16 · [PL_NVAL](../docs/named_values.plan.md#backlog) 14 · [PL_NEXT](../docs/next_steps.plan.md#backlog) 10 · [PL_ENV](../docs/context_environment.plan.md#backlog) 7 · [PL_HELP](../docs/context_helper.plan.md#backlog) 4. Усі ці плани `completed`: пункт бере наступне планування або `/dev-flow do` за записом_
- ⚠ план рефакторингу [PL_AUD2_CTX](audit/context-editor_20261017_101904.plan.md) (`in-progress` з 2026-10-17) не має задачі: жодну з 12 фаз не виконано, 54 з 57 знахідок чинні ([звірка 2026-12-22](audit/context-editor_20261017_101904.check_20261222.md)) — чекає рішення розробника; його backlog CF2-58…CF2-72 містить і чинні пункти CF-28…CF-53
- ⚠ тригер настав, чекає рішення розробника (аудит 2026-12-22): у PL_CTX — текст STALE_INDEXES, тексти фази 37, записи рядків хоста; у PL_SESS — час етапів, нотатки оповідача; у todos — аудити безпеки сторінки сесії й named-values, `guide-subagent-cut`, `template-person-view`, `reviewer-report-format`, `named-values-round19` (P1, P5)
- ⚠ `queued` без виконавця: `TD_20261202_085800_page-icons-motion` (іконки й анімації сторінки «Сесія», backlog PL_SESS) — задачу, якої він чекав, закрито 2026-12-02
- ⚠ чекають слова розробника за звітом аудиту 2026-12-22 (`task_20261222_082300_audit-all`): виправлення вади «два `drop`» ([backlog PL_CTX](../docs/context_editor.plan.md#PL_CTX_BACKLOG)); хук часу для PROC-01 і скрипт перевірки різниці `mods/*/hooks/**` (STRUCT-01, STRUCT-02, PERF-03) та `docs/**` (DOC-01); етап тестів 0 хв на сторінці «Сесія» (OUT_20261211_01); прототипи `.dev_flow/proto/` і `mcp-app-probe` з записом сервера в local scope — прибрати чи лишити; CLAUDE.md § Host behavior — застарілий перелік файлів навички й версій; правило `testing.md` з ознакою комітів агента
- ⚠ засів `journal-scan`: тригер [TD_20261214_133851_journal-scan-seed](todos/_index.md) (наступний аудит інструментів) настав 2026-12-22 — рішення розробника: засіяти чи дати новий тригер

## Notes

- Гілка: 2026-10-17 створено `main` на cda33b6; `feat/context-editor`, де йшла робота, вказує на той самий коміт — робота продовжується на `main`.

---

*Dashboard maintained by dev-flow commands. Hygiene: keep under ~80 lines; any contributor may rebuild it from `tasks/*.md` when in doubt. See `phases/status.md` (dev-flow skill).*
