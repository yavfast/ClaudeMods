# Представлення сесії — специфікація сторінки, макета й карти

> **Code:** SP_SESS (дочірній файл набору)
> **Status:** draft
> **Created:** 2026-11-30
> **Updated:** 2026-11-30
> **Umbrella:** [SP_SESS](./session_view.sp.md)
> **Concept:** [сторінка й макет C_SESS](./session_view.page.concept.md)
>
> Знімок для сторінки, макет і його мова зі шляхами в стані й шаблонами списків, каталог джерел даних, компоненти представлення, карта проєкту й завдання, фокус зі шляхів, смужка над полем вводу. Операції `layout`, `help` і `map` інструмента `session_view`, типовий макет, малювання секцій, інтерфейс скриптів секцій, зміни сервера й сторінки SP_VIS. Стан і вимір — у [ядрі](./session_view.core.sp.md), запити зі сторінки — у [взаємодії](./session_view.interaction.sp.md).

## Contents

- [01. Data Structures](#01-data-structures) — знімок, макет, шляхи й шаблони, каталог джерел, компоненти, карта, смужка
- [02. Contracts](#02-contracts) — мова макета, `layout`, `help`, `map`, типовий макет, малювання й знімок, скрипти, фокус, смужка, зміни SP_VIS
- [03. Validation Rules](#03-validation-rules) — коди макета, карти й довідки
- [04. State Transitions](#04-state-transitions) — чинний макет
- [05. Verification](#05-verification) — функціональні перевірки
- [Design Decisions](#design-decisions) — DEC_08–DEC_12, DEC_16–DEC_18
- [Changelog](#changelog)

## 01. Data Structures

### 01_10. SessionSnapshot — `page/session.json`  {#SP_SESS_01_10}

Знімок, який сервер віддає сторінці подією `session` ([02_16](#SP_SESS_02_16)). Пишеться за правилами `PageSnapshot` ([SP_VIS_01_12](./visual.places.sp.md#SP_VIS_01_12)): атомарно, `seq` на завантаженні — наявний + 1, один запис у польоті й один у черзі, незмінний не пишеться.

| Поле | Тип | Опис |
|------|-----|------|
| `seq` | int | номер знімка |
| `at` | Time | час знімка |
| `mode`, `level` | Mode, Level | режим і рівень сесії |
| `lang` | `en \| uk` | мова підписів мода (`Page.lang`) |
| `accent`, `density` | рядки | з `Page` |
| `labels` | `Record<string, string>` | підписи хрому й елементів керування мовою `lang` |
| `layout` | `{ source: default \| project, rev: int, error: string \| null }` | чинний макет; `error` — чому файл проєкту чи його нова версія не діє (робочий режим показує) |
| `rows` | `SnapRow[]` | рядки сітки в порядку макета; лише секції, видимі в режимі `mode` |
| `data` | ViewData | дані джерел ([01_13](#SP_SESS_01_13)) для елементів керування, карток і скриптів |
| `requests` | `RequestView[]` | останні `REQUESTS_SHOWN` запитів ([01_18](./session_view.interaction.sp.md#SP_SESS_01_18)) |
| `strip` | string | той самий рядок, що й смужка в чаті |

**SnapRow:** `{ sections: SnapSection[] }`. **SnapSection:**

| Поле | Тип | Опис |
|------|-----|------|
| `name` | string | ім'я секції |
| `title` | `string \| null` | підпис секції |
| `weight` | number | частка ширини в рядку |
| `kind` | `svg \| control \| script \| error` | що вставляє сторінка |
| `svg` | `string \| null` | SVG мода для `svg`; `viewBox` на ширину секції |
| `alt` | string | текстова альтернатива ([SP_VIS_02_10](./visual.draw.sp.md#SP_VIS_02_10)) |
| `control` | `offers \| requests \| null` | елемент керування, який сторінка малює сама ([DEC_08](#SP_SESS_DEC_08)) |
| `script` | `{ name: string, text: string, height: int } \| null` | скрипт секції |
| `error` | `string \| null` | причина для `error`: збій розгортання чи малювання або недоступна секція ([02_07](#SP_SESS_02_07)); у презентації секція з `error` не показана |
| `warnings` | `string[]` | попередження секції (робочий режим) |

### 01_11. Макет  {#SP_SESS_01_11}

Макет — програма нотації C_VIS ([SP_VIS_01_05](./visual.notation.sp.md#SP_VIS_01_05)), розібрана в режимі макета ([02_07](#SP_SESS_02_07)), з входом `root = Page(…)`.

| Компонент | Аргументи | Опис |
|-----------|-----------|------|
| `Page` | `rows: list<comp<Row\|Section>>`, `lang?: enum(en\|uk) = en`, `accent?: enum(blue\|green\|violet\|orange\|teal\|gray) = blue`, `density?: enum(comfortable\|compact) = comfortable`, `strip?: list<enum(stage\|progress\|agents\|focus\|time)> = [stage, progress, agents, focus]` | сторінка; лише як `root` |
| `Section` | `name: string`, `body: comp<…>`, `title?: string`, `show?: enum(both\|presentation\|working) = both`, `weight?: number = 1` | секція; лише в `Page.rows` або в `Row` на верхньому рівні |
| `Row` | `children` | на верхньому рівні — лише `Section`, ділить ширину за `weight`; у тілі секції — звичайний `Row` C_VIS |

`Section.name` — `[a-z][a-z0-9-]*`, ≤ 32, унікальне. `weight` — від 1 до 4. Тіло секції — будь-який компонент C_VIS, крім `Form`, `Field`, `Select`, `Choices`, `Page`, `Section` (взаємодія — лише через запити представлення), або компонент представлення ([01_14](#SP_SESS_01_14)). Ширина секції — `PAGE_WIDTH × weight / Σweight` рядка мінус проміжки по 24 одиниці.

**Підписи мода** (`lang`): назви компонентів представлення, станів етапу й агента, хрому сторінки, елементів керування, слова підсумку часу. Таблиця підписів — у коді, по рядку на мову. Текст ведучого й оповідача мод не перекладає.

### 01_12. Шляхи й шаблони  {#SP_SESS_01_12}

Розширення нотації, що діє лише в режимі макета ([DEC_09](#SP_SESS_DEC_09)):

| Вираз | Форма | Значення |
|-------|-------|----------|
| абсолютний шлях | `$/` сегмент (`/` сегмент)* | значення в `ViewData` від кореня: `$/task/title`, `$/stages/0/title`, `$/metrics/tokens` |
| відносний шлях | `$` сегмент (`/` сегмент)* | значення відносно елемента найближчого шаблону: `$title`, `$attempt` |
| шаблон списку | `_template(<абсолютний чи відносний шлях>, <ім'я інструкції>)` | список: вираз інструкції-рядка, обчислений для кожного елемента списку за шляхом |

Сегмент — `[a-zA-Z_][a-zA-Z0-9_]*` або індекс `[0-9]+`. Виразів, операторів, викликів функцій і доступу до батька в шляху немає. Шаблони можна вкладати: відносний шлях бере найближчий елемент. Інструкцію з відносним шляхом можна використати лише як рядок шаблону. Другий аргумент `_template` — ім'я інструкції, а не посилання: розгортання його не підставляє, а інструкція рядка, на яку посилається лише шаблон, не вважається `orphan` ([SP_VIS_02_05](./visual.notation.sp.md#SP_VIS_02_05)). Приклад:

```
stagesTable = Section("table", Table(["Етап", "Стан", "Спроба"], _template($/stages, stageRow)), "Етапи", "working")
stageRow = [$title, $status, $attempt]
```

У `show` (візуалізації C_VIS) шляхи й `_template` лишаються поза підмножиною: `unsupported-syntax`; коли частину ввімкнено, з підказкою `paths and _template work only in the session layout`. Опис `show` (`TOOL_TEXT`) не змінюється ([02_16](#SP_SESS_02_16)).

### 01_13. Каталог джерел даних — ViewData  {#SP_SESS_01_13}

Мод будує `ViewData` зі стану ([01_06](./session_view.core.sp.md#SP_SESS_01_06), [01_07](./session_view.core.sp.md#SP_SESS_01_07), [01_18](./session_view.interaction.sp.md#SP_SESS_01_18)) на кожен знімок. Каталог — одне джерело для перевірки шляхів, довідки й побудови даних. Типи полів: `string`, `int`, `number`, `bool`, `duration`, `time`, `enum(…)`, `list<…>`, запис; значення може бути `null`, де вказано `?`.

| Джерело | Поля |
|---------|------|
| `task` | `title`, `goal?`, `progress?: int` (0–100), `elapsed: duration`, `summary` (словесний підсумок часу), `source: enum(keeper\|events\|planmode\|none)` |
| `stages` | список `StageView`: `id`, `n: int`, `title`, `goal?`, `status: enum(planned\|running\|done\|skipped\|failed)`, `tone: enum(normal\|active\|done\|muted\|error)`, `sign` (знак стану), `attempt: int`, `attempts: int`, `reason?` (причина поточної спроби), `accepted: bool` (поточна спроба), `acceptedBy: enum(person\|script)?`, `acceptable: bool`, `from: enum(keeper\|narrator)`, `earlierPlan: bool`, `time: duration`, `tokens: int`, `tokensMain: int`, `tokensSub: int`, `tools: int` (разом за спробами), `attemptList: list<AttemptView>`, `items: list<{text, status: enum(open\|closed), by: enum(keeper\|tasklist\|agent), agent?: string (колір агента), time?: duration, tokens?: int}>`, `notes: list<NoteView>` |
| `current` | `StageView?` — етап, що виконується |
| `notes` | список `NoteView`: `id`, `stage?`, `stageTitle?`, `text` (у презентації — переказ, коли він є), `original`, `by: enum(keeper\|narrator)`, `at: time`, `age: duration` |
| `agents` | список `AgentView` у порядку дерева: `id`, `parent?`, `depth: int`, `type`, `description`, `status: enum(running\|waiting\|done\|failed\|stopped)`, `tone`, `color` (колір CSS), `time: duration`, `tokens: int`, `tools: int`, `stage?` |
| `metrics` | `time: duration` (від `task.startedAt`), `work: duration`, `person: duration`, `tokens: int`, `tokensIn: int`, `tokensOut: int`, `cacheRead: int`, `cacheWrite: int`, `tools: int`, `agents: int`, `running: int`, `perMinute: list<{at: time, tokens: int, tools: int}>`, `toolKinds: list<{name, count: int}>` |
| `activity` | `line`, `summary`, `waiting: bool`, `kind: enum(work\|person\|gap)` |
| `map` | `objects: list<ObjectView>` (лише показані, [02_14](#SP_SESS_02_14)), `links: list<{from, to, kind, lit: bool}>`, `outside: list<{path, reads: int, changes: int}>`, `fromEvents: bool` |
| `offers` | список `OfferView` ([01_17](./session_view.interaction.sp.md#SP_SESS_01_17)) |
| `requests` | список `RequestView` ([01_18](./session_view.interaction.sp.md#SP_SESS_01_18)) |
| `view` | `mode`, `level`, `lang` |

`AttemptView`: `n: int`, `status: enum(running\|done\|skipped\|failed)`, `reason?`, `accepted: bool`, `acceptedBy: enum(person\|script)?`, `startedAt: time`, `endedAt: time?`, `time: duration`, `tokens: int`, `tools: int`. Прийнята спроба 1 лишається в `attemptList`, коли етап повернуто ([C_SESS 3.9](./session_view.core.concept.md#C_SESS_03_09)); `Timeline(kind: stages)` малює спроби з `startedAt` і `endedAt`.

`ObjectView`: `id`, `rev: int` ([ревізія об'єкта](./session_view.interaction.sp.md#SP_SESS_01_19)), `name`, `kind`, `about?`, `state: enum(hot|changed|read|named|idle)`, `tone`, `reads: int`, `changes: int`, `agents: list<string>` (кольори агентів), `more: int` (зв'язки з непоказаними), `binding: list<string>` (прив'язки; лише в робочому режимі, інакше порожньо), `unmatched: bool` ([01_15](#SP_SESS_01_15); у презентації завжди `false`). `tone` виводить мод: етап `running` → `active`, `done` → `done`, `failed` → `error`, `skipped` → `muted`, `planned` → `normal`; об'єкт `hot` → `active`, `changed` → `done`, `idle` → `muted`.

### 01_14. Компоненти представлення  {#SP_SESS_01_14}

Клас `session` словника, лише в режимі макета. У `show` — помилка нотації `layout-only` ([02_16](#SP_SESS_02_16)).

| Компонент | Аргументи | Що малює |
|-----------|-----------|----------|
| `TaskHeader` | `progress?: bool = true`, `time?: bool = true` | назва й мета завдання, смуга прогресу, час; у презентації замість часу — словесний підсумок; позначка «з подій» чи «з плану агента» за `task.source` |
| `StageBand` | `stages?: data<list<StageView>>` (без аргументу — `$/stages`; заповнює лише шлях) | смуга етапів за граматикою нижче |
| `NowLine` | — | рядок «зараз» (`activity.line`), вік останньої нотатки, коли агенти працюють |
| `AgentTree` | `collapse?: int = 6` | дерево агентів кольорами агентів; гілки, глибші за `collapse` вузлів одного батька, згорнуто до «ще N» |
| `NoteFeed` | `limit?: int = 8`, `scope?: enum(current\|all) = current` | стрічка нотаток: найновіші вгорі; позначка автора в робочому режимі |
| `ObjectMap` | `direction?: enum(right\|down) = right`, `scope?: enum(session\|stage) = session` | карта об'єктів ([02_14](#SP_SESS_02_14)); `stage` — лише об'єкти з позначками поточної спроби етапу, що виконується |
| `Timeline` | `kind?: enum(activity\|stages\|focus) = activity` | шкала часу: інтервали активності, спроби етапів або позначки фокусу |
| `Metrics` | `kind?: enum(basic\|tokens\|tools) = basic` | плитки: час роботи, токени, виклики, агенти; `tokens` — розподіл токенів і графік за хвилинами; `tools` — розподіл викликів за видом |
| `Offers` | — | елемент керування сторінки: відкриті пропозиції й діалоги ([02_12](#SP_SESS_02_12)) |
| `RequestBox` | — | елемент керування сторінки: вільне повідомлення агентові (рівень `full`) і стан запитів |
| `Script` | `name: string` (`[a-z][a-z0-9-]*`, ≤ 32), `height?: int = 240` | секція скрипта `.session-view/scripts/<name>.js`; ім'я не за формою — `SCRIPT_NAME` |

**Граматика смуги етапів** ([C_SESS 3.3](./session_view.page.concept.md#C_SESS_03_03), M4). Етапи стоять рівним кроком: крок означає лише порядок. Номер — у кожному етапі. Фокус щонайбільше один — етап `running` (тон `active`), решта нейтральні; без такого етапу фокусу немає. Стан показує знак, а не лише колір: `○` заплановано, `●` виконується, `✓` виконано, `✔` прийнято, `↷` пропущено, `✕` невдало. Спроба `n ≥ 2` — підпис «спроба n» під назвою. Етап з `acceptable = true` несе дію «прийняти» ([01_19](./session_view.interaction.sp.md#SP_SESS_01_19)).

**Згортання.** Смуга має щонайбільше `STAGE_BAND_MAX` блоків. Етапів не більше — кожен етап є блоком. Більше — опорний етап (`running`, інакше перший `planned`, інакше останній) стоїть окремо, усі етапи перед ним згорнуто в один блок `×k` зі знаком найгіршого стану серед них (`✕` > `↷` > `○` > `✓` > `✔`) і дією «розгорнути», за опорним ідуть наступні етапи по одному, а решта — блок `+m`. Приклади: 10 етапів, опорний 7 → `✓ ×6 · 7 · 8 · 9 · 10` (5 блоків); 20 етапів, опорний 3 → `✓ ×2 · 3 · 4 · 5 · 6 · 7 · +13` (7 блоків). Етапи попереднього плану (`earlierPlan`) — у робочому режимі окремим блоком «з попереднього плану» поза лічбою.

**Кольори агентів:** вісім кольорів серій палітри теми C_VIS ([SP_VIS_01_08](./visual.draw.sp.md#SP_VIS_01_08)), світлої й темної; `main` — перший.

### 01_15. Карта — `MapData`  {#SP_SESS_01_15}

Карта проєкту — файл `.session-view/map.json`; карта завдання — `taskMap` стану ([01_06](./session_view.core.sp.md#SP_SESS_01_06)). Форма одна ([DEC_12](#SP_SESS_DEC_12)):

| Поле | Тип | Required | Обмеження |
|------|-----|----------|-----------|
| `version` | int | лише у файлі | 1 |
| `objects` | `MapObject[]` | так | у файлі ≤ `MAX_MAP_OBJECTS`, у карті завдання ≤ `MAX_TASK_OBJECTS`; понад межу файл — `MAP_INVALID`, операція `map` — `LIMIT` |
| `links` | `MapLink[]` | так | у файлі ≤ `MAX_MAP_LINKS`, у карті завдання ≤ `MAX_TASK_LINKS` |

**MapObject:** `id` ObjectId; `name` string ≤ 60 (для людини поза задачею); `kind` `component | module | document | entity | system | other`; `about?` string ≤ `ABOUT_MAX`; `bind?` string[] ≤ 10, кожна ≤ 200. **MapLink:** `from`, `to` ObjectId; `kind` `dependsOn | uses | creates | refines | partOf`.

**Прив'язка** — глоб шляху відносно кореня проєкту (`*` — будь-що, крім `/`; `**` — будь-які теки; `?` — один символ) або `id:<ID>`, де `<ID>` — `[A-Za-z][A-Za-z0-9_]*`, ≤ 80: документ, що має якір `{#<ID>}` чи `{#<ID>_…}` у `docs/**/*.md`. `id:` мод розв'язує в шляхи файлів на кожному читанні карти одним процесом `grep` з аргументами списком, без оболонки, у корені проєкту: `grep -roE --include=*.md -e '\{#(<ID1>|<ID2>…)(_[A-Za-z0-9_]+)?\}' docs`. Ключ `-o` друкує кожен якір з його файлом, тож файл дістається лише тим ID, чиї якорі він має (`-l` назвав би файл без ID); прочитані рядки обмежено `MAP_FILES_MAX`. ID без файлу — прив'язка без збігу. Збій процесу, вихід, який хост обрізав, чи рядків понад межу — відповіді немає: рядок у журнал налагодження, жодна прив'язка `id:` на цьому читанні не збігається, а об'єкт з прив'язкою `id:` позначки «без збігу» не дістає (частина відповіді позначила б ID, до яких `grep` не дійшов).

**Без збігу** (`unmatched`). На тому самому читанні карти мод бере перелік файлів проєкту одним процесом `git -C <корінь> ls-files -co --exclude-standard -z` (`-z`: шлях з не-ASCII символами git не бере в лапки з екрануванням, тож він збігається з прив'язкою). Кожен процес читання карти має межу часу `MAP_RUN_MS`. Перелік мод бере, лише коли хоч один об'єкт має глоб шляху. Прохід «без збігу» бере кожен файл переліку один раз і перевіряє лише глоби об'єктів, що ще не збіглися: об'єкт, що збігся, виходить з усіх груп глобів. Межа — кроки перевірок, а не їх кількість (ціна однієї перевірки залежить від довжини глобу й шляху): понад `MAP_MATCH_WORK` кроків позначку вимкнено для всіх об'єктів з рядком у журнал налагодження. Глоб, що не закінчується на `**`, перевіряється спершу на останньому сегменті шляху; серія `**` поспіль — один `**` (збігаються ті самі шляхи). Об'єкт поза проходом (його `id:` не розв'язано) прохід не закінчує. Об'єкт без збігу — той, що має прив'язки, і жодна не збігається з файлом переліку чи не розв'язалась у документ. Перелік довший за `MAP_FILES_MAX` рядків, обрізаний хостом, не git-репозиторій чи збій процесу — `unmatched = false` для всіх об'єктів і рядок у журнал налагодження. Позначка фокусу на об'єкті ([02_14](#SP_SESS_02_14)) знімає `unmatched` до наступного читання карти: шлях сесії вже збігся з прив'язкою, тож файл створено після читання.

`id` об'єктів карти завдання не збігаються з `id` карти проєкту. Зв'язки карти завдання можуть з'єднувати об'єкти обох карт. Карта завдання змінює лише свої об'єкти; об'єкт проєкту ведучий змінює правкою файлу.

### 01_16. Смужка  {#SP_SESS_01_16}

Рядок компонента `AbovePrompt` хоста над полем вводу, ≤ `STRIP_MAX` символів. Поля — з `Page.strip` за порядком; стан сторінки — завжди останнім.

| Поле | Текст (`uk`) | Коли порожнє |
|------|--------------|--------------|
| `stage` | `Етап 3/7` (номер етапу `running` / N) або назва останнього завершеного | без плану |
| `progress` | `62 %` | прогрес `null` |
| `agents` | `агенти: 2` (вузли `running`) | 0 |
| `focus` | `фокус: <назва>` — найсвіжіший `hot` об'єкт | немає `hot` |
| `time` | словесний підсумок часу | — |
| стан сторінки | `сторінка ●` (`clients ≥ 1`), `сторінка ○` (сервер працює, вкладок немає), `сторінка недоступна` (сервер `failed`), `сторінка: /visual page` (сервер зупинено) | — |

Поля розділено ` · `. Довший рядок мод скорочує з кінця полів, але стан сторінки лишає. Рядок несе посилання на адресу сторінки, як панель SP_VIS ([SP_VIS_02_13](./visual.places.sp.md#SP_VIS_02_13)).

## 02. Contracts

### 02_07. Мова макета: розбір і перевірка  {#SP_SESS_02_07}

Розбір і перевірка — ті самі модулі нотації C_VIS з параметром режиму `layout` ([SP_VIS_02_03](./visual.notation.sp.md#SP_VIS_02_03)–[02_05](./visual.notation.sp.md#SP_VIS_02_05)). Відмінності режиму макета:

1. Лексика приймає `$/…` і `$…` як вирази шляху, а `_template` — як виклик помічника. Інші `$`-форми й `@` лишаються `unsupported-syntax`.
2. Словник — словник C_VIS разом із класом `session` ([01_14](#SP_SESS_01_14)), `Page` і `Section`, без компонентів форм.
3. Перевірка структури: `root` — `Page`; верхній рівень `rows` — лише `Section` і `Row` з `Section`; імена секцій унікальні; `Section` ніде, крім верхнього рівня; ≤ `MAX_SECTIONS` секцій, ≤ `MAX_SCRIPTS` скриптів.
4. Перевірка шляхів — за каталогом ([01_13](#SP_SESS_01_13)) за типами, без даних:

| Аргумент | Сумісні поля |
|----------|--------------|
| `string` | `string`, `int`, `number`, `bool`, `duration`, `time`, `enum` — мод форматує ([нижче](#SP_SESS_02_12)) |
| `number` | `int`, `number`, `duration` (мілісекунди) |
| `bool` | `bool` |
| `enum(…)` | `enum`, усі значення якого є серед значень аргументу (наприклад, `tone` у `Node.tone`) |
| `list<T>` | список, елементи якого сумісні з `T`, або `_template` з рядком, сумісним з `T` |
| `comp<…>`, `slots`, `block` | шлях не дозволено — `PATH_FOR_COMPONENT` |

5. Помилка секції несе ім'я секції (`statement` — ім'я інструкції, `path` — шлях аргументу за [SP_VIS_01_02](./visual.sp.md#SP_VIS_01_02)). Невідомий шлях — `UNKNOWN_PATH`, підказка перелічує поля найглибшого відомого рівня.

**Два рівні помилок** ([03_04](#SP_SESS_03_04), стовпець «Рівень»). Структурна помилка (розбір, `root`, місце й імена секцій, кількість, розмір і місце файлу) робить макет несправним завжди. Помилка секції (шлях, тип, невідомий компонент чи аргумент, форма, скрипт) стосується однієї секції.

- **Файл, змінений за життя модуля** — операцією `layout` чи робочою версією, — стає чинним лише без жодної помилки. Інакше чинний макет лишається ([DEC_16](#SP_SESS_DEC_16)): `layout` відмовляє (`LAYOUT_INVALID`), робоча версія пише причину в `layout.error` знімка.
- **Файл, прочитаний на завантаженні модуля**, стає чинним, коли структурних помилок немає. Секція з помилкою тоді недоступна: `kind error` з «недоступно: <причина>» у робочому режимі, прихована в презентації. Наступна відповідь `session_view` несе один рядок `warning: <секція>: unavailable — <code>` на кожну таку секцію, якої ще немає в `sectionWarned` ([01_06](./session_view.core.sp.md#SP_SESS_01_06)). Так макет, написаний для старої версії словника, діє далі ([03_02](./session_view.sp.md#SP_SESS_03_02)). Зі структурною помилкою — типовий макет і `layout.error` ([C_SESS 3.9](./session_view.core.concept.md#C_SESS_03_09)).

Нова чинна версія макета очищає `sectionWarned`.

**Уточнення реалізації** (фаза 5 PL_SESS, рішення агента; `session/layout.ts`, `session/catalog.ts`):

- Шлях чи шаблон, що не підходить, лишає своє місце: помилка шляху стоїть сама, без `null-required` компонента, бо секція з помилкою однаково недоступна. Власні перевірки компонентів C_VIS і бюджет складності — після розгортання ([02_12](#SP_SESS_02_12)): лише дані кажуть, скільки вузлів чи точок дасть шаблон.
- Помилки власних аргументів `Page` (`lang`, `accent`, `density`, `strip`) і `Row` верхнього рівня — структурні: вони не належать жодній секції. `Row` верхнього рівня — лише `Row(children)` зі списком `Section`.
- Попередження розбору, `orphan` і `unresolved-reference` поза секціями — попередження макета; помилки розбору — структурні.
- `weight` поза 1–4 — попередження `limit-exceeded` у секції, значення обмежено до найближчої межі; дробове значення в межах лишається як є.
- Рядок `_template`, якого немає, — попередження `unresolved-reference`, як будь-яке ім'я без інструкції ([SP_VIS_02_05](./visual.notation.sp.md#SP_VIS_02_05)), а рядок, що замикає цикл, — помилка `cycle`. В обох випадках місце дістає порожній список.
- `Script` у рядку шаблону — помилка секції `SCRIPT_IN_TEMPLATE`: інакше шаблон дав би скрипт на кожен елемент, і `MAX_SCRIPTS` не обмежувала б сторінку.
- Перевірка всього макета має один запас читань `MAX_EXPANDED_VALUES` ([SP_VIS_02_05](./visual.notation.sp.md#SP_VIS_02_05)) на аргументи `Page` і всі секції: макет у межах `LAYOUT_MAX_CHARS` перевіряється за час одного `show`. Понад `MAX_SECTIONS` секцій (`TOO_MANY`) секцій мод не читає.
- Аргументи компонентів, що в 01_14 мають тип `int` (`AgentTree.collapse`, `NoteFeed.limit`, `Script.height`), у словнику — `number`: типів словника SP_VIS ([01_06](./visual.notation.sp.md#SP_VIS_01_06)) `int` не має; ціле значення бере малювання.
- Секція, яку перевірка вилучила без жодної власної помилки, дістає помилку `removed` з причиною.
- `UNKNOWN_PATH`: на записі — поля запису (`fields of metrics: …`), на списку — підказка про індекс чи `_template`, на значенні без полів — без підказки. Шлях крізь `?`-поле чи індекс списку може дати `null` під час розгортання.

**Мод показує робочу версію файлів.** Під час підготовки знімка, не частіше за `LAYOUT_POLL_MS`, мод звіряє час зміни `layout.vis`, `map.json` і скриптів чинного макета. Змінений макет без помилок стає чинним (`rev + 1`); з помилками — правило вище ([04_03](#SP_SESS_04_03)).

### 02_08. Операція `layout`  {#SP_SESS_02_08}

**Вхід:** `{ op: "layout" }`. **Дія:** прочитати `layout.vis`, скрипти, на які посилаються секції `Script`, і `map.json`; розібрати й перевірити макет; намалювати всі секції для обох режимів з поточними даними, щоб порахувати бюджет; справний макет зробити чинним.

**Вихід:**

- Файлу макета немає → `session_view: layout ok — no project layout; the default layout is active`, далі текстовий план типового макета й рядок `hint: read help part layout, then write .session-view/layout.vis`.
- Макет без помилок → `session_view: layout ok — project layout rev <n>, <k> sections`; рядки `warning:` (бюджет секцій, `map.json` з помилкою); текстовий план.
- Макет з помилкою будь-якого рівня → відмова `LAYOUT_INVALID: <k> errors; the active layout stays (<default | project rev n>)`, далі по рядку на помилку: `<секція>/<path>: <code> — <message>` і `hint: <hint>`, щонайбільше `MAX_REPORTED`.
- Макет справний і не змінився з чинного → `unchanged` з текстовим планом.

**Текстовий план** — по рядку на рядок сітки, секції через ` · `: ім'я, видимість, компонент і лічильники даних. Наприклад:

```
layout: project .session-view/layout.vis rev 3 · lang uk · mode working
1 | task [both] TaskHeader
2 | stages [both] StageBand — 6 stages, collapsed: no
3 | now [both] NowLine · agents [working] AgentTree — 3 agents
4 | map [both] ObjectMap — 7 objects, 9 links
5 | metrics [working] Metrics
strip: stage · progress · agents · focus
```

Знімка сторінки як зображення операція не дає ([DEC_10](#SP_SESS_DEC_10)).

### 02_09. Операція `help`  {#SP_SESS_02_09}

**Вхід:** `{ op: "help", part?: overview | components | sources | layout | actions | scripts | limits | all }`, за замовчуванням `overview`. **Вихід:** текст ≤ `HELP_MAX_CHARS`, зібраний з коду: словника ([01_14](#SP_SESS_01_14) і C_VIS), каталогу ([01_13](#SP_SESS_01_13)), констант, а також рекомендації й приклади макетів, що лежать у коді текстом ([DEC_17](#SP_SESS_DEC_17)). Окремої навички мода для проєктування макета немає. Тексти не дублюються в документації коду.

| Частина | Зміст |
|---------|-------|
| `overview` | що таке макет, де файли, кроки проєктування (прочитати рекомендації → написати файли й документ макета → `layout` → рецензія), перелік частин |
| `components` | рядок на компонент: сигнатура, що малює, клас; бюджет складності діаграм |
| `sources` | каталог джерел з типами полів |
| `layout` | `Page`, `Section`, `Row`, сітка, видимість за режимом, шляхи й шаблони з прикладами, типовий макет повністю як приклад, рекомендації ([C_SESS 3.3](./session_view.page.concept.md#C_SESS_03_03)) і приклади макетів для видів проєктів (бібліотека, вебзастосунок, документація, конвеєр даних, мод) |
| `actions` | дії секцій: прийняти етап, вибрати варіант, відповісти на діалог, повідомлення, картка об'єкта, розгорнути; рівні, на яких вони діють |
| `scripts` | інтерфейс скриптів ([02_13](#SP_SESS_02_13)) і правило «лише за запитом розробника» |
| `limits` | межі з [01_05](./session_view.sp.md#SP_SESS_01_05), що стосуються макета |
| `all` | усе по порядку; понад межу — обрізано з рядком `… (cut; ask a part)` |

Невідома частина — `BAD_PART` з переліком частин. `help` не оновлює `keeper.lastCallAt`.

### 02_10. Операція `map`  {#SP_SESS_02_10}

**Вхід:** `{ op: "map", objects?: MapObject[], links?: MapLink[], remove?: ObjectId[] }`. Порядок: `remove` (об'єкти карти завдання і їхні зв'язки) → `objects` (новий `id` — додати, наявний у карті завдання — замінити) → `links` (додати; той самий `from`, `to`, `kind` — без змін). Помилки — [03_04](#SP_SESS_03_04). Без полів — `unchanged` з підсумком.

**Вихід:** `session_view: map ok — task map: <k> objects, <l> links; project map: <p> objects (<ok | invalid: reason | none>)`.

Карту проєкту мод читає на завантаженні модуля, на кожній операції `map` і `layout` і за правилом робочої версії файлів ([02_07](#SP_SESS_02_07)). Несправний `map.json` — карта проєкту порожня, причина в `warning:` наступної відповіді `map` чи `layout` і в робочому режимі.

### 02_11. Типовий макет  {#SP_SESS_02_11}

Діє, поки в проєкті немає `.session-view/layout.vis` або поки файл не став чинним хоч раз ([04_03](#SP_SESS_04_03)). Текст — константа `DEFAULT_LAYOUT` у коді, дослівно:

```
root = Page([task, stages, Row([now, agents]), map, notes, metrics, ask])
task = Section("task", TaskHeader())
stages = Section("stages", StageBand())
now = Section("now", NowLine())
agents = Section("agents", AgentTree(), null, "working")
map = Section("map", ObjectMap())
notes = Section("notes", NoteFeed())
metrics = Section("metrics", Metrics(), null, "working")
ask = Section("ask", Column([Offers(), RequestBox()]), null, "working")
```

У режимі презентації видно завдання, етапи, «зараз», карту й нотатки ([C_SESS 3.3](./session_view.page.concept.md#C_SESS_03_03)). Перемикачі виду, режиму й рівня та стан з'єднання — хром сторінки ([02_16](#SP_SESS_02_16)), а не секції макета ([DEC_18](#SP_SESS_DEC_18)). Поле запиту агентові — компонент `RequestBox`, як у концепті.

### 02_12. Малювання секцій і знімок  {#SP_SESS_02_12}

```
render():   // не частіше за SNAPSHOT_MIN_MS, коли snapshotDue або змінився стан сервера
  оновити смужку (02_15)                      // завжди, і за зупиненого сервера
  сервер не starting | running → кінець       // знімок нікому читати
  data ← viewData(стан, mode, lang)
  для кожної секції чинного макета, видимої в mode:
    Script       → kind script, текст файлу
    Offers / RequestBox → kind control
    інакше:
      program ← розгорнути(тіло, data)        // шляхи → значення, _template → списки
      svg ← draw(program, ширина секції)     // малювання C_VIS + компоненти класу session
      бюджет(секція, program)
      збій розгортання чи малювання → kind error з причиною; решта секцій малюється
  записати page/session.json, якщо змінився
```

**Форматування значень за шляхом:** `duration` → «35 с», «41 хв», «1 год 5 хв» (за `lang`); `time` → `HH:MM` за місцевим часом; ціле ≥ 10000 → «12,3 тис.» / «12.3k»; `number` — до двох знаків; `bool` → «так»/«ні» чи «yes»/«no»; `null` → «—». Елемент списку з `null` у рядку шаблону лишається; порожній список малює порожній стан компонента.

**Дії в SVG.** Елемент, на який можна натиснути, несе атрибут `data-sv` з JSON дії: `{"a":"accept","stage":"<id>","rev":<n>}`, `{"a":"card","object":"<id>"}`, `{"a":"expand","section":"<name>"}`. Сторінка читає атрибут на натисканні: `accept` надсилає запит без `script` — джерело мода ([02_18](./session_view.interaction.sp.md#SP_SESS_02_18)), `card` і `expand` виконує сама. Вузли карти несуть ще `data-sv-node="<id>"`, ребра — `data-sv-edge="<from> <to>"`: поки картка відкрита, сторінка підсвічує ребра об'єкта картки й його сусідів класом `sv-lit` ([C_SESS 3.4](./session_view.page.concept.md#C_SESS_03_04)). Текст у SVG мод екранує, як у [SP_VIS_02_07](./visual.draw.sp.md#SP_VIS_02_07).

**Бюджет складності** ([C_VIS_DEC_12](./visual.concept.md#C_VIS_DEC_12), D1). Після розгортання мод рахує бюджет компонентів `Flow` і `Sequence` у тілі секції за правилами [SP_VIS_02_05](./visual.notation.sp.md#SP_VIS_02_05). `ObjectMap` рахує показані об'єкти як вузли й зв'язки як ребра з бюджетом `Flow`. `StageBand` і `AgentTree` мають власну граматику й бюджету не мають. Перевищення:

- у відповіді `layout` — завжди, рядком `warning: <секція>: over-budget — <лічильники>; split it into an overview and a detail section` (для карти — `…; add an ObjectMap(null, "stage") section for the current stage`);
- пізніше, коли дані виросли, — один раз на перетин: секції немає в `budgetWarned`, тож рядок `warning:` додано до наступної відповіді `session_view`, а секцію записано в `budgetWarned`. Секцію, що повернулась у бюджет, вилучено з `budgetWarned`, тож наступний перетин знову попередить.

Малюнок понад бюджет мод малює як є.

### 02_13. Скрипти секцій  {#SP_SESS_02_13}

Скрипт — файл `.session-view/scripts/<name>.js` ≤ `SCRIPT_MAX_CHARS`, UTF-8; `name` — `[a-z][a-z0-9-]*`, ≤ 32, тож шлях не виходить за теку ([03_01](./session_view.sp.md#SP_SESS_03_01)). Мод читає його для `layout` і робочої версії файлів і кладе текст у знімок. Синтаксису мод не перевіряє. Сторінка виконує текст як тіло функції `(view, el)` один раз на зміну тексту:

| Член `view` | Контракт |
|-------------|----------|
| `view.data()` | копія `ViewData` останнього знімка |
| `view.on(fn)` | `fn(data)` на кожен новий знімок; повертає функцію відписки |
| `view.request(r)` | надсилає `sess.request` з `script: <name>` і власним `cid` ([02_18](./session_view.interaction.sp.md#SP_SESS_02_18)); повертає проміс `{ cid }`; стан запиту приходить у `data.requests` |
| `view.mode`, `view.level`, `view.lang` | значення останнього знімка |

`el` — елемент секції висотою `height`. Виняток під час виконання чи в `fn` — секцію позначено помилкою `Script failed: <повідомлення>`, решта сторінки працює ([C_SESS 3.9](./session_view.core.concept.md#C_SESS_03_09)). Ізоляції скриптів немає ([C_SESS_DEC_16](./session_view.page.concept.md#C_SESS_DEC_16)). Скрипт може надіслати будь-яку подію сторінки, зокрема зміну рівня: це вхід аудиту безпеки ([TD_20261125_140833_session-view-security](../.dev_flow/todos/_index.md), [a2ui.md](./ext_adoption/a2ui.md) M2).

### 02_14. Фокус: шлях → об'єкт  {#SP_SESS_02_14}

**Шляхи з викликів** будь-якого агента ([01_04](./session_view.sp.md#SP_SESS_01_04)):

| Інструмент | Поле входу | Вид позначки |
|------------|-----------|--------------|
| `Read` | `file_path` | `read` |
| `Grep`, `Glob` | `path` (якщо є) | `read` |
| `Edit`, `MultiEdit` | `file_path` | `change` |
| `Write` | `file_path` | `create`, якщо файлу до виклику не було (`$.fs.exists` перед `next(e)`), інакше `change` |
| `NotebookEdit` | `notebook_path` | `change` |

Шлях робиться відносним до кореня проєкту: відносний шлях виклику (`path` у `Grep`, `Glob`) мод бере від кореня, `.` і `..` розв'язує. Шлях поза коренем і сам корінь мод ігнорує. Межа: хост розв'язує відносний `path` від робочої теки оболонки, тож після `cd` позначка може піти на інший шлях. Етап позначки — як у метриках ([02_03](./session_view.core.sp.md#SP_SESS_02_03)): у головного агента — активний на мить виклику, у субагента — етап його вузла. Шлях збігається з об'єктом, коли збігається хоч одна його прив'язка (карта проєкту й завдання). Шлях може позначити кілька об'єктів. Збіг → `ObjectFocus` кожного об'єкта і запис `FocusMark`; без збігу → `outside[path]` і `FocusMark` з `objectId: null`. Операція `focus` ведучого дає позначки `named` ([02_02](./session_view.core.sp.md#SP_SESS_02_02)).

**Стан об'єкта** (`ObjectView.state`): `hot` — позначка в активному етапі не старша за `FOCUS_HOT_MS`; `changed` — `changes + creates > 0`; `read` — `reads > 0`; `named` — `named > 0` або назва в плані; `idle` — інакше.

**Показані об'єкти** ([C_SESS_DEC_11](./session_view.page.concept.md#C_SESS_DEC_11)) — об'єкти з позначками в сесії, названі ведучим (`focus`), об'єкти карти завдання й об'єкти, чия назва трапляється цілим словом без урахування регістру в назвах і меті етапів чинного плану чи в нотатках ведучого. Робочий режим показує ще об'єкти без збігу (`unmatched`), групу «поза картою» (`outside`) і прив'язки; презентація — лише об'єкти сесії, без `outside`, прив'язок і лічильників шляхів (`reads` і `changes` — 0) ([C_SESS 3.4](./session_view.page.concept.md#C_SESS_03_04)). Зв'язки — лише між показаними; `more` — кількість зв'язків з непоказаними. `lit` — зв'язок між об'єктами в стані `hot` або між об'єктом `hot` і його сусідом. Без жодної карти мод групує `outside` за теками верхнього рівня як об'єкти `fromEvents`, без зв'язків; назва групи — з `narration.groups` оповідача, без неї — шлях теки ([02_04](./session_view.core.sp.md#SP_SESS_02_04)).

**Відкладене.** Масштаб і прокрутка карти на сторінці — тригер: живий прогін показує карту, яку не прочитати в секції навіть з `scope: stage`. Експорт карти як SVG інструментом `export` C_VIS ([C_SESS 3.4](./session_view.page.concept.md#C_SESS_03_04)) — тригер: розробник просить зберегти карту; тоді `export` дістає джерело `session:<секція>`, і це зміна SP_VIS.

### 02_15. Смужка  {#SP_SESS_02_15}

Мод реєструє `AbovePrompt` ([01_16](#SP_SESS_01_16)), коли частину ввімкнено. Рядок перераховується разом зі знімком, навіть коли сервер зупинено. Без плану й без жодного виміряного агента смужка показує лише стан сторінки. Хост перемальовує рядок приблизно раз на 0,8 с у VS Code ([C_SESS 1.2](./session_view.concept.md#C_SESS_01_02)).

### 02_16. Зміни SP_VIS  {#SP_SESS_02_16}

Одна сторінка, два види ([DEC_03](./session_view.sp.md#SP_SESS_DEC_03)). Зміни лише додають; без частини представлення сервер і сторінка поводяться, як зараз.

| Що | Зміна | Розділ SP_VIS |
|----|-------|---------------|
| Сервер | стежить і за `page/session.json`: подія SSE `session` з його вмістом одразу після підключення й на зміну часу файлу; без файлу подій `session` немає | [02_15](./visual.places.sp.md#SP_VIS_02_15) |
| Сервер | рядок stdout `CLIENTS <n>` на кожне підключення й відключення SSE; мод тримає `clients` ([01_08](./session_view.core.sp.md#SP_SESS_01_08)) | [02_15](./visual.places.sp.md#SP_VIS_02_15) |
| Словник | клас `session` у переліку `ComponentSpec.class`; компоненти `Page`, `Section` і класу `session` — лише в режимі макета | [01_06](./visual.notation.sp.md#SP_VIS_01_06) |
| Розбір і перевірка | параметр режиму `show` \| `layout`; у `layout` — лексика `$/…`, `$…`, помічник `_template`; другий аргумент `_template` — ім'я інструкції рядка, розгортання його не підставляє, а інструкція, на яку посилається лише шаблон, не `orphan` ([02_07](#SP_SESS_02_07), [01_12](#SP_SESS_01_12)) | [02_03](./visual.notation.sp.md#SP_VIS_02_03)–[02_05](./visual.notation.sp.md#SP_VIS_02_05) |
| `show` | `$/…`, `$…` і `_template(` — `unsupported-syntax` (коли частину ввімкнено — з підказкою про макет); `Page`, `Section` і компонент класу `session` — новий код помилки `layout-only`, коли частину вимкнено — `unknown-component`, як зараз; `TOOL_TEXT` без змін | [02_04](./visual.notation.sp.md#SP_VIS_02_04), [02_05](./visual.notation.sp.md#SP_VIS_02_05) |
| Події сторінки | нові типи `sess.mode`, `sess.level`, `sess.request` ([02_18](./session_view.interaction.sp.md#SP_SESS_02_18)); коли частину вимкнено — пропущено з рядком налагодження | [01_13](./visual.places.sp.md#SP_VIS_01_13) |
| Документ | хром: перемикач виду «Сесія» / «Візуалізації» (типово «Сесія», коли є знімок `session`), режиму й рівня, стан з'єднання; вид «Сесія»: сітка рядків і секцій, вбудований SVG секцій, елементи керування `Offers` і `RequestBox`, картка об'єкта, скрипти, стан запитів біля форм, `prefers-color-scheme`; вид «Візуалізації» — без змін | [02_15](./visual.places.sp.md#SP_VIS_02_15) |
| Команда | `/visual level <presentation\|choice\|full>` ([02_23](./session_view.interaction.sp.md#SP_SESS_02_23)) | [02_17](./visual.places.sp.md#SP_VIS_02_17) |
| Перевірка | `page/smoke.py`: подія `session`, рядки `CLIENTS` | [02_15](./visual.places.sp.md#SP_VIS_02_15) |

**Картка об'єкта** (сторінка, з `data.map`): пояснення, прив'язка (робочий режим), етапи й агенти, що його зачіпали, нотатки ведучого з його назвою, читання й зміни. На рівні `full` картка має поле запиту агентові про об'єкт ([02_18](./session_view.interaction.sp.md#SP_SESS_02_18)).

## 03. Validation Rules

### 03_04. Коди макета, карти й довідки  {#SP_SESS_03_04}

| Код | Рівень | Коли |
|-----|--------|------|
| `LAYOUT_INVALID` | — | відмова `layout`, що зводить помилки нижче |
| `LAYOUT_TOO_BIG` | структурна | файл макета довший за `LAYOUT_MAX_CHARS` |
| `LAYOUT_OUTSIDE` | структурна | файл `.session-view/` веде поза корінь проєкту |
| `NOT_A_PAGE` | структурна | `root` — не `Page` |
| `SECTION_NAME` | структурна | ім'я секції не за формою чи повторюється |
| `SECTION_PLACE` | структурна | `Section` не на верхньому рівні або на верхньому рівні не `Section` |
| `TOO_MANY` | структурна | більше `MAX_SECTIONS` секцій чи `MAX_SCRIPTS` скриптів |
| `FORM_IN_LAYOUT` | секції | `Form`, `Field`, `Select`, `Choices` у макеті |
| `UNKNOWN_PATH` | секції | шлях не існує в каталозі |
| `PATH_TYPE` | секції | тип поля несумісний з аргументом |
| `PATH_FOR_COMPONENT` | секції | шлях на місці компонента |
| `REL_PATH_OUTSIDE` | секції | відносний шлях поза рядком шаблону |
| `TEMPLATE_NOT_LIST` | секції | шлях шаблону не веде до списку |
| `SCRIPT_NAME` | секції | ім'я скрипта не `[a-z][a-z0-9-]*` чи довше за 32 |
| `SCRIPT_IN_TEMPLATE` | секції | `Script` у рядку `_template` |
| `SCRIPT_MISSING`, `SCRIPT_TOO_BIG` | секції | файлу скрипта немає або він завеликий |
| `MAP_INVALID` | — | `map.json` не читається, не JSON, не за схемою чи понад межі (попередження, не відмова) |
| `BAD_BIND` | — | прив'язка — порожній рядок, абсолютний шлях, `..`, `id:` без ID чи з ID не за формою |
| `BAD_PART` | — | невідома частина довідки |
| `layout-only` | `show` | компонент класу `session`, `Page` чи `Section` у `show` — код нотації C_VIS ([02_16](#SP_SESS_02_16)) |

Решта помилок розбору (синтаксис) — структурні, решта помилок перевірки (невідомий компонент, аргумент, тип) — секції; їхні коди — коди нотації C_VIS ([SP_VIS_02_05](./visual.notation.sp.md#SP_VIS_02_05)). Помилки `map` — `BAD_INPUT`, `BAD_ID`, `DUPLICATE_ID` (зокрема `id`, що є в карті проєкту, з підказкою правити `map.json`), `UNKNOWN_OBJECT` (кінець зв'язку, `remove`), `BAD_BIND`, `TOO_LONG`, `LIMIT` ([01_09](./session_view.core.sp.md#SP_SESS_01_09)).

## 04. State Transitions

### 04_03. Чинний макет  {#SP_SESS_04_03}

| З | Подія | До | Побічні дії |
|---|-------|----|-------------|
| — | завантаження модуля, файлу немає | `default` | — |
| — | завантаження модуля, структурна помилка | `default` | `layout.error` ([C_SESS 3.9](./session_view.core.concept.md#C_SESS_03_09)) |
| — | завантаження модуля, структурних помилок немає | `project(1)` | секції з помилками недоступні; `warning:` з наступною відповіддю |
| `default` / `project(n)` | `layout` або робоча версія: файл змінився й не має жодної помилки | `project(n+1)` | знімок; попередження бюджету; `sectionWarned ← []` |
| `default` / `project(n)` | `layout`: помилка будь-якого рівня | без змін | відмова `LAYOUT_INVALID` |
| `default` / `project(n)` | робоча версія: помилка будь-якого рівня | без змін | `layout.error` у знімку ([DEC_16](#SP_SESS_DEC_16)) |
| `project(n)` | файл видалено | `default` | — |

Відлік `rev` макета живе в пам'яті модуля.

## 05. Verification

### 05_05. Функціональні перевірки сторінки  {#SP_SESS_05_05}

| Контракт | Сценарій | Вхід | Очікуваний результат | Test |
|----------|----------|------|---------------------|------|
| 02_07 | шлях і шаблон | `Table([...], _template($/stages, row))`, `row = [$title, $status]` | рядок таблиці на етап, статуси за даними | unit, keep — розгортання |
| 02_07 | невідомий шлях | `Metric("T", $/metrics/tokenz)` | `UNKNOWN_PATH` у секції з підказкою полів `metrics` | unit |
| 02_07 | несумісний тип | `Progress("P", $/task/title)` | `PATH_TYPE` | unit |
| 02_07 | відносний шлях поза шаблоном | `Text($title)` у тілі секції | `REL_PATH_OUTSIDE` | unit |
| 02_07 | шлях у `show` | `Text($/task/title)` в `show` | `unsupported-syntax` з підказкою про макет | unit |
| 02_07 | компонент представлення в `show` | `StageBand()` в `show`, частину ввімкнено | `layout-only` | unit |
| 02_08 | макет із помилкою (C_SESS 3.9 «не пройшов перевірку», L8) | секція з `UNKNOWN_PATH` | відмова з помилкою секції, чинний макет той самий | unit |
| 02_08 | без файлу (C_SESS 3.9 «не спроєктував») | немає `layout.vis` | `ok`, типовий макет, текстовий план | unit |
| 02_07 | пошкоджений файл після чинного (DEC_16) | `layout.vis` змінився й має помилку | чинний лишився, `layout.error` у знімку | unit |
| 02_07 | пошкоджений файл на завантаженні (C_SESS 3.9) | `layout.vis` з помилкою розбору, модуль завантажено | типовий макет, `layout.error` | unit |
| 02_12 | бюджет карти, що росте | `ObjectMap` 9 → 11 показаних об'єктів | одне `warning:` у наступній відповіді; повтор лише після повернення в бюджет | unit |
| 02_12 | збій секції | компонент кидає під час малювання | секція `error`, решта намальована | unit |
| 01_14 | смуга понад межу | 10 етапів, опорний 7; 20 етапів, опорний 3 | `✓ ×6 · 7 · 8 · 9 · 10`; `✓ ×2 · 3 · 4 · 5 · 6 · 7 · +13` | unit |
| 01_15 | без збігу | об'єкт з `bind: ["old/**"]`, такої теки немає в переліку git | `unmatched = true` у робочому режимі, `false` у презентації | unit |
| 02_14 | фокус субагента (L2) | `Edit` з `agentId` по шляху з прив'язкою `mods/visual/**` | позначка `change` об'єкта з агентом субагента | unit |
| 02_14 | без збігу (C_SESS 3.9) | `Read` по шляху без прив'язки | `outside`, у презентації не показано | unit |
| 02_14 | велика карта (C_SESS 3.9) | 300 об'єктів у карті, 5 зачеплено | показано 5 і зв'язки між ними, `more` на краях | unit |
| 02_14 | прив'язка `id:` | `id:C_VIS` | збіг з `docs/visual.concept.md` | unit |
| 02_10 | `id` з карти проєкту | `map` з `id` об'єкта `map.json` | `DUPLICATE_ID` з підказкою | unit |
| 03_02 | компонента вже немає (C_SESS 3.9) | на завантаженні макет з компонентом, якого немає в словнику | секція «недоступно» в робочому, прихована в презентації; одне `warning:` у наступній відповіді `session_view` | unit |
| 02_16 | сервер і подія `session` | `smoke.py` | подія `session` після запису файлу, рядки `CLIENTS` | smoke |
| 02_15 | смужка | план 7 етапів, 2 виконано, 3-й виконується, вкладок немає | `Етап 3/7 · 29 % · агенти: 1 · сторінка ○` | unit |
| 02_15 | смужка без сервера | сервер зупинено, нотатка ведучого | смужка оновилась, `сторінка: /visual page`; знімка не записано | unit |

## Design Decisions

### DEC_08 — Хто малює секції  {#SP_SESS_DEC_08}

> **Status:** resolved (agent)
> **Date:** 2026-11-30

**Question:** хто перетворює секції макета на те, що бачить людина.

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — Мод малює SVG секцій; елементи керування (пропозиції, повідомлення, картка, хром) сторінка малює з даних | Один код малювання з C_VIS; форми живуть у документі й не губляться при заміні знімка |
| B — Сторінка малює все з даних | Знімок малий; але друга реалізація малювання в браузері поряд із модом |
| C — Мод малює й форми як SVG чи HTML | Один шлях; кожен знімок заміняє форму, і введений текст губиться |

**Decision:** A.
**Rationale:** C_VIS уже малює компоненти в модулі ([C_VIS_DEC_01](./visual.concept.md#C_VIS_DEC_01)). Форма з введеним текстом не може переписуватися знімком.
**Rejected because:** B — дубль малювання; C — втрата введеного.

### DEC_09 — Форма шляху й шаблону  {#SP_SESS_DEC_09}

> **Status:** resolved (agent)
> **Date:** 2026-11-30

**Question:** як у нотації записано посилання на поле стану й шаблон списку ([C_SESS 3.3](./session_view.page.concept.md#C_SESS_03_03): «кандидат — форма A2UI Express»).

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — `$/шлях`, відносний `$поле` лише в рядках шаблону, `_template(шлях, рядок)` — як A2UI Express | Готова форма з джерела, яке вже прийшло до тієї самої нотації; `$/` відрізняється від змінних OpenUI |
| B — `$ім'я` як змінні стану OpenUI | Ближче до OpenUI Lang; але змінна OpenUI — змінюваний стан сторінки, а не шлях у даних: ризик, названий у [a2ui.md](./ext_adoption/a2ui.md) H1 |
| C — Рядки-покажчики JSON (`"/stages"`) | Без змін лексики; рядок і шлях не розрізнити |

**Decision:** A.
**Rationale:** форма A2UI Express вже перевірена іншим протоколом, а `$/` не плутається з `$ім'я` OpenUI. Помилка в шляху ловиться перевіркою за каталогом.
**Rejected because:** B — інше значення того самого запису; C — неоднозначність рядка.

### DEC_10 — Чи отримує агент знімок сторінки  {#SP_SESS_DEC_10}

> **Status:** resolved (agent)
> **Date:** 2026-11-30

**Question:** чи повертає операція `layout` зображення сторінки ([C_SESS 3.3](./session_view.page.concept.md#C_SESS_03_03): «вирішує специфікація»).

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — Текстовий план розкладки, помилки й попередження бюджету | Дешево; принцип 6 C_VIS (текст замість растра) |
| B — Ще й зображення сторінки | Агент бачить вигляд; але мод не має браузера, а зображення коштує тисячі токенів на кожну перевірку |

**Decision:** A. Тригер повернення: живий прогін показує ваду макета, яку текстовий план не видає.
**Rationale:** перевірка макета — часта операція під час проєктування; помилки й бюджет виражено текстом.
**Rejected because:** B — ціна й засоби, яких у мода немає.

### DEC_11 — Режим на сесію чи на вкладку  {#SP_SESS_DEC_11}

> **Status:** resolved (agent)
> **Date:** 2026-11-30

**Question:** чи режим презентації й робочий — один на сесію, чи свій у кожної вкладки.

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — Один на сесію; перемикач на будь-якій вкладці змінює всі | Мод малює секції для одного режиму |
| B — Свій у кожної вкладки | Проєктор і робочий ноутбук водночас; мод малює обидва режими й не знає, які вкладки в якому режимі |

**Decision:** A. Тригер повернення: показ аудиторії й робота водночас на двох вкладках.
**Rationale:** звичайний показ — одна вкладка; подвійне малювання без такого випадку не потрібне.
**Rejected because:** B — подвійна робота без потреби, яку видно зараз.

### DEC_12 — Формат карти проєкту й прив'язки  {#SP_SESS_DEC_12}

> **Status:** resolved (agent)
> **Date:** 2026-11-30

**Question:** формат файлу карти проєкту й прив'язок ([C_SESS_DEC_11](./session_view.page.concept.md#C_SESS_DEC_11): «точне місце файлу й формат — у специфікації»).

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — `map.json`: об'єкти й зв'язки; прив'язки — глоби й `id:<ID>` з якорями документів | Дані без розкладки; JSON читає модуль без залежностей; `id:` спирається на якорі `{#…}` у `docs/` |
| B — Нотація (`Flow`) | Одна мова з макетом; але карта — дані з прив'язками, а не малюнок |
| C — YAML | Зручніше людині; у модулі немає розбору YAML |

**Decision:** A. Місце — `.session-view/map.json` ([DEC_02](./session_view.sp.md#SP_SESS_DEC_02)).
**Rationale:** карта — дані, з яких мод будує малюнок за станом сесії.
**Rejected because:** B — малюнок замість даних; C — розбір без засобів.

### DEC_16 — Що діє, коли файл макета зламано  {#SP_SESS_DEC_16}

> **Status:** resolved (agent)
> **Date:** 2026-11-30

**Question:** концепт повертає до типового макета, «коли макет проєкту не читається» ([C_SESS 3.3](./session_view.page.concept.md#C_SESS_03_03), 3.9). Чи так само, коли зламано нову версію файлу, а попередня діяла?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — Типовий макет за будь-якої помилки | Як написано в концепті; але кожна проміжна правка файлу перемикає сторінку на типовий макет і назад |
| B — Нова версія з помилкою не діє, лишається остання справна; типовий — коли справної в модуля немає (завантаження) | Сторінка стабільна, поки агент правує файл; причина видна в робочому режимі |

**Decision:** B. Концепт діє дослівно там, де справного макета немає: на завантаженні модуля зі структурною помилкою.
**Rationale:** агент проєктує макет кількома правками; людина на сторінці не має бачити проміжних зривів.
**Rejected because:** A — мерехтіння сторінки посеред проєктування.

### DEC_17 — Де рекомендації й приклади макетів  {#SP_SESS_DEC_17}

> **Status:** resolved (agent)
> **Date:** 2026-11-30

**Question:** [C_SESS_DEC_14](./session_view.page.concept.md#C_SESS_DEC_14) B кладе рекомендації й приклади в навичку мода. Чи потрібна окрема навичка, коли є операція «Довідка»?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — Навичка мода з рекомендаціями й прикладами, «Довідка» — лише опис можливостей | Як у концепті; рядок навички в переліку навичок кожної сесії й друге джерело тексту, що розходиться з кодом |
| B — Усе в «Довідці»: опис можливостей з коду й рекомендації з прикладами текстом у коді | Одне джерело поряд зі словником; у контексті лише на запит агента — та сама мета, що в концепті |

**Decision:** B.
**Rationale:** мета C_SESS_DEC_14 — текст у контексті лише тоді, коли агент проєктує; «Довідка» дає це без навички. Приклади поряд зі словником не розходяться з ним.
**Rejected because:** A — постійна ціна рядка навички й два джерела.

### DEC_18 — Перемикачі людини: компоненти макета чи хром  {#SP_SESS_DEC_18}

> **Status:** resolved (agent)
> **Date:** 2026-11-30

**Question:** концепт дає стан з'єднання й перемикач режиму як звичайні компоненти, що їх містить типовий макет ([C_SESS 3.3](./session_view.page.concept.md#C_SESS_03_03)). Чи можна їх прибрати макетом проєкту?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — Компоненти макета | Агент вирішує, де вони; макет без них лишає людину без перемикача режиму й рівня |
| B — Хром сторінки над сіткою макета | Перемикачі є завжди; макет вирішує лише вміст |

**Decision:** B. Поле запиту агентові лишається компонентом `RequestBox`, як у концепті.
**Rationale:** рівень і режим належать людині ([C_SESS 1.1](./session_view.concept.md#C_SESS_01_01), принцип 4); макет агента не має змоги їх сховати.
**Rejected because:** A — макет може забрати в людини керування.

## Changelog

| Date | Change |
|------|--------|
| 2026-11-30 | Initial version: знімок, мова макета зі шляхами й шаблонами, каталог джерел, компоненти представлення, карта, фокус, смужка, операції `layout`, `help`, `map`, зміни SP_VIS; DEC_08–DEC_12 агента |
| 2026-11-30 | Рецензія раунду 1: два рівні помилок макета й недоступна секція на завантаженні; DEC_16–DEC_18 (зламаний файл, рекомендації в «Довідці», хром); дані спроб етапу й пункти агентів; згортання смуги; без збігу через перелік git; підсвітка сусідів; відкладені масштаб і експорт; смужка за зупиненого сервера; ім'я скрипта; зміни нотації SP_VIS; межі карт; форма `id:` |
| 2026-11-30 | Рецензія раунду 2: порядок знаків згорнутого блоку смуги; позначка фокусу знімає «без збігу»; виняток `orphan` для рядка шаблону в змінах SP_VIS |
| 2026-11-30 | Реалізація фази 3 PL_SESS: 01_15 — `grep -roE` замість `-rlE` (файл дістається лише ID своїх якорів), `git ls-files -z`, межа `MAP_RUN_MS`, збій `grep`; 02_14 — відносний шлях від кореня, етап позначки як у метриках; 01_12 — `binding` як список |
| 2026-11-30 | Рецензія фази 3 PL_SESS: 01_15 — збій чи обрізаний вихід `grep` не дає «без збігу» об'єктам з `id:`; обрізаний перелік; перелік лише з глобами; межа `MAP_MATCH_WORK`; 02_14 — межа відносного шляху, лічильники в презентації — 0 |
| 2026-11-30 | Рецензія раундів 2–3 фази 3 PL_SESS: 01_15 — межа в кроках перевірок, вихід об'єкта з усіх груп, об'єкт поза проходом, глоб спершу на останньому сегменті, серія `**` — один `**` |
| 2026-11-30 | Фаза 5 PL_SESS: 01_14 — `StageBand.stages` типу `data<list<StageView>>`; 02_07 — уточнення реалізації (шлях на своєму місці без каскаду, власні аргументи `Page` і `Row` — структурні, `weight` поза межами — попередження, `removed`, підказки `UNKNOWN_PATH`) |
| 2026-11-30 | Рецензія фази 5 PL_SESS: 02_07 «Уточнення реалізації» — `weight` у межах без округлення, рядок `_template` без інструкції (попередження, порожній список) і з циклом, `SCRIPT_IN_TEMPLATE`, один запас читань на весь макет і зупинка після `TOO_MANY`, `int` аргументів як `number` словника; 03_04 — код `SCRIPT_IN_TEMPLATE` |
