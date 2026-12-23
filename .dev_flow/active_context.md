# Dev-Flow Active Context

A thin index over the task files in [`tasks/`](tasks/) — active and recently completed tasks only; per-task state lives in those files.

## Resume

- `/dev-flow resume task_20261222_115931_audit-decisions` — `do` — next: робота 5 черги — named-values: документи навички для субагента, P1 і P5 — branch `main` — 2026-12-23
- `/dev-flow resume task_20261126_113903_agent-messaging` — `concept` — next: звірка каналу між сесіями з хостом 2.1.355 (робота 9 черги рішень); тоді специфікація SP_MAIL або закриття — branch `main` — 2026-12-22

## Active Tasks

| Task | Phase | Status | Contributors | Updated |
|------|-------|--------|--------------|---------|
| [task_20261222_115931_audit-decisions](tasks/task_20261222_115931_audit-decisions.md) — Рішення розробника за підсумками аудиту — черга з дев'яти робіт | do | in-progress | 02ede1f2 | 2026-12-22 |
| [task_20261126_113903_agent-messaging](tasks/task_20261126_113903_agent-messaging.md) — Обмін повідомленнями між агентами різних проєктів | concept | in-progress | a8d9cb89 | 2026-12-22 |

## Recently Completed

| Task | Phase | Completed | Contributors | Result |
|------|-------|-----------|--------------|--------|
| [task_20261223_081743_stage-times](tasks/task_20261223_081743_stage-times.md) — Сторінка «Сесія»: час етапів і нотатки оповідача | done | 2026-12-23 | 02ede1f2 | етап, закритий пачкою, показує «разом з N» замість 0 хв (31 із 37 нулів у записах); робота перед позначкою належить першому етапові; нотатки оповідача зникають із першим планом ведучого |
| [task_20261010_083402_stage-cleanup](tasks/task_20261010_083402_stage-cleanup.md) — Динамічна оптимізація частини контексту за етапами | done | 2026-12-22 | decd4bc6, d5614704, 355660b2, 02ede1f2 | розбір довгої сесії (P26): агент сам стискає завершені блоки, мітки етапів майже не ставить; рядок окупності підказки мода неточний після стискання — беклог PL_CTX |
| [task_20261222_151259_rule-checks](tasks/task_20261222_151259_rule-checks.md) — Хук точного часу й скрипт перевірки коду модів | done | 2026-12-22 | 02ede1f2 | хук часу розробник відхилив («надлишковий функціонал»), скрипт не робимо за порадою агента (розробник: «Ок»); PROC-01, STRUCT-01, STRUCT-02, PERF-03 лишаються правилами для рецензії |
| [task_20261222_142256_hostrows-spec-gaps](tasks/task_20261222_142256_hostrows-spec-gaps.md) — context-editor: три розбіжності коду зі специфікацією про рядки хоста | done | 2026-12-22 | 02ede1f2 | CF2-18 — спостерігач при обході прибирає записи, правило реєстру одне (`standingTags`); CF2-24 — нечитабельний `hostrows.json` переноситься вбік; CF2-26 — вікно копій до першого `await`, голова тексту ≤ MAX_HEAD; тригер беклогу звужено до функції |
| [task_20261222_120853_lost-person-words](tasks/task_20261222_120853_lost-person-words.md) — context-editor: чотири пункти беклогу (перевірка слів людини, тексти для агента, записи рядків хоста) | done | 2026-12-22 | 02ede1f2 | знахідку аудиту «два `drop`» спростовано, перевірку спрощено; NO_LISTING; звіти називають відкриті етапи; у VS Code копія навички чи звіту оновлює свій запис, запис черги не береться за попередника; хід субагента не рахується (CF-36); рецензія — чотири раунди |

## Deferred (todos)

_[Реєстр todos](todos/_index.md): 11 candidate · 6 queued · 0 contested_
_Перевірки результату ([журнал](evidence/ledger.yaml), `outcomes`): 2 open — `narrator-command-request` чекає сесії, початої командою, з планом оповідача; `stage-times` — з 2026-12-30, за новими сесіями розробника_
_Відкриті пункти беклогів: [PL_CTX](../docs/context_editor.plan.md#PL_CTX_BACKLOG) 44 · [PL_VIS](../docs/visual.plan.md#PL_VIS_BACKLOG) 25 · [PL_SESS](../docs/session_view.plan.md#PL_SESS_BACKLOG) 18 · [PL_FOLD](../docs/context_folds.plan.md#backlog) 16 · [PL_NVAL](../docs/named_values.plan.md#backlog) 14 · [PL_NEXT](../docs/next_steps.plan.md#backlog) 10 · [PL_ENV](../docs/context_environment.plan.md#backlog) 7 · [PL_HELP](../docs/context_helper.plan.md#backlog) 4. Усі ці плани `completed`: пункт бере наступне планування або `/dev-flow do` за записом_
- черга рішень розробника (2026-12-22): дев'ять робіт у [task_20261222_115931_audit-decisions](tasks/task_20261222_115931_audit-decisions.md); шість записів реєстру (`queued`) і три пункти беклогів PL_SESS, PL_NEXT ведуть на неї

## Notes

- Гілка: 2026-10-17 створено `main` на cda33b6; `feat/context-editor`, де йшла робота, вказує на той самий коміт — робота продовжується на `main`.

---

*Dashboard maintained by dev-flow commands. Hygiene: keep under ~80 lines; any contributor may rebuild it from `tasks/*.md` when in doubt. See `phases/status.md` (dev-flow skill).*
