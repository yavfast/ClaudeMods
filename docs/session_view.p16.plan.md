# Представлення сесії — Implementation Plan: фаза 16 — Смужка з кнопками, очікування сесії, сторінка на старті сесії

> **Code:** PL_SESS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-12-22
> **Umbrella:** [PL_SESS](./session_view.plan.md)

### Phase 16 — Смужка з кнопками, очікування сесії, сторінка на старті сесії [DONE]  {#PL_SESS_P16}

**Depends on:** [Phase 7](./session_view.p07.plan.md#PL_SESS_P7) (смужка), [Phase 8](./session_view.p08.plan.md#PL_SESS_P8) (сервер, `CLIENTS`), [Phase 12](./session_view.p12.plan.md#PL_SESS_P12) (шапка, смуга уваги); фаза 16 PL_VIS (рядок відповіді команди з `Open` і `Copy`)
**Implements:**
- [C_SESS_DEC_24](./session_view.page.concept.md#C_SESS_DEC_24)–[C_SESS_DEC_26](./session_view.page.concept.md#C_SESS_DEC_26): кнопки й закриття смужки, очікування хоста й «ваш хід», сервер стартує сам і адреса в чаті.
- [SP_SESS_01_16](./session_view.page.sp.md#SP_SESS_01_16), [02_15](./session_view.page.sp.md#SP_SESS_02_15): кнопки `strip-open`, `strip-copy`, `strip-close`, `/visual strip` ([DEC_30](./session_view.page_decisions.sp.md#SP_SESS_DEC_30)).
- [SP_SESS_02_27](./session_view.page.sp.md#SP_SESS_02_27), [01_13](./session_view.layout.sp.md#SP_SESS_01_13), [01_14](./session_view.layout.sp.md#SP_SESS_01_14): стан хоста, `task.state` з `turn`, `task.waitingFor`, `activity.chat`, позначки шапки, смуга уваги, заголовок вкладки ([DEC_32](./session_view.page_decisions.sp.md#SP_SESS_DEC_32)).
- [SP_SESS_02_28](./session_view.page.sp.md#SP_SESS_02_28): ознака поверхні, `autoStart`, адреса в чаті, рядок `visual.page` ([DEC_31](./session_view.page_decisions.sp.md#SP_SESS_DEC_31)).
- [SP_SESS_01_06](./session_view.core.sp.md#SP_SESS_01_06) `view.stripClosed`, [01_08](./session_view.measure.sp.md#SP_SESS_01_08) `stripMarks`, `host`, `surface`, `autoStarted`; [SP_VIS_01_09](./visual.places.sp.md#SP_VIS_01_09) `stopped`, `announced`; [SP_VIS_02_17](./visual.places.sp.md#SP_VIS_02_17), [02_18](./visual.places.sp.md#SP_VIS_02_18).

**Verify:**
- [SP_SESS_05_05](./session_view.page_checks.sp.md#SP_SESS_05_05): рядки 01_13 «стан завдання», 02_27 «очікування хоста», «шапка й вкладка» (шапка), 01_16 «кнопки смужки», 02_15 «закриття й повернення», 02_28 «старт за поверхнею», «адреса в чаті» — unit.
- Нове `ui.render`-дерево (смужка з кнопками, рядок `visual.page`) — спершу `$.ui.mount` у тесті.
- Живий прогін L11 ([SP_SESS_05_03](./session_view.sp.md#SP_SESS_05_03)) у терміналі (driver під screen) і у VS Code (знімок вікна): адреса в чаті, «чекає на вас: дозвіл», «ваш хід», кнопки смужки, закриття й `/visual strip`; припущення C_SESS_DEC_26 про рядок `$.ui.log` у VS Code 2.1.334 — перевірено або записано як `unobserved` з причиною.
- Тести, `tsc`, `claude plugin validate mods/visual`, `page/smoke.py` — зелені на кінцевому дереві.

Мета фази: людина бачить адресу сторінки в чаті на старті сесії й відкриває сторінку кнопкою смужки; сторінка показує, що сесія стоїть і чекає на людину.

What to do:
1. **Стан і пам'ять** — `hooks/session/types.ts`: `ViewState.stripClosed` (необов'язкове); `hooks/session/state.ts`: перевірка поля, пам'ять модуля `stripMarks`, `host`, `surface`, `autoStarted`. `hooks/places/page.ts`: `PageRecord.stopped`, `announced` (читання старих записів без полів), `stopPage` пише `stopped = true`, запуск на прохання людини — `stopped = false`.
2. **Очікування** — `hooks/session/viewdata.ts`: `taskState` за правилом 02_27 (стан хоста, `turn`), `task.waitingFor`, `activity.waiting`, `activity.chat`, рядок «зараз»; `catalog.ts`: нові поля й значення; `labels.ts`: «ваш хід», слова причин, рядок «Сесія чекає на вас у чаті». `hooks/draw/session.ts`: тон і слово позначки `turn` і `waiting` з причиною.
3. **Смужка** — `hooks/session/strip.ts`: кнопки (які, мітки за мовою) чистою функцією від стану сторінки, `clients`, `stripMarks`; `render.ts` — без змін рядка. `register.tsx`: хук `AbovePrompt` — ознака поверхні, дерево з кнопками; `/visual strip` у `places/actions.ts` (`visualCommand`), підказка аргументів.
4. **Старт і адреса** — `hooks/session/` (новий модуль старту, порт без `$`): ознака поверхні, `autoStart`, рішення про показ адреси (`announced`, поверхня); `register.tsx` прив'язує `$.session.append` і `$.ui.log` хука `session.start`, хук `session.state`, хук `ui.render` `{ plugin: 'visual', component: 'page' }` — тіло з `places/command.tsx` (`commandBody`).
5. **Сторінка** — `page/page.xhtml`: смуга уваги з рядком `activity.chat`; заголовок вкладки з позначкою.
6. **Тести** — `tests/session.draw.test.ts` (шапка), `tests/session.snapshot.test.ts` чи `session.page.test.ts` (правило стану, смужка й кнопки), `tests/page.test.ts` / `actions.test.ts` (`stopped`, `announced`, `/visual strip`), новий тест старту й показу адреси, рядок `visual.page` через `$.ui.mount`. Результат: `tests/session.start.test.tsx` — тіло рядка (`pageRowBody`) змонтовано через власну панель тесту, бо `MountTarget.component` не має рядка плагіна; відмову `deny` відображає прив'язка в `register.tsx`, тестом не покрито.
7. **Docs sync:** статус фази й плану, `docs/_index.md`, `CLAUDE.md` (опис мода: смужка, старт сторінки, стан хоста), `.session-view/map.json`, якщо з'явиться новий модуль, дашборди.

Порядок: 1 → 2 → 3 → 4 → 5; тести йдуть разом з кожним кроком; живий прогін — останнім.

Risks:
- **Рядок мода в терміналі з'являється пізно.** Термінал показує рядок `visual.page` лише з наступним оновленням стрічки (після першого повідомлення людини) — перевірено пробою; кнопки смужки є одразу.
- **VS Code не малює `$.ui.log`.** Тоді адреси в чаті VS Code немає, а кнопки смужки лишаються; результат живого прогону записується в plugin-hooks. Результат L11: VS Code 2.1.334 малює рядок журналу з адресою (plugin-hooks 62 (г)) і смужку; кнопки там падали під текст — смужка задає `flexWrap="nowrap"` і `columnGap` (plugin-hooks 142).
- **Ширина смужки.** Текст до `STRIP_MAX` (120) і три кнопки не вміщуються у вузьку смугу: кнопки завжди в рядку тексту (запит розробника під час живого прогону): у терміналі без місця посилання знято (адреса в дужках, plugin-hooks 131), далі рядок обрізано до місця з «…», поле стану сторінки лишається; вище за `maxRows` дерево хост прокручує (`AbovePrompt` має `scroll`), тож окремої перевірки висоти немає.
- **Старт сервера з `ui.render`.** Запуск іде портом циклу хука `session.start`, хук `AbovePrompt` лише повідомляє ознаку й не чекає; один старт на теку сесії в екземплярі модуля.
- **Відкат** — `git revert` коміту фази; нові поля `view.json` і `page.json` старий код пропускає.

## Changelog

| Date | Change |
|------|--------|
| 2026-12-03 | Створено: фаза 16 плану PL_SESS за запитом розробника (`/dev-flow fix`): смужка з кнопками й закриттям, очікування сесії на сторінці, сервер на старті сесії й адреса в чаті ([C_SESS_DEC_24](./session_view.page.concept.md#C_SESS_DEC_24)–[DEC_26](./session_view.page.concept.md#C_SESS_DEC_26), [SP_SESS_02_27](./session_view.page.sp.md#SP_SESS_02_27), [02_28](./session_view.page.sp.md#SP_SESS_02_28)) |
| 2026-12-03 | Фаза виконана: код, тести, рецензія (3 раунди), живий прогін L11 у терміналі й у VS Code 2.1.334; статус DONE |
| 2026-12-22 | Статус `active` → `completed` (structural-event, `/dev-flow audit all`): фаза [DONE], план PL_SESS `completed` |
