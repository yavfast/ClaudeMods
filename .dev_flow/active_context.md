# Dev-Flow Active Context

A thin index over the task files in [`tasks/`](tasks/) — active and recently completed tasks only; per-task state lives in those files.

## Resume

Активна задача — [task_20261231_133740_agent-mail-autonomy](tasks/task_20261231_133740_agent-mail-autonomy.md): концепт пошти агентів (C_MAIL) за новим запитом розробника: концепт і специфікацію (SP_MAIL) закомічено; план PL_MAIL написано (сім фаз, перша — проби припущень H1–H13), закомічено; далі `implement`, фаза 1 (погодження дизайну — на її старті). Остання завершена — [task_20261231_124233_pair-split-narrow](tasks/task_20261231_124233_pair-split-narrow.md): `context_edit` і тег `disposable` звужують діапазон, що розриває пару виклику, до цілих пар, а закритий блок складається з цілих пар (код, специфікація, тести, рецензія в два раунди; наживо не перевірено). Перед нею — [task_20261230_144436_thinking-range-end](tasks/task_20261230_144436_thinking-range-end.md). Наступне з розбору закритих сесій — пункти беклогу PL_CTX `TD_20261230_142349_idle-compaction`, `TD_20261230_142351_reload-resume-lost`, `TD_20261231_124400_collapse-around-delivery`.

## Active Tasks

| Task | Phase | Status | Contributors | Updated |
|------|-------|--------|--------------|---------|
| [task_20261231_133740_agent-mail-autonomy](tasks/task_20261231_133740_agent-mail-autonomy.md) — пошта агентів: скринька, обробка листів без відкритої сесії, todo і звіт на старті | implement | in-progress | 4770743b | 2027-01-01 |

## Recently Completed

| Task | Phase | Completed | Contributors | Result |
|------|-------|-----------|--------------|--------|
| [task_20261231_142756_adopt-archflow](tasks/task_20261231_142756_adopt-archflow.md) — аналіз запозичень з narender-rk10/ArchFlow | done | 2026-12-31 | e25cebc3 | ArchFlow @ `974183c` відносно мода `visual` і карти C_SESS: high 0; medium 6 (усі defer до тригерів, здебільшого вже записаних у беклозі PL_VIS); low 10; похідна D1; документи `docs/ext_adoption/archflow*.md` |
| [task_20261231_124233_pair-split-narrow](tasks/task_20261231_124233_pair-split-narrow.md) — context-editor: діапазон, що розриває пару виклику, звужується до цілих пар | done | 2026-12-31 | da44d033 | `context_edit` і тег `disposable` обрізають краї діапазону, що розриває пару виклику, до цілих пар і кажуть про це рядком `Narrowed: …`; блок закритого етапу (закриття й мітка) складається з цілих пар, а етап, відкритий у тому самому виклику, починається одразу після нього; 1292 тести, рецензія в два раунди; наживо не перевірено |
| [task_20261230_144436_thinking-range-end](tasks/task_20261230_144436_thinking-range-end.md) — context-editor: діапазон із кінцем на рядку із самим thinking звужується, а не відхиляється | done | 2026-12-31 | da44d033 | `context_edit` і тег `disposable` звужують діапазон, що закінчується рядком із самим thinking, до попереднього рядка й кажуть про це рядком `Narrowed: …`; відмова лишилась для діапазону без іншого рядка; живого прогону не було |
| [task_20261229_105706_skill-refusal-mods](tasks/task_20261229_105706_skill-refusal-mods.md) — правило відповіді на прохання відкрити навичку в модах visual, named-values, next-steps, usage-limits | done | 2026-12-29 | 38e3789b | опис кожного інструмента й рядок доручення ведучому кажуть, що агент винен проханню відкрити навичку (працювати за нею або, прочитавши, сказати людині причину й умову); перший виклик `show`, `values` чи `plan` головного агента без навички дістає один рядок мода в `context` відповіді (раз на сесію й процес, нічого не блокує); usage-limits без змін (C_LIM_DEC_13); наживо на Sonnet 5.6 і Opus 5.6 у stream-json — так, термінал і `--resume` — ні |
| [task_20261228_153305_text-headroom](tasks/task_20261228_153305_text-headroom.md) — запас у текстах модів | done | 2026-12-29 | ea5841c8 | описи `values` (3774), `show` (3612), `session_view` (3649) мають запас до межі хоста 4096, навичка `context-stages` (8514) — до межі проєкту 9000; прибране тримають документи навичок; наживо не перевірено |

## Deferred (todos)

_[Реєстр todos](todos/_index.md): 19 candidate · 0 queued · 0 contested_
_Перевірки результату ([журнал](evidence/ledger.yaml), `outcomes`): 5 open — `skill-refusal-mods` — після 30 нових сесій з викликами `show`, `values`, `plan`; `suggestion-answer` — після 10 нових сесій від 30 запитів, разом зі `stage-adoption` (після 10 нових сесій від 30 запитів на Opus 5.6); `narrator-command-request` чекає сесії, початої командою, з планом оповідача; `stage-times` — з 2026-12-30, за новими сесіями розробника_
_Відкриті пункти беклогів: [PL_CTX](../docs/context_editor.plan.md#PL_CTX_BACKLOG) 49 · [PL_VIS](../docs/visual.plan.md#PL_VIS_BACKLOG) 25 · [PL_SESS](../docs/session_view.plan.md#PL_SESS_BACKLOG) 19 · [PL_FOLD](../docs/context_folds.plan.md#backlog) 16 · [PL_NVAL](../docs/named_values.plan.md#backlog) 14 · [PL_NEXT](../docs/next_steps.plan.md#backlog) 9 · [PL_ENV](../docs/context_environment.plan.md#backlog) 7 · [PL_LIM](../docs/usage_limits.plan.md#backlog) 4 · [PL_HELP](../docs/context_helper.plan.md#backlog) 4. Усі ці плани `completed`: пункт бере наступне планування або `/dev-flow do` за записом_

## Notes

- Гілка: 2026-10-17 створено `main` на cda33b6; `feat/context-editor`, де йшла робота, вказує на той самий коміт — робота продовжується на `main`.

---

*Dashboard maintained by dev-flow commands. Hygiene: keep under ~80 lines; any contributor may rebuild it from `tasks/*.md` when in doubt. See `phases/status.md` (dev-flow skill).*
