# Представлення сесії — Implementation Plan: фаза 7 — Макет, знімок, довідка й смужка

> **Code:** PL_SESS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-11-30
> **Umbrella:** [PL_SESS](./session_view.plan.md)

### Phase 7 — Макет, знімок, довідка й смужка (`hooks/session/layout.ts`, `snapshot.ts`, `help.ts`, `strip.ts`) [DONE]  {#PL_SESS_P7}

**Depends on:** [Phase 6](./session_view.p06.plan.md#PL_SESS_P6) (через неї — фази 2, 3, 5; лічильник `clients()` порту — фаза 2)
**Implements:**
- [SP_SESS_01_02](./session_view.sp.md#SP_SESS_01_02): `page/session.json`, `.session-view/layout.vis`, `scripts/`.
- [01_10](./session_view.page.sp.md#SP_SESS_01_10).
- [01_16](./session_view.page.sp.md#SP_SESS_01_16).
- [02_07](./session_view.layout.sp.md#SP_SESS_02_07): два рівні помилок у житті модуля, робоча версія файлів, `sectionWarned`.
- [02_08](./session_view.layout.sp.md#SP_SESS_02_08), [02_09](./session_view.layout.sp.md#SP_SESS_02_09), [02_11](./session_view.layout.sp.md#SP_SESS_02_11).
- [02_12](./session_view.page.sp.md#SP_SESS_02_12): `render()`, знімок, попередження бюджету й `budgetWarned`.
- [02_13](./session_view.layout.sp.md#SP_SESS_02_13): читання скриптів, межі, коди `SCRIPT_*`.
- [02_15](./session_view.page.sp.md#SP_SESS_02_15).
- [03_01](./session_view.sp.md#SP_SESS_03_01): `LAYOUT_OUTSIDE`, імена скриптів.
- [03_04](./session_view.layout.sp.md#SP_SESS_03_04), [04_03](./session_view.layout.sp.md#SP_SESS_04_03).
- [DEC_10](./session_view.page_decisions.sp.md#SP_SESS_DEC_10), [DEC_16](./session_view.page_decisions.sp.md#SP_SESS_DEC_16), [DEC_17](./session_view.page_decisions.sp.md#SP_SESS_DEC_17).

**Verify:**
- [SP_SESS_05_05](./session_view.page_checks.sp.md#SP_SESS_05_05):
  - «02_08» — макет із помилкою; без файлу;
  - «02_07» — пошкоджений файл після чинного; пошкоджений файл на завантаженні;
  - «02_12 бюджет карти, що росте»;
  - «03_02 компонента вже немає»;
  - «02_15» — смужка; смужка без сервера.
- [SP_SESS_05_02](./session_view.sp.md#SP_SESS_05_02): «Збій … файлу макета не змінює ведення й виміру» — тест: пошкоджений `layout.vis` і збій читання файлу не змінюють стану ведучого й виміру.
- Поза специфікацією, «Довідка»:
  - кожна частина ≤ `HELP_MAX_CHARS`;
  - `all` понад межу обрізано рядком `… (cut; ask a part)`;
  - невідома частина — `BAD_PART`;
  - `help` і `layout` не оновлюють `keeper.lastCallAt` і `keeper.calls` ([02_01](./session_view.core.sp.md#SP_SESS_02_01)).
- Поза специфікацією: текстовий план за зразком 02_08.
- Поза специфікацією, знімок:
  - незмінний не пишеться;
  - пишеться не частіше `SNAPSHOT_MIN_MS`;
  - за зупиненого сервера не пишеться, але смужка оновлюється.
- Поза специфікацією: `DEFAULT_LAYOUT` у коді дослівно відповідає 02_11 і проходить `checkLayout` без помилок.

Мета фази: агент проєктує макет проєкту й перевіряє його операцією `layout`. Мод тримає чинний макет і готує знімок для сторінки, а смужка в чаті показує етап, прогрес, агентів і стан сторінки.

What to do:
- `hooks/session/layout.ts`:
  - чинний макет за 04_03: `default` або `project(n)`, відлік `rev` у пам'яті модуля;
  - читання `layout.vis`, скриптів секцій `Script` і `map.json` з межами й перевіркою «поза коренем» (`hooks/session/project.ts` фази 3);
  - звірка часу зміни файлів не частіше `LAYOUT_POLL_MS` під час підготовки знімка;
  - два рівні помилок: на завантаженні — секція з помилкою недоступна; після зміни — новий макет діє лише без помилок (DEC_16);
  - операція `layout` з виходами 02_08 і текстовим планом; як і `help`, вона не оновлює `keeper.lastCallAt` і `keeper.calls`;
  - `DEFAULT_LAYOUT` дослівно.
- `hooks/session/help.ts`: частини 02_09, зібрані з коду (словник, каталог, константи), і тексти рекомендацій і прикладів макетів для видів проєктів (DEC_17).
- `hooks/session/snapshot.ts`:
  - `render()` 02_12 на готових частинах фази 6: `sessionDraw` (`session/viewdata.ts`) один раз на знімок, `renderSection` (`session/expand.ts`) на секцію з шириною `sectionWidths`, бюджет — з `SectionDrawing.budget` (`sectionBudget`); смужка — завжди; знімок — лише коли сервер `starting` чи `running`; секції, видимі в `mode`; `kind` — `svg`, `control`, `script` чи `error`;
  - попередження бюджету: у відповіді `layout` — завжди; пізніше — один раз на перетин, через `budgetWarned`;
  - `sectionWarned`: рядки `warning:` додаються до наступної відповіді `session_view`;
  - запис `page/session.json` записувачем `PageSnapshot` з модуля ядра `hooks/snapshotfile.ts`, не частіше `SNAPSHOT_MIN_MS`;
  - `alt` секції (01_10) — текстова альтернатива розгорнутого дерева ([SP_VIS_02_10](./visual.draw.sp.md#SP_VIS_02_10)); для компонентів класу `session` `draw/alt.ts` дістає власні альтернативи (рецензія фази 6).
- `hooks/snapshotfile.ts` (ядро): механіка запису знімка з `places/page.ts` переходить сюди функцією над шляхом, твірником тіла й власним станом черги — `seq` з голови файлу, незмінне тіло не пишеться, один запис у польоті й один у черзі. Стан сервера, `PaneState` і `snapshotOf` лишаються в `places/page.ts`. `places/page.ts` і `session/snapshot.ts` беруть механіку звідси, бо `session/` не імпортує значень із `places/`, а ядро — з `places/`. Тести сторінки SP_VIS лишаються зеленими.
- `hooks/session/strip.ts`: рядок 01_16 — поля `Page.strip` за порядком, стан сторінки завжди останнім, скорочення з кінця полів. Стан сторінки — з лічильника `clients()` (фаза 2) і стану сервера.
- `hooks/session/tool.ts`: рядки операцій `layout` і `help`; рядки `warning:` у відповідях усіх операцій.
- `hooks/register.tsx`:
  - `ui.render` `{ component: 'AbovePrompt' }` → рядок смужки з посиланням на адресу сторінки, як панель SP_VIS;
  - `render()` після змін стану й зміни стану сервера — через `$` хука `session.start` ([пункт 121](../.dev_flow/skills/claude-code/plugin-hooks-ui.md#p121)).
- Тести:
  - `tests/session.snapshot.test.ts` — знімок, бюджет, смужка;
  - `tests/session.layout.test.ts` (доповнити) — чинний макет, `layout`, `help`.
- Смужку `AbovePrompt` перевірити наживо в терміналі — пробою з частиною, увімкненою лише для неї, як у фазі 1. Перевірка у VS Code — у фазі 8: там сесії щоденні, а частина до фази 8 вимкнена ([DEC_01](./session_view.plan.md#PL_SESS_DEC_01)). Знахідки — у навичку `claude-code/plugin-hooks-ui`.

Sketch:

    FUNCTION OpLayout():                                         -- §02_08
        files = readProjectFiles(layout.vis, scripts, map.json)  -- limits, LAYOUT_OUTSIDE
        IF no layout.vis: RETURN ok(no project layout) + textPlan(DEFAULT_LAYOUT) + hint
        checked = checkLayout(files.layout, files.scripts)
        IF checked has errors of any level: RETURN refused(LAYOUT_INVALID, errors ≤ MAX_REPORTED, active stays)
        IF same as active: RETURN unchanged + textPlan
        drawn = render both modes with current data              -- budget for every section
        active = project(rev + 1); sectionWarned = []; snapshotDue = true
        RETURN ok(project rev, k sections) + warnings(budget, map) + textPlan

Risks:
- Смужку хост перемальовує приблизно раз на 0,8 с у VS Code ([C_SESS 1.2](./session_view.concept.md#C_SESS_01_02)); у терміналі поведінку не перевірено.
- Малювання всіх секцій на кожен знімок. Ритм `SNAPSHOT_MIN_MS` і незмінний знімок без запису тримають ціну; заміри — фаза 6.

## Changelog

| Date | Change |
|------|--------|
| 2026-11-30 | Створено: фаза 7 плану PL_SESS |
| 2026-11-30 | Фаза 6: `render()` спирається на `sessionDraw`, `renderSection`, `sectionWidths` і лічбу бюджету `SectionDrawing.budget` |
| 2026-11-30 | Виконано. Відхилення від What to do (рішення агента): переходи чинного макета, `opLayout` і `render()` — у новому `hooks/session/render.ts`, бо `layout.ts` імпортував би малювання знімка (цикл); `snapshot.ts` — чисте складання знімка; `layout.ts` — `DEFAULT_LAYOUT`, `LayoutMemory`, параметри `Page`, перелік скриптів. Тести чинного макета, `layout` і `help` — у новому `tests/session.snapshot.test.ts` замість доповнення `session.layout.test.ts`. Уточнення реалізації — SP_SESS_02_12 «Уточнення реалізації (фаза 7)» |
| 2026-11-30 | Рецензія раунд 1 (WARNINGS, 0 `must`, 7 `should`, 8 `prefer`) — усе виправлено: причина недоступної секції й код нечитного скрипта, альтернатива `NoteFeed` з тим самим добором нотаток, що й малюнок, перевірка скасування перед записом `layout`, посилання смужки готує `render()`, імена в `budgetWarned`, ключ тестів, перевірка 05_02 зі збоєм читання; таймер `render()`, черга запису, спільні літерали, ширини презентації. Смужку наживо в терміналі перевірено (Verify) |
