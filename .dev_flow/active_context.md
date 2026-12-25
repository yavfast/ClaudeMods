# Dev-Flow Active Context

A thin index over the task files in [`tasks/`](tasks/) — active and recently completed tasks only; per-task state lives in those files.

## Resume

Активних задач немає.

## Active Tasks

| Task | Phase | Status | Contributors | Updated |
|------|-------|--------|--------------|---------|

## Recently Completed

| Task | Phase | Completed | Contributors | Result |
|------|-------|-----------|--------------|--------|
| [task_20261225_114033_reload-after-compact](tasks/task_20261225_114033_reload-after-compact.md) — context-editor: що повернути в контекст після стискання | done | 2026-12-25 | 6596a795 | після стискання агент дістає перелік того, що пішло (навички записує мод, файли й інше називає агент), з готовим викликом на кожен пункт; перед стисканням — підказка; так само після передачі сесії й стискання хостом; фаза 50 PL_CTX |
| [task_20261225_083733_stage-resources](tasks/task_20261225_083733_stage-resources.md) — сесійний вигляд: підсумок ресурсів у чаті на кінці етапу й завдання | done | 2026-12-25 | 6596a795 | під викликом, що завершив етап чи план, людина бачить картку мода: час, токени, виклики за назвами, файли, навички, рядок на кожного субагента, на кінці плану — завдання за етапами; перевірено наживо в терміналі й VS Code |
| [task_20261224_193355_last-message-note](tasks/task_20261224_193355_last-message-note.md) — context-editor: після стиснення повторити останнє повідомлення людини | done | 2026-12-25 | 129cb79d | після власного промпту мода людина бачить рядок `your last message: …` зі своїм останнім повідомленням; де рядок стоїть у вікні VS Code й у терміналі, наживо не перевірено |
| [task_C_LIM](tasks/task_C_LIM.md) — Мод про ліміти плану | done | 2026-12-24 | 8a09d8b0 | мод `usage-limits` написано, перевірено наживо на імітації й sonnet і встановлено; панель VS Code на справжньому ліміті — за першої нагоди |
| [task_20261224_102000_stage-adoption](tasks/task_20261224_102000_stage-adoption.md) — context-editor: щоб агент справді вів етапи | done | 2026-12-24 | 8a09d8b0 | порада згорнути зроблене на кінці етапу плану, без «ще не варто», стартовий текст ~9 000 → ~2 000 символів; чи стискатиме агент частіше, покаже повторний вимір |

## Deferred (todos)

_[Реєстр todos](todos/_index.md): 16 candidate · 0 queued · 0 contested_
_Перевірки результату ([журнал](evidence/ledger.yaml), `outcomes`): 3 open — `stage-adoption` — після 10 нових сесій від 30 запитів на Opus 5.6; `narrator-command-request` чекає сесії, початої командою, з планом оповідача; `stage-times` — з 2026-12-30, за новими сесіями розробника_
_Відкриті пункти беклогів: [PL_CTX](../docs/context_editor.plan.md#PL_CTX_BACKLOG) 46 · [PL_VIS](../docs/visual.plan.md#PL_VIS_BACKLOG) 25 · [PL_SESS](../docs/session_view.plan.md#PL_SESS_BACKLOG) 19 · [PL_FOLD](../docs/context_folds.plan.md#backlog) 16 · [PL_NVAL](../docs/named_values.plan.md#backlog) 14 · [PL_NEXT](../docs/next_steps.plan.md#backlog) 9 · [PL_ENV](../docs/context_environment.plan.md#backlog) 7 · [PL_LIM](../docs/usage_limits.plan.md#backlog) 4 · [PL_HELP](../docs/context_helper.plan.md#backlog) 4. Усі ці плани `completed`: пункт бере наступне планування або `/dev-flow do` за записом_

## Notes

- Гілка: 2026-10-17 створено `main` на cda33b6; `feat/context-editor`, де йшла робота, вказує на той самий коміт — робота продовжується на `main`.

---

*Dashboard maintained by dev-flow commands. Hygiene: keep under ~80 lines; any contributor may rebuild it from `tasks/*.md` when in doubt. See `phases/status.md` (dev-flow skill).*
