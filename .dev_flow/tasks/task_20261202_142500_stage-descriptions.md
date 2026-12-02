# Task: План на сторінці «Сесія» — без прийняття етапів, опис етапу під назвою з розгортанням

> **Task ID:** `task_20261202_142500_stage-descriptions`
> **Created:** 2026-12-02 14:25
> **Last updated:** 2026-12-02 19:19
> **Status:** `done`
> **Contributors:** `claude-session-05cdb6f3`
> **Autonomy:** `checkpoints`

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `plan` — [session_view.p15.plan.md](../../docs/session_view.p15.plan.md) (фаза 15 PL_SESS); концепт [session_view.interaction.concept.md](../../docs/session_view.interaction.concept.md) DEC_18 (переглянуто), [session_view.page.concept.md](../../docs/session_view.page.concept.md) §3.3, DEC_23; специфікація [session_view.page.sp.md](../../docs/session_view.page.sp.md) §02_26, DEC_28–29, [session_view.interaction.sp.md](../../docs/session_view.interaction.sp.md) §01_18–02_23 |
| **Pipeline phase** | done — [фаза 15 PL_SESS](../../docs/session_view.p15.plan.md#PL_SESS_P15) |
| **Role style** | `deliberate` — default |
| **Stage** | `working` — мод працює щодня на машині розробника, зовнішніх користувачів немає |
| **Traceable ID** | `C_SESS` / `SP_SESS` / `PL_SESS` (фаза 15) |

## Intent

- **Goal (why):** кнопка «прийняти» в кожному рядку плану не дає розробникові користі («Я не бачу практичного сенсу у цій процедурі прийняття кожного етапу»), а її колонка забирає місце в опису етапу, який обрізається.
- **Target state:** розробник: «Можна її прибрати, щоб збільшити місце для опису. Також, під сам опис можна збільшити місце»; про вигляд: «Під назвою, згорнутий до 2 рядків, але з можливістю розгорнути та прочитати повний опис. Можливо, структура опису буде більш складна, наприклад, складатися з підпунктів».
- **Expected result:** на сторінці немає кнопки «прийняти» й позначки «прийнято», агент не дістає запитів про прийняття; назва етапу стоїть у рядку повністю, опис — під нею до двох рядків; людина розгортає етап і читає повний опис: мету, пункти як підпункти, усі нотатки.

## Description

Нове завдання після закриття фази 14 (коміт `a71414e`). Клас зміни — architectural: рішення концепту [C_SESS_DEC_18](../../docs/session_view.interaction.concept.md#C_SESS_DEC_18) переглянуто, зникає вид запиту сторінки й поле стану, з'являється стан розгорнутих етапів і подія сторінки. Маршрут: concept → spec → plan → design sign-off → implement → test → review → verify → commit.

## Subtasks

### Subtask: прибрати прийняття етапів, опис етапу під назвою з розгортанням
> Author: `claude-session-05cdb6f3` — Created: 14:25 — Last updated: 19:19 — Status: `done`

**Goal:** рядок плану без дії «прийняти»; опис під назвою до двох рядків; розгортання етапу з повним описом.

**Phase start:** `▶ implement · chat українська / docs українська · style deliberate · rules STRUCT-01, STRUCT-02, PERF-01, ERR-01, CONC-01 · skills claude-code/plugin-hooks-ui · tools phase-start failing — пункти вручну · stage working`

**Progress:**
- [x] Рішення розробника в діалозі 14:22: опис — «Під назвою, згорнутий до 2 рядків, але з можливістю розгорнути та прочитати повний опис. Можливо, структура опису буде більш складна, наприклад, складатися з підпунктів»
- [x] Концепт (DEC_18 переглянуто, C_SESS_DEC_23), специфікація (SP_SESS_02_26, DEC_28–29; 01_06, 01_13, 01_14, 01_18–01_19, 02_18–02_23, 05_05, 05_06), план фази 15
- [x] Design sign-off 15:09: розробник — «Так, реалізовувати (Recommended)»
- [x] Реалізація кроків 1–8 плану: стан без `accepted`, запити без `accept` (читання журналу попередніх версій викидає такі записи), подія `sess.stageopen` і `view.openStages`, `StageView.open`, рядок списку з описом під назвою й розгорнутим блоком, сторінка, підписи, довідка
- [x] Тести частини «Сесія»: 52 з 52 (копія з тестами частини); `tsc` — без помилок; `claude plugin validate` — пройдено; `page.xhtml` — розбір XML
- [x] Переглядач `.dev_flow/cache/live-test/sess-p15/` (preview15.sh): план згорнутий, з розгорнутим виконаним, розгорнутим поточним, усіма розгорнутими; темна тема, вікно 450 px, презентація, англійська; `click15.mjs` — натискання рядка в headless Chromium дає `EVENT {"type":"sess.stageopen","stage":…,"open":…}`, на сторінці немає дії `accept`
- [x] Повний набір тестів мода без навантаження машини: 177 з 177 (навантаження 1,15; 24 с) на дереві після виправлень раунду 1; `tsc` — без помилок, `claude plugin validate` — пройдено, `page/smoke.py` — пройдено
- [x] Docs sync (крок 9 плану): статуси фази й плану, `docs/_index.md`, формулювання правила «має що розгорнути» в 02_26; `CLAUDE.md` прийняття не називає — без змін
- [x] Рецензія: раунд 1 FAIL → виправлено; раунд 2 (дельта, свіжий субагент) PASS із зауваженнями; раунд 3 (confirm) PASS
- [x] Commit sign-off 19:19: розробник — «Закомітити (Recommended)»; push — «Не пушити (Recommended)»

**Next:** — (завдання закрито; у беклозі PL_SESS — «Збільшена секція після дії в ній», «Розмітка в описі етапу», `TD_20261202_085800_page-icons-motion`)

**Activity:**
- 19:17 — рецензія, раунд 2 (дельта): PASS із зауваженнями — усі перенесені зауваження закрито; N1 (prefer): рядок журналу змін фази 15 у `session_view.page.sp.md` не називав 02_16 — доповнено; O1 (поза дельтою): рядок глосарія «Ревізія цілі» ще називав етап ціллю — виправлено. Раунд 3 (confirm, основний контекст): диф відповідає приписаним виправленням, документи без коду — прогін тестів 177 з 177 лишається чинним
- 19:10 — рецензія, раунд 1: FAIL (1 must, 6 should, 3 prefer). F1 (must): у знімок потрапили п'ять рядків теми проєкту іншої сесії (файли `session_view.sp.md`, `session_view.page.sp.md` скопійовано цілими з робочого дерева) — прибрано з окремого дерева, у робочому дереві лишаються її рядками. Виправлено F2–F8 і F10; F9 (збільшена секція тримає стару копію малюнка після дії в ній) — у беклог плану PL_SESS
- 19:10 — friction: копія цілого файла зі спільного робочого дерева несе рядки іншої сесії; перед рецензією — перевірка якорів у доданих рядках документів і перегляд `git diff` кожного змішаного файла
- 18:43 — structural: інша сесія (`5f52d0ac`, фаза 18 PL_VIS) редагує в робочому дереві ті самі файли (`hooks/session/viewdata.ts`, `hooks/session/constants.ts`, `docs/_index.md`, дашборди) і її незавершені зміни ламали збірку; власні зміни перенесено в окреме дерево `git worktree` від `a4c9df0` (каталог у scratchpad сесії), перевірки йдуть там; кожна подальша правка — в обох деревах; коміт — блобами з окремого дерева в індекс `main` без зміни робочого дерева
- 18:43 — friction: повний `claude plugin test` за навантаження машини 19 (паралельна сесія) дав 11 тайм-аутів у тестах карток, потоку й панелі поза частиною «Сесія»; прогін для запису — коли навантаження спаде
- 14:33 — у робочому дереві паралельно працює інша сесія (`5f52d0ac`, `task_20261202_141831_dataviz-project-theme`: `docs/_glossary.md`, `docs/visual.concept.md`): коміт — лише свої файли, змішані (дашборди, можливо `docs/_index.md`) — блобом

## Test Report

| Permanent test added | Keep reason | Traceable ID |
|----------------------|-------------|--------------|
| `mods/visual/tests/session.draw.test.ts` :: a stage of the list shows its description under the title and unfolds to the whole of it | `spec` — рядки 05_05 «опис під назвою», «розгорнутий етап», «дія розгортання» позначені `keep` | SP_SESS_02_26, SP_SESS_05_05 |
| `mods/visual/tests/session.page.test.ts` :: sess.stageopen unfolds and folds a stage of the current plan… | `spec` — рядок 05_05 «стан розгорнутих етапів» (`keep`): список складено з етапів чинного плану | SP_SESS_02_26, SP_SESS_05_05 |
| `mods/visual/tests/session.requests.test.ts` :: a request log of an earlier version loses its \`accept\` requests on a read… | `spec` — рядок 05_06 «журнал попередньої версії» (`keep`): стан живих сесій | SP_SESS_01_18, SP_SESS_05_06 |

Тимчасових тестів у дифі немає. Повний набір: 177 з 177.

## Review Rounds

| Round | Scope | Mode | Level | Baseline | Verdict | Carry-over (identity → severity, recurrence, prescribed fix[, bypassed list]) |
|-------|-------|------|-------|----------|---------|--------------------------------------------------------------------------------|
| 1 | повний диф (32 файли) | full | standard | — (знімок `006cb33b`) | FAIL | F1 foreign-theme-lines → must, 1, рядки теми проєкту прибрати зі знімка; F2 stale-accepted-term → should, 1, рядок глосарія прибрати й «Запит зі сторінки» без позначки; F3 stale-sp-sess-description → should, 1; F4 has-more-retold-reason → should, 1, нотатка-причина не входить у «має більше» + тест; F5 unfold-sign-not-asserted → should, 1, тести знака й слова специфікації про трикутник; F6 keep-reason-missing → should, 1, звіт про тести й `keep` рядка 05_05; F7 help-literal-two-lines → prefer, 1; F8 sess-event-lists → should, 1; F9 zoom-overlay-stale-on-stage-click → prefer, 1, беклог; F10 doc nits → prefer, 1 |
| 2 | дельта `006cb33b` → `1ce83dfb` (13 файлів) ∪ перенесені | full | standard | `006cb33b` | PASS із зауваженнями | F1–F8, F10 — закрито; F9 — запис у беклозі є; N1 changelog-row-misses-02_16 → prefer, 1, доповнити рядок журналу змін фази 15 пунктом 02_16; O1 glossary «Ревізія цілі» (поза дельтою) → should, 1, прибрати «статусу етапу або заміни плану (для етапу)» |
| 3 | дельта `1ce83dfb` → кінцеве дерево (2 документи й файл завдання) | confirm | — | `1ce83dfb` | PASS | — |

## Log

- 14:25 [claude-session-05cdb6f3] — created task
- 19:19 [claude-session-05cdb6f3] — task done: фаза 15 PL_SESS, один коміт на `main` (без push)
