# Dev-Flow Active Context

A thin index over the task files in [`tasks/`](tasks/) — active and recently completed tasks only; per-task state lives in those files.

## Resume

Активної задачі немає. Остання завершена — [task_20270102_125438_loop-label](tasks/task_20270102_125438_loop-label.md): підпис петлі у `Flow` мода `visual` (PL_VIS фаза 24).

## Active Tasks

| Task | Phase | Status | Contributors | Updated |
|------|-------|--------|--------------|---------|

## Recently Completed

| Task | Phase | Completed | Contributors | Result |
|------|-------|-----------|--------------|--------|
| [task_20270102_125438_loop-label](tasks/task_20270102_125438_loop-label.md) — visual: підпис петлі у `Flow` | done | 2027-01-02 | 4c243c26 | підпис петлі має власне місце в шарі свого вузла, сусіда відсуває розкладка, рамка групи охоплює його; вад із ним на 1 800 випадкових розкладках 49 → 0, усіх 471 → 404; PL_VIS фаза 24 `completed`; 153 тести, рецензія в 2 раунди, живий показ на Opus 5.6 і Sonnet 5.6; залишок — у беклозі |
| [task_20270102_113459_flow-readability-rest](tasks/task_20270102_113459_flow-readability-rest.md) — visual: залишок читабельності потоку | done | 2027-01-02 | 4c243c26 | підпис ребра стоїть біля своєї лінії й ніколи лише на чужій, стрілки торкаються контуру фігур, порти не тісніше за 12, лінії не зливаються; вад на 1 800 випадкових розкладках 894 → 471 (мета 325, розробник прийняв), на прикладах 21 → 0; PL_VIS фаза 23 `completed`; 147 тестів, рецензія в 3 раунди PASS, живий показ на Opus 5.6 і Sonnet 5.6; залишок — у беклозі |
| [task_20270102_090406_flow-group-bands](tasks/task_20270102_090406_flow-group-bands.md) — visual: група потоку однією смугою, перевірена порада про читабельність (H1, M1 archify) | done | 2027-01-02 | 4c243c26 | група `Flow` має одну рамку без чужих вузлів (розірваних 5 → 0 із 12 записів), порада `hard-to-read` — лише коли проба з підписами до 24 символів має менше вад; PL_VIS фаза 22 `completed`; 137 тестів, рецензія WARNINGS → виправлено, живий показ на Opus 5.6 і Sonnet 5.6; найбільший потік з групою на 35–50 % повільніший |
| [task_20270102_082309_adopt-archify](tasks/task_20270102_082309_adopt-archify.md) — аналіз запозичень з tt-a1i/archify | done | 2027-01-02 | 4c243c26 | archify @ `faace4a` відносно мода `visual`: high 1 (H1), medium 2 (M1 зроблено, M2 defer); low 19; похідна D1 не потрібна; документи `docs/ext_adoption/archify*.md` |
| [task_20261231_133740_agent-mail-autonomy](tasks/task_20261231_133740_agent-mail-autonomy.md) — пошта агентів: скринька, обробка листів без відкритої сесії, todo і звіт на старті | done | 2027-01-01 | 4770743b | мод `agent-mail` (C_MAIL, SP_MAIL `active`, PL_MAIL `completed`): лист проєктові розбирає окрема сесія без людини, відповідає або робить todo; новини й звіт на старті; установлено в user scope після `usage-limits`; живі сценарії L1–L6, L11 пройдено на справжній моделі, L7–L10 — у беклозі плану |

## Deferred (todos)

_[Реєстр todos](todos/_index.md): 20 candidate · 0 queued · 0 contested_
_Перевірки результату ([журнал](evidence/ledger.yaml), `outcomes`): 5 open — `skill-refusal-mods` — після 30 нових сесій з викликами `show`, `values`, `plan`; `suggestion-answer` — після 10 нових сесій від 30 запитів, разом зі `stage-adoption` (після 10 нових сесій від 30 запитів на Opus 5.6); `narrator-command-request` чекає сесії, початої командою, з планом оповідача; `stage-times` — з 2026-12-30, за новими сесіями розробника_
_Відкриті пункти беклогів: [PL_CTX](../docs/context_editor.plan.md#PL_CTX_BACKLOG) 49 · [PL_VIS](../docs/visual.plan.md#PL_VIS_BACKLOG) 23 · [PL_SESS](../docs/session_view.plan.md#PL_SESS_BACKLOG) 19 · [PL_FOLD](../docs/context_folds.plan.md#backlog) 16 · [PL_NVAL](../docs/named_values.plan.md#backlog) 14 · [PL_NEXT](../docs/next_steps.plan.md#backlog) 9 · [PL_ENV](../docs/context_environment.plan.md#backlog) 7 · [PL_LIM](../docs/usage_limits.plan.md#backlog) 4 · [PL_HELP](../docs/context_helper.plan.md#backlog) 4. Усі ці плани `completed`: пункт бере наступне планування або `/dev-flow do` за записом_

## Notes

- Гілка: 2026-10-17 створено `main` на cda33b6; `feat/context-editor`, де йшла робота, вказує на той самий коміт — робота продовжується на `main`.

---

*Dashboard maintained by dev-flow commands. Hygiene: keep under ~80 lines; any contributor may rebuild it from `tasks/*.md` when in doubt. See `phases/status.md` (dev-flow skill).*
