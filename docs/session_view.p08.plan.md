# Представлення сесії — Implementation Plan: фаза 8 — Сторінка: сервер, два види, хром, скрипти

> **Code:** PL_SESS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-11-30
> **Umbrella:** [PL_SESS](./session_view.plan.md)

### Phase 8 — Сторінка: сервер, два види, хром, скрипти (`page/`, `hooks/places/page.ts`, `hooks/session/events.ts`) [DONE]  {#PL_SESS_P8}

**Depends on:** [Phase 7](./session_view.p07.plan.md#PL_SESS_P7)
**Implements:**
- [SP_SESS_02_16](./session_view.page.sp.md#SP_SESS_02_16):
  - сервер: подія `session`, рядки `CLIENTS`;
  - документ: хром, вид «Сесія», вигляд елементів керування `Offers` і `RequestBox`, картка об'єкта, скрипти, `prefers-color-scheme`;
  - події `sess.mode` і `sess.level`;
  - `smoke.py`.
- [02_13](./session_view.layout.sp.md#SP_SESS_02_13): середовище скриптів `(view, el)` на сторінці.
- [02_18](./session_view.interaction.sp.md#SP_SESS_02_18): `sess.mode`; `sess.level` — зміна рівня, а її наслідки для черги — фаза 9.
- [01_08](./session_view.measure.sp.md#SP_SESS_01_08): рядки сервера `CLIENTS` живлять лічильник `clients()` фази 2.
- [01_03](./session_view.sp.md#SP_SESS_01_03) і [SP_SESS_DEC_01](./session_view.sp.md#SP_SESS_DEC_01): default `true` — за [PL_SESS_DEC_01](./session_view.plan.md#PL_SESS_DEC_01).
- [DEC_03](./session_view.sp.md#SP_SESS_DEC_03), [DEC_08](./session_view.page_decisions.sp.md#SP_SESS_DEC_08), [DEC_11](./session_view.page_decisions.sp.md#SP_SESS_DEC_11), [DEC_18](./session_view.page_decisions.sp.md#SP_SESS_DEC_18).

**Verify:**
- [SP_SESS_05_05](./session_view.page_checks.sp.md#SP_SESS_05_05) «02_16 сервер і подія `session`» — `python3 -I mods/visual/page/smoke.py`; кроки smoke SP_VIS лишаються зеленими.
- [SP_SESS_05_02](./session_view.sp.md#SP_SESS_05_02):
  - «Мод не пише в `.session-view/`» — тест: усі записи йдуть через порт теки сесії;
  - «Збій … сервера … не змінює ведення й виміру» — тест з падінням порту сервера.
- Поза специфікацією, жива перевірка знімками вікна, які агент робить сам, у VS Code (Simple Browser) і в системному браузері:
  - сторінка відкривається на виді «Сесія» з типовим макетом;
  - перемикач «Сесія» / «Візуалізації» не перепідключає сторінку;
  - презентація й робочий режим показують різні секції;
  - видно стан з'єднання;
  - картка об'єкта підсвічує зв'язки `sv-lit`;
  - скрипт секції, що кидає виняток, дає `Script failed: …`, а решта сторінки працює;
  - смужка `AbovePrompt` у VS Code: етап, прогрес, агенти, стан сторінки (перевірку перенесено з фази 7 за [DEC_01](./session_view.plan.md#PL_SESS_DEC_01)).
- Поза специфікацією: нова сесія з типовим `sessionView: true` має інструмент `session_view`.

Мета фази: людина відкриває одне посилання й бачить стан роботи сесії поряд із візуалізаціями агента. З цієї фази частина ввімкнена за замовчуванням.

What to do:
- `page/server.py`:
  - стежить і за `page/session.json` з тим самим інтервалом `PAGE_POLL_MS`;
  - подія SSE `session` одразу після підключення й на зміну файлу; без файлу подій немає;
  - на кожне підключення й відключення SSE — рядок stdout `CLIENTS <n>`.
- `hooks/places/page.ts`: рядок `CLIENTS` → член порту `PlacesIO` (`onClients(n)`), який `register.tsx` прив'язує до лічильника `clients()` частини; `places/` не імпортує значень із `session/`. Зміна лічильника запускає перевірку оповідача (фаза 4), смужку й знімок.
- `page/page.xhtml`:
  - хром над сіткою: перемикач виду «Сесія» / «Візуалізації» (типово «Сесія», коли є знімок `session`), режиму й рівня, стан з'єднання;
  - вид «Сесія»: сітка рядків і секцій за `weight`, вбудований SVG секцій з `alt`, помилки й попередження секцій у робочому режимі;
  - елементи керування `Offers` і `RequestBox` з даних знімка. До фази 9 вони надсилають `sess.request`, який мод лише записує в журнал налагодження;
  - картка об'єкта з `data.map` з підсвіткою `sv-lit`; обробка `data-sv` (`card`, `expand`); поле запиту про об'єкт на рівні `full` додає фаза 9;
  - середовище скриптів `(view, el)` з `view.data`, `view.on`, `view.request`, `view.mode`, `view.level`, `view.lang`; виняток перехоплено на межі секції;
  - `prefers-color-scheme`.

  Вид «Візуалізації» — без змін. CSS і JS лишаються всередині документа ([SP_VIS_02_15](./visual.places.sp.md#SP_VIS_02_15)).
- `hooks/session/events.ts`:
  - перевірка форми подій `sess.*` за [SP_VIS_01_13](./visual.places.sp.md#SP_VIS_01_13);
  - `sess.mode` → `view.mode`, знімок;
  - `sess.level` → `view.level`;
  - `sess.request` — рядок налагодження до фази 9.
- `hooks/places/actions.ts` і `hooks/register.tsx`: маршрут подій `sess.*` до частини — через член порту `PlacesIO` (`session?`), який `register.tsx` прив'язує, коли частину ввімкнено; без нього — пропуск із рядком налагодження.
- `page/smoke.py`: подія `session` після запису файлу, рядки `CLIENTS`.
- `.claude-plugin/plugin.json`: `sessionView` → `default: true` ([DEC_01](./session_view.plan.md#PL_SESS_DEC_01)).
- Docs sync фази: `visual.places.sp.md` §02_15 і §01_13 — точні рядки змін сервера, документа й подій. Правка парасольки `visual.sp.md` — спершу її поділ (беклог PL_VIS).

Sketch:

    ON es 'session' (snapshot):                                  -- page.xhtml, view «Сесія»
        IF snapshot.seq <= shown.seq: RETURN
        FOR row IN snapshot.rows: FOR section IN row.sections:
            el = slot(section.name, weight)
            IF section.kind = svg: el.svg = section.svg (unchanged → kept)
            IF control: drawControl(section.control, snapshot.data)   -- typed text survives
            IF script AND text changed: run(section.script, el) in try/catch
            IF error: working mode → «unavailable: <error>»; presentation → hidden
        scripts: notify view.on listeners with snapshot.data

Risks:
- Документ XHTML суворий: SVG мода — правильний XML, а вставлений текст сторінка екранує.
- Розмір документа росте в кілька разів. Блок виду «Сесія» живе окремими `<style>` і `<script>`, щоб галерея лишилась читабельною.
- Simple Browser у VS Code відкриває сторінку, а посилання йдуть у системний браузер ([пункт 99](../.dev_flow/skills/claude-code/plugin-hooks-ui.md#p99)). Перевірка — в обох.
- Увімкнення за замовчуванням змінює кожну нову сесію машини: інструмент `session_view` в описі.

## Changelog

| Date | Change |
|------|--------|
| 2026-11-30 | Створено: фаза 8 плану PL_SESS |
| 2026-11-30 | Фаза виконана. Рішення агента (SP_SESS_02_16 «Уточнення реалізації (фаза 8)»): `id: "session"` подій `sess.*`; група підписів `page`; `ObjectView.stages` для картки; SVG секцій без підкладки (палітра мода йде за темою). Живий прогін — `.dev_flow/cache/live-test/sess-p8/` (термінал під screen + Chromium без вікна через DevTools): вид «Сесія» з типовим макетом проєкту, перемикач виду, режими, рівень `full`, картка з `sv-lit`, `Script failed: kaboom` з рештою сторінки, темна тема, запит зі сторінки дійшов до мода; нова сесія без налаштувань має `session_view`. Перевірки у VS Code (Simple Browser, смужка `AbovePrompt`) перенесено у фазу 11: агент не відкриває сесію Claude у VS Code розробника сам |
