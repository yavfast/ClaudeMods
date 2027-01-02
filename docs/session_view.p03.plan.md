# Представлення сесії — Implementation Plan: фаза 3 — Карта проєкту й завдання, фокус

> **Code:** PL_SESS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-11-30
> **Umbrella:** [PL_SESS](./session_view.plan.md)

### Phase 3 — Карта проєкту й завдання, фокус (`hooks/session/map.ts`, `focus.ts`) [DONE]  {#PL_SESS_P3}

**Depends on:** [Phase 2](./session_view.p02.plan.md#PL_SESS_P2)
**Implements:**
- [SP_SESS_01_02](./session_view.sp.md#SP_SESS_01_02) (`.session-view/map.json` — лише читання), [01_15](./session_view.map.sp.md#SP_SESS_01_15), [01_19](./session_view.interaction.sp.md#SP_SESS_01_19) (ревізія об'єкта).
- [02_02](./session_view.core.sp.md#SP_SESS_02_02) (`focus`), [02_10](./session_view.map.sp.md#SP_SESS_02_10).
- [02_14](./session_view.map.sp.md#SP_SESS_02_14): шляхи з викликів, стан об'єкта, показані об'єкти, групи «з подій».
- [03_01](./session_view.sp.md#SP_SESS_03_01) (`.session-view/` лише читання; `LAYOUT_OUTSIDE` для `map.json`), [03_04](./session_view.layout.sp.md#SP_SESS_03_04) (`MAP_INVALID`, `BAD_BIND`, помилки `map`), [DEC_02](./session_view.sp.md#SP_SESS_DEC_02) (тека `.session-view/` у корені проєкту), [DEC_12](./session_view.page_decisions.sp.md#SP_SESS_DEC_12).

**Verify:**
- [SP_SESS_05_05](./session_view.page_checks.sp.md#SP_SESS_05_05):
  - «01_15 без збігу»;
  - «02_14» — фокус субагента, без збігу, велика карта, прив'язка `id:`;
  - «02_10 `id` з карти проєкту».
- Поза специфікацією, операція `focus`:
  - невідомий об'єкт → `UNKNOWN_OBJECT` з близькими назвами й без жодної позначки;
  - знайдений → позначка `named` агента `main` в активному етапі.
- Поза специфікацією: збіг глобів `*`, `**`, `?` на таблиці шляхів.
- Поза специфікацією: `MAP_FILES_MAX` рахує прочитані рядки переліку.
- Поза специфікацією: збій чи обрізаний вихід `git` → `unmatched = false` для всіх; збій, обрізаний вихід чи понад межу `grep` → об'єкти з `id:` без позначки, глоби судяться; один рядок налагодження; межа кроків `MAP_MATCH_WORK` і один рядок налагодження.

Мета фази: мод знає, з якими частинами проєкту працюють агенти. Шлях з виклику інструмента веде до об'єкта карти. Ведучий описує об'єкти завдання й називає об'єкт, якого не видно зі шляхів.

What to do:
- `hooks/session/project.ts`: читання файлів `.session-view/` з межею розміру й перевіркою «поза коренем проєкту» до читання: `realpath -m` кореня й файлу через `$.process.run`, порівняння з коренем `$.session.root()`, помилка `LAYOUT_OUTSIDE`. Фаза 7 бере те саме для макета й скриптів.
- `hooks/session/map.ts`:
  - `MapData` — розбір і перевірка (межі файлу й карти завдання, форма `id`, `bind`, `kind`), `MAP_INVALID`;
  - операція `map`: порядок `remove` → `objects` → `links`; помилки 03_04;
  - збіг глобів (`*`, `**`, `?`) і розв'язання `id:<ID>` одним `grep -roE` аргументами списком;
  - «без збігу» за одним `git -C <корінь> ls-files -co --exclude-standard -z` (межа `MAP_FILES_MAX` за прочитаними рядками, обрізаний вихід, межа роботи проходу `MAP_MATCH_WORK`, PERF-02);
  - ревізія об'єкта FNV-1a (31 біт) над канонічним JSON;
  - читання карти проєкту на завантаженні модуля й на кожній операції `map`. Робочу версію файлів додає фаза 7.
- `hooks/session/focus.ts`:
  - шляхи з полів виклику (таблиця 02_14) відносно кореня; шлях поза коренем ігнорується;
  - `Write` — `create`, коли файлу до виклику не було (`$.fs.exists` перед `next(e)`);
  - позначки `ObjectFocus` і `FocusMark`, `outside` ≤ `OUTSIDE_PATHS`, `recent` ≤ `FOCUS_RECENT`;
  - позначки `named` операції `focus`;
  - стан об'єкта: `hot`, `changed`, `read`, `named`, `idle`;
  - відбір показаних об'єктів, `more`, `lit` — для робочого режиму й презентації;
  - групи тек верхнього рівня «з подій», коли карт немає;
  - збіг — через множини (PERF-03).
- `hooks/session/tool.ts`: рядки операцій `map` і `focus` (опис дослівно з 02_01).
- `hooks/register.tsx`: хук `tool.call` фази 2 передає шлях у `focus.ts`; `projectRoot` (STRUCT-03) дає корінь для `project.ts`.
- Тести — `tests/session.map.test.ts`: рядки Verify; `git` і `grep` — підроблені відповіді порту.

Sketch:

    FUNCTION MarksOf(e, agent, stage, maps):                    -- §02_14
        path = relative(root, field(e.tool, e)); IF none OR outside root: RETURN
        kind = KIND[e.tool]                                     -- Write: exists before next(e) ? change : create
        objects = maps.match(path)                              -- set lookups over compiled globs and resolved id:
        IF objects empty: outside[path] += kind; recent += mark(null, path)
        ELSE FOR o IN objects: focus[o] += kind, agent, stage; recent += mark(o, path); o.unmatched = false

Risks:
- `git ls-files` у великому репозиторії. Межу дають `MAP_FILES_MAX` і тайм-аут, а перелік мод бере лише на читанні карти, не на кожному виклику.
- Глоби, написані агентом, можуть бути дорогими. Їх скомпільовано один раз на читання карти; збіг — прохід за сегментами без зворотного перебору.

## Changelog

| Date | Change |
|------|--------|
| 2026-11-30 | Створено: фаза 3 плану PL_SESS |
| 2026-11-30 | Виконано: `hooks/session/project.ts` (файли `.session-view/` з межею й `realpath`), `map.ts` (перевірка, індекс прив'язок, читання карт, `opMap`, ревізія), `focus.ts` (позначки шляхів, `opFocus`, `mapView`), операції `map` і `focus` у `tool.ts`, читання карт у `state.ts`, `root`/`exists` порту; `grep -roE` (файл дістається лише ID своїх якорів) і `git ls-files -z`; тести `tests/session.map.test.ts` |
| 2026-11-30 | Рецензія: `realpath -m` до читання, `grep -roE`, `git ls-files -z`, межа роботи проходу «без збігу» |
| 2026-11-30 | Рецензія раундів 2–3: межа проходу «без збігу» в кроках (`PART_STEPS`, серія `**` — один `**`), вихід об'єкта з усіх груп, об'єкт поза проходом не закінчує його; рядок Verify про збої `git` і `grep` |
