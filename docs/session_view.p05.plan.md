# Представлення сесії — Implementation Plan: фаза 5 — Мова макета в нотації C_VIS

> **Code:** PL_SESS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-11-30
> **Umbrella:** [PL_SESS](./session_view.plan.md)

### Phase 5 — Мова макета в нотації C_VIS (`hooks/notation/`, `hooks/session/layout.ts`, `catalog.ts`) [DONE]  {#PL_SESS_P5}

**Depends on:** [Phase 1](./session_view.p01.plan.md#PL_SESS_P1) — типи стану для каталогу джерел
**Implements:**
- [SP_SESS_01_11](./session_view.layout.sp.md#SP_SESS_01_11): `Page`, `Section`, `Row` верхнього рівня — сигнатури й перевірка.
- [01_12](./session_view.layout.sp.md#SP_SESS_01_12): лексика й перевірка шляхів і шаблонів.
- [01_13](./session_view.layout.sp.md#SP_SESS_01_13): каталог джерел як схема типів.
- [01_14](./session_view.layout.sp.md#SP_SESS_01_14): сигнатури компонентів класу `session`.
- [02_07](./session_view.layout.sp.md#SP_SESS_02_07): пункти 1–5 і рівні помилок — структурна чи секції.
- [02_16](./session_view.page.sp.md#SP_SESS_02_16): рядки «Словник», «Розбір і перевірка», «`show`».
- [03_02](./session_view.sp.md#SP_SESS_03_02) (сумісність словника), [03_04](./session_view.layout.sp.md#SP_SESS_03_04) (коди макета й `layout-only`), [DEC_09](./session_view.page_decisions.sp.md#SP_SESS_DEC_09).

**Verify:**
- [SP_SESS_05_05](./session_view.page_checks.sp.md#SP_SESS_05_05), рядки «02_07»:
  - шлях і шаблон — перевірка, без даних;
  - невідомий шлях;
  - несумісний тип;
  - відносний шлях поза шаблоном;
  - шлях у `show`;
  - компонент представлення в `show`.
- Поза специфікацією: структурні коди `NOT_A_PAGE`, `SECTION_NAME`, `SECTION_PLACE`, `TOO_MANY`, а також `FORM_IN_LAYOUT`, `PATH_FOR_COMPONENT`, `TEMPLATE_NOT_LIST` — по тесту з рівнем помилки.
- Поза специфікацією: інструкція, на яку посилається лише `_template`, не `orphan`.
- Поза специфікацією, без змін у `show`:
  - рядки SP_VIS §05_01–05_04 лишаються зеленими;
  - `TOOL_TEXT` `show` той самий байт у байт;
  - SVG описів проби до й після фази однаковий;
  - з вимкненою частиною `Page` у `show` — `unknown-component`, як зараз.

Мета фази: макет — програма тієї самої нотації C_VIS зі шляхами в стан і шаблонами списків. Перевірка за каталогом ловить помилку до того, як людина відкриє сторінку.

What to do:
- `hooks/notation/lex.ts`: у режимі `layout` — токени шляху `$/сегмент/…` і `$сегмент/…`, ідентифікатор помічника `_template`. Інші `$`-форми й `@` — `unsupported-syntax`, як зараз.
- `hooks/notation/parse.ts`: параметр режиму; вираз шляху (новий вид `Expr`); виклик `_template(шлях, ім'я)`. Другий аргумент — ім'я інструкції, розгортання його не підставляє.
- `hooks/notation/vocab.ts`:
  - клас `session` у `ComponentClass`;
  - рядки `Page`, `Section` і компонентів 01_14 з позначкою «лише макет»;
  - словник режиму `layout`: словник C_VIS разом із класом `session`, `Page` і `Section`, без компонентів форм.
- `hooks/notation/validate.ts`:
  - `ValidateOptions.mode` (`show` | `layout`) і `ValidateOptions.paths`: перевірник шляху за типом аргументу; інтерфейс — у нотації, реалізацію дає `session/`;
  - `ValidateOptions.sessionOn`;
  - у `show`: шлях і `_template` → `unsupported-syntax` (з підказкою про макет, коли частину ввімкнено); компонент «лише макет» → `layout-only`, а з вимкненою частиною — `unknown-component`;
  - `orphan` не рахує інструкцій, на які посилається лише `_template`.
- `hooks/session/catalog.ts`:
  - каталог ViewData 01_13 як дані: джерело → поле → тип;
  - перевірник шляхів: абсолютний від кореня, відносний від елемента найближчого шаблону, сумісність за таблицею 02_07 п. 4;
  - `UNKNOWN_PATH` з полями найглибшого відомого рівня.
- `hooks/session/layout.ts`:
  - `checkLayout(source)`: розбір у режимі `layout`, структура (`root` — `Page`, місце й імена секцій, `MAX_SECTIONS`, `MAX_SCRIPTS`);
  - помилки з ім'ям секції й рівнем; коди 03_04.

  Читання файлів і чинний макет — фаза 7.
- `hooks/errors.ts`: код `layout-only` у переліку кодів нотації.
- Тести — `tests/session.layout.test.ts`: рядки Verify; `tests/notation.test.ts` без змін очікувань.
- Docs sync фази:
  - `visual.notation.sp.md` §01_06, §02_03–02_05 — точні рядки змін;
  - `visual.sp.md` §01_02 — новий код. Правка цієї парасольки — спершу її поділ (беклог PL_VIS «Поділ парасольки SP_VIS»).

Sketch:

    FUNCTION CheckLayout(source):                              -- §02_07
        program = parse(prepare(source), { mode: layout })
        IF parse errors: RETURN structural(errors)
        structure = checkPage(program)                         -- NOT_A_PAGE, SECTION_PLACE, SECTION_NAME, TOO_MANY
        FOR section IN program.sections:
            v = validate(section.body, LAYOUT_VOCAB, { mode: layout, paths: catalog.check })
            section.errors = v.errors (with section name, level: section)
        RETURN { structural: structure.errors, sections }

Risks:
- Зміна лексики може змінити `show`. Тому Verify порівнює `TOOL_TEXT`, SVG описів проби й усі рядки SP_VIS, а `$` усередині рядків лишається текстом.
- Сигнатури компонентів класу `session` стоять у словнику раніше за їхні малювальники (фаза 6). До фази 6 макет із ними проходить перевірку, але не малюється; частина до фази 8 вимкнена.

## Changelog

| Date | Change |
|------|--------|
| 2026-11-30 | Створено: фаза 5 плану PL_SESS |
| 2026-11-30 | Виконано. Відхилення від тексту фази (рішення агента; SP_SESS 02_07 «Уточнення реалізації», SP_VIS §02_05): шлях чи шаблон, що не підходить, лишає своє місце без каскаду `null-required`; власні перевірки компонентів і бюджет у режимі `layout` — після розгортання (фаза 6); помилки власних аргументів `Page` і `Row` верхнього рівня — структурні; `weight` поза 1–4 — попередження; `ToolContext.sessionOn` для `show` і `export`; у `hooks/errors.ts` переліку кодів немає — коментар про `layout-only` і коди SP_SESS_03_04. Перший крок — поділ парасольки SP_VIS (беклог PL_VIS). Тести — `tests/session.layout.test.ts` (два постійні, complex); разові — `show` без змін проти HEAD (`TOOL_TEXT` байт у байт, проблеми, дерево й SVG описів проби та випадків OpenUI з частиною вимкненою й увімкненою), синтаксис і компоненти макета в `show` |
