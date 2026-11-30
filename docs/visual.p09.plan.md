# Мод графічного показу — Implementation Plan: фаза 9 — Місце показу, коли малювати, сторінка з локального сервера

> **Code:** PL_VIS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-11-30
> **Umbrella:** [PL_VIS](./visual.plan.md)

### Phase 9 — Місце показу, коли малювати, сторінка з локального сервера (`hooks/`, `mods/visual/page/`, `hooks/places/page.ts`) [DONE]  {#PL_VIS_P9}

**Depends on:** Phase 8
**Implements:** [SP_VIS_01_01](./visual.sp.md#SP_VIS_01_01) (`target`), [SP_VIS_02_01](./visual.sp.md#SP_VIS_02_01) (`target`, `bad-target`, відкриття панелі), [SP_VIS_02_06](./visual.notation.sp.md#SP_VIS_02_06) (TOOL_TEXT, часткове читання `target`), [SP_VIS_02_12](./visual.places.sp.md#SP_VIS_02_12) (картка `pane`), [SP_VIS_02_13](./visual.places.sp.md#SP_VIS_02_13) (панель від `show`), [SP_VIS_01_09](./visual.places.sp.md#SP_VIS_01_09), [SP_VIS_01_12](./visual.places.sp.md#SP_VIS_01_12), [SP_VIS_01_13](./visual.places.sp.md#SP_VIS_01_13) (перша версія: `select`, `view`, `save`), [SP_VIS_02_15](./visual.places.sp.md#SP_VIS_02_15), [SP_VIS_04_02](./visual.sp.md#SP_VIS_04_02), [SP_VIS_02_14](./visual.places.sp.md#SP_VIS_02_14) (`open-page`, місце `page`), [SP_VIS_02_17](./visual.places.sp.md#SP_VIS_02_17) (`page`, `stop`), [SP_VIS_02_18](./visual.places.sp.md#SP_VIS_02_18) (сервер після перезавантаження, зміна сесії)
**Verify:** [SP_VIS_05_01](./visual.expectations.sp.md#SP_VIS_05_01) — рядок «`show`, місце» і рядок `/visual` для `page` і `stop`; [SP_VIS_05_03](./visual.expectations.sp.md#SP_VIS_05_03) — «Місце `pane`», «Сторінка», «Відновлення»; [SP_VIS_05_04](./visual.expectations.sp.md#SP_VIS_05_04) — «Порт зайнятий при перезапуску сервера»; плюс: TOOL_TEXT точно за §02_06; знімок і події точно за полями §01_12–01_13 (тест розбору подій із невідомим `type`, чужим `id`, зайвим полем і `type` поза першою версією); димовий тест сервера скриптом поза хостом — без токена 403, `GET /` як `application/xhtml+xml`, SSE `snapshot` одразу й після зміни знімка, `POST /event` 204 і рядок `EVENT`, невалідне тіло 400, тіло понад 16 КіБ — 413, вихід після зникнення батьківського процесу й на знімку `stopped`; документ сторінки — коректний XML

What to create:
| Entity | Module | Purpose |
|--------|--------|---------|
| Місце показу | `hooks/tools.ts`, `hooks/show.ts`, `hooks/model.ts`, `hooks/notation/{tooltext,jsonprefix}.ts`, `hooks/streams.ts`, `hooks/places/{cards,card}.ts*` | `target` у схемі (другий), записі й потоці; `bad-target`; для `pane` — вибір у галереї, панель без фокуса, запасний `chat`; картка `pane` — рядок UI_ON_PANE з `To pane`; TOOL_TEXT за §02_06 |
| Сервер | `mods/visual/page/server.py` | `127.0.0.1`, бажаний порт або вільний, токен, `READY`/`EVENT`, SSE зі знімка з опитуванням PAGE_POLL_MS, ping, сторож батьківського процесу, вихід на знімку `stopped` |
| Документ | `mods/visual/page/page.xhtml` | Перша версія: галерея ліворуч, вкладки видів, малюнок, `Save`, рядок стану, смуга розриву й повторне підключення, оболонка за `prefers-color-scheme` |
| Логіка сторінки | `hooks/places/page.ts` | PageRecord, переходи §04_02, PageSnapshot (лише вибрана візуалізація), PageEvent → дія з місцем `page`, токен, адреса; рішення про перезапуск за `wanted` і зупинку сервера старої сесії (STRUCT-02) |
| Прив'язка | `hooks/register.tsx` | Лише прив'язка: фоновий цикл `$.process.spawn`, що передає рядки сервера в `page.ts`, і виклики `page.ts` з `session.start`, `turn.start` та зі зміни сесії; `$.ui.open` без фокуса для `show` |
| Димовий тест | `mods/visual/page/smoke.py` | Перевірки рядка Verify; запуск вручну (`python3 -I mods/visual/page/smoke.py`), не в `claude plugin test` |
| Тести | `tests/page.test.ts`, `tests/{tools,actions,card,notation}.test.ts*` | Переходи стану, знімок, розбір рядків сервера й подій над фейковими портами; місце `pane` (результат, галерея, картка, запасний `chat`); TOOL_TEXT |

Notes:
- Доповнення вимог розробником 2026-11-29 (концепт [C_VIS](./visual.concept.md), журнал змін): малювати лише на прохання людини або за інструкціями (C_VIS_DEC_05 → C); місце вибирає агент — `chat` чи `pane` («chat | pane (Recommended)», C_VIS_DEC_02, C_VIS_DEC_10); малюнок не йде в контекст агента (принцип 6); головна мета — формальна генерація зображень за описом для C_SESS. Відповіді розробника: зображення для агента — «У беклог»; сторінка — «Мінімум для C_SESS (Recommended)»; порядок — «Разом зі сторінкою у фазі 9». Тож фаза 9 бере й місце показу, і сторінку першої версії.
- Сервер стартує лише на дію людини (`Open interactively`, `/visual page`) або за `wanted` після перезавантаження; панель показує адресу посиланням Markdown і блоком `Code` (§02_15, налаштування відкривача мод не змінює).
- Запит зі сторінки має місце `page`; правило зовнішнього запиту — у TOOL_TEXT (фаза 2). Захист сторінки понад токен і `127.0.0.1` — поза планом ([Backlog](./visual.plan.md#PL_VIS_BACKLOG), аудит після прототипу).
- Відхилення від рядка «Прив'язка» (рецензія фази 9, P2): цикл читання сервера живе в `places/page.ts` за портом `PageHost` (тестується з фейковим сервером), а `register.tsx` лише прив'язує `$.process.spawn`; цикл і дії подій ідуть через порт `session.start` (`PageHost.loop`), бо `$` натискання (`ui.render`, 30 с викликів `$`) чи `turn.start` (`next.signal` ходу) обірвав би сервер.
- Рецензія фази 9, раунд 1 (FAIL, одна `must`): F1 (текст смуги розриву за §02_15), F2 (подія сторінки сесії, з якої пішли, — сервер зупиняється), F3 (одночасний запуск — один сервер), F4/F5 (знімок після зупинки), F6 (`pane` для перерваного чи незбереженого виклику), F7 (рядки журналу), F8 (причина — останній рядок `stderr`), F9 (повернення до сесії знову запускає сторінку), F11 (поля знімка, невідомий `type`, `open-page`), F12 (UI_PAGE з посиланням у `texts.ts`), P2–P5 виправлено; F10, P1 і тест другої сесії — у беклозі.
- Рецензія фази 9, раунд 2 (delta) PASS; `prefer` N1–N3 виправлено (зупинка не повторюється на подіях із буфера, тести одночасного запуску й порту циклу, перенесення коментаря).
- Результат (2026-11-29): 117 тестів, `tsc` 0, `validate`, `python3 -I mods/visual/page/smoke.py` 17/17. Verify наживо у VS Code (розширення 2.1.332): `show` з `target: pane` — панель відкрилась без фокуса з візуалізацією, у чаті рядок UI_ON_PANE з `To pane`, результат `; on the pane`; `show` без `target` — картка з малюнком; `Open interactively` на панелі — сервер `running`, на панелі посилання й блок `Code`; без токена 403, документ `application/xhtml+xml`, SSE `snapshot`; сторінка у headless Chromium — галерея, вкладки, малюнок, `Save`; події сторінки `select` і `view` — галерея й панель пішли за ними, невалідне тіло 400; сервер, запущений натисканням, жив понад 60 с (порт `session.start`); `/visual stop` — `page stopped`, `/visual page` — той самий порт і токен; `/reload-plugins` — сервер повернувся за `wanted` з тим самим портом і токеном. Не перевірено наживо: `/clear`/`/resume` з відкритою сторінкою (стер би розмову сесії перевірки) і сторінка в Simple Browser — фаза 10 (сценарій «Відновлення»). Пастка хоста 121 — у навичці `plugin-hooks-ui`.

## Changelog

| Date | Change |
|------|--------|
| 2026-11-30 | structural-event: фазу перенесено дослівно з [visual.plan.md](./visual.plan.md) — поділ плану по фазах; ID не змінено |
