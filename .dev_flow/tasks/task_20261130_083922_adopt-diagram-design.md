# Task: Аналіз запозичень з diagram-design (adopt)

> **Task ID:** `task_20261130_083922_adopt-diagram-design`
> **Created:** 2026-11-30
> **Last updated:** 2026-11-30 10:01
> **Status:** `done`
> **Contributors:** `claude-session-9e215f88`
> **Autonomy:** `checkpoints`
> **Stage:** `working`

## Intent

- **Goal (why):** знайти в `cathrynlavery/diagram-design` ідеї, корисні ClaudeMods (розробник: «/dev-flow adopt https://github.com/cathrynlavery/diagram-design»); ціль не названо — уся система, найближча область — мод `visual` (C_VIS, SP_VIS, PL_VIS).
- **Target state:** `docs/ext_adoption/diagram-design.concept.md` (аналіз джерела) і `docs/ext_adoption/diagram-design.md` (запозичення); рядок у `docs/_index.md` «Adoption notes».
- **Expected result:** advisory-документи; без коду, специфікацій, планів і todo.
- **Розширення (2026-11-30, після 08:51):** розробник: «Додай до C_SESS та C_VIS (+ spec & plan) відповідні рекомендації з цього проєкту». Target state: C_VIS (бюджет складності, DEC_12; M1–M3 у «Відкладене»), C_SESS 3.3 (D1, M4), SP_VIS (бюджет у словнику, `over-budget`, TOOL_TEXT), PL_VIS (фаза 13, беклог M1–M3); без коду.

## Current Work Item

| Field | Value |
|-------|-------|
| Pipeline phase | done |
| Role style | `deliberate` |

## Subtasks

### claude-session-9e215f88 — adopt (done)

> Author: `claude-session-9e215f88` — Created: 2026-11-30 08:39 — Last updated: 2026-11-30 08:51 — Status: done

**Phase start:** ▶ adopt · chat uk / docs uk · style deliberate · rules — · skills — · tools phase-start (unverified; факти) · stage working

- [x] Клон `ext_repos/diagram-design` @ `795eec4` (2026-11-26; `ext_repos/` уже в `.gitignore`); штамп `/tmp/claudemods/scratch/adopt-diagram-design_20261130_083937.stamp`.
- [x] Аналіз джерела (CREATE; читання делеговано дослідникові sonnet, read-only; цитати й тези вердиктів звірено в джерелі) → `docs/ext_adoption/diagram-design.concept.md`.
- [x] Контекст цілі (C_VIS, SP_VIS §01_08/§02_06/§02_08/§05_05, беклог PL_VIS, C_SESS 3.3, оцінка малюнків фази 12), вердикти, похідні → `docs/ext_adoption/diagram-design.md`: high 1 (H1 бюджет складності в TOOL_TEXT `show` + попередження `over-budget`), medium 4 (M1 перевірка власної розкладки, M2 доступність, M3 Mermaid власними компонентами, M4 смуга етапів C_SESS — усі defer), low 10 рядків, D1 (бюджет секцій макета C_SESS).
- [x] `docs/_index.md` «Adoption notes» — рядок пари; посилання й якорі нових документів і індексу — 0 зламаних.
- [x] Перевірка джерела: `find ext_repos/diagram-design -name .git -prune -o -newer <stamp> -print` — порожньо.


Activity:
- 2026-11-30 08:40 Інцидент: агент перейшов `cd` у клон джерела (процедура забороняє); повернувся в корінь наступною командою; між ними — лише читання (`find`, `wc`, `ls`); перевірка джерела в кінці прогону покаже, чи щось змінилось. Підсумок 08:51: перевірка порожня — змін немає.
- 2026-11-30 08:51 Запис для H1 — опис `arch` проби (`.dev_flow/cache/live-test/vis-notation-probe/out/arch.vis.opus.1.json`): 11 вузлів, 14 ребер (виправлено 2026-11-30 за рецензією: було «~16»), 4 групи — понад бюджет джерела (9 вузлів, 12 стрілок; архітектура з вкладеністю — 8 вузлів); `flow` (8/10) і `seq` (4 учасники) — у межах; саме `arch` фаза 12 оцінила гіршим за зразки.
- 2026-11-30 08:51 Friction делегата: zsh не розкрив `--include=*.md` у першому grep (повтор); звіт подав переказ як цитату («Правило, що живе лише в прозі…», ADR 0005) — не процитовано, звірено за текстом ADR.

### claude-session-9e215f88 — concept → spec → plan: рекомендації diagram-design (done)

> Author: `claude-session-9e215f88` — Created: 2026-11-30 09:07 — Last updated: 2026-11-30 10:01 — Status: done

**Phase start:** ▶ plan · chat uk / docs uk · style deliberate · rules — · skills session-view/progress-view-evidence (no stamp) · tools phase-start (unverified; факти) · stage working

- [x] Поділ за порогом dev-flow (split-required) до нового матеріалу, ID не змінено (перевірка скриптом: кожен якір — рівно один раз): `docs/visual.plan.md` (14 827 слів) → парасолька + `visual.p01…p12.plan.md`; `docs/session_view.concept.md` (11 855) → парасолька + `session_view.core|page|interaction.concept.md` (за зразком C_CTX_DEC_32); шляхи посилань корпусу виправлено (≈ 150 у 11 файлах).
- [x] Концепт: C_VIS — бюджет складності (3.1, 2.1, 3.2), DEC_12 (C), M1–M3 у 1.2 «Відкладене», «Повторне використання»; C_SESS 3.3 — D1 (рекомендації й перевірка «Макет»), M4 (граматика смуги етапів), 1.2 парасольки; глосарій «Бюджет складності». Ворота концепту пройдено.
- [x] Специфікація: `visual.notation.sp.md` §01_06 (`budget`, BudgetRule), §01_07 (бюджет v1), §02_05 (`over-budget`), §02_06 (суфікс і рядок TOOL_TEXT); `visual.sp.md` §01_02, §03_02, §05_01, §05_03, §06_01. Ворота специфікації пройдено.
- [x] План: фаза 13 `visual.p13.plan.md` [TODO]; PL_VIS completed → in-progress; беклог M1–M3 і входи до «Залишок читабельності потоку», «Розкладка груп потоку»; `docs/_index.md` (рядки C_VIS, PL_VIS, C_SESS, мапа ID).
- [x] Рецензія перед комітом: раунд 1 (standard) — WARNINGS, 0 `must`, 6 `should`, 11 `prefer`; усе, крім F4, виправлено й підтверджено механічно (раунд 2, confirm).
- [x] F4 — тригер пункту беклогу «Малюнок у терміналі» спрацював (план фази 13 — наступне планування C_VIS): розробник — «Лишити з новим тригером (Recommended)»; новий тригер записано в беклозі PL_VIS.
- [x] Підписання коміту: «Так, одним комітом».


Activity:
- 2026-11-30 09:20 Структурна подія: поділ PL_VIS і C_SESS (розділи й ID перенесено дослівно; таблиця розділів C_SESS — у парасольці, `C_SESS_SET`). Парасолька `visual.sp.md` — 10 719 слів (> soft_split), план поділу (рецензія F16, 09:35): §05 Verification Criteria (≈ 1 850 слів) → `visual.expectations.sp.md` за зразком SP_CTX (`context_editor.expectations.sp.md`), старші рядки Changelog (≈ 2 070 слів усього) → `visual.sp.log.md` за зразком `context_editor.sp.log.md`; парасолька лишиться ≈ 6 800 слів; виконати першою дією наступної правки SP_VIS (фаза 13 чи SP_SESS).
- 2026-11-30 09:20 Рішення агента: M4 (смуга етапів) з defer → у концепт C_SESS 3.3 за вказівкою розробника (вхід для SP_SESS); числа бюджету — у словнику, а не в константах §01_11 (одне джерело для TOOL_TEXT і перевірки); одне `over-budget` на компонент; потоковий режим попередження не дає.
- 2026-11-30 09:20 Процес: рядки старту фаз concept і spec не виведено в чат окремо (лише цей рядок plan) — пропуск пункту 8 чеклиста старту.
- 2026-11-30 09:35 Рецензія раунд 1 (standard, opus, чистий контекст; дерево `a2ceed29`) — WARNINGS: F1 запис `arch` — 14 ребер, а не «близько 16», і `arch` гіршим оцінив агент, а розробник його не схвалив; F2 `hint` §01_02 і C_VIS 3.1 суперечили пораді поділу; F3 шаблон `message` неоднозначний; F4 тригер «Малюнок у терміналі» спрацював; F5 дочірні файли поділу без структурного рядка Changelog; F6 вступ парасольки C_SESS описував єдиний файл; F7–F17 (`prefer`): MAX_REPORTED ховав `over-budget`, UI_PROBLEMS картки, інваріант запису, потоковий випадок у §05_01, довгі абзаци, «межа» в DEC_12 і дерево без бюджету, `int`, фокус смуги «не більше одного», стан M4/D1 у запозиченні, план поділу SP_VIS, Required Knowledge. Усе, крім F4, виправлено (раунд 2 — confirm, кожне виправлення перевірено grep, посилання — лише давні зламані).
- 2026-11-30 09:35 Friction рецензента: бриф хибно назвав критичність C_VIS «unstated» (у заголовку — `peripheral`); урок — брати Criticality із заголовків цілей, а не з пам'яті. Інше: шкала must/should/could у брифі замість must/should/prefer; вивід скрипта посилань 487 КБ відкладено хостом; ugrep на кирилиці; zsh без лапок у `--include=*.md`.
- 2026-11-30 10:01 Підписання: F4 — «Лишити з новим тригером (Recommended)»; коміт — «Так, одним комітом». Задачу закрито; далі за словом розробника — фаза 13 PL_VIS (`/dev-flow implement`), поділ парасольки SP_VIS першою дією наступної правки SP_VIS, `/dev-flow spec` SP_SESS (задача session-view).

## Review Rounds

| Round | Scope | Mode | Level | Baseline | Verdict | carry_over |
|-------|-------|------|-------|----------|---------|------------|
| 1 | full (round 1) | full | standard — без коду, але змінено контракти специфікації (поле словника, код попередження, TOOL_TEXT), рішення концепту C_VIS_DEC_12, нову фазу плану | `a2ceed291031d2ed6577745c2fe3649c1604d521` | WARNINGS — 0 `must`, 6 `should` (F1–F6), 11 `prefer` (F7–F17); критичність `peripheral` — усе deferrable, але виправлено одразу, крім F4 (рішення розробника) | F4 → розробник: новий тригер |
| 2 | delta | confirm | — | `74edb092157d03451e410078c596ef088dab6000` | PASS — кожне виправлення F1–F3, F5–F17 перевірено grep у дереві; посилання й якорі — лише давні зламані | — |

## Coordination Notes

## Blocking Issues
