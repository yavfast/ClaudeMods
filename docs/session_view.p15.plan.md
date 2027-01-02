# Представлення сесії — Implementation Plan: фаза 15 — План без прийняття етапів, опис етапу з розгортанням

> **Code:** PL_SESS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-12-02
> **Umbrella:** [PL_SESS](./session_view.plan.md)

### Phase 15 — План без прийняття етапів, опис етапу з розгортанням [DONE]  {#PL_SESS_P15}

**Depends on:** [Phase 9](./session_view.p09.plan.md#PL_SESS_P9) (запити зі сторінки, позначка «прийнято»), [Phase 12](./session_view.p12.plan.md#PL_SESS_P12) (список етапів), [Phase 14](./session_view.p14.plan.md#PL_SESS_P14) (стан подання й подія сторінки як зразок)
**Implements:**
- [C_SESS_DEC_18](./session_view.interaction.concept.md#C_SESS_DEC_18) (переглянуто: позначки «прийнято» немає), [C_SESS_DEC_23](./session_view.page.concept.md#C_SESS_DEC_23) (опис етапу під назвою, розгортання).
- [SP_SESS_02_26](./session_view.layout.sp.md#SP_SESS_02_26): текст опису, згорнутий і розгорнутий етап, дія розгортання, стан `view.openStages` ([DEC_28](./session_view.page_decisions.sp.md#SP_SESS_DEC_28), [DEC_29](./session_view.page_decisions.sp.md#SP_SESS_DEC_29)).
- [01_13](./session_view.layout.sp.md#SP_SESS_01_13), [01_14](./session_view.layout.sp.md#SP_SESS_01_14): `StageView.open`, дані й граматики списку та смуги без прийняття; [02_13](./session_view.layout.sp.md#SP_SESS_02_13): дія `stage` в SVG.
- [01_18](./session_view.interaction.sp.md#SP_SESS_01_18), [01_19](./session_view.interaction.sp.md#SP_SESS_01_19), [02_18](./session_view.interaction.sp.md#SP_SESS_02_18)–[02_21](./session_view.interaction.sp.md#SP_SESS_02_21): запит без виду `accept` і цілі `stage`, читання журналу попередніх версій, подія `sess.stageopen`.
- [01_06](./session_view.core.sp.md#SP_SESS_01_06): `view.openStages`, спроба без `accepted`; [01_05](./session_view.sp.md#SP_SESS_01_05): `STAGE_DESC_LINES`.

**Verify:**
- [SP_SESS_05_05](./session_view.page_checks.sp.md#SP_SESS_05_05): рядки 01_14 («список етапів», «без прийняття»), 02_12 («рядок списку на вузькій ширині») і 02_26 («опис під назвою», «розгорнутий етап», «дія розгортання», «стан розгорнутих етапів») — unit.
- [SP_SESS_05_06](./session_view.interaction.sp.md#SP_SESS_05_06): «вид `accept` прибрано», «журнал попередньої версії» — unit.
- Переглядач `.dev_flow/cache/live-test/` зі зразковим станом: план зі згорнутими етапами, з розгорнутим виконаним і розгорнутим поточним, у світлій і темній темі на 1300 і 450 px та в презентації.
- Сторінка в браузері: натискання рядка етапу розгортає й згортає його без ходу агента; кнопки «прийняти» немає.
- Тести, `tsc`, `claude plugin validate mods/visual`, `page/smoke.py` — зелені на кінцевому дереві.

Мета фази: рядок плану показує назву повністю й опис під нею, повний опис читається на сторінці, а позначка «прийнято» з її запитом до агента зникає.

What to do:
1. **Стан і типи** — `hooks/session/types.ts`: спроба без `accepted`; `ViewState.openStages` (необов'язкове); види запиту без `accept`, цілі без `stage`, `FixedData` без `stage`. `state.ts`: перевірка `openStages`; читання `requests.json` викидає записи `accept` попередніх версій. `keeper.ts`, `narrator.ts`: нові спроби без поля.
2. **Запити** — `hooks/session/requests.ts`: форма, ціль, перевірка перед поданням і підпис без `accept`; код `ALREADY` зникає. `frame.ts`: рамка без `accept`.
3. **Подія** — `hooks/session/events.ts`: `sess.stageopen` (форма, зміна `view.openStages` за 02_26).
4. **Дані** — `hooks/session/viewdata.ts`, `catalog.ts`: `StageView.open`; без `accepted`, `acceptedBy`, `acceptable`; знак стану лише за статусом. `constants.ts`: `STAGE_SIGN` без `accepted`, `STAGE_DESC_LINES`.
5. **Малювання** — `hooks/draw/session.ts`: смуга без кнопки; список — назва на все місце до колонок, опис під назвою, розгорнутий блок, знак і дія розгортання, правило «має що розгорнути» чистою функцією; `hooks/draw/alt.ts`: без слова «прийнято».
6. **Підписи, словник, довідка** — `hooks/session/labels.ts` (без `accept`, `accepted`, підписів запиту про прийняття), `hooks/notation/vocab.ts` (описи `StageBand` і `StageList`), `hooks/session/help.ts` (дії сторінки).
7. **Сторінка** — `page/page.xhtml`: дія `stage` → подія `sess.stageopen`; дії `accept` немає.
8. **Тести** — `tests/session.requests.test.ts` (без прийняття; журнал попередньої версії), `tests/session.draw.test.ts` (рядки 01_14, 02_12, 02_26), `tests/session.page.test.ts` (подія `sess.stageopen`), `tests/session.keeper.test.ts` і решта, де спроба має `accepted`.
9. **Docs sync:** статус фази й плану, `docs/_index.md`, `CLAUDE.md` (якщо опис мода називає прийняття), дашборди.

Порядок: 1 → 2 → 3 → 4 → 5 → 6 → 7; тести йдуть разом з кожним кроком.

Risks:
- **Стан живих сесій.** `requests.json` із записами `accept` без кроку читання пішов би в `.bad` разом з рештою журналу; `view.json` з `accepted` у спробах читається (перевірка полів пропускає зайві).
- **Сторінка, відкрита до оновлення мода.** Стара сторінка шле `sess.request` з `kind: accept`: подію пропущено, сторінка лишає запит у стані «надіслано» до перезавантаження.
- **Макети проєктів.** Шлях `$accepted`, `$acceptedBy` чи `$acceptable` у макеті проєкту стає помилкою секції (поля немає в каталозі); у цьому репозиторії макета немає.
- **Висота плану.** Опис під назвою додає до двох рядків на етап, розгорнутий етап — скільки має: план з 12 етапами росте на ~380 одиниць у згорнутому стані. Сторінка прокручується; межу дає `STAGE_LIST_MAX`.
- **Відкат** — `git revert` коміту фази; поле `openStages` лишається у файлах і не заважає старому коду, а спроби, створені після фази, не мають `accepted`, якого старий код вимагає: `view.json` піде в `.bad`, і сесія почне стан заново.

## Changelog

| Date | Change |
|------|--------|
| 2026-12-02 | Створено: фаза 15 плану PL_SESS — позначку «прийнято» прибрано ([C_SESS_DEC_18](./session_view.interaction.concept.md#C_SESS_DEC_18)), опис етапу під назвою з розгортанням ([C_SESS_DEC_23](./session_view.page.concept.md#C_SESS_DEC_23), [SP_SESS_02_26](./session_view.layout.sp.md#SP_SESS_02_26)) |
