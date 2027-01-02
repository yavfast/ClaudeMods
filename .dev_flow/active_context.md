# Dev-Flow Active Context

A thin index over the task files in [`tasks/`](tasks/) — active and recently completed tasks only; per-task state lives in those files.

## Resume

Активної задачі немає. Остання завершена — [task_20270102_141300_phone-lan-page](tasks/task_20270102_141300_phone-lan-page.md): `/visual lan`, сторінка сесії на телефоні (PL_SESS фаза 27).

## Active Tasks

| Task | Phase | Status | Contributors | Updated |
|------|-------|--------|--------------|---------|

## Recently Completed

| Task | Phase | Completed | Contributors | Result |
|------|-------|-----------|--------------|--------|
| [task_20270102_141300_phone-lan-page](tasks/task_20270102_141300_phone-lan-page.md) — сторінка сесії на телефоні й у локальній мережі; поділ специфікації visual | done | 2027-01-02 | 4c243c26 | `/visual lan` відкриває сторінку сесії пристроям локальної мережі, `lan off` і `stop` закривають; телефонний вигляд не змінює сторінки комп'ютера; PL_SESS фаза 27 `completed`; рецензія в 2 раунди PASS, живий прогін на Pixel 4a; підтвердження пристрою з HTTPS і QR-код — у todo; `docs/visual.sp.md` 14,4 → 7,9 тис. слів |
| [task_20270102_141535_context-infographic](tasks/task_20270102_141535_context-infographic.md) — інфографіка в контексті агента замість тексту | done | 2027-01-02 | 911c870e | спайк `docs/context_infographic.spike.md` (`concluded`): таблиця картинкою 9 px — 775 токенів проти 6 401 прози й 3 695 таблиці текстом, 100 % правильних відповідей на Opus 5.6 і Sonnet 5.6; схема зі стрілками текстом дешевша; перед концептом — TD_20270102_144122 |
| [task_20270102_125438_loop-label](tasks/task_20270102_125438_loop-label.md) — visual: підпис петлі у `Flow` | done | 2027-01-02 | 4c243c26 | підпис петлі має власне місце в шарі свого вузла, сусіда відсуває розкладка, рамка групи охоплює його; вад із ним на 1 800 випадкових розкладках 49 → 0, усіх 471 → 404; PL_VIS фаза 24 `completed`; 153 тести, рецензія в 2 раунди, живий показ на Opus 5.6 і Sonnet 5.6; залишок — у беклозі |
| [task_20270102_113459_flow-readability-rest](tasks/task_20270102_113459_flow-readability-rest.md) — visual: залишок читабельності потоку | done | 2027-01-02 | 4c243c26 | підпис ребра стоїть біля своєї лінії й ніколи лише на чужій, стрілки торкаються контуру фігур, порти не тісніше за 12, лінії не зливаються; вад на 1 800 випадкових розкладках 894 → 471 (мета 325, розробник прийняв), на прикладах 21 → 0; PL_VIS фаза 23 `completed`; 147 тестів, рецензія в 3 раунди PASS, живий показ на Opus 5.6 і Sonnet 5.6; залишок — у беклозі |
| [task_20270102_090406_flow-group-bands](tasks/task_20270102_090406_flow-group-bands.md) — visual: група потоку однією смугою, перевірена порада про читабельність (H1, M1 archify) | done | 2027-01-02 | 4c243c26 | група `Flow` має одну рамку без чужих вузлів (розірваних 5 → 0 із 12 записів), порада `hard-to-read` — лише коли проба з підписами до 24 символів має менше вад; PL_VIS фаза 22 `completed`; 137 тестів, рецензія WARNINGS → виправлено, живий показ на Opus 5.6 і Sonnet 5.6; найбільший потік з групою на 35–50 % повільніший |

## Deferred (todos)

_[Реєстр todos](todos/_index.md): 22 candidate · 0 queued · 0 contested_
_Перевірки результату ([журнал](evidence/ledger.yaml), `outcomes`): 5 open — `skill-refusal-mods` — після 30 нових сесій з викликами `show`, `values`, `plan`; `suggestion-answer` — після 10 нових сесій від 30 запитів, разом зі `stage-adoption` (після 10 нових сесій від 30 запитів на Opus 5.6); `narrator-command-request` чекає сесії, початої командою, з планом оповідача; `stage-times` — з 2026-12-30, за новими сесіями розробника_
_Відкриті пункти беклогів: [PL_CTX](../docs/context_editor.plan.md#PL_CTX_BACKLOG) 49 · [PL_VIS](../docs/visual.plan.md#PL_VIS_BACKLOG) 22 · [PL_SESS](../docs/session_view.plan.md#PL_SESS_BACKLOG) 21 · [PL_FOLD](../docs/context_folds.plan.md#backlog) 16 · [PL_NVAL](../docs/named_values.plan.md#backlog) 14 · [PL_NEXT](../docs/next_steps.plan.md#backlog) 9 · [PL_ENV](../docs/context_environment.plan.md#backlog) 7 · [PL_LIM](../docs/usage_limits.plan.md#backlog) 4 · [PL_HELP](../docs/context_helper.plan.md#backlog) 4. Усі ці плани `completed`: пункт бере наступне планування або `/dev-flow do` за записом_

## Notes

- Гілка: 2026-10-17 створено `main` на cda33b6; `feat/context-editor`, де йшла робота, вказує на той самий коміт — робота продовжується на `main`.

---

*Dashboard maintained by dev-flow commands. Hygiene: keep under ~80 lines; any contributor may rebuild it from `tasks/*.md` when in doubt. See `phases/status.md` (dev-flow skill).*
