# Dev-Flow Active Context

A thin index over the task files in [`tasks/`](tasks/) — active and recently completed tasks only; per-task state lives in those files.

## Resume

_Активна: task_C_LIM — мод usage-limits написано й перевірено наживо (фази 2–5 PL_LIM); усі проби відповіли; установлення й push чекають слова розробника; `Next` — у файлі задачі._

## Active Tasks

| Task | Phase | Status | Contributors | Updated |
|------|-------|--------|--------------|---------|
| [task_C_LIM](tasks/task_C_LIM.md) — Мод про ліміти плану | implement | in-progress | 8a09d8b0 | 2026-12-24 |

## Recently Completed

| Task | Phase | Completed | Contributors | Result |
|------|-------|-----------|--------------|--------|
| [task_20261224_102000_stage-adoption](tasks/task_20261224_102000_stage-adoption.md) — context-editor: щоб агент справді вів етапи | done | 2026-12-24 | 8a09d8b0 | порада згорнути зроблене на кінці етапу плану, без «ще не варто», стартовий текст ~9 000 → ~2 000 символів; чи стискатиме агент частіше, покаже повторний вимір |
| [task_20261223_153700_limits-effort](tasks/task_20261223_153700_limits-effort.md) — Ліміти підписки й самонастройка effort агента | done | 2026-12-23 | 8a09d8b0 | мод може читати ліміти, агент — міняти свій effort навичкою; субагенти типово на `medium`, рецензія, перевірка й дефекти — на `high` (`CLAUDE.md`); мод із попередженнями про ліміти — за рішенням розробника |
| [task_20261223_123038_content-width](tasks/task_20261223_123038_content-width.md) — Картка на всю ширину чату, малюнок і стовпці таблиці за шириною вмісту | done | 2026-12-23 | e8b70860 | рамка картки у VS Code сягає правого краю розмови без виміру ширини; малюнок один для всіх місць, ширший за чат прокручується; слова в таблиці цілі до 60 символів; стеження за шириною місця (фаза 19) прибрано |
| [task_20261222_115931_audit-decisions](tasks/task_20261222_115931_audit-decisions.md) — Рішення розробника за підсумками аудиту — черга з дев'яти робіт | done | 2026-12-23 | 02ede1f2 | усі дев'ять робіт пройдено; `journal-scan` не ставимо — причину збоїв прибрано в `~/.zshenv` |
| [task_20261126_113903_agent-messaging](tasks/task_20261126_113903_agent-messaging.md) — Обмін повідомленнями між агентами різних проєктів | done | 2026-12-23 | a8d9cb89, 02ede1f2 | мод відкладено (C_MAIL_DEC_10): доступній сесії агент пише одразу, недоступну пропонує розробникові відкрити |

## Deferred (todos)

_[Реєстр todos](todos/_index.md): 14 candidate · 0 queued · 0 contested_
_Перевірки результату ([журнал](evidence/ledger.yaml), `outcomes`): 3 open — `stage-adoption` — після 10 нових сесій від 30 запитів на Opus 5.6; `narrator-command-request` чекає сесії, початої командою, з планом оповідача; `stage-times` — з 2026-12-30, за новими сесіями розробника_
_Відкриті пункти беклогів: [PL_CTX](../docs/context_editor.plan.md#PL_CTX_BACKLOG) 44 · [PL_VIS](../docs/visual.plan.md#PL_VIS_BACKLOG) 25 · [PL_SESS](../docs/session_view.plan.md#PL_SESS_BACKLOG) 18 · [PL_FOLD](../docs/context_folds.plan.md#backlog) 16 · [PL_NVAL](../docs/named_values.plan.md#backlog) 14 · [PL_NEXT](../docs/next_steps.plan.md#backlog) 9 · [PL_ENV](../docs/context_environment.plan.md#backlog) 7 · [PL_HELP](../docs/context_helper.plan.md#backlog) 4. Усі ці плани `completed`: пункт бере наступне планування або `/dev-flow do` за записом_

## Notes

- Гілка: 2026-10-17 створено `main` на cda33b6; `feat/context-editor`, де йшла робота, вказує на той самий коміт — робота продовжується на `main`.

---

*Dashboard maintained by dev-flow commands. Hygiene: keep under ~80 lines; any contributor may rebuild it from `tasks/*.md` when in doubt. See `phases/status.md` (dev-flow skill).*
