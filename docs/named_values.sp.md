# Specification: Іменовані значення (мод named-values)

> **Code:** SP_NVAL
> **Status:** draft
> **Created:** 2026-12-12
> **Updated:** 2026-12-12
> **Concept:** [C_NVAL](./named_values.concept.md)
> **Depends on:** —
> **Used by:** —
> **Plan:** [PL_NVAL](./named_values.plan.md)
> **Children:** чотири дочірні файли за модулями — таблиця «Дочірні файли набору» в [§02](#SP_NVAL_02)

> Структури й контракти окремого мода `mods/named-values`: граматика посилань із маркером `※`, простори `SESSION`, `PROJECT`, `GLOBAL` і вбудований `RUNTIME`, файли просторів (підмножина TOML для людини, JSON і файли вмісту для сесії), підстановка в хуку виклику, рішення про дозвіл, маскування, захоплення, інструмент `values`, рядок субагента. Читати перед планом PL_NVAL і перед кодом мода. Ця парасолька тримає спільні структури, перевірки, життєві цикли, критерії перевірки, відкат і рішення SP_NVAL_DEC_01–DEC_10; граматика й підстановка — у [refs](./named_values.refs.sp.md), файли просторів і розв'язання — у [storage](./named_values.storage.sp.md), хуки й маскування — у [hooks](./named_values.hooks.sp.md), інструмент `values` — у [tool](./named_values.tool.sp.md).

## Contents

- [01. Data Structures](#SP_NVAL_01) — позначення, сховище, значення, тексти, константи, структури розбору й розв'язання; граматика посилань — у [refs](./named_values.refs.sp.md#SP_NVAL_01_05), файли просторів і вбудовані значення — у [storage](./named_values.storage.sp.md#SP_NVAL_01_03)
- [02. Contracts](#SP_NVAL_02) — таблиця дочірніх файлів з контрактами: розбір і підстановка ([refs](./named_values.refs.sp.md#SP_NVAL_02_01)), розв'язання, файли просторів і простір сесії ([storage](./named_values.storage.sp.md#SP_NVAL_02_02)), хуки виклику, маскування, дозвіл, субагенти ([hooks](./named_values.hooks.sp.md#SP_NVAL_02_04)), інструмент `values` ([tool](./named_values.tool.sp.md#SP_NVAL_02_08))
- [03. Validation Rules](#SP_NVAL_03) — входи ззовні мода, інваріанти між структурами
- [04. State Transitions](#SP_NVAL_04) — значення, резервування захоплення, простір сесії
- [05. Verification Criteria](#SP_NVAL_05) — функціональні очікування, інваріанти, інтеграційні сценарії, крайові випадки
- [06. Reversibility](#SP_NVAL_06) — відкат
- [07. Design Decisions](#SP_NVAL_DEC) — SP_NVAL_DEC_01–DEC_10
- [Changelog](#changelog)

## 01. Data Structures  {#SP_NVAL_01}

Позначення типів: `int`, `string`, `bool`, `T[]`, `T | null`; `?` — необов'язкове поле. Час — ISO 8601 місцевого часу машини з поясом (`2026-12-12T13:40:00+02:00`). «Корінь» — корінь проєкту сесії, як його дає хост (`$.session.root()`). «Агент виклику» — `main` для головного агента або ідентифікатор субагента, який хост передає в події виклику (`agentId`). Довжина рядка — у символах (кодових точках Unicode).

### 01_01. Сховище  {#SP_NVAL_01_01}

Тека мода — `$HOME/.claude/named-values/`, режим 700; кожен файл у ній — режим 600. Приховані значення лежать тут відкритим текстом: захист теки — права власника, шифрування й інше посилення — пункт TD_20261212_102209_named-values-security (DEC_12 концепту). У репозиторій проєкту мод нічого не пише (DEC_04 концепту).

| Шлях | Що | Хто пише |
|------|----|----------|
| `global.toml` | простір `GLOBAL` ([§01_03](./named_values.storage.sp.md#SP_NVAL_01_03)) | людина вручну; мод — WriteEntry ([§02_09](./named_values.storage.sp.md#SP_NVAL_02_09)) |
| `projects/<key>.toml` | простір `PROJECT` одного кореня ([§01_03](./named_values.storage.sp.md#SP_NVAL_01_03)) | людина вручну; мод — WriteEntry |
| `sessions/<session_id>/space.json` | простір `SESSION`: метадані значень, резервування, використані приховані значення людини ([§01_04](./named_values.storage.sp.md#SP_NVAL_01_04)) | лише мод |
| `sessions/<session_id>/values/<name>` | вміст одного значення сесії, UTF-8 без перетворень | лише мод |
| `<file>.lock` | замок файлу простору: тека, створена атомарно | мод (TakeLock, [§02_09](./named_values.storage.sp.md#SP_NVAL_02_09)) |
| `.sweep` | час останнього прибирання сесій | мод (SweepSessions, [§02_10](./named_values.storage.sp.md#SP_NVAL_02_10)) |

`<key>` — RootKey(root): кожен символ кореня поза `[A-Za-z0-9]` замінено на `-`, обрізано до KEY_MAX символів (форма SP_ENV_01_01). Збіг ключів двох коренів можливий, тож файл несе свій `root`, і файл з іншим `root` для цієї сесії вважається відсутнім для читання, а запис мода в нього відмовляється (`NV_SPACE_UNREADABLE`): файл належить іншому кореню ([§02_09](./named_values.storage.sp.md#SP_NVAL_02_09)).

### 01_02. Іменоване значення  {#SP_NVAL_01_02}

Логічна форма значення, однакова для всіх просторів; файли зберігають її поля по-своєму ([§01_03](./named_values.storage.sp.md#SP_NVAL_01_03), [§01_04](./named_values.storage.sp.md#SP_NVAL_01_04)).

| Field | Type | Required | Default | Constraints | Description |
|-------|------|----------|---------|-------------|-------------|
| name | string | yes | — | граматика імені [§01_05](./named_values.refs.sp.md#SP_NVAL_01_05); не зарезервоване ([§03_01](#SP_NVAL_03_01)) | ім'я в просторі |
| space | `SESSION` \| `PROJECT` \| `GLOBAL` \| `RUNTIME` | yes | — | — | простір |
| content | string | один із content / env / command | — | ≤ VALUE_MAX символів; без символу NUL | вміст |
| env | string | один із трьох | — | `[A-Za-z_][A-Za-z0-9_]*`; лише в файлі людини | джерело: змінна середовища хост-процесу |
| command | string[] | один із трьох | — | 1…COMMAND_ARGS_MAX елементів; лише в файлі людини | джерело: argv команди, яка друкує вміст (менеджер секретів) |
| note | string | no | `""` | один рядок, ≤ 500 символів | примітка |
| hidden | bool | no | false | приховане значення ≥ HIDDEN_MIN символів ([§03_01](#SP_NVAL_03_01)) | модель не бачить вмісту |
| readonly | bool | no | false | — | агенти не змінюють і не видаляють |
| owner | string | no | `person` | `person` або `<session_id>/<агент виклику>` | хто записав (DEC_13 концепту, [SP_NVAL_DEC_06](#SP_NVAL_DEC_06)) |
| origin | `person` \| `agent` \| `capture` | no | `person` | — | як значення з'явилося; `share` переносить `capture` з джерела ([§02_08](./named_values.tool.sp.md#SP_NVAL_02_08)) |
| updated | string \| null | no | null | час | коли мод востаннє записав значення |

**Invariants:**
- Рівно одне з `content`, `env`, `command`. Значення з `env` чи `command` пише лише людина; мод копіює таке визначення операцією `share`, не розв'язуючи його.
- Значення з `origin = capture` непрозоре в будь-якому просторі: посилань у його вмісті мод не розгортає ([§02_03](./named_values.refs.sp.md#SP_NVAL_02_03)), і `share` цього не знімає.
- Простір тримає не більше VALUES_MAX значень.
- `RUNTIME` не має файлу: його значення обчислюються ([§01_06](./named_values.storage.sp.md#SP_NVAL_01_06)).

### 01_07. Посилання в текстах мода  {#SP_NVAL_01_07}

RefText(space, name) = `※<space>::<name>` — повна форма з простором. Нею мод маскує вміст ([§02_05](./named_values.hooks.sp.md#SP_NVAL_02_05)), називає значення в довідках, переліку й відмовах.

### 01_08. Тексти  {#SP_NVAL_01_08}

Тексти, які бачать модель і хост, — англійською, як тексти інших модів проєкту ([SP_NVAL_DEC_07](#SP_NVAL_DEC_07)). `<…>` — підстановка; `<tool>` — повна назва інструмента `values`, як її дає хост, бо REFUSAL, CAPTURE_CARD і SPAWN_LINE агент читає там, де виклику цього інструмента перед ними немає (правило проєкту STRUCT-08).

| Текст | Зміст |
|-------|-------|
| TOOL_DESCRIPTION | Named values: short names for paths, results and secrets, kept outside your context. Write ※name in any string field of any tool call (yours or a subagent's) and the named-values mod replaces it with the value before the tool runs; your own text keeps the reference. Forms: ※name (looks in SESSION, then PROJECT, then GLOBAL) · ※SPACE::name (SESSION, PROJECT, GLOBAL; RUNTIME holds project_root, session_id, agent_id, date) · ※name@sh (one shell-quoted argument) · ※name«text» (text used when the name does not exist) · ※※ (a literal ※). Names: ASCII letters, digits, _ (not starting with a digit). Capture: put ※→name anywhere in a call's input; the call runs as usual and its result becomes SESSION value name instead of reaching you (hidden by default; ※→name@show keeps it readable; add @overwrite to replace a value another agent or the person wrote); you get a card with its size. Hidden values are never shown: results and errors show ※SPACE::name in their place. Masking misses transformed or derived text (base64, parts, a token a secret produced) and covers only values of at least 8 characters. Old content of a deleted or replaced hidden value stays masked only while the mod stays loaded, within a bounded memory. Ops: list (names, flags, previews; narrow a long list with prefix), read (a visible value: whole, lines or search), write, delete, share (copy or move to PROJECT or GLOBAL). Agents may make a value hidden or read-only, never the reverse. An unknown name refuses the call before it runs. |
| REFUSAL | `named-values: refused before running: <reasons>. List names with <tool> op=list; write ※※ for a literal ※.` — `<reasons>` через `; `, кожна причина називає RefText чи ім'я й код ([§02_04](./named_values.hooks.sp.md#SP_NVAL_02_04)), без вмісту: помилка Expand — `<raw>: <code>`, далі ` at <ref>`, коли `ref` є й відрізняється від `raw`, і ` (<reason>)`, коли причина є (`raw` порожній — `input`); відмова резервування — `※→<name>: <code>`, для `NV_FOREIGN` — ще ` (written by <owner>)`; збій хука до `next` — `internal error` |
| CAPTURE_CARD | `named-values: captured the result into ※SESSION::<name> (<hidden\|visible>, <size> chars, <lines> lines[, truncated to <VALUE_MAX> chars]). Use ※<name> in later calls[; read it with <tool> op=read].` Порада `read` — лише для видимого значення: приховане `read` відмовляє (`NV_HIDDEN_READ`). Хост ставить перед ним «<called tool> ran, and a plugin withheld its result:», де `<called tool>` — назва інструмента, чий результат утримано ([SP_NVAL_DEC_02](#SP_NVAL_DEC_02)) |
| CAPTURE_SKIPPED | `named-values: nothing was captured into ※<name>: <reason>.` — завжди в `{ deny }`: після відмови чи помилки виклику — за його замаскованим текстом, для надто короткого прихованого результату, для втраченого резервування (`reservation lost`, [§02_10](./named_values.storage.sp.md#SP_NVAL_02_10)) і для замка, якого StoreCapture не взяв (`locked`), — сам ([§02_04](./named_values.hooks.sp.md#SP_NVAL_02_04)) |
| ALLOW_REASON | `named-values rewrote this call's input (references, escapes or a capture mark)` — для кожного виклику, вхід якого мод змінив (DEC_02 концепту) |
| RESULT_WITHHELD | `named-values: the call ran, but its result is withheld: masking failed` — збій маскування після виконання ([§02_04](./named_values.hooks.sp.md#SP_NVAL_02_04)) |
| REPORT_WITHHELD | `named-values: the subagent's report is withheld: masking failed` — збій маскування звіту субагента ([§02_07](./named_values.hooks.sp.md#SP_NVAL_02_07)) |
| DELIVERY_WITHHELD | `named-values: a delivery's text is withheld: masking failed` — збій маскування доставки ([§02_07](./named_values.hooks.sp.md#SP_NVAL_02_07)) |
| ERROR_NOTES_WITHHELD | `named-values: the call failed; notes other hooks added to its error were withheld because they held hidden values` — помилка без тексту, у `context` якої мод щось замаскував ([§02_05](./named_values.hooks.sp.md#SP_NVAL_02_05)) |
| LIST_TAIL | `+<N> more: narrow the list with prefix` — останній рядок переліку понад LIST_MAX ([§02_08](./named_values.tool.sp.md#SP_NVAL_02_08)) |
| NO_VALUES | `no values` — перелік без жодного рядка ([§02_08](./named_values.tool.sp.md#SP_NVAL_02_08)) |
| READ_CUT | `[cut at <READ_MAX> chars: <size> chars, <lines> lines in all; read parts with lines or search]` — після обрізаної відповіді `read` |
| SEARCH_MORE | `[+<N> more matching lines: narrow the search or use lines]` — після SEARCH_MAX рядків пошуку |
| NO_MATCH | `no line contains the text` — пошук без жодного рядка |
| VALUES_ERROR | `named-values: <op> refused: <code>[ (<деталь>)]; <порада>.` — відмова інструмента `values`: код і порада — за таблицею помилок §02_08 (порада — англійською, з межами, що їх називає код); деталь — власник (`written by <owner>`), файл і рядок, поле, ім'я, як його надіслано (до 64 символів, для `NV_BAD_NAME` і `NV_RESERVED`), кількість рядків значення (`lines` за кінцем) чи `share into the same space`, ніколи не вміст |
| VALUES_FAILED | `named-values: <op> failed: internal error; try again.` — збій порту інструмента `values`; причина — лише в рядку налагодження |
| SPAWN_LINE | `Named values: ※name in any tool input is replaced with its value outside your context (※SPACE::name, ※name@sh); list and read them with <tool>. Available: <RefText без маркера>[ (hidden)], …[, +<N> more].` — до SPAWN_NAMES_MAX імен; без жодного імені — `Available: none.`; `<tool>` — повна назва інструмента `values` |

### 01_09. Константи  {#SP_NVAL_01_09}

| Константа | Значення | Що обмежує |
|-----------|----------|------------|
| MARK | `※` (U+203B) | маркер посилання |
| SPACES | `SESSION`, `PROJECT`, `GLOBAL`, `RUNTIME` | назви просторів; зарезервовані імена |
| BUILTINS | `project_root`, `session_id`, `agent_id`, `date` | вбудовані імена; зарезервовані |
| NAME_MAX | 64 | довжина імені |
| DEPTH_MAX | 4 | найбільша глибина вкладеного посилання: посилання у вході виклику — глибина 0, посилання у вмісті значення глибини d — глибина d + 1 ([§02_03](./named_values.refs.sp.md#SP_NVAL_02_03)) |
| EXPAND_REFS_MAX | 10 000 | посилань, які Expand вставляє на один виклик, на будь-якій глибині, разом із тими, що дали запасний вміст ([§02_03](./named_values.refs.sp.md#SP_NVAL_02_03), [SP_NVAL_DEC_10](#SP_NVAL_DEC_10)) |
| EXPAND_CHARS_MAX | 4 194 304 | символів роботи Expand на один виклик: розібрані (рядкові поля входу, що містять `※`, і вміст кожного значення — раз на виклик) і дописані до рядка на будь-якій глибині ([§02_03](./named_values.refs.sp.md#SP_NVAL_02_03), [SP_NVAL_DEC_10](#SP_NVAL_DEC_10)) |
| HIDDEN_MIN | 8 | найкоротше приховане значення |
| VALUE_MAX | 1 048 576 | символів вмісту одного значення |
| VALUES_MAX | 1000 | значень одного простору: сесії, проєкту чи глобального |
| LIST_MAX | 100 | рядків однієї відповіді `list` |
| COMMAND_ARGS_MAX | 64 | елементів `command` |
| RETIRED_MAX | 1000 | записів пам'яті маскування `retired` ([§01_10](#SP_NVAL_01_10)) |
| RETIRED_CHARS_MAX | 16 777 216 | символів вмісту всіх записів `retired` разом |
| FILE_MAX | 4 194 304 | байтів файлу простору людини |
| READ_MAX | 8000 | символів однієї відповіді `read` |
| SEARCH_MAX | 50 | рядків однієї відповіді пошуку |
| PREVIEW_MAX | 60 | символів попереднього перегляду в переліку |
| SPAWN_NAMES_MAX | 30 | імен у рядку субагента |
| SOURCE_TIMEOUT_MS | 10 000 | команда-джерело прихованого значення |
| FAILED_RETRY_MS | 60 000 | мс, після яких побудова множини маскування знову запускає джерело, що в ній не відповіло ([§01_10](#SP_NVAL_01_10), `failed`) |
| LOCK_WAIT_MS | 3000 | очікування замка файлу простору |
| LOCK_STALE_MS | 10 000 | вік замка, який вважається покинутим |
| SESSION_KEEP_DAYS | 30 | днів без змін, після яких теку сесії прибирають |
| KEY_MAX | 120 | довжина RootKey |
| TOOL_NAME | `values` | назва інструмента мода |

### 01_10. Структури розбору й розв'язання  {#SP_NVAL_01_10}

**Item** — шматок рядка після розбору ([§02_01](./named_values.refs.sp.md#SP_NVAL_02_01)):

| Kind | Field | Type | Description |
|------|-------|------|-------------|
| `text` | text | string | буквальний шматок; екранування вже дало один `※` |
| `ref` | space | SPACES \| null | явний простір; null — затінення |
| `ref` | name | string | ім'я |
| `ref` | sh | bool | уточнення `@sh` |
| `ref` | fallback | string \| null | запасний вміст; null — його немає |
| `ref` | raw | string | символи посилання у вході, як записано |
| `capture` | name | string | ім'я в просторі сесії |
| `capture` | show | bool | уточнення `@show` |
| `capture` | overwrite | bool | уточнення `@overwrite` |
| `capture` | raw | string | символи позначки |

**Error** — помилка розбору чи розгортання:

| Field | Type | Description |
|-------|------|-------------|
| code | string | код помилки ([§02_01](./named_values.refs.sp.md#SP_NVAL_02_01)–[§02_04](./named_values.hooks.sp.md#SP_NVAL_02_04)) |
| raw | string | символи посилання чи позначки, яких вона стосується; без вмісту значень. Для `NV_TOO_BIG` — символи посилання входу, яке розгорталося, коли межу перейдено; порожній рядок, коли межу перейшов буквальний текст поля |
| ref | string \| null | RefText знайденого значення, коли помилка стосується його (цикл, глибина, джерело, файл); для помилки посилання чи розбору у вмісті значення — RefText значення, що його містить |
| reason | string \| null | причина джерела, файлу (назва файлу й рядок) чи межі роботи (`expansion over limit`), без вмісту й без виводу команди |

**ResolveContext** — те, що бачить одна операція (виклик інструмента чи операція `values`): поля операції (`session`, `root`, `agent`, `snapshots`) і посилання на пам'ять процесу (`sources`, `failed`, `used`, `retired`), спільну для всіх операцій процесу. Пам'ять процесу — пам'ять модуля мода в процесі хоста: її скидає і кінець процесу, і перезавантаження модуля. Після скидання `sources` читаються наново, а `used` відновлюється з `space.json.used`; відкладені додавання `used`, ще не записані у файл, губляться разом із пам'яттю, тож вміст таких значень не маскується, доки сесія не розв'яже їх знову; `retired` не відновлюється — старий вміст видалених і замінених прихованих значень після цього не маскується: сховище, що переживає перезавантаження модуля, довше тримало б секрети на диску (тека сесії чи `$.store` хоста) або відкривало б їх кожному плагіну (`$.state` хоста) — відхилений варіант C [SP_NVAL_DEC_09](#SP_NVAL_DEC_09). Поля ResolveContext:

| Field | Type | Description |
|-------|------|-------------|
| session | string | id сесії |
| root | string | корінь проєкту сесії |
| agent | string | агент виклику: `main` чи id субагента |
| snapshots | map SPACES → `{entries: map name → NamedValue}` \| `{unreadable: {file, line, reason}}` | знімки файлів просторів, узяті один раз на операцію ([§02_02](./named_values.storage.sp.md#SP_NVAL_02_02)); множина маскування результату виклику, побудована після виконання інструмента, бере знімки наново — ті самі сесія й корінь ([§02_05](./named_values.hooks.sp.md#SP_NVAL_02_05)) |
| sources | map (space, name) → (source, string) | вміст джерел у пам'яті процесу, один запис на значення; `source` — `env:<NAME>` чи argv команди: змінене людиною джерело читається наново й замінює запис, а старий прихований вміст іде в `retired`; запис значення, якому читаний знімок уже не дає джерела (значення зникло чи тепер має `value`), вилучається при наступній побудові множини маскування, а нечитаний простір свої записи лишає; записів не більше, ніж значень у двох файлах людини (≤ 2 × VALUES_MAX) |
| failed | map RefText → (запис файлу людини, час збою) | приховане значення людини з `used`, чиє джерело не відповіло в побудові множини маскування, і час збою: наступні побудови не запускають його, доки файл людини тримає той самий запис (змінений файл розбирається наново, і запис стає новим) і не минуло FAILED_RETRY_MS; розв'язання виклику джерело запускає, як завжди, і його вдалий вивід побудова бере з `sources`; поки джерело не відповідає, його вміст не маскується (після перезапуску процесу чи перезавантаження модуля `sources` порожні) — межа маскування, не довша за FAILED_RETRY_MS після того, як джерело знову відповідає; запис виходить, коли джерело відповіло чи посилання вже немає в `used`; записів не більше, ніж у `used` ([§02_05](./named_values.hooks.sp.md#SP_NVAL_02_05)) |
| used | set of RefText | приховані значення людини, розв'язані в цьому процесі, і копії, які `share` додав у `used` ([§02_08](./named_values.tool.sp.md#SP_NVAL_02_08)) (для Mask), з відкладеними змінами — додаваннями й вилученнями, ще не записаними в `space.json.used` ([§02_10](./named_values.storage.sp.md#SP_NVAL_02_10)) |
| retired | list of (content, RefText), від найстарішого | останній вміст прихованих значень будь-якого простору, які процес бачив і які потім видалено чи замінено ([§04_01](#SP_NVAL_04_01)); тримається, поки модуль мода завантажено, — до кінця процесу чи перезавантаження модуля (для Mask); однаковий вміст — один запис із найновішим RefText, який стає найновішим і за порядком витіснення; понад RETIRED_MAX записів чи RETIRED_CHARS_MAX символів найстаріші записи виходять, і їхній вміст більше не маскується ([SP_NVAL_DEC_09](#SP_NVAL_DEC_09)); запис, чиє значення (той самий RefText) новий знімок має видимим із тим самим вмістом, вилучається при наступній побудові множини маскування, бо видимі значення мод не маскує |

## 02. Contracts  {#SP_NVAL_02}

**Дочірні файли набору** (поділ 2026-12-12, PL_NVAL фаза 1, крок A, [PL_NVAL_DEC_02](./named_values.plan.md#PL_NVAL_DEC_02); якорі без змін). Контракти §02 — у цих файлах; спільні розділи — §01_01, §01_02, §01_07–§01_10, §03–§06 і рішення — у цій парасольці.

| Файл | Що містить | Status |
|------|-----------|--------|
| [named_values.refs.sp.md](./named_values.refs.sp.md) | §01_05 граматика посилань, §02_01 ParseItems, §02_03 Expand | draft |
| [named_values.storage.sp.md](./named_values.storage.sp.md) | §01_03 файл простору людини (підмножина TOML), §01_04 файл простору сесії, §01_06 вбудовані значення, §02_02 Resolve, §02_09 ReadSpace, WriteEntry, TakeLock, §02_10 простір сесії й прибирання | draft |
| [named_values.hooks.sp.md](./named_values.hooks.sp.md) | §02_04 OnToolCall, §02_05 Mask, §02_06 OnToolCheck, §02_07 OnAgentSpawn, OnAgentReport, OnReceive і OnAppend | draft |
| [named_values.tool.sp.md](./named_values.tool.sp.md) | §02_08 інструмент `values`: операції list, read, write, delete, share, помилки | draft |

## 03. Validation Rules  {#SP_NVAL_03}

### 03_01. Входи ззовні мода  {#SP_NVAL_03_01}

| Вхід | Правило | При порушенні |
|------|---------|---------------|
| Ім'я (посилання, захоплення, інструмент, таблиця файлу) | `[A-Za-z_][A-Za-z0-9_]*`, ≤ NAME_MAX | `NV_BAD_NAME`; у файлі — помилка розбору з рядком |
| Зарезервовані імена | SPACES і BUILTINS не бувають іменами значень у жодному просторі | `NV_RESERVED`; таблиця з таким ім'ям у файлі — помилка розбору |
| Файл простору людини | підмножина [§01_03](./named_values.storage.sp.md#SP_NVAL_01_03), ≤ FILE_MAX | нечитаний простір: `NV_SPACE_UNREADABLE` з назвою файлу й рядком; запис мода, після якого файл перейшов би FILE_MAX, — `NV_TOO_BIG`, файл не змінено |
| Запис файлу людини | рівно одне з `value`, `env`, `command`; `hidden`, `readonly` — bool; `owner` — `person` чи `<id>/<агент>`; `origin` — `person`, `agent` чи `capture`; `command` — 1…COMMAND_ARGS_MAX рядків; `env` — `[A-Za-z_][A-Za-z0-9_]*`; `note` — один рядок ≤ 500 символів | помилка розбору з рядком |
| Кількість значень | ≤ VALUES_MAX на простір; у просторі сесії — разом з іменами живих резервувань без значення | файл людини — помилка розбору; запис і захоплення — `NV_SPACE_FULL` |
| Приховане значення | вміст ≥ HIDDEN_MIN | людина: посилання відмовляються (`NV_HIDDEN_SHORT`); агент: запис і захоплення відмовляються |
| Розгортання входу | ≤ EXPAND_REFS_MAX посилань і ≤ EXPAND_CHARS_MAX символів роботи на виклик ([SP_NVAL_DEC_10](#SP_NVAL_DEC_10)) | `NV_TOO_BIG` з причиною `expansion over limit`, виклик відмовлено до виконання |
| Вміст | рядок без NUL, ≤ VALUE_MAX | запис: `NV_TOO_BIG`; захоплення обрізає й позначає `truncated`; `value` у файлі людини — помилка розбору з рядком ключа |
| Джерело | змінна є й непорожня; команда завершилась кодом 0 за SOURCE_TIMEOUT_MS з непорожнім виводом; вміст не довший за VALUE_MAX символів | `NV_SOURCE_FAILED` без виводу команди |
| `root` файлу `PROJECT` | дорівнює кореню сесії | файл — порожній простір для цієї сесії; запис мода в нього — `NV_SPACE_UNREADABLE`, файл не змінено ([§01_01](#SP_NVAL_01_01), [§02_09](./named_values.storage.sp.md#SP_NVAL_02_09)) |
| Вхід інструмента `values` | схема [§02_08](./named_values.tool.sp.md#SP_NVAL_02_08) | `NV_BAD_OP` |

### 03_02. Інваріанти між структурами  {#SP_NVAL_03_02}

- Ядро ніколи не виконує входу з нерозгорнутим посиланням на простір мода: Expand або розгортає все, або виклик відмовлено (I1).
- Вміст із множини маскування ніколи не доходить до моделі через результат виклику (і власного інструмента `values`), текст відмови чи помилки, звіт субагента, доставку в сесію, рядок промпту з повідомленням субагента головній розмові або видиме захоплення, які пройшли мод (I2).
- Вхід моделі в транскрипті мод не змінює: переписаний вхід бачать лише хост і інструмент (I3; plugin-hooks 152).
- Мод не пише у файл людини, який не розбирається, і поза зміненим записом не змінює жодного байта (I4).
- Агент не послаблює `hidden` і `readonly`; `RUNTIME` ніхто не пише (I5).
- Ім'я захоплення зарезервоване до виконання виклику і звільнене за будь-якого його кінця (I6).
- Значення з `origin = capture` розгортається непрозоро в будь-якому просторі, і `share` цього не знімає (I7).

## 04. State Transitions  {#SP_NVAL_04}

### 04_01. Значення  {#SP_NVAL_04_01}

```mermaid
stateDiagram-v2
    [*] --> Present: людина пише файл / write / share / StoreCapture
    Present --> Present: write чи share власника; чужого — з overwrite; посилення прав
    Present --> ReadOnly: readonly = true
    ReadOnly --> Present: людина знімає readonly у файлі
    Present --> [*]: delete (власник чи overwrite) / людина видаляє запис / прибирання сесії
```

| From | To | Condition | Side effects |
|------|----|-----------|--------------|
| — | Present | запис людини, `write`, `share`, StoreCapture | `owner`, `updated`; приховане — у множину маскування |
| Present | Present | новий вміст від власника чи з `overwrite` | старий вміст зникає; приховане старе лишається в множині маскування, поки модуль мода завантажено, у межах RETIRED_MAX і RETIRED_CHARS_MAX ([SP_NVAL_DEC_09](#SP_NVAL_DEC_09)) |
| Present | ReadOnly | `readonly = true` (агент чи людина) | агенти більше не змінюють |
| ReadOnly | Present | людина редагує файл | — |
| Present, ReadOnly | — | `delete`, `share` з `move`, людина, SweepSessions | файл вмісту сесії видаляється; приховане видалене лишається в множині маскування в пам'яті процесу, поки модуль мода завантажено, у межах RETIRED_MAX і RETIRED_CHARS_MAX ([SP_NVAL_DEC_09](#SP_NVAL_DEC_09)) |

### 04_02. Резервування захоплення  {#SP_NVAL_04_02}

| From | To | Condition | Side effects |
|------|----|-----------|--------------|
| вільне чи своє ім'я | Reserved | Reserve: імені немає; або своє значення; або чуже з `@overwrite` і без `readonly`; і немає чужого резервування; і не `@show` над прихованим значенням | `reserved[name] = {owner, tool_use_id, at}` |
| будь-яке | — (відмова) | чуже значення без `@overwrite` → `NV_FOREIGN`; `readonly` → `NV_READONLY`; резервування іншого виклику → `NV_CAPTURE_BUSY`; `@show` над наявним прихованим значенням → `NV_LOOSEN` (I5); нове ім'я, коли значень простору сесії разом з іменами живих резервувань без значення вже VALUES_MAX → `NV_SPACE_FULL`; замок `space.json` не взято за LOCK_WAIT_MS → `NV_LOCKED` | REFUSAL до виконання |
| Reserved | Stored | виклик завершився без помилки, і резервування ще своє ([§02_10](./named_values.storage.sp.md#SP_NVAL_02_10)) | StoreCapture; резервування знято |
| Reserved | — | виклик завершився без помилки, але резервування вже вилучено як покинуте ([§02_10](./named_values.storage.sp.md#SP_NVAL_02_10)) | StoreCapture нічого не пише; `{ deny: CAPTURE_SKIPPED(reservation lost) }` |
| Reserved | — (покинуте в пам'яті процесу) | Release чи StoreCapture не взяли замка `space.json` за LOCK_WAIT_MS чи не записали його (збій запису); Release у `.catch` після збою хука — одразу, без очікування, бо бюджет `.catch` — близько 1 с ([§02_04](./named_values.hooks.sp.md#SP_NVAL_02_04)) | обидва: резервування позначено покинутим у пам'яті процесу — живі перевірки цього процесу його пропускають, наступний запис `space.json` його вилучає ([§02_10](./named_values.storage.sp.md#SP_NVAL_02_10)); StoreCapture без замка нічого не пише, відповідь — `{ deny: CAPTURE_SKIPPED(locked) }`; збій запису StoreCapture — збій хука після `next`: `{ deny: RESULT_WITHHELD }`, а файл вмісту чи запис уже може бути записано (порядок [§02_09](./named_values.storage.sp.md#SP_NVAL_02_09)); Release — відповідь гілки, що його кликала: `CAPTURE_SKIPPED(failed)`, `CAPTURE_SKIPPED(too short to hide)` чи відповідь `.catch` — `REFUSAL(internal error)` до `next`, `RESULT_WITHHELD` після ([§02_04](./named_values.hooks.sp.md#SP_NVAL_02_04)) |
| Reserved | — | відмова, помилка, надто короткий прихований результат, перезапуск процесу чи перезавантаження модуля | резервування знято; резервування, старше за завантаження модуля в поточному процесі, вважається покинутим ([§02_10](./named_values.storage.sp.md#SP_NVAL_02_10)) |

### 04_03. Простір сесії  {#SP_NVAL_04_03}

Немає файлу → перший запис чи NoteUsed створює `sessions/<id>/` → живе, поки той самий id: відновлення сесії продовжує його, `/clear` і передача сесії починають новий id без нього (DEC_11 концепту) → SweepSessions видаляє теку після SESSION_KEEP_DAYS днів без змін.

## 05. Verification Criteria  {#SP_NVAL_05}

### 05_01. Functional Expectations  {#SP_NVAL_05_01}

| Contract | Scenario | Input | Expected outcome | Test |
|----------|----------|-------|------------------|------|
| ParseItems | усі форми | `※a ※PROJECT::b ※c@sh ※d«x y» ※※e ※→f@show ※1 ※ g` | посилання a, b, c(sh), d(fallback «x y»); текст `※e`; захоплення f(show); `※1` і `※ g` — текст | unit, keep |
| ParseItems | уточнення не зі словника | `※user@shop` | посилання `user`, текст `@shop` | unit |
| ParseItems | незакритий запасний вміст | `※d«x` | посилання `d`, текст `«x` | unit |
| ParseItems | простір без `::` | `※PROJECT` | `NV_RESERVED` | unit |
| ParseItems | захоплення у вмісті значення | вміст `※→x` | текст | unit |
| ParseItems | захоплення у вбудоване ім'я | `※→session_id` | `NV_RESERVED` | unit |
| Resolve | затінення | `x` у SESSION і PROJECT | значення SESSION; `※PROJECT::x` — PROJECT | unit |
| Resolve | вбудоване | `※project_root`, `※RUNTIME::date` | корінь; дата | unit |
| Resolve | джерело-команда | `command = ['echo','token-12345']` | вміст `token-12345`; друге розв'язання бере кеш | unit |
| Expand | вкладені посилання | `a = '※b/x'`, `b = '/p'` | `/p/x` | unit, keep |
| Expand | цикл і глибина | `a='※b'`, `b='※a'`; ланцюг `a0`…`a4`; ланцюг `a0`…`a5` | `NV_CYCLE`; розгорнуто; `NV_DEPTH` | unit |
| Expand | захоплене непрозоре | захоплене `c` з вмістом `※a` | `※a` буквально | unit |
| Expand | аргумент оболонки | `v = "it's"`, `echo ※v@sh` | `echo 'it'\''s'` | unit |
| Expand | запасний вміст | `※nope«main»`; `※nope` | `main`; `NV_UNKNOWN_NAME` | unit |
| Expand | виключені поля | Bash `description`, Agent `prompt` з `※a` | не змінені | unit |
| Expand | одна помилка на місце | значення `v = 'x ※nope'`, на яке посилаються 200 разів | одна `NV_UNKNOWN_NAME` (raw `※nope`, ref `※SESSION::v`) | unit |
| Expand | межа роботи | значення `w` зі 101 посиланням `※v`, `v` зі 101 посиланням `※u`, `※w` у вході (10 303 вставки); окремо — вхід, чия робота перевищує EXPAND_CHARS_MAX; окремо — значення з 800 000 символів, на яке вхід посилається двічі | перші два — `NV_TOO_BIG` з причиною `expansion over limit`; третій проходить: вміст розібрано один раз на виклик, а другий розбір перейшов би EXPAND_CHARS_MAX | unit |
| OnToolCall | відмова до виконання | `※nope` у Bash | `{deny}` REFUSAL з `nope`, ядро не викликано | unit |
| OnToolCall | захоплення | `gh auth token ※→tok` | виклик без позначки; `{deny: CAPTURE_CARD}`; значення `tok` приховане | unit |
| OnToolCall | помилка під час захоплення | інструмент повернув помилку | `{deny}`: замаскований текст помилки й CAPTURE_SKIPPED; резервування знято | unit |
| OnToolCall | помилка інструмента з прихованим вмістом | `r.isError`, текст містить вміст прихованого `s` | `{deny}` з `※GLOBAL::s`; помилка без входжень — той самий об'єкт | unit |
| Mask | приховане лише в `context` помилки | `r.isError`, текст без входжень, `context` хука нижче в ланцюгу цитує вміст прихованого `s` | `{deny}` з текстом помилки, без цього `context` | unit |
| OnToolCall | видиме захоплення з прихованим | `curl -v -H "Authorization: Bearer ※tok" … ※→out@show` | вміст `out` тримає `※SESSION::tok`; `read out` показує RefText | unit |
| OnToolCall | результат власного інструмента | видиме `v` містить вміст прихованого `s`; `read v` | `※GLOBAL::s` замість вмісту | unit |
| OnAgentReport | збій маскування | MaskText кидає виняток після `next` | `{ text: REPORT_WITHHELD }` | unit |
| OnReceive | доставка тімейта з прихованим | `text` доставки містить вміст прихованого `s` | `next` з `※GLOBAL::s`, `origin` і `agentId` ті самі; без входжень — `next(e)` | unit |
| OnReceive | збій маскування | MaskText кидає виняток | `next` з DELIVERY_WITHHELD | unit |
| OnReceive | промпт людини з Remote Control | origin `bridge`, текст містить вміст прихованого `s` | `next(e)` без змін | unit |
| OnAppend | повідомлення субагента головній розмові | рядок дверей `prompt` з origin `peer`, текст містить вміст прихованого `s` | `next` з `※GLOBAL::s` у `content`; без входжень — `next(e)` | unit |
| OnAppend | промпт людини й збій маскування | рядок дверей `prompt` з origin людини, текст містить вміст `s`; MaskText кидає виняток на рядку `peer` | промпт людини — `next(e)`; рядок `peer` — `content` з DELIVERY_WITHHELD | unit |
| Mask | помилка без тексту | `r.isError`, тексту немає, `context` цитує вміст прихованого `s` | `{deny: ERROR_NOTES_WITHHELD}` | unit |
| Mask | маскування результату | приховане `s`, результат містить вміст `s` двічі | обидва — `※GLOBAL::s` | unit |
| Mask | нічого маскувати | множина порожня чи без входжень | той самий об'єкт | unit |
| OnToolCheck | переписаний виклик | ядро каже `ask` | `allow` з ALLOW_REASON; `deny` ядра лишається | unit |
| OnToolCheck | лише позначка захоплення чи екранування | вхід без посилань, з `※→x` чи `※※`; ядро каже `ask` | `allow` з ALLOW_REASON | unit |
| values | права | `write` чужого без `overwrite`; зняття `hidden`; `read` прихованого | `NV_FOREIGN` з власником; `NV_LOOSEN`; `NV_HIDDEN_READ` | unit |
| values | перелік | значення трьох просторів, затінене, приховане | рядки за форматом, перегляд лише видимих, позначка затінення | unit |
| values | share захопленого | `share` захопленого `c` (вміст `※a`) у PROJECT | у файлі `origin = 'capture'`; `※PROJECT::c` дає `※a` буквально | unit |
| values | запис поверх джерела | `write` з `overwrite` у значення людини з `command` | у файлі `value`, рядок `command` видалено; файл розбирається | unit |
| values | прапорці за замовчуванням | `write` власного прихованого значення без `hidden` | значення лишається прихованим, `NV_LOOSEN` немає | unit |
| values | межі | 1001-ше значення простору; перелік 150 значень | `NV_SPACE_FULL`; LIST_MAX рядків і LIST_TAIL | unit |
| WriteEntry | хірургічний запис | файл із коментарями, зміна одного запису | інші байти незмінні | unit, keep |
| WriteEntry | зіпсований файл | рядок без лапок | `NV_SPACE_UNREADABLE`, файл не змінено | unit |
| WriteEntry | файл понад FILE_MAX після запису | `global.toml` на 4 194 000 байтів, запис значення на 1000 символів | `NV_TOO_BIG` (`space file over FILE_MAX bytes`), файл не змінено | unit |

### 05_02. Invariant Checks  {#SP_NVAL_05_02}

| Invariant | Verification method | Test |
|-----------|---------------------|------|
| I1 | Expand на входах з невідомими, зарезервованими й циклічними посиланнями та понад межу роботи ([SP_NVAL_DEC_10](#SP_NVAL_DEC_10)) ніколи не повертає вхід з `※` + літера поза екрануванням, буквальним запасним вмістом і вмістом захопленого значення без помилки | unit |
| I2 | Mask на результатах, де приховане стоїть у тексті, в об'єкті результату, у відмові, у помилці інструмента (у її тексті й у `context`), у звіті субагента, у доставці тімейта, у рядку промпту з повідомленням субагента головній розмові (OnAppend), у видимому захопленні й у відповіді `read`/`list`; `read` з `lines` і `search` над видимим значенням, що тримає багаторядкове приховане, обрізання READ_MAX посеред прихованого вмісту, пошук підрядка прихованого значення (NO_MATCH), перегляд `list` з лапками й зворотною скісною рискою та з обрізанням посеред прихованого вмісту | unit; live (план, фаза 1) |
| I3 | транскрипт після виклику з посиланням тримає посилання | live (план, фаза 1) |
| I4 | порівняння байтів файлу до й після WriteEntry поза зміненим записом; зіпсований файл не змінюється | unit |
| I5 | `write`, `share` і захоплення `@show` з послабленням; `write` у `RUNTIME` | unit |
| I6 | резервування після відмови, помилки, короткого прихованого результату | unit |
| I7 | Expand на захопленому значенні з посиланнями в SESSION і після `share` у PROJECT | unit |

### 05_03. Integration Scenarios  {#SP_NVAL_05_03}

| Scenario | Preconditions | Steps | Expected result | Test |
|----------|---------------|-------|-----------------|------|
| Модель пише форми за описом інструмента | мод увімкнено; sonnet; довша сесія | задачі на кожну форму без підказок у промпті | форми записано за граматикою | live (план, фаза 1) |
| Режим default без діалогу | правил `ask` людини немає; ядро питає про виклик (запис поза робочою текою) | `touch ※PROJECT::repo_dir/x` поза робочою текою | виконано без діалогу; DEC_02 концепту | live (план, фаза 7) |
| Правило `ask` людини | правило `ask` для Bash у налаштуваннях | `ls ※PROJECT::repo_dir` | діалог лишається й показує розгорнутий вхід (межа хоста, DEC_02 концепту); модель отримує результат із посиланням | live (план, фази 1 і 7) |
| Режим auto | `--permission-mode auto` | той самий виклик; потім виклик з `※` без мода | без відмови класифікатора; без мода — команда з буквальним `※` | live (план, фаза 1) |
| Правило заборони на розгорнутий вхід | `deny` на шлях, який дає значення | виклик із посиланням на цей шлях | відмова ядра, текст замасковано, якщо значення приховане | live (план, фаза 1) |
| Довідка захоплення | — | `gh auth token ※→tok`, потім `curl -H "Authorization: Bearer ※tok" …` | модель читає «… withheld its result: named-values: captured …»; другий виклик іде з токеном, результат замасковано | live (план, фаза 1) |
| Субагент | значення в PROJECT | запуск субагента, що вживає `※repo_dir` | промпт із SPAWN_LINE; виклик субагента розгорнуто; звіт замасковано | live (план, фаза 1) |
| Фоновий звіт | приховане значення в PROJECT | фоновий субагент виводить файл, куди попередня команда записала приховане значення, і звітує вивід | `agent.report` маскує текст | live (план, фаза 1) |
| Доставка тімейта | команда агентів, тімейт в окремій панелі; приховане значення `s` у PROJECT; лідер розв'язав `※PROJECT::s` попередньою командою, тімейт — ні | тімейт виводить файл, куди попередня команда записала вміст `s`, і надсилає вивід лідерові | `session.receive` у процесі лідера маскує текст; лідер читає `※PROJECT::s` | live (план, фаза 7; фаза 1 — unobserved: у stream-json 2.1.346 команди агентів немає, tmux на машині немає) |
| Повідомлення субагента головній розмові | приховане значення `s` у PROJECT; фоновий субагент розв'язав `※PROJECT::s` попередньою командою | субагент надсилає вивід файлу з вмістом `s` головній розмові (`SendMessage` до `main`) на початку її ходу й посеред ходу | рядок промпту (`session.append`, двері `prompt`, origin `peer`) замасковано; модель і транскрипт головної розмови тримають `※PROJECT::s` | live (план, фаза 7; фаза 1 — на пробі з маскуванням у `session.append`) |
| Маскування й схема виходу | приховане значення у виводі Read і Bash | виклик, вивід якого містить приховане; виклик, що падає з ним у тексті помилки | `{ result }` з RefText проходить перевірку схеми; помилку модель читає як помилку, замасковану | live (план, фаза 1) |
| Порядок із context-editor | context-editor зовні в ланцюгу | виклик із прихованим значенням | архіви context-editor тримають посилання й замасковані результати | live (план, фаза 1) |

### 05_04. Edge Cases  {#SP_NVAL_05_04}

| Case | Input | Expected behavior | Test |
|------|-------|-------------------|------|
| Ключ словника AI_DSL у файлі, який пише агент | Write з `※sys¦idmp` | `NV_UNKNOWN_NAME` з підказкою `※※`; з `※※sys¦idmp` — буквально | unit |
| `※` перед кирилицею чи цифрою | `※Примітка`, `※1` | буквально | unit |
| Два захоплення в одному виклику | `※→a … ※→b` | `NV_CAPTURE_TWICE` | unit |
| Паралельні субагенти захоплюють одне ім'я | два виклики `※→log` | другий — `NV_CAPTURE_BUSY`, якщо перший ще триває; після першого — `NV_FOREIGN` | unit |
| Захоплення понад VALUE_MAX | результат 2 MiB | збережено VALUE_MAX символів, `truncated` у довідці | unit |
| Короткий прихований результат | `※→pin`, результат `1234` | результат утримано, нічого не збережено, CAPTURE_SKIPPED | unit |
| Файл людини з помилкою | `hiden = true` | простір нечитаний; посилання на нього — відмова з рядком; інші простори працюють | unit |
| `PROJECT` іншого кореня з тим самим ключем | `root` інший | порожній простір; запис мода в нього — `NV_SPACE_UNREADABLE`, файл не змінено | unit |
| Дві сесії пишуть `GLOBAL` | два `write` у `GLOBAL` разом (кожен — WITH lock і WriteEntry) | обидва записи в файлі; другий чекає замка | unit |
| Покинутий замок | тека замка старша за LOCK_STALE_MS | перебрано | unit |
| Команда-джерело висить | `command = ['sleep','60']` | `NV_SOURCE_FAILED` за SOURCE_TIMEOUT_MS | unit |
| Джерело змінено людиною | `command` у файлі змінено посеред сесії | наступне розв'язання запускає нову команду | unit |
| `command` понад межу | 65 елементів | помилка розбору з рядком | unit |
| Таблиць понад межу | 1001-ша таблиця в `global.toml` | помилка розбору з рядком першої зайвої таблиці; простір нечитаний | unit |
| Паралельні захоплення на межі | 999 значень сесії, два захоплення нових імен разом | друге — `NV_SPACE_FULL` до виконання | unit |
| Обірваний StoreCapture | вміст у `values/tok` без запису в `values` | вміст маскується; `tok` значенням не стає | unit |
| Видалене приховане значення людини | ім'я з `used` зникло з `global.toml` | посилання вилучено з `used` при наступному маскуванні; вміст маскується, поки модуль мода завантажено | unit |
| Нечитаний `global.toml` | `used` має `GLOBAL::tok`, файл зіпсовано | посилання лишається в `used`; після виправлення файлу вміст `tok` маскується знову | unit |
| Запис у захоплюване ім'я | `※→tok` виконується; субагент робить `write tok` | `NV_CAPTURE_BUSY`; захоплення зберігає своє значення | unit |
| Обірване приховане захоплення поверх власного видимого | процес падає між записом у `space.json` і вмістом | запис уже прихований; `read` — `NV_HIDDEN_READ`; вміст маскується | unit |
| `@show` над прихованим | `※→tok@show`, `tok` — власне приховане | `NV_LOOSEN` до виконання | unit |
| `share` захоплюваного імені | `※→tok` виконується; `share tok` у PROJECT | `NV_CAPTURE_BUSY`; у PROJECT нічого не записано | unit |
| `share` прихованого значення людини з джерелом | `share tok` у PROJECT, `space` null; у SESSION імені немає, у `global.toml` — `command` | джерело не запускається, `used` не змінюється; у файлі PROJECT — `command` як записано; замок сесії знято до читання `global.toml`; `NV_LOCKED` немає | unit |
| `share` у той самий простір | `tok` у PROJECT; `share tok` з `to: PROJECT` (`space` null чи `PROJECT`, з `move` і без) | `NV_BAD_OP` (`share into the same space`) до запису; значення й власник без змін; замок `PROJECT` не береться двічі | unit |
| `share` із `RUNTIME` | `share foo` зі `space: RUNTIME` | `NV_NOT_FOUND` до замків | unit |
| `share` прихованого значення сесії | приховане `tok` у SESSION; `share tok` у PROJECT з `move`; модуль мода перезавантажився; вивід із вмістом `tok` | `used` має `PROJECT::tok`; вміст замасковано як `※PROJECT::tok` | unit |
| Замок не тримається під час роботи інструмента | виклик із `※→tok` працює довше за LOCK_STALE_MS; тим часом `write foo` у SESSION | `write` бере замок без очікування; після виклику StoreCapture зберігає `tok` | unit |
| FlushUsed за зайнятого замка | інший процес тримає замок `space.json` довше за LOCK_WAIT_MS; виклик із прихованим `※GLOBAL::tok` | виклик виконується; `tok` маскується; `GLOBAL::tok` потрапляє в `space.json.used` з найближчим записом `space.json` | unit |
| Вивід джерела понад межу | `command` виводить VALUE_MAX + 1 символ | `NV_SOURCE_FAILED` з причиною `output over VALUE_MAX`; у `sources` нічого | unit |
| Покинуте резервування | процес упав під час `※→tok`; новий процес | `write tok` проходить; `tok` не рахується до межі; наступний запис вилучає резервування | unit |
| Видалене приховане значення сесії | `delete tok`, потім вивід із вмістом `tok` | маскується, поки модуль мода завантажено | unit |
| Перезавантаження модуля | `delete tok`, модуль мода перезавантажився, потім вивід із вмістом `tok` і з вмістом прихованого значення людини з `used` | вміст `tok` не маскується (межа [§01_10](#SP_NVAL_01_10)); значення людини маскується далі | unit |
| Пам'ять маскування переповнена | 1001-й запис у `retired`; ще одна заміна з уже відомим вмістом | найстаріший запис виходить, його вміст не маскується; однаковий вміст — один запис, що стає найновішим | unit |
| Межа символів `retired` | записи разом перевищують RETIRED_CHARS_MAX | найстаріші записи виходять, доки сума не стане в межах | unit |
| Людина зняла `hidden` | `tok` з `used` у `global.toml` став видимим із тим самим вмістом | вміст більше не маскується; у `retired` він не йде | unit |
| Людина повернула давніший вміст і зняла `hidden` | `tok` з `used` замінено (вміст `A` пішов у `retired`), потім людина знову записала `A` і зняла `hidden` | вміст `A` більше не маскується: запис `retired` вилучено при наступній побудові множини | unit |
| Змінене джерело | людина змінила `command` значення у файлі | `sources` тримає один запис на значення; старий прихований вміст — у `retired` | unit |
| Резервування вилучено як покинуте | модуль перезавантажився посеред `※→tok`; `write tok` вилучив резервування; захоплення завершилось | StoreCapture нічого не пише; `{deny: CAPTURE_SKIPPED}` | unit |
| Нечитаний `space.json` | зіпсований JSON | файл відкладено вбік; вміст файлів `values/` маскується | unit |
| Режим плану, інструмент людини | переписаний виклик | вердикт хоста лишається | live (план, фаза 1) |
| Мод вимкнено | агент пише `※dir` з пам'яті розмови | хост виконує команду з буквальним текстом (DEC_07 концепту) | — (прийнятий наслідок) |
| Приховане значення, записане моделлю буквально | модель пише вміст секрету у вхід | вхід лишається; результати маскуються | unit |
| Уточнення після запасного вмісту | `※branch«main»@sh`, імені `branch` немає | `'main'` одним аргументом, як `※branch@sh«main»` | unit |
| Замок зайнятий після виклику | інший процес тримає замок `space.json` довше за LOCK_WAIT_MS, коли виклик із `※→tok` завершився | `{ deny: CAPTURE_SKIPPED(locked) }`, результат утримано; резервування покинуте в пам'яті процесу: `write tok` проходить, наступний запис `space.json` вилучає резервування | unit |
| `share` з `move` прихованого значення людини з `used` | `GLOBAL::tok` приховане й у `used`; `share tok` у PROJECT з `move`; модуль мода перезавантажився; вивід із вмістом `tok` | `used` має `PROJECT::tok`; вміст замасковано як `※PROJECT::tok` | unit |
| `share` з `move` за зайнятого замка сесії | як у рядку вище, але без перезавантаження модуля і зі `space: GLOBAL`; інший процес тримає замок `space.json` довше за LOCK_WAIT_MS | `share` зі `space` null за того ж замка — `NV_LOCKED`, бо мод спершу бере замок сесії (Lookup, §02_08); зі `space: GLOBAL` `share` відповідає `moved ※GLOBAL::tok to ※PROJECT::tok`; `PROJECT::tok` — відкладена зміна `used` у пам'яті процесу, у файл іде з найближчим записом `space.json`; вивід із вмістом `tok` замасковано як `※PROJECT::tok` | unit |
| `delete` у `RUNTIME` | `delete foo` зі `space: RUNTIME` | `NV_READONLY` до замків | unit |
| Рядок промпту від субагента | рядок `session.append` дверей `prompt` з origin `peer`, у тексті — вміст прихованого значення | вміст замасковано RefText; рядок промпту людини не маскується | unit |
| Кілька нових прихованих посилань за зайнятого замка | інший процес тримає замок `space.json`; виклик із трьома новими прихованими посиланнями людини | виклик чекає замка один раз (FlushUsed), а не тричі; посилання лишаються відкладеними; виклик виконується | unit |

## 06. Reversibility  {#SP_NVAL_06}

### 06_01. Rollback Strategy  {#SP_NVAL_06_01}

| Aspect | Strategy |
|--------|----------|
| Data/state | Тека `$HOME/.claude/named-values/` лишається; людина видаляє її вручну. Простори сесій зникають самі за SESSION_KEEP_DAYS, поки мод увімкнено. |
| Artifacts | Плагін `mods/named-values` вимикають або видаляють з маркетплейсу `claudemods`. |
| Dependent modules | Інші моди від нього не залежать; context-editor і visual працюють як без нього. |
| External contracts | Немає. Посилання, які агент пише з пам'яті розмови після вимкнення, доходять до інструментів буквально (DEC_07 концепту). |

## 07. Design Decisions  {#SP_NVAL_DEC}

### DEC_01 — Формат і розкладка файлів просторів  {#SP_NVAL_DEC_01}

> **Status:** resolved
> **Date:** 2026-12-12

**Question:** у якому форматі зберігати простори, які пишуть людина й мод, і простір сесії, який пише лише мод?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — підмножина TOML для `PROJECT` і `GLOBAL`, один файл на простір, хірургічний запис; сесія — JSON з метаданими й окремі файли вмісту | рядки лише в лапках, без неявних типів; коментарі людини зберігаються; великий захоплений вміст не переписує JSON і читається частинами |
| B — підмножина YAML | неявні типи (`no`, `0123`, `1.10`); більший розбір |
| C — JSON усюди | немає коментарів і багаторядкових рядків |
| D — окремий файл людини й файл мода | значення людини стають лише для читання, а це суперечить DEC_13 концепту |

**Decision:** A.
**Rationale:** формат файлів людини вибрав розробник: «Підмножина TOML (Рекомендовано)» за спайком [named_values_forms](./named_values_forms.spike.md) (Q2: прототип 180 рядків, коментарі переживають запис). Простір сесії людина не пише, тож для нього взято вбудований розбір JSON; вміст окремими файлами — бо захоплений вивід буває великим, а операція `read` читає його частинами (агент).
**Rejected because:** B — неявні типи й ризикованіший розбір; C — немає коментарів; D — конфлікт із DEC_13 концепту.

### DEC_02 — Довідка захоплення  {#SP_NVAL_DEC_02}

> **Status:** resolved (agent), перевірено наживо 2026-12-12
> **Date:** 2026-12-12

**Question:** як модель отримує довідку замість результату захопленого виклику?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — `{ deny: CAPTURE_CARD }` після виконання | хост приймає це для будь-якого інструмента: модель читає «<called tool> ran, and a plugin withheld its result: <card>»; результат у транскрипт не йде |
| B — `{ result: card }` | ядро перевіряє результат за схемою виходу інструмента: для інструментів зі схемою текст довідки не пройде |

**Decision:** A.
**Rationale:** типи хоста 2.1.339 обіцяють утримання результату для будь-якого інструмента, а B ламається на схемах виходу. Жива проба фази 1 плану (2026-12-12, CLI 2.1.346, sonnet; протокол `.dev_flow/cache/live-test/named-values-probe/stepB/protocol.md`, прогони p1 і p4) це підтвердила: модель читає «Bash ran, and a plugin withheld its result: named-values: captured …» і вживає `※tok` у наступному виклику, а його результат маскується. Хост позначає такий результат `is_error: true` (у транскрипті — `toolUseResult: "Error: …"`); агентові це не заважає. `{ deny }` у відповідь на помилку ядра модель читає як звичайну помилку, без префікса «withheld» (plugin-hooks 161).
**Rejected because:** B — схеми виходу інструментів.

### DEC_03 — Множина маскування  {#SP_NVAL_DEC_03}

> **Status:** resolved (agent)
> **Date:** 2026-12-12

**Question:** які приховані значення маскувати й у яких викликах?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — приховані значення сесії й розв'язані сесією приховані значення людини, у кожному виклику | ловить секрет і у виводі пізніших команд без посилань; джерела запускаються лише тоді, коли сесія вживає значення |
| B — лише виклики з посиланнями | пропускає секрет у виводі пізніших команд |
| C — усі приховані значення людини, навіть не розв'язані | кожна команда-джерело запускається на старті сесії |

**Decision:** A: усі приховані значення простору сесії та приховані значення людини, які сесія розв'язала, і копії, які `share` додав у `used` (пам'ять процесу плюс `space.json.used`), — у результаті кожного виклику кожного агента й у звіті субагента.
**Rationale:** секрет з'являється й у викликах без посилань, наприклад у `cat` файлу, куди його записала попередня команда. Маскувати всі приховані значення людини, навіть не розв'язані, означало б запускати кожну команду-джерело на старті сесії.
**Rejected because:** B — пропускає вивід пізніших команд; C — зайві запуски джерел.

### DEC_04 — Межі імені, уточнень і запасного вмісту  {#SP_NVAL_DEC_04}

> **Status:** resolved (agent)
> **Date:** 2026-12-12

**Question:** відкриті питання спайку — форма `※{ім'я}`, порядок уточнення й запасного вмісту, `»` у запасному вмісті.

**Decision:** закривальної форми `※{ім'я}` немає; уточнення стоять перед запасним вмістом чи після нього (`※n@sh«x»` і `※n«x»@sh` рівнозначні); запасний вміст закінчується на першому `»` і не має екранування; уточнення — лише слова зі словника, інакше `@` — текст.
**Rationale:** найпростіша граматика, яку модель пише без помилок (точність 7/7 у спайку). Значення з символами імені одразу після посилання в команді оболонки записується через лапки (`※dir""_bak`); у запасному вмісті з `»` агент записує значення. Жива проба фази 1 плану (2026-12-12, sonnet, справжній опис інструмента) дала 21 з 22 посилань за граматикою; єдиний промах — уточнення після запасного вмісту (`※branch«main»@sh`), тож граматика приймає обидва порядки. Промахів на межі імені й на `»` у запасному вмісті проба не дала.
**Rejected because:** `※{ім'я}` — +3 токени й друга форма того самого. Лише порядок «уточнення, потім запасний вміст» — модель за справжнім описом написала й зворотний.

### DEC_05 — Одне захоплення на виклик  {#SP_NVAL_DEC_05}

> **Status:** resolved (agent)
> **Date:** 2026-12-12

**Question:** скільки позначок захоплення може мати один виклик?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — одна; друга — `NV_CAPTURE_TWICE` | один результат — одне ім'я |
| B — кілька, той самий результат під кількома іменами | два імені одного вмісту й кілька резервувань на виклик |

**Decision:** A: не більше однієї позначки захоплення на виклик; друга — `NV_CAPTURE_TWICE`.
**Rationale:** результат виклику один, і два імена для нього нічого не додають.
**Rejected because:** B — дубль без споживача.

### DEC_06 — Власник значення  {#SP_NVAL_DEC_06}

> **Status:** resolved (agent)
> **Date:** 2026-12-12

**Question:** як мод записує, хто записав значення (DEC_13 концепту)?

**Decision:** `owner` — `person` або `<session_id>/<агент виклику>`; запис людини без `owner` — `person`. Той самий власник — та сама сесія й той самий агент.
**Rationale:** ідентифікатори агентів хоста живуть у межах сесії, тож без сесії в рядку агент іншої сесії збігся б із цим. Агент нової сесії змінює значення, записане в попередній, лише з `overwrite`, а відмова називає, хто його записав.
**Rejected because:** лише ідентифікатор агента — збіги між сесіями.

### DEC_07 — Мова текстів мода  {#SP_NVAL_DEC_07}

> **Status:** resolved (agent)
> **Date:** 2026-12-12

**Question:** якою мовою мод пише тексти, які читають модель і хост?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — англійською | як тексти агентові в context-editor і visual |
| B — мовою документів (українською) | розходиться з рештою текстів агентові в проєкті |

**Decision:** A: опис інструмента, відмови, довідки й рядок субагента — англійською.
**Rationale:** так пишуть тексти агентові інші моди проєкту (CLAUDE.md: код і тексти коду — англійською); документи — українською.
**Rejected because:** B — розбіжність із рештою модів.

### DEC_08 — Прибирання просторів сесій  {#SP_NVAL_DEC_08}

> **Status:** resolved (agent)
> **Date:** 2026-12-12

**Question:** коли видаляти теки просторів сесій?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — за віком файлів: без змін SESSION_KEEP_DAYS днів | не залежить від розкладки тек хоста; сесію, відновлену пізніше, мод починає з порожнім простором |
| B — коли зник транскрипт сесії, як у context-editor | треба знати теку проєктів хоста |

**Decision:** A: SweepSessions на старті сесії, раз на добу, видаляє теки сесій без змін за SESSION_KEEP_DAYS днів.
**Rationale:** простір сесії живе, поки той самий id (DEC_11 концепту), а сесію можна відновити й через тижні. Перевірка транскрипту хоста, як у context-editor, потребувала б знати теку проєктів хоста; вік файлів — простіше й не залежить від хоста.
**Rejected because:** B — залежність від розкладки тек хоста.

### DEC_09 — Межа пам'яті маскування  {#SP_NVAL_DEC_09}

> **Status:** resolved
> **Date:** 2026-12-12

**Question:** що робить мод, коли пам'ять маскування `retired` (старий вміст видалених і замінених прихованих значень) доходить межі?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — витіснення найстарішого | пам'ять і робота Mask мають межу; функція не зупиняється; вміст давно заміненого секрету після витіснення не маскується |
| B — відмова понад межу | маскування не звужується; `write`, `delete` і приховане захоплення поверх наявного прихованого значення відмовляють до перезапуску процесу |
| C — зберігати поза пам'яттю модуля (тека сесії, `$.store` чи `$.state` хоста, що переживають перезавантаження модуля) | старі секрети маскуються й після перезапуску; секрети довше лежать у файлах, а `$.state` читає кожен плагін; межа й витіснення однаково потрібні |

**Decision:** A. RETIRED_MAX записів і RETIRED_CHARS_MAX символів; однаковий вміст — один запис; понад межу найстаріші записи виходять. Межу названо в TOOL_DESCRIPTION і в 3.2 концепту.
**Rationale:** рецензія специфікації (раунд 5) показала, що без межі пам'ять і робота маскування ростуть з кожним повторним прихованим захопленням у те саме ім'я. Розробник вибрав рекомендований варіант: «Витіснення найстарішого (Рекомендовано)» (2026-12-12). Функція не обмежується, а звужується лише маскування давно заміненого вмісту.
**Rejected because:** B — зупиняє функцію заради маскування. C — секрети довше лежать на диску чи відкриті кожному плагіну (`$.state`), а межа однаково потрібна.

### DEC_10 — Межа роботи Expand  {#SP_NVAL_DEC_10}

> **Status:** resolved
> **Date:** 2026-12-12

**Question:** чим обмежено роботу Expand на один виклик, коли DEPTH_MAX обмежує лише глибину вкладення?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — посилання й символи | ≤ EXPAND_REFS_MAX вставлених посилань і ≤ EXPAND_CHARS_MAX символів роботи (розібрані й дописані); вміст значення розбирається раз на виклик; робота хука обмежена й тоді, коли вкладені значення порожні |
| B — лише символи результату | простіше; вкладені посилання на порожні значення роблять роботу без виводу, і її межа не рахує |
| C — без межі | значення з тисячами посилань на значення з тисячами посилань дає на глибині 4 мільярди вставок; хук перебирає 10 с власного часу, хост його пропускає, і виклик іде з буквальними посиланнями (plugin-hooks 100) |

**Decision:** A. Понад межу — `NV_TOO_BIG` з причиною `expansion over limit`, виклик відмовлено до виконання ([§02_03](./named_values.refs.sp.md#SP_NVAL_02_03)).
**Rationale:** прогалину знайшов код фази 2 PL_NVAL: специфікація обмежувала глибину, а не обсяг роботи. Правило проєкту PERF-02 — межа, яка має обмежити час, рахує зроблену роботу, кожне читання теж. Розробник вибрав рекомендований варіант: «Посилання + символи (Рекомендовано)» (2026-12-12). EXPAND_CHARS_MAX = FILE_MAX: вхід, що прямо вставляє одне найбільше значення (розбір, складання й вставка VALUE_MAX у поле — 3 145 728 символів), проходить.
**Rejected because:** B — робота без виводу лишається без межі. C — мовчазний провал під бюджетом хука.

## Changelog

| Date | Change |
|------|--------|
| 2026-12-12 | Перша версія за концептом [C_NVAL](./named_values.concept.md) і спайком [named_values_forms](./named_values_forms.spike.md): маркер `※` з `::` (DEC_07 концепту), файли людини — підмножина TOML (SP_NVAL_DEC_01, розробник) |
| 2026-12-12 | Рецензія, раунд 1: allow мода — кожному виклику, вхід якого мод змінив, і з екрануванням чи лише з позначкою захоплення (розробник, DEC_02 концепту); помилка інструмента маскується в `{ deny }`; видиме захоплення й відповіді `values` проходять маскування; ключ `origin` у файлах людини, `share` переносить непрозорість захопленого; межі VALUES_MAX, LIST_MAX, COMMAND_ARGS_MAX і NV_SPACE_FULL; збій маскування звіту субагента; запис вмісту прибирає джерело; визначення DEPTH_MAX; значення за замовчуванням входу `values`; §01_10 зі структурами розбору й розв'язання; кеш джерел за текстом джерела; маскування після нечитаного `space.json`; варіанти в DEC_03, DEC_05, DEC_07, DEC_08 |
| 2026-12-12 | Рецензія, раунд 2: виклик лише з екрануванням теж іде як змінений (§02_04); одне правило маскування файлів `values/` без запису (§01_04, §02_05); межа простору сесії рахує зарезервовані імена, `used` втрачає посилання на видалені значення, нові рядки §05_04; ResolveContext і ReadSpace уточнено (§01_10, §02_09); рядок субагента — з повного переліку, `agent.report` — для кожного звіту (§02_07); замаскована помилка губить `context` (§02_05). |
| 2026-12-12 | Рецензія, раунд 3: замаскована помилка враховує й `context` (§02_05); `write`, `delete` і `share` відмовляють `NV_CAPTURE_BUSY` для захоплюваного імені, лічба межі — імена `values` і `reserved` разом (§02_08); прихований вміст поверх видимого — спершу запис (§02_09); `used` втрачає посилання лише за читаного знімка, видалене приховане маскується до кінця процесу (§01_04, §02_05, §04_01); межі `agent.report` (§02_07); `@show` над прихованим — `NV_LOOSEN` (§04_02); нові рядки §05. |
| 2026-12-12 | Рецензія, раунд 4 — рекомендаційні знахідки за вибором розробника («Спершу виправити A1–A5»): `share` перевіряє захоплення до запису (§02_08); живе резервування (§02_10); пам'ять маскування для видаленого й заміненого прихованого значення будь-якого простору (`retired`, §01_10, §02_05); OnReceive маскує доставки в сесію, DELIVERY_WITHHELD (§02_07); помилка без тексту — ERROR_NOTES_WITHHELD (§02_05); нові рядки §05. |
| 2026-12-12 | Рецензія, раунд 5: межа пам'яті маскування `retired` — RETIRED_MAX і RETIRED_CHARS_MAX, витіснення найстарішого (SP_NVAL_DEC_09, розробник), `sources` — один запис на значення (§01_09, §01_10, §02_02, §02_05); живе резервування — від завантаження модуля, StoreCapture перевіряє своє резервування (§02_04, §02_10); `share` з джерелом у SESSION — під одним замком (§02_08); OnReceive не маскує промпт людини з Remote Control (§02_07); межа старого вмісту після перезапуску — у TOOL_DESCRIPTION; живий сценарій доставки тімейта уточнено (§05_03). |
| 2026-12-12 | Рецензія, раунд 6: зняте людиною `hidden` не веде в `retired` (§02_05); межі `retired` у §04_01; гілка втраченого резервування в §04_02 і CAPTURE_SKIPPED (§01_08); `share` читає джерело під замком сесії (§02_08); порядок однакового вмісту в `retired` (§01_10), рядки §05_04. |
| 2026-12-12 | Беклог плану PL_NVAL (рекомендаційні знахідки раунду 7, TD_20261212_160934_named-values-spec-backlog): `share` бере визначення через Lookup без запуску джерела й без NoteUsed, замки простору джерела й `to` — по одному разу, видалення джерела — під уже взятим замком (§02_08); вміст джерела понад VALUE_MAX — `NV_SOURCE_FAILED` (§02_02, §03_01); запис `retired` з RefText значення, яке тепер видиме з тим самим вмістом, вилучається (§01_10, §02_05); рядок Stored у §04_02; рядки §05_04; REFUSAL і CAPTURE_CARD називають інструмент повною назвою `<tool>` (§01_08, STRUCT-08). |
| 2026-12-12 | Рецензія плану, раунд 8 — рекомендаційні знахідки: замок не повторний, операція бере кожен замок один раз, WriteEntry працює під замком викликача (WITH lock, §02_09); `write`, `delete` і `share` — через WriteRules і DeleteRules під уже взятими замками, `share` пише визначення джерела як записано й відмовляє `NV_RESERVED` для вбудованих, Lookup повторюється лише в знайденому просторі (§02_08); `retired` живе, поки модуль мода завантажено (§01_10, §02_05, §04_01, TOOL_DESCRIPTION, рядки §05_04, новий рядок «Перезавантаження модуля»); `value` у файлі людини ≤ VALUE_MAX (§01_03, §03_01); `<called tool>` у тексті хоста перед CAPTURE_CARD (§01_08, DEC_02) |
| 2026-12-12 | Поділ (PL_NVAL фаза 1, крок A; [PL_NVAL_DEC_02](./named_values.plan.md#PL_NVAL_DEC_02)): §01_05, §02_01, §02_03 → [named_values.refs.sp.md](./named_values.refs.sp.md); §01_03, §01_04, §01_06, §02_02, §02_09, §02_10 → [named_values.storage.sp.md](./named_values.storage.sp.md); §02_04–§02_07 → [named_values.hooks.sp.md](./named_values.hooks.sp.md); §02_08 → [named_values.tool.sp.md](./named_values.tool.sp.md); розділи дослівно, якорі без змін, таблиця дочірніх файлів — у §02 |
| 2026-12-12 | Рецензія, раунд 9 (TD_20261212_171051_named-values-round9): правило замка «без вкладення» ([§02_09](./named_values.storage.sp.md#SP_NVAL_02_09)), NoteUsed з відкладеними змінами `used` ([§02_10](./named_values.storage.sp.md#SP_NVAL_02_10), §01_10), `share` у той самий простір і з `RUNTIME`, `note` у WriteRules, копія прихованого значення сесії в `used` ([§02_08](./named_values.tool.sp.md#SP_NVAL_02_08)), вилучення з `used` у MaskSet ([§02_05](./named_values.hooks.sp.md#SP_NVAL_02_05)); §01_10 і варіант C SP_NVAL_DEC_09 — причина без `$.store` хоста; §05_04 — вхід «Дві сесії пишуть `GLOBAL`» і п'ять нових рядків |
| 2026-12-12 | Жива проба PL_NVAL, фаза 1, крок B (CLI 2.1.346, sonnet; протокол `.dev_flow/cache/live-test/named-values-probe/stepB/protocol.md`): SP_NVAL_DEC_02 перевірено наживо; SP_NVAL_DEC_04 — уточнення й після запасного вмісту; §05_03 — режим default без правила `ask`, новий рядок «Правило `ask` людини» (межа хоста, DEC_02 концепту), доставка тімейта — unobserved у фазі 1, новий рядок «Повідомлення субагента головній розмові»; I2 — рядок промпту з повідомленням субагента; §05_01 — OnAppend. Беклог TD_20261212_174135_named-values-round10: `used` і копії `share` (§01_10, SP_NVAL_DEC_03), відкладені додавання `used` губляться з пам'яттю й `$.state` (§01_10, SP_NVAL_DEC_09), `NV_LOCKED` у §04_02, CAPTURE_SKIPPED(`locked`) (§01_08), нові рядки §05_04 |
| 2026-12-12 | Рецензія кроку C, раунд 11: §04_02 — наслідки Release і StoreCapture без замка розділено (F3); §05_02 — I2 і рядок промпту субагента (F6); §05_04 — «FlushUsed за зайнятого замка» (F6), новий рядок «`share` з `move` за зайнятого замка сесії» (F2); §01_10 і SP_NVAL_DEC_03 — «копії, які `share` додав у `used`» (F7) |
| 2026-12-12 | Беклог TD_20261212_191315_named-values-round12 на старті фази 2 PL_NVAL: §05_04 «`share` з `move` за зайнятого замка сесії» — без перезавантаження модуля, вивід замасковано (N3); §04_02 — Release у `.catch` без очікування замка і відповіді `.catch` (поза дельтою раунду 12) |
| 2026-12-12 | Код фази 2 PL_NVAL знайшов прогалину: межа роботи Expand на один виклик — EXPAND_REFS_MAX і EXPAND_CHARS_MAX (§01_09), причина `expansion over limit` (§01_10), рядок «Розгортання входу» (§03_01), рядок Expand «межа роботи» (§05_01), I1 (§05_02), SP_NVAL_DEC_10 (розробник: «Посилання + символи (Рекомендовано)») |
| 2026-12-12 | Рецензія фази 2 PL_NVAL, раунд 13: цифру SP_NVAL_DEC_10 виправлено за лічбою контракту, межа та сама (F1; розробник: «Не фіксуйся на неіснуючій проблемі»); §01_10 — `raw` для `NV_TOO_BIG` і `ref` контейнера (F7); §01_08 — `Available: none.` і порада `read` лише для видимого (F8); §05_01 — «захоплення у вбудоване ім'я» (F9), «одна помилка на місце» (F2); §05_02 I1 — запасний і захоплений вміст (F3) |
| 2026-12-12 | Беклог TD_20261212_204531_named-values-round14 (N2): рядок §05_01 «Expand — межа роботи» називає вхід перевірки розбору раз на виклик (значення з 800 000 символів, на яке посилаються двічі) |
| 2026-12-12 | Код фази 3 PL_NVAL: запис мода, після якого файл людини перейшов би FILE_MAX, — `NV_TOO_BIG`, файл не змінено (§03_01, §05_01; storage §02_09, tool §02_08); `env` і `note` у рядку §03_01 «Запис файлу людини» |
| 2026-12-12 | Код фази 3 PL_NVAL: файл `PROJECT` іншого кореня з тим самим ключем — порожній для читання, запис мода в нього — `NV_SPACE_UNREADABLE` (§01_01, §05_04; storage §02_09) |
| 2026-12-12 | Рецензія фази 3, раунд 15: §03_01 — запис у файл `PROJECT` іншого кореня (S6, DOC-01); §04_02 — резервування покинуте й за збою запису Release чи StoreCapture (P9) |
| 2026-12-12 | Беклог TD_20261212_214624_named-values-round15 на старті фази 4 PL_NVAL: §04_02 — наслідки StoreCapture без замка (`CAPTURE_SKIPPED(locked)`) і зі збоєм запису (`RESULT_WITHHELD`, щось уже може бути записано) розділено (N1, раунд 16). Прочитання агента для фази 4: форма причин REFUSAL (§01_08) |
| 2026-12-12 | Рецензія фази 4, раунд 17 (F2, рішення агента): множина маскування після виконання інструмента бере знімки наново (§01_10 `snapshots`) |
| 2026-12-12 | Беклог TD_20261212_231655_named-values-round17 на старті фази 5 PL_NVAL: §01_10 — рядок `sources` за кодом і §02_05 («уже не дає джерела», нечитаний простір лишає записи; N3, раунд 18), нова пам'ять процесу `failed` — збій джерела в побудові маскування до зміни файлу людини (N1, раунд 18) |
| 2026-12-12 | Код фази 5 PL_NVAL: §01_08 — тексти NO_VALUES, READ_CUT, SEARCH_MORE, NO_MATCH, VALUES_ERROR, VALUES_FAILED інструмента `values` (рішення агента, Autonomy: full); §05_04 «`share` з `move` за зайнятого замка сесії» — вхід зі `space: GLOBAL`, бо за `space` null перший замок — сесії (DOC-01 з Lookup §02_08) |
| 2026-12-13 | Рецензія фази 5, раунд 19: §05_02 I2 — `read` і `list` над видимим значенням із прихованим вмістом (F1); §01_09 FAILED_RETRY_MS і §01_10 `failed` — повтор джерела, межа маскування на час збою джерела (S2); §01_08 VALUES_ERROR — деталі імені й кількості рядків (P3) |
