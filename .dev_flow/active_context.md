# Dev-Flow Active Context

A thin index over the task files in [`tasks/`](tasks/) — active and recently completed tasks only; per-task state lives in those files.

## Resume

Немає активної задачі. Наступна робота — з [реєстру todos](todos/_index.md) за словом розробника.

## Active Tasks

| Task | Phase | Status | Contributors | Updated |
|------|-------|--------|--------------|---------|

## Recently Completed

| Task | Phase | Completed | Contributors | Result |
|------|-------|-----------|--------------|--------|
| [task_20261228_153305_text-headroom](tasks/task_20261228_153305_text-headroom.md) — запас у текстах модів | done | 2026-12-29 | ea5841c8 | описи `values` (3774), `show` (3612), `session_view` (3649) мають запас до межі хоста 4096, навичка `context-stages` (8514) — до межі проєкту 9000; прибране тримають документи навичок; наживо не перевірено |
| [task_20261228_143521_handback-references](tasks/task_20261228_143521_handback-references.md) — named-values: підсумковий звіт субагента лишається текстом | done | 2026-12-28 | d7114bae | мод не розгортає `message` інструмента `SubagentHandback`: цитата доходить дослівно, без відмови й тихого захоплення; рішення C_NVAL_DEC_24; перевірено в stream-json, термінал і VS Code — ні |
| [task_20261228_115020_values-description](tasks/task_20261228_115020_values-description.md) — опис інструмента `values` у межу хоста | done | 2026-12-28 | d7114bae | опис `values` — 4 086 символів замість 4 358, модель читає його цілим; межу 4 096 тримає тест текстів мода; перевірено в терміналі, VS Code і stream-json — ні |
| [task_20261228_111100_show-references](tasks/task_20261228_111100_show-references.md) — посилання named-values у `show` і `session_view` мода visual | done | 2026-12-28 | d7114bae | `visual` стоїть після `named-values`, тож посилання розгортаються; `show` попереджає `reference-left`, коли посилання лишилося; картка виклику, відмовленого вище `show`, показує причину; перевірено в stream-json і терміналі, VS Code — ні |
| [task_20261227_133333_collapse-unmatched-media](tasks/task_20261227_133333_collapse-unmatched-media.md) — context-editor: незіставлене зображення не блокує згортання всієї розмови | done | 2026-12-27 | 775a4b64 | незіставлене зображення запиту забороняє згортати лише рядки користувача між найближчими викликами інструментів довкола нього; відмова називає рядки, `context_edit` відмовляє одразу, `context_list` показує їх у заголовку, порада на кінці етапу лишає такі рядки людини в `keep`; проба на 2.1.358 (stream-json) — подання під час виклику сходяться |
| [task_20261227_122619_suggestion-answer](tasks/task_20261227_122619_suggestion-answer.md) — context-editor: агент відповідає на пораду мода, а не оминає її мовчки | done | 2026-12-27 | 775a4b64 | порада закінчується правилом відповіді (виклик або причина й умова людині, відмова — прочитавши навичку) і називає інструменти повністю; з промптом іде прохання відкрити навичку замість її уривка; живі S1–S3 на Sonnet 5.6 і Opus 5.6 — pass |

## Deferred (todos)

_[Реєстр todos](todos/_index.md): 16 candidate · 0 queued · 0 contested_
_Перевірки результату ([журнал](evidence/ledger.yaml), `outcomes`): 4 open — `suggestion-answer` — після 10 нових сесій від 30 запитів, разом зі `stage-adoption` (після 10 нових сесій від 30 запитів на Opus 5.6); `narrator-command-request` чекає сесії, початої командою, з планом оповідача; `stage-times` — з 2026-12-30, за новими сесіями розробника_
_Відкриті пункти беклогів: [PL_CTX](../docs/context_editor.plan.md#PL_CTX_BACKLOG) 46 · [PL_VIS](../docs/visual.plan.md#PL_VIS_BACKLOG) 25 · [PL_SESS](../docs/session_view.plan.md#PL_SESS_BACKLOG) 19 · [PL_FOLD](../docs/context_folds.plan.md#backlog) 16 · [PL_NVAL](../docs/named_values.plan.md#backlog) 14 · [PL_NEXT](../docs/next_steps.plan.md#backlog) 9 · [PL_ENV](../docs/context_environment.plan.md#backlog) 7 · [PL_LIM](../docs/usage_limits.plan.md#backlog) 4 · [PL_HELP](../docs/context_helper.plan.md#backlog) 4. Усі ці плани `completed`: пункт бере наступне планування або `/dev-flow do` за записом_

## Notes

- Гілка: 2026-10-17 створено `main` на cda33b6; `feat/context-editor`, де йшла робота, вказує на той самий коміт — робота продовжується на `main`.

---

*Dashboard maintained by dev-flow commands. Hygiene: keep under ~80 lines; any contributor may rebuild it from `tasks/*.md` when in doubt. See `phases/status.md` (dev-flow skill).*
