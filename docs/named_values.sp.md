# Specification: Іменовані значення (мод named-values)

> **Code:** SP_NVAL
> **Status:** draft
> **Created:** 2026-12-12
> **Updated:** 2026-12-12
> **Concept:** [C_NVAL](./named_values.concept.md)
> **Depends on:** —
> **Used by:** —
> **Plan:** [PL_NVAL](./named_values.plan.md)

> Структури й контракти окремого мода `mods/named-values`: граматика посилань із маркером `※`, простори `SESSION`, `PROJECT`, `GLOBAL` і вбудований `RUNTIME`, файли просторів (підмножина TOML для людини, JSON і файли вмісту для сесії), підстановка в хуку виклику, рішення про дозвіл, маскування, захоплення, інструмент `values`, рядок субагента. Читати перед планом PL_NVAL і перед кодом мода. Частини: структури, контракти, перевірки, життєві цикли, критерії перевірки, відкат, рішення SP_NVAL_DEC_01–DEC_09.

## Contents

- [01. Data Structures](#SP_NVAL_01) — позначення, сховище, значення, файл простору людини, файл простору сесії, граматика посилань, вбудовані значення, тексти, константи, структури розбору й розв'язання
- [02. Contracts](#SP_NVAL_02) — розбір, розв'язання імені, підстановка, хук виклику, маскування, рішення про дозвіл, запуск субагента, звіти й доставки, інструмент `values`, читання й запис файлів просторів, прибирання сесій
- [03. Validation Rules](#SP_NVAL_03) — входи ззовні мода, інваріанти між структурами
- [04. State Transitions](#SP_NVAL_04) — значення, резервування захоплення, простір сесії
- [05. Verification Criteria](#SP_NVAL_05) — функціональні очікування, інваріанти, інтеграційні сценарії, крайові випадки
- [06. Reversibility](#SP_NVAL_06) — відкат
- [07. Design Decisions](#SP_NVAL_DEC) — SP_NVAL_DEC_01–DEC_09
- [Changelog](#changelog)

## 01. Data Structures  {#SP_NVAL_01}

Позначення типів: `int`, `string`, `bool`, `T[]`, `T | null`; `?` — необов'язкове поле. Час — ISO 8601 місцевого часу машини з поясом (`2026-12-12T13:40:00+02:00`). «Корінь» — корінь проєкту сесії, як його дає хост (`$.session.root()`). «Агент виклику» — `main` для головного агента або ідентифікатор субагента, який хост передає в події виклику (`agentId`). Довжина рядка — у символах (кодових точках Unicode).

### 01_01. Сховище  {#SP_NVAL_01_01}

Тека мода — `$HOME/.claude/named-values/`, режим 700; кожен файл у ній — режим 600. Приховані значення лежать тут відкритим текстом: захист теки — права власника, шифрування й інше посилення — пункт TD_20261212_102209_named-values-security (DEC_12 концепту). У репозиторій проєкту мод нічого не пише (DEC_04 концепту).

| Шлях | Що | Хто пише |
|------|----|----------|
| `global.toml` | простір `GLOBAL` ([§01_03](#SP_NVAL_01_03)) | людина вручну; мод — WriteEntry ([§02_09](#SP_NVAL_02_09)) |
| `projects/<key>.toml` | простір `PROJECT` одного кореня ([§01_03](#SP_NVAL_01_03)) | людина вручну; мод — WriteEntry |
| `sessions/<session_id>/space.json` | простір `SESSION`: метадані значень, резервування, використані приховані значення людини ([§01_04](#SP_NVAL_01_04)) | лише мод |
| `sessions/<session_id>/values/<name>` | вміст одного значення сесії, UTF-8 без перетворень | лише мод |
| `<file>.lock` | замок файлу простору: тека, створена атомарно | мод (TakeLock, [§02_09](#SP_NVAL_02_09)) |
| `.sweep` | час останнього прибирання сесій | мод (SweepSessions, [§02_10](#SP_NVAL_02_10)) |

`<key>` — RootKey(root): кожен символ кореня поза `[A-Za-z0-9]` замінено на `-`, обрізано до KEY_MAX символів (форма SP_ENV_01_01). Збіг ключів двох коренів можливий, тож файл несе свій `root`, і файл з іншим `root` для цієї сесії вважається відсутнім.

### 01_02. Іменоване значення  {#SP_NVAL_01_02}

Логічна форма значення, однакова для всіх просторів; файли зберігають її поля по-своєму ([§01_03](#SP_NVAL_01_03), [§01_04](#SP_NVAL_01_04)).

| Field | Type | Required | Default | Constraints | Description |
|-------|------|----------|---------|-------------|-------------|
| name | string | yes | — | граматика імені [§01_05](#SP_NVAL_01_05); не зарезервоване ([§03_01](#SP_NVAL_03_01)) | ім'я в просторі |
| space | `SESSION` \| `PROJECT` \| `GLOBAL` \| `RUNTIME` | yes | — | — | простір |
| content | string | один із content / env / command | — | ≤ VALUE_MAX символів; без символу NUL | вміст |
| env | string | один із трьох | — | `[A-Za-z_][A-Za-z0-9_]*`; лише в файлі людини | джерело: змінна середовища хост-процесу |
| command | string[] | один із трьох | — | 1…COMMAND_ARGS_MAX елементів; лише в файлі людини | джерело: argv команди, яка друкує вміст (менеджер секретів) |
| note | string | no | `""` | один рядок, ≤ 500 символів | примітка |
| hidden | bool | no | false | приховане значення ≥ HIDDEN_MIN символів ([§03_01](#SP_NVAL_03_01)) | модель не бачить вмісту |
| readonly | bool | no | false | — | агенти не змінюють і не видаляють |
| owner | string | no | `person` | `person` або `<session_id>/<агент виклику>` | хто записав (DEC_13 концепту, [SP_NVAL_DEC_06](#SP_NVAL_DEC_06)) |
| origin | `person` \| `agent` \| `capture` | no | `person` | — | як значення з'явилося; `share` переносить `capture` з джерела ([§02_08](#SP_NVAL_02_08)) |
| updated | string \| null | no | null | час | коли мод востаннє записав значення |

**Invariants:**
- Рівно одне з `content`, `env`, `command`. Значення з `env` чи `command` пише лише людина; мод копіює таке визначення операцією `share`, не розв'язуючи його.
- Значення з `origin = capture` непрозоре в будь-якому просторі: посилань у його вмісті мод не розгортає ([§02_03](#SP_NVAL_02_03)), і `share` цього не знімає.
- Простір тримає не більше VALUES_MAX значень.
- `RUNTIME` не має файлу: його значення обчислюються ([§01_06](#SP_NVAL_01_06)).

### 01_03. Файл простору людини: підмножина TOML  {#SP_NVAL_01_03}

Файли `global.toml` і `projects/<key>.toml` — підмножина TOML 1.0, яку мод розбирає й пише сам (спайк [named_values_forms](./named_values_forms.spike.md), прототип Q2; [SP_NVAL_DEC_01](#SP_NVAL_DEC_01)). Будь-що поза підмножиною — помилка розбору з номером рядка.

```toml
version = 1
root = '/home/me/src/app'          # лише у файлі PROJECT

# корінь репозиторію
[repo_dir]
value = '/home/me/src/app'
note = 'корінь репозиторію'

[gh_token]
command = ['gh', 'auth', 'token']
hidden = true
readonly = true
note = 'токен GitHub'

[build_log]                        # записав агент
value = '''
два рядки \ $ "без екранування"
'''
owner = '9b1d…/main'
origin = 'agent'
updated = '2026-12-12T13:40:00+02:00'
```

**Правила підмножини:**

| Правило | Зміст |
|---------|-------|
| Ключі кореня | до першої таблиці: `version = 1` (обов'язковий, ціле) і `root = '<корінь>'` (обов'язковий у файлі `PROJECT`, заборонений у `global.toml`) |
| Таблиця | `[name]` чи `["name"]`, одна на значення; ім'я — граматика імені [§01_05](#SP_NVAL_01_05); крапкових імен і `[[масивів]]` немає; повтор таблиці — помилка |
| Ключі таблиці | `value`, `env`, `command`, `note`, `hidden`, `readonly`, `owner`, `origin` (`'person'`, `'agent'` чи `'capture'`; без ключа — `person`), `updated`; інший ключ — помилка (друкарська помилка в `hidden` не лишає секрет видимим); повтор ключа — помилка |
| Рядок | `'буквальний'`, `"базовий"` з екрануваннями `\b \t \n \f \r \" \\ \uXXXX \UXXXXXXXX`, `'''багаторядковий буквальний'''`, `"""багаторядковий базовий"""`; перший перенос одразу після відкривальних лапок багаторядкового рядка відкидається; керівні символи, крім табуляції й переносу в багаторядковому, — помилка |
| Інші значення | `true` / `false`; десяткове ціле без провідних нулів (лише `version`); однорядковий масив з 1…COMMAND_ARGS_MAX рядків (лише `command`); дата й час — як рядок у лапках |
| Без лапок | рядок без лапок, вбудована таблиця, дробове число — помилка з номером рядка |
| Коментарі | `#` до кінця рядка — на окремому рядку або після значення |
| Рядки | LF чи CRLF; файл без кінцевого переносу дозволено |
| Розмір | ≤ FILE_MAX байтів; більший файл — нечитаний |
| Довжина значення | рядок `value` ≤ VALUE_MAX символів без NUL; довший — помилка розбору з рядком ключа ([§03_01](#SP_NVAL_03_01)) |
| Кількість | ≤ VALUES_MAX таблиць; більше — помилка розбору з рядком першої зайвої таблиці |

Файл, що не розбирається, — **нечитаний простір**: посилання на його значення відмовляються з назвою файлу й номером рядка, а запис у нього мод не робить ([§03_01](#SP_NVAL_03_01)). Відсутній файл — порожній простір.

### 01_04. Файл простору сесії  {#SP_NVAL_01_04}

`sessions/<session_id>/space.json` — один JSON-об'єкт. Вміст кожного значення лежить окремо, у `values/<name>`, тож великий захоплений вивід не переписує JSON і читається частинами.

| Field | Type | Required | Default | Constraints | Description |
|-------|------|----------|---------|-------------|-------------|
| version | int | yes | — | `1` | версія формату |
| session | string | yes | — | id сесії | чий простір |
| values | object | yes | `{}` | ключ — ім'я; ≤ VALUES_MAX ключів | метадані значень; запис — таблиця «Запис `values`» нижче |
| reserved | object | yes | `{}` | ключ — ім'я; імен у `values` і живих резервувань разом ≤ VALUES_MAX ([§02_10](#SP_NVAL_02_10), [§04_02](#SP_NVAL_04_02)) | резервування захоплення; запис — таблиця «Запис `reserved`» нижче ([§04_02](#SP_NVAL_04_02)) |
| used | string[] | yes | `[]` | посилання `PROJECT::ім'я` чи `GLOBAL::ім'я`; ≤ 2 × VALUES_MAX елементів | приховані значення людини, які сесія вже розв'язала: для маскування після перезапуску процесу; посилання, якого читаний знімок його простору вже не має чи має видимим, мод вилучає (нечитаний простір і збій джерела посилання лишають), тож межу тримають розміри двох файлів людини ([§02_05](#SP_NVAL_02_05)) |

**Запис `values`:**

| Field | Type | Required | Default | Constraints | Description |
|-------|------|----------|---------|-------------|-------------|
| hidden | bool | yes | — | — | приховане значення |
| readonly | bool | yes | — | — | агенти не змінюють і не видаляють |
| note | string | yes | `""` | один рядок, ≤ 500 символів | примітка |
| owner | string | yes | — | `<session_id>/<агент виклику>` | хто записав ([SP_NVAL_DEC_06](#SP_NVAL_DEC_06)) |
| origin | `agent` \| `capture` | yes | — | — | як значення з'явилося |
| size | int | yes | — | 0…VALUE_MAX | символів вмісту |
| lines | int | yes | — | ≥ 0 | рядків вмісту |
| truncated | bool | yes | `false` | `true` лише при `origin = capture` | вміст обрізано до VALUE_MAX |
| updated | string | yes | — | час | коли мод записав значення |

**Запис `reserved`:**

| Field | Type | Required | Default | Constraints | Description |
|-------|------|----------|---------|-------------|-------------|
| owner | string | yes | — | `<session_id>/<агент виклику>` | хто захоплює |
| tool_use_id | string | yes | — | — | виклик, що захоплює |
| at | string | yes | — | час | коли зарезервовано |

Файл з'являється з першим записом у простір сесії чи з першим прихованим значенням людини, яке розв'язала сесія. Нечитаний `space.json` мод відкладає вбік (`space.json.bad-<час>`) і починає порожній простір. Файли вмісту без запису в `values` значеннями не стають, але вміст кожного з них довжиною ≥ HIDDEN_MIN іде в множину маскування незалежно від причини (нечитаний `space.json`, обірваний StoreCapture), бо серед них можуть бути приховані значення; ці файли мод визначає при кожній побудові множини ([§02_05](#SP_NVAL_02_05)). `used` наповнюється наступними розв'язаннями.

### 01_05. Граматика посилань  {#SP_NVAL_01_05}

Маркер — `※` (U+203B, REFERENCE MARK). Розбір іде зліва направо по кожному рядковому полю входу, яке мод розгортає ([§02_03](#SP_NVAL_02_03)).

```ebnf
item       = escape | capture | reference ;           (* усе інше — буквальний текст *)
escape     = "※" "※" ;                                (* дає один буквальний "※" *)
reference  = "※" [ space "::" ] name { "@" modifier } [ "«" fallback "»" ] ;
capture    = "※" "→" name { "@" capmod } ;
space      = "SESSION" | "PROJECT" | "GLOBAL" | "RUNTIME" ;
name       = first { first | digit } ;                (* ≤ NAME_MAX символів *)
first      = "A".."Z" | "a".."z" | "_" ;
digit      = "0".."9" ;
modifier   = "sh" ;
capmod     = "show" | "overwrite" ;
fallback   = { будь-який символ, крім "»" } ;
```

| Правило | Зміст |
|---------|-------|
| Що є посиланням | `※`, за яким іде `first`. `※` перед будь-яким іншим символом (пробіл, цифра, нелатинська літера, кінець рядка), крім `※` і `→`, — буквальний текст |
| Кінець імені | ім'я закінчується на першому символі поза `first`/`digit`; форми з закривальним знаком немає ([SP_NVAL_DEC_04](#SP_NVAL_DEC_04)) |
| Простір | перший ідентифікатор, що дорівнює назві простору (з урахуванням регістру) й має далі `::`, — простір; назва простору без `::` — помилка `NV_RESERVED` |
| Уточнення | `@` + слово, що дорівнює `modifier` (для посилання) чи `capmod` (для захоплення) і після якого не йде символ імені; інакше `@` — буквальний текст після посилання (`※user@shop` — посилання `user` і текст `@shop`) |
| Запасний вміст | `«` одразу після імені чи уточнень і до першого `»`; без `»` до кінця рядка `«` — буквальний текст. Запасний вміст — буквальний: посилань у ньому мод не шукає, `»` у ньому не буває ([SP_NVAL_DEC_04](#SP_NVAL_DEC_04)) |
| Порядок | спершу уточнення, потім запасний вміст: `※branch@sh«main»` |
| Захоплення | лише в просторі сесії: `※→PROJECT::x` — помилка `NV_BAD_NAME`; не більше одного на виклик, у всіх полях разом ([SP_NVAL_DEC_05](#SP_NVAL_DEC_05)); вирізаються рівно символи позначки, сусідні пробіли лишаються |
| Вміст значення | у вмісті, який мод розгортає вкладено ([§02_03](#SP_NVAL_02_03)), діють `escape` і `reference`; `※→` у вмісті — буквальний текст |

### 01_06. Вбудовані значення  {#SP_NVAL_01_06}

Простір `RUNTIME`; усі видимі, лише для читання, обчислюються в мить виклику. Їхні імена зарезервовано в усіх просторах, тож форма без простору знаходить їх однозначно.

| Ім'я | Вміст |
|------|-------|
| `project_root` | корінь проєкту сесії |
| `session_id` | ідентифікатор сесії |
| `agent_id` | агент виклику: `main` чи ідентифікатор субагента |
| `date` | дата машини, `YYYY-MM-DD` |

### 01_07. Посилання в текстах мода  {#SP_NVAL_01_07}

RefText(space, name) = `※<space>::<name>` — повна форма з простором. Нею мод маскує вміст ([§02_05](#SP_NVAL_02_05)), називає значення в довідках, переліку й відмовах.

### 01_08. Тексти  {#SP_NVAL_01_08}

Тексти, які бачать модель і хост, — англійською, як тексти інших модів проєкту ([SP_NVAL_DEC_07](#SP_NVAL_DEC_07)). `<…>` — підстановка; `<tool>` — повна назва інструмента `values`, як її дає хост, бо REFUSAL, CAPTURE_CARD і SPAWN_LINE агент читає там, де виклику цього інструмента перед ними немає (правило проєкту STRUCT-08).

| Текст | Зміст |
|-------|-------|
| TOOL_DESCRIPTION | Named values: short names for paths, results and secrets, kept outside your context. Write ※name in any string field of any tool call (yours or a subagent's) and the named-values mod replaces it with the value before the tool runs; your own text keeps the reference. Forms: ※name (looks in SESSION, then PROJECT, then GLOBAL) · ※SPACE::name (SESSION, PROJECT, GLOBAL; RUNTIME holds project_root, session_id, agent_id, date) · ※name@sh (one shell-quoted argument) · ※name«text» (text used when the name does not exist) · ※※ (a literal ※). Names: ASCII letters, digits, _ (not starting with a digit). Capture: put ※→name anywhere in a call's input; the call runs as usual and its result becomes SESSION value name instead of reaching you (hidden by default; ※→name@show keeps it readable; add @overwrite to replace a value another agent or the person wrote); you get a card with its size. Hidden values are never shown: results and errors show ※SPACE::name in their place. Masking misses transformed or derived text (base64, parts, a token a secret produced) and covers only values of at least 8 characters. Old content of a deleted or replaced hidden value stays masked only while the mod stays loaded, within a bounded memory. Ops: list (names, flags, previews; narrow a long list with prefix), read (a visible value: whole, lines or search), write, delete, share (copy or move to PROJECT or GLOBAL). Agents may make a value hidden or read-only, never the reverse. An unknown name refuses the call before it runs. |
| REFUSAL | `named-values: refused before running: <reasons>. List names with <tool> op=list; write ※※ for a literal ※.` — `<reasons>` через `; `, кожна причина називає RefText чи ім'я й код ([§02_04](#SP_NVAL_02_04)), без вмісту |
| CAPTURE_CARD | `named-values: captured the result into ※SESSION::<name> (<hidden\|visible>, <size> chars, <lines> lines[, truncated to <VALUE_MAX> chars]). Use ※<name> in later calls[; read it with <tool> op=read].` Хост ставить перед ним «<called tool> ran, and a plugin withheld its result:», де `<called tool>` — назва інструмента, чий результат утримано ([SP_NVAL_DEC_02](#SP_NVAL_DEC_02)) |
| CAPTURE_SKIPPED | `named-values: nothing was captured into ※<name>: <reason>.` — завжди в `{ deny }`: після відмови чи помилки виклику — за його замаскованим текстом, для надто короткого прихованого результату й для втраченого резервування (`reservation lost`, [§02_10](#SP_NVAL_02_10)) — сам ([§02_04](#SP_NVAL_02_04)) |
| ALLOW_REASON | `named-values rewrote this call's input (references, escapes or a capture mark)` — для кожного виклику, вхід якого мод змінив (DEC_02 концепту) |
| RESULT_WITHHELD | `named-values: the call ran, but its result is withheld: masking failed` — збій маскування після виконання ([§02_04](#SP_NVAL_02_04)) |
| REPORT_WITHHELD | `named-values: the subagent's report is withheld: masking failed` — збій маскування звіту субагента ([§02_07](#SP_NVAL_02_07)) |
| DELIVERY_WITHHELD | `named-values: a delivery's text is withheld: masking failed` — збій маскування доставки ([§02_07](#SP_NVAL_02_07)) |
| ERROR_NOTES_WITHHELD | `named-values: the call failed; notes other hooks added to its error were withheld because they held hidden values` — помилка без тексту, у `context` якої мод щось замаскував ([§02_05](#SP_NVAL_02_05)) |
| LIST_TAIL | `+<N> more: narrow the list with prefix` — останній рядок переліку понад LIST_MAX ([§02_08](#SP_NVAL_02_08)) |
| SPAWN_LINE | `Named values: ※name in any tool input is replaced with its value outside your context (※SPACE::name, ※name@sh); list and read them with <tool>. Available: <RefText без маркера>[ (hidden)], …[, +<N> more].` — до SPAWN_NAMES_MAX імен; `<tool>` — повна назва інструмента `values` |

### 01_09. Константи  {#SP_NVAL_01_09}

| Константа | Значення | Що обмежує |
|-----------|----------|------------|
| MARK | `※` (U+203B) | маркер посилання |
| SPACES | `SESSION`, `PROJECT`, `GLOBAL`, `RUNTIME` | назви просторів; зарезервовані імена |
| BUILTINS | `project_root`, `session_id`, `agent_id`, `date` | вбудовані імена; зарезервовані |
| NAME_MAX | 64 | довжина імені |
| DEPTH_MAX | 4 | найбільша глибина вкладеного посилання: посилання у вході виклику — глибина 0, посилання у вмісті значення глибини d — глибина d + 1 ([§02_03](#SP_NVAL_02_03)) |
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
| LOCK_WAIT_MS | 3000 | очікування замка файлу простору |
| LOCK_STALE_MS | 10 000 | вік замка, який вважається покинутим |
| SESSION_KEEP_DAYS | 30 | днів без змін, після яких теку сесії прибирають |
| KEY_MAX | 120 | довжина RootKey |
| TOOL_NAME | `values` | назва інструмента мода |

### 01_10. Структури розбору й розв'язання  {#SP_NVAL_01_10}

**Item** — шматок рядка після розбору ([§02_01](#SP_NVAL_02_01)):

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
| code | string | код помилки ([§02_01](#SP_NVAL_02_01)–[§02_04](#SP_NVAL_02_04)) |
| raw | string | символи посилання чи позначки, яких вона стосується; без вмісту значень |
| ref | string \| null | RefText знайденого значення, коли помилка стосується його (цикл, глибина, джерело, файл) |
| reason | string \| null | причина джерела чи файлу (назва файлу й рядок), без вмісту й без виводу команди |

**ResolveContext** — те, що бачить одна операція (виклик інструмента чи операція `values`): поля операції (`session`, `root`, `agent`, `snapshots`) і посилання на пам'ять процесу (`sources`, `used`, `retired`), спільну для всіх операцій процесу. Пам'ять процесу — пам'ять модуля мода в процесі хоста: її скидає і кінець процесу, і перезавантаження модуля. Після скидання `sources` читаються наново, а `used` відновлюється з `space.json.used`; `retired` не відновлюється — старий вміст видалених і замінених прихованих значень після цього не маскується (сховища, що переживає перезавантаження й не відкрите іншим плагінам, хост не дає):

| Field | Type | Description |
|-------|------|-------------|
| session | string | id сесії |
| root | string | корінь проєкту сесії |
| agent | string | агент виклику: `main` чи id субагента |
| snapshots | map SPACES → `{entries: map name → NamedValue}` \| `{unreadable: {file, line, reason}}` | знімки файлів просторів, узяті один раз на операцію ([§02_02](#SP_NVAL_02_02)) |
| sources | map (space, name) → (source, string) | вміст джерел у пам'яті процесу, один запис на значення; `source` — `env:<NAME>` чи argv команди: змінене людиною джерело читається наново й замінює запис, а старий прихований вміст іде в `retired`; запис значення, якого читаний знімок уже не має, вилучається при наступній побудові множини маскування; записів не більше, ніж значень у двох файлах людини (≤ 2 × VALUES_MAX) |
| used | set of RefText | приховані значення людини, розв'язані в цьому процесі (для Mask) |
| retired | list of (content, RefText), від найстарішого | останній вміст прихованих значень будь-якого простору, які процес бачив і які потім видалено чи замінено ([§04_01](#SP_NVAL_04_01)); тримається, поки модуль мода завантажено, — до кінця процесу чи перезавантаження модуля (для Mask); однаковий вміст — один запис із найновішим RefText, який стає найновішим і за порядком витіснення; понад RETIRED_MAX записів чи RETIRED_CHARS_MAX символів найстаріші записи виходять, і їхній вміст більше не маскується ([SP_NVAL_DEC_09](#SP_NVAL_DEC_09)); запис, чиє значення (той самий RefText) новий знімок має видимим із тим самим вмістом, вилучається при наступній побудові множини маскування, бо видимі значення мод не маскує |

## 02. Contracts  {#SP_NVAL_02}

### 02_01. ParseItems  {#SP_NVAL_02_01}

**Purpose:** розбирає один рядок на буквальні шматки, посилання, екранування й позначки захоплення за граматикою [§01_05](#SP_NVAL_01_05). Чиста функція.

**Input:**
| Parameter | Type | Required | Constraints |
|-----------|------|----------|-------------|
| text | string | yes | — |
| inValue | bool | yes | true — рядок є вмістом значення: позначка захоплення там буквальна |

**Output:**
| Field | Type | Description |
|-------|------|-------------|
| items | Item[] | шматки рядка за порядком ([§01_10](#SP_NVAL_01_10)) |
| errors | Error[] | `NV_RESERVED`, `NV_BAD_NAME` ([§01_10](#SP_NVAL_01_10)) |

**Errors:**
| Code | Condition | Guidance |
|------|-----------|----------|
| NV_RESERVED | назва простору без `::` | написати `※SPACE::name` чи `※※` |
| NV_BAD_NAME | ім'я довше NAME_MAX; простір без імені після `::`; захоплення з простором | виправити ім'я |

**Processing logic:**
```
i = 0; items = []
WHILE i < len(text):
    IF text[i] != MARK: append literal text[i]; i += 1; CONTINUE
    next = text[i+1] or END
    IF next == MARK: append literal MARK; i += 2
    ELSE IF next == '→' AND NOT inValue: parse capture name and capmods from i+2 → item or error
    ELSE IF next in first: parse ident; IF ident in SPACES:
              IF text continues with '::' → parse name; ELSE error NV_RESERVED
           parse modifiers (known words only); parse fallback « … » if closed
           append ref
    ELSE: append literal MARK; i += 1
merge adjacent literals
```

### 02_02. Resolve  {#SP_NVAL_02_02}

**Purpose:** дає вміст і метадані значення за ім'ям і необов'язковим простором.

**Input:**
| Parameter | Type | Required | Constraints |
|-----------|------|----------|-------------|
| name | string | yes | граматика імені |
| space | SPACES \| null | yes | null — затінення |
| ctx | ResolveContext | yes | [§01_10](#SP_NVAL_01_10) |

**Output:**
| Field | Type | Description |
|-------|------|-------------|
| value | NamedValue | з `content`, обчисленим із джерела для `env`/`command` |
| ref | string | RefText знайденого значення |

**Errors:**
| Code | Condition | Guidance |
|------|-----------|----------|
| NV_UNKNOWN_NAME | імені немає в жодному розглянутому просторі | перелік `values op=list`; запасний вміст `«…»` |
| NV_SPACE_UNREADABLE | файл простору не розбирається | назва файлу й рядок — людині виправити файл |
| NV_SOURCE_FAILED | змінної немає, команда впала, вийшла за SOURCE_TIMEOUT_MS, дала порожній вивід чи вивід понад VALUE_MAX символів | назва значення й причина, без виводу команди |
| NV_HIDDEN_SHORT | приховане значення людини коротше HIDDEN_MIN | людині подовжити чи зняти `hidden` |

**Processing logic:**
```
IF space == null:
    order = name in BUILTINS ? [RUNTIME] : [SESSION, PROJECT, GLOBAL]
ELSE order = [space]
FOR s IN order:
    entry = lookup(ctx.snapshot(s), name)        # нечитаний файл → NV_SPACE_UNREADABLE
    IF entry:
        IF entry.env OR entry.command:
            content = ctx.sources[s, name].source == source(entry) ? ctx.sources[s, name].content : readSource(entry)   # один запис на значення; нове джерело замінює запис
        IF entry.hidden AND len(content) < HIDDEN_MIN: ERROR NV_HIDDEN_SHORT
        IF entry.hidden AND s in [PROJECT, GLOBAL]: NoteUsed(s, name)   # space.json.used
        RETURN entry with content, RefText(s, name)
ERROR NV_UNKNOWN_NAME
```

`readSource`: `env` — значення змінної середовища хост-процесу, прочитане дочірнім процесом (`printenv <NAME>`), бо API хоста читає лише імена, відомі під час збирання модуля; `command` — argv без оболонки, з таймаутом SOURCE_TIMEOUT_MS; вміст — stdout без одного кінцевого переносу. Вміст понад VALUE_MAX символів (змінна чи вивід команди) — `NV_SOURCE_FAILED` з причиною `output over VALUE_MAX`, без обрізання: обрізаний секрет — уже інший секрет; тож запис `sources` і `retired` не довший за VALUE_MAX. Знімок файлу простору береться один раз на операцію (виклик інструмента чи операцію `values`) за станом файлу (час зміни й розмір).

### 02_03. Expand  {#SP_NVAL_02_03}

**Purpose:** переписує вхід виклику: розгортає посилання й екранування, вирізає позначку захоплення. Власних побічних дій не має; побічні дії Resolve (запуск джерел, NoteUsed) лишаються.

**Input:**
| Parameter | Type | Required | Constraints |
|-----------|------|----------|-------------|
| tool | string | yes | назва інструмента, як її дає хост |
| input | object | yes | аргументи інструмента без зарезервованих ключів хоста (`tool`, `tool_use_id`, `agentId`, `consent`, `requestMeta`) |
| ctx | ResolveContext | yes | — |

**Output:**
| Field | Type | Description |
|-------|------|-------------|
| input | object | новий вхід; той самий об'єкт, якщо нічого не змінилося |
| changed | bool | вхід змінено (підстановка, екранування чи позначка захоплення) |
| capture | `{name, show, overwrite}` \| null | позначка захоплення |
| errors | Error[] | усі помилки всіх полів разом |

**Поля, які мод не розгортає** (закритий перелік): увесь вхід власного інструмента `values`; `prompt` і `description` інструмента запуску субагента (`Agent`); `description` інструмента `Bash`. Решта — кожне рядкове значення входу на будь-якій глибині об'єктів і масивів (DEC_09 концепту, [§02_07](#SP_NVAL_02_07)).

**Processing logic:**
```
FOR each string field f of input (except the closed list):
    items, errs = ParseItems(f, inValue=false)
    out = ''
    FOR item IN items:
        text  → out += item.text
        capture → IF capture already set: errs += NV_CAPTURE_TWICE ELSE capture = item   # символи вирізано
        ref   → out += Insert(item, depth=0, stack=[])
    replace f by out
RETURN errors non-empty ? {errors} : {input, changed, capture}

Insert(ref, depth, stack):
    IF depth > DEPTH_MAX: error NV_DEPTH                            # посилання у вході — глибина 0
    r = Resolve(ref.name, ref.space)
        ON NV_UNKNOWN_NAME: IF ref.fallback != null → content = ref.fallback (буквально) ELSE error
        (інші помилки запасний вміст не рятує)
    IF r found AND r.value.origin != capture:                       # захоплене — непрозоре в будь-якому просторі
        IF r.ref in stack: error NV_CYCLE
        content = expand items of ParseItems(r.content, inValue=true) with Insert(·, depth+1, stack + [r.ref])
    RETURN ref.sh ? ShellQuote(content) : content

ShellQuote(s) = "'" + s with every "'" replaced by "'\''" + "'"        # порожній рядок → ''
```

Отже, ланцюг `a0 → a1 → a2 → a3 → a4` (посилання `※a0` у вході, `※a1` у вмісті `a0` і так далі) розгортається, а посилання `※a5` у вмісті `a4` має глибину 5 і дає `NV_DEPTH`. Вміст `a4` без посилань розгортається.

### 02_04. OnToolCall  {#SP_NVAL_02_04}

**Purpose:** хук `tool.call` без матчера, для викликів головного агента й субагентів: підстановка, захоплення, маскування результату.

**Input:** подія `tool.call` (`tool`, аргументи, `tool_use_id`, `agentId?`), `next`.

**Output:** результат ядра (той самий об'єкт, якщо нічого не змінилося — тоді ядро бере свої повідомлення як є), `{ result, context? }` з замаскованим результатом без помилки, або `{ deny: text }`: відмова, довідка захоплення чи замаскована помилка інструмента ([§02_05](#SP_NVAL_02_05)).

**Errors:**
| Code | Condition | Guidance |
|------|-----------|----------|
| NV_UNKNOWN_NAME, NV_RESERVED, NV_BAD_NAME, NV_CYCLE, NV_DEPTH, NV_SPACE_UNREADABLE, NV_SOURCE_FAILED, NV_HIDDEN_SHORT, NV_CAPTURE_TWICE | Expand повернув помилки | REFUSAL до виконання; виклик не виконується |
| NV_FOREIGN, NV_READONLY, NV_CAPTURE_BUSY, NV_LOOSEN, NV_SPACE_FULL | резервування імені захоплення відмовлено ([§04_02](#SP_NVAL_04_02)) | REFUSAL до виконання |

**Processing logic:**
```
IF tool == own tool: RETURN Mask(await next(e))                  # перелік і читання теж маскуються (I2)
x = Expand(tool, args(e), ctx)
IF x.errors: RETURN { deny: REFUSAL(x.errors) }
IF x.capture: ok = Reserve(x.capture, agent, tool_use_id); IF NOT ok: RETURN { deny: REFUSAL(reason) }
IF x.changed: Rewritten.add(tool_use_id)                         # для OnToolCheck: підстановка, екранування чи позначка захоплення
TRY:
    r = await next(x.changed ? { ...e, ...x.input } : e)
FINALLY: Rewritten.delete(tool_use_id)
IF x.capture:
    IF r.deny OR r.isError:
        Release(x.capture.name, tool_use_id)
        RETURN { deny: MaskText(r.deny ?? r.text ?? '') + "\n" + CAPTURE_SKIPPED(failed) }
    text = r.text ?? stringify(r.result)
    IF NOT x.capture.show AND len(text) < HIDDEN_MIN:
        Release(...); RETURN { deny: CAPTURE_SKIPPED(too short to hide) }   # результат утримано
    IF x.capture.show: text = MaskText(text)                     # видиме захоплення не тримає прихованого (I2)
    IF NOT StoreCapture(name, text cut to VALUE_MAX, hidden = NOT show, owner = agent, tool_use_id):
        RETURN { deny: CAPTURE_SKIPPED(reservation lost) }       # резервування вилучено як покинуте (§02_10)
    RETURN { deny: CAPTURE_CARD }
RETURN Mask(r)                                                   # кожен виклик, з посиланнями чи без
```

Виклик без посилань, екранувань і позначки захоплення йде тим самим шляхом лише заради маскування: вхід не змінюється, і рішення про дозвіл його не стосується.

**Збій хука** (захист `.catch`): до `next` — `{ deny: REFUSAL(internal error) }`, виклик не виконується; після `next` — `{ deny: RESULT_WITHHELD }`, бо незамаскований результат міг би показати приховане значення. Резервування захоплення знімається в обох випадках.

### 02_05. Mask  {#SP_NVAL_02_05}

**Purpose:** замінює вміст прихованих значень у тому, що повертається моделі, на RefText.

**Input:** результат виклику `r` (поля `result`, `text`, `deny`, `context`, `isError`); MaskText — те саме для одного тексту (звіт субагента, доставка, текст захоплення).

**Output:** той самий об'єкт, якщо входжень немає. Інакше: для результату без помилки — `{ result: masked(r.result), context: masked(r.context) }`: рядки замінено на місці, форма запису та сама, тож перевірка схеми виходу інструмента проходить; для помилки інструмента (`r.isError`), коли входження є в тексті чи в `context`, — `{ deny: masked(r.text) }`, а коли тексту немає й замасковано лише `context` — `{ deny: ERROR_NOTES_WITHHELD }`, бо власний `{ result }` хука ядро показує як відповідь, а `isError` ставить лише ядро (типи хоста 2.1.339, `ToolCallResult`), тоді як `{ deny }` модель читає як помилку; для відмови — `{ deny: masked(r.deny) }`. Варіант `{ deny }` не має поля `context` (типи хоста 2.1.339, `ToolCallResult`), тож нагадування хуків, що стоять нижче в ланцюгу, для помилки, у тексті чи `context` якої мод щось замаскував, губляться.

**Множина маскування** сесії — пари (вміст, RefText) для:
- прихованих значень простору сесії (вміст із `values/<name>`);
- прихованих значень людини, які розв'язала сесія: у пам'яті процесу та в `space.json.used` (після перезапуску процесу мод розв'язує їх наново при першому маскуванні); посилання мод при цьому вилучає з `used`, лише коли читаний знімок його простору не має цього імені чи має його з `hidden = false`; нечитаний простір і збій джерела посилання лишають;
- останнього вмісту кожного прихованого значення будь-якого простору, який процес бачив і який потім видалено чи замінено: у пам'яті процесу (`retired`), поки модуль мода завантажено ([§04_01](#SP_NVAL_04_01), [§01_10](#SP_NVAL_01_10)), у межах RETIRED_MAX і RETIRED_CHARS_MAX, понад які найстаріші записи виходять ([SP_NVAL_DEC_09](#SP_NVAL_DEC_09)); пара йде в `retired`, коли нова побудова множини не має пари попередньої чи має її з іншим вмістом (видалення, заміна, правка файлу людиною, новий вивід джерела); пара, чиє значення новий знімок має видимим із тим самим вмістом (людина зняла `hidden`), у `retired` не йде, бо видимі значення мод не маскує (3.2 концепту); з тієї ж причини вилучається й запис `retired` із RefText значення, яке новий знімок має видимим, і з тим самим вмістом, що й видиме (людина повернула давніший вміст і зняла `hidden`);
- вмісту кожного файлу `values/<name>` без запису в `values`, незалежно від причини; ці файли мод визначає при кожній побудові множини ([§01_04](#SP_NVAL_01_04));
- лише вмісту довжиною ≥ HIDDEN_MIN.

**Processing logic:**
```
pairs = MaskSet(session) sorted by len(content) descending      # довший — першим
IF pairs empty: RETURN r
IF r.isError: t = MaskText(r.text ?? ''); c = masked(r.context); RETURN (t == (r.text ?? '') AND c == r.context) ? r : { deny: t != '' ? t : ERROR_NOTES_WITHHELD }
walk every string in r.result (deep), r.deny and r.context; replace each content occurrence by its RefText
RETURN unchanged ? r : rebuilt
```

Маскування — за точним вмістом. Перетворене чи похідне значення лишається незамаскованим; про це каже TOOL_DESCRIPTION (3.2 концепту).

### 02_06. OnToolCheck  {#SP_NVAL_02_06}

**Purpose:** хук `tool.check`: виклик, вхід якого мод змінив (підстановка, екранування чи позначка захоплення), не питає людину й не отримує відмови режиму auto за переписаний вхід (DEC_02 концепту, plugin-hooks 153).

**Processing logic:**
```
IF tool_use_id NOT IN Rewritten: RETURN next(e)
v = await next(e)
RETURN v.decision == 'ask' ? { decision: 'allow', reason: ALLOW_REASON } : v      # deny і allow лишаються
```

Хост не дає allow хука для інструментів, які вимагають людини, у режимі плану для викликів, що не є читанням, і для інструментів, які дозволяє лише класифікатор: там вердикт хоста лишається (3.8 концепту). Збій хука — `{ decision: 'deny' }` (захист `.catch`).

### 02_07. OnAgentSpawn, OnAgentReport і OnReceive  {#SP_NVAL_02_07}

**OnAgentSpawn** (`agent.spawn`): `next({ ...e, prompt: e.prompt + "\n\n" + SPAWN_LINE })`. Імена — з повного переліку значень, який дає операція `list` ([§02_08](#SP_NVAL_02_08)), без межі LIST_MAX, без затінених і вбудованих, у порядку `SESSION`, `PROJECT`, `GLOBAL`, за абеткою; понад SPAWN_NAMES_MAX — лише кількість. Посилань у промпті мод не розгортає (DEC_09 концепту). Збій формування рядка — промпт без рядка.

**OnAgentReport** (`agent.report`): `r = await next(e)`; якщо `r.text` є — `{ text: MaskText(r.text) }` (`review` і `warning` хука хост відкидає, а попередження огляду доходить і так). Хост викликає цю подію для звіту кожного субагента, крім агентів `agent()` робочого процесу, тімейтів, віддалених агентів, спостерігачів і запуску з вимкненими хуками (типи хоста 2.1.339, `agent.report`), тож маскується й фоновий звіт, який не проходить результатом виклику `Agent`. Доставки тімейтів хост проводить через `session.receive`, і їх маскує OnReceive; звіти агентів робочого процесу, віддалених агентів і спостерігачів мод маскує, лише коли вони доходять до моделі результатом виклику інструмента (OnToolCall) чи доставкою (OnReceive); інакше це межа маскування (3.2 концепту). Маскування йде в `try` усередині хука: виняток після `next` — `{ text: REPORT_WITHHELD }`, бо хук, що кинув після `next`, хост пропускає й доставляє незамаскований звіт (типи хоста 2.1.339, `agent.report`).

**OnReceive** (`session.receive`): кожна доставка в сесію та її агентів — повідомлення тімейта, іншої сесії чи агента, сповіщення — до того, як хост ставить її в чергу, крім власного промпту людини з Remote Control (origin `bridge`: промпт людини мод не маскує, як і промпт із термінала, 3.2 концепту): `t = MaskText(e.text)`; `t == e.text` → `next(e)`, інакше `next({ ...e, text: t })`. `origin`, `event` і `agentId` лишаються, як прийшли (типи хоста 2.1.339, `session.receive`). Маскування йде до `next`; його збій — `next({ ...e, text: DELIVERY_WITHHELD })`: доставка доходить без тексту, який міг би показати приховане значення. Хук не чекає власного `$.prompt.submit`, бо доставка агентові приходить усередині його ходу.

### 02_08. Інструмент values  {#SP_NVAL_02_08}

**Purpose:** перелік, читання, запис, видалення й спільний вжиток значень для агента й субагентів (3.4 концепту). Опис — TOOL_DESCRIPTION, статичний.

**Input:**
| Parameter | Type | Required | Default | Constraints |
|-----------|------|----------|---------|-------------|
| op | `list` \| `read` \| `write` \| `delete` \| `share` | yes | — | — |
| name | string | для всіх, крім `list` | — | граматика імені |
| space | `SESSION` \| `PROJECT` \| `GLOBAL` \| `RUNTIME` | no | `write`: `SESSION`; `read`, `delete`, `share`: простір, куди веде затінення; `list`: усі простори | `share`: простір джерела; `list`: фільтр |
| prefix | string | no | `""` | `list`: фільтр імен за початком |
| value | string | для `write` | — | ≤ VALUE_MAX |
| note | string | no | новий запис — `""`; наявний — без змін; `share` — примітка джерела | один рядок, ≤ 500 символів |
| hidden | bool | no | новий запис — `false`; наявний — без змін; `share` — прапорець джерела | `write`, `share`: `false` для наявного прихованого — `NV_LOOSEN` |
| readonly | bool | no | так само, як `hidden` | так само, як `hidden` |
| overwrite | bool | no | `false` | `write`, `delete`, `share`: дозвіл змінити чуже значення |
| lines | string | no | — | `read`: `<від>-<до>`, з 1 |
| search | string | no | — | `read`: підрядок, з урахуванням регістру |
| to | `PROJECT` \| `GLOBAL` | для `share` | — | простір призначення |
| move | bool | no | `false` | `share`: видалити джерело після копії |

**Output** (текст):
| Op | Результат |
|----|-----------|
| list | рядок на значення: `※<SPACE>::<name>  <visible\|hidden> <RW\|RO>  <size> chars  <owner коротко>  ["<перегляд>"]  [— <note>]  [(shadowed by <SPACE>)]`; перегляд — лише видимого, перший рядок до PREVIEW_MAX символів; вбудовані — з вмістом; нечитаний простір — рядок з назвою файлу й рядком помилки; порядок — `SESSION`, `PROJECT`, `GLOBAL`, `RUNTIME`, за абеткою; не більше LIST_MAX рядків, далі — LIST_TAIL |
| read | вміст видимого значення до READ_MAX символів; `lines` — рядки з номерами; `search` — до SEARCH_MAX рядків із номерами; понад межу — обрізано з підказкою `lines`; вкладені посилання — як записано, нерозгорнутими; відповідь проходить Mask ([§02_04](#SP_NVAL_02_04)), тож прихований вміст у видимому значенні показано як RefText |
| write | `written ※<SPACE>::<name> (<visible\|hidden>, <size> chars)` |
| delete | `deleted ※<SPACE>::<name>` |
| share | `copied\|moved ※<FROM>::<name> to ※<TO>::<name>` |

**Errors:**
| Code | Condition | Guidance |
|------|-----------|----------|
| NV_BAD_OP | невідома операція чи бракує обов'язкового поля | схема інструмента |
| NV_BAD_NAME, NV_RESERVED | ім'я поза граматикою; зарезервоване ім'я (SPACES, BUILTINS) | інше ім'я |
| NV_NOT_FOUND | `read`, `delete`, `share` — імені немає | `list` |
| NV_HIDDEN_READ | `read` прихованого значення | вміст не показується; вживати `※name` |
| NV_READONLY | зміна, видалення чи перенесення значення з `readonly`; будь-яка зміна `RUNTIME` | лише людина знімає `readonly` у файлі |
| NV_FOREIGN | значення записав інший власник, а `overwrite` немає | відмова називає власника; `overwrite: true` |
| NV_LOOSEN | агент знімає `hidden` чи `readonly` наявного значення | лише людина послаблює права |
| NV_HIDDEN_SHORT | приховане значення коротше HIDDEN_MIN | довший вміст чи видиме значення |
| NV_TOO_BIG | вміст понад VALUE_MAX | захоплення обрізає, запис відмовляє |
| NV_SPACE_UNREADABLE | файл простору не розбирається | людині виправити файл |
| NV_LOCKED | замок файлу не взято за LOCK_WAIT_MS | повторити |
| NV_SPACE_FULL | `write`, `share` чи захоплення нового імені в простір, що вже тримає VALUES_MAX значень (у просторі сесії лічба — імена `values` і живих резервувань разом, [§02_10](#SP_NVAL_02_10)) | видалити непотрібні значення |
| NV_CAPTURE_BUSY | `write`, `delete` чи `share` імені простору сесії, яке зараз захоплює виклик ([§04_02](#SP_NVAL_04_02)) | дочекатися кінця того виклику |

**Processing logic:**
```
write(name, space, value, flags, overwrite):
    CheckName(name); IF space == RUNTIME: NV_READONLY
    WITH lock(space file):                           # §02_09: кожен замок операція бере один раз
        WriteRules(name, space, {content: value}, flags, overwrite, origin = agent)
WriteRules(name, space, def, flags, overwrite, origin):   # під замком файлу space, який уже тримає викликач
    IF space == SESSION AND live reserved[name]: NV_CAPTURE_BUSY   # ім'я захоплює виклик (DEC_13 концепту; живе — §02_10)
    cur = read entry
    IF cur:
        IF cur.readonly: NV_READONLY
        IF cur.owner != caller AND NOT overwrite: NV_FOREIGN(cur.owner)
        IF (cur.hidden AND flags.hidden == false) OR (cur.readonly AND flags.readonly == false): NV_LOOSEN
        absent flags and note ← cur
    ELSE IF count(names(values) ∪ names(live reserved)) >= VALUES_MAX: NV_SPACE_FULL   # reserved — лише в SESSION
    IF flags.hidden AND def.content AND len(def.content) < HIDDEN_MIN: NV_HIDDEN_SHORT
        # визначення env чи command перевіряє Resolve, як джерело людини (§02_02)
    WriteEntry(space file, {def, note, hidden, readonly, owner: caller, origin, updated: now})
        # з ключів value, env, command лишається один — з def; інші ключі запису видаляються
delete(name, space, overwrite): WITH lock(space file): DeleteRules — те саме без запису вмісту; захоплюване ім'я → NV_CAPTURE_BUSY; RO → NV_READONLY; чуже без overwrite → NV_FOREIGN
share(name, space?, to, move, flags, overwrite):
    CheckName(name)                                  # NV_BAD_NAME; NV_RESERVED для SPACES і BUILTINS — вбудоване не ділиться
    WITH locks of src space and `to`, each once, in the order SESSION, PROJECT, GLOBAL:
        src = Lookup(name, space)                    # визначення як записано: джерело не запускається, NoteUsed немає
        IF src.space == SESSION AND live reserved[name]: NV_CAPTURE_BUSY   # до запису в `to`
        target flags = src flags OR requested flags  # лише посилення
        origin = src.origin == capture ? capture : agent   # непрозорість захопленого переходить разом із ним (I7)
        WriteRules(name, to, src.def, target flags, overwrite, origin)   # під уже взятим замком `to`
        IF move: DeleteRules(name, src.space, overwrite)                  # під уже взятим замком src, без повторного
```
`src.def` — визначення джерела як записано: `{content}` для `value` і для значення сесії (вміст `values/<name>`), `{env}` чи `{command}` для джерела людини. Тож `share` визначення `env` чи `command` у файл `to` пише той самий ключ, а не вміст.

**Lookup(name, space)** — затінення Resolve без розв'язання: запис файлу людини з `value`, `env` чи `command` як записано, у SESSION — запис і вміст `values/<name>`; імені немає — `NV_NOT_FOUND`. Lookup не запускає джерела й не викликає NoteUsed: `share` не віддає вмісту моделі, тож множини маскування він не змінює, а визначення `env` чи `command` копіюється нерозв'язаним. Коли `space` — null, мод спершу бере замок сесії й шукає ім'я в знімку SESSION, прочитаному під цим замком: є — далі все під ним разом із замком `to`; немає — знімає його, визначає простір джерела `s` за знімками PROJECT і GLOBAL, бере замки `s` і `to` за тим самим порядком і повторює Lookup(name, s) лише в `s` (імені там уже немає — `NV_NOT_FOUND`). Тож резервування не з'явиться між перевіркою й видаленням, а замок сесії не береться двічі.

Власник `caller` — `<session_id>/<агент виклику>`. Агент тієї самої сесії з тим самим ідентифікатором — той самий власник; агент іншої сесії — інший ([SP_NVAL_DEC_06](#SP_NVAL_DEC_06)).

### 02_09. Файли просторів: ReadSpace, WriteEntry, TakeLock  {#SP_NVAL_02_09}

**ReadSpace(path):** стан файлу (час зміни, розмір) → кеш знімка, якщо стан той самий; інакше читання й розбір ([§01_03](#SP_NVAL_01_03) чи [§01_04](#SP_NVAL_01_04)). Результат — `{entries: map name → NamedValue}` або `{unreadable: {file, line, reason}}`; файл `PROJECT` з іншим `root` — порожній простір.

**WITH lock(path):** TakeLock `<path>.lock` (≤ LOCK_WAIT_MS, інакше `NV_LOCKED`), тіло, ReleaseLock — і при помилці тіла. Замок не повторний: одна операція бере кожен замок один раз, і все під ним — WriteRules, DeleteRules, WriteEntry, Reserve, Release, StoreCapture, NoteUsed, вилучення покинутих резервувань — працює під уже взятим замком, не беручи його знову. Кілька замків операція бере в порядку SESSION, PROJECT, GLOBAL. Операції `write`, `delete`, `share` ([§02_08](#SP_NVAL_02_08)) і кроки [§02_10](#SP_NVAL_02_10) самі беруть замок; WriteEntry його не бере.

**WriteEntry(path, change):** під замком `<path>.lock`, який тримає викликач:
```
text = read file now (не з кешу); parsed = parse(text)
IF parsed unreadable: NV_SPACE_UNREADABLE                         # у зіпсований файл не пишемо
new = surgical edit of text:
    змінений запис — заміна рядків його ключів (кінцеві коментарі ключів лишаються),
    ключі, яких у новому записі немає (`env`, `command` після запису вмісту), — видалення їхніх рядків,
    нові ключі — після останнього ключа запису,
    новий запис — таблиця в кінці файлу,
    видалення — заголовок, ключі й один порожній рядок після них
    рядки поза записом — байт у байт; CRLF і відсутній кінцевий перенос зберігаються
    рядок пишеться як '…', коли можна; інакше '''…''' для багаторядкового без '''; інакше екранований "…"
write new to a temporary file beside path (mode 600), rename over path
```
Новий файл `PROJECT` мод починає з `version = 1` і `root = '<корінь>'`, `global.toml` — з `version = 1`. Простір сесії — той самий замок над `space.json`; вміст значення пишеться у `values/<name>` раніше, ніж запис у `space.json`. Наявне видиме значення, яке стає прихованим (`write` чи приховане захоплення), — навпаки: спершу запис із `hidden = true`, потім вміст, тож обірваний запис не лишає прихованого вмісту під видимим записом; старий видимий вміст до заміни маскується, і це безпечно.

**TakeLock / ReleaseLock:** атомарне створення теки замка; замок, старший за LOCK_STALE_MS, перебирається атомарним перейменуванням, тож двоє не беруть його разом (форма SP_ENV_02_02).

### 02_10. Простір сесії й прибирання  {#SP_NVAL_02_10}

- **Reserve(capture, agent, tool_use_id)** і **Release** — [§04_02](#SP_NVAL_04_02). **Живе резервування** — з `at` не раніше за мить, коли модуль мода завантажився в поточному процесі хоста (пам'ять модуля); перевірки `reserved[name]` (Reserve, `write`, `delete`, `share`) і лічба межі бачать лише живі, а покинуті вилучає наступний запис у `space.json` під замком. **StoreCapture** — під замком перевіряє, що резервування ще своє (`reserved[name].tool_use_id`); якщо його вже вилучено як покинуте (перезавантаження модуля чи другий процес хоста на тій самій сесії), нічого не пише й повертає «не записано»; інакше — запис вмісту в `values/<name>` і метаданих (`origin: capture`, `size`, `lines`, `truncated`, `owner`, `hidden`), зняття резервування. Кількості значень не перевіряє: межу тримає Reserve, бо зарезервоване ім'я вже враховане.
- **NoteUsed(space, name)** — додає RefText у `space.json.used`, якщо його там немає.
- **SweepSessions** — на `session.start`, не частіше раз на добу (`.sweep`): видаляє теки `sessions/<id>/`, де жоден файл не змінювався SESSION_KEEP_DAYS днів, крім теки поточної сесії ([SP_NVAL_DEC_08](#SP_NVAL_DEC_08)). Збій — запис у журнал налагодження, сесія триває.

## 03. Validation Rules  {#SP_NVAL_03}

### 03_01. Входи ззовні мода  {#SP_NVAL_03_01}

| Вхід | Правило | При порушенні |
|------|---------|---------------|
| Ім'я (посилання, захоплення, інструмент, таблиця файлу) | `[A-Za-z_][A-Za-z0-9_]*`, ≤ NAME_MAX | `NV_BAD_NAME`; у файлі — помилка розбору з рядком |
| Зарезервовані імена | SPACES і BUILTINS не бувають іменами значень у жодному просторі | `NV_RESERVED`; таблиця з таким ім'ям у файлі — помилка розбору |
| Файл простору людини | підмножина [§01_03](#SP_NVAL_01_03), ≤ FILE_MAX | нечитаний простір: `NV_SPACE_UNREADABLE` з назвою файлу й рядком |
| Запис файлу людини | рівно одне з `value`, `env`, `command`; `hidden`, `readonly` — bool; `owner` — `person` чи `<id>/<агент>`; `origin` — `person`, `agent` чи `capture`; `command` — 1…COMMAND_ARGS_MAX рядків | помилка розбору з рядком |
| Кількість значень | ≤ VALUES_MAX на простір; у просторі сесії — разом з іменами живих резервувань без значення | файл людини — помилка розбору; запис і захоплення — `NV_SPACE_FULL` |
| Приховане значення | вміст ≥ HIDDEN_MIN | людина: посилання відмовляються (`NV_HIDDEN_SHORT`); агент: запис і захоплення відмовляються |
| Вміст | рядок без NUL, ≤ VALUE_MAX | запис: `NV_TOO_BIG`; захоплення обрізає й позначає `truncated`; `value` у файлі людини — помилка розбору з рядком ключа |
| Джерело | змінна є й непорожня; команда завершилась кодом 0 за SOURCE_TIMEOUT_MS з непорожнім виводом; вміст не довший за VALUE_MAX символів | `NV_SOURCE_FAILED` без виводу команди |
| `root` файлу `PROJECT` | дорівнює кореню сесії | файл — порожній простір для цієї сесії |
| Вхід інструмента `values` | схема [§02_08](#SP_NVAL_02_08) | `NV_BAD_OP` |

### 03_02. Інваріанти між структурами  {#SP_NVAL_03_02}

- Ядро ніколи не виконує входу з нерозгорнутим посиланням на простір мода: Expand або розгортає все, або виклик відмовлено (I1).
- Вміст із множини маскування ніколи не доходить до моделі через результат виклику (і власного інструмента `values`), текст відмови чи помилки, звіт субагента, доставку в сесію або видиме захоплення, які пройшли мод (I2).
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
| будь-яке | — (відмова) | чуже значення без `@overwrite` → `NV_FOREIGN`; `readonly` → `NV_READONLY`; резервування іншого виклику → `NV_CAPTURE_BUSY`; `@show` над наявним прихованим значенням → `NV_LOOSEN` (I5); нове ім'я, коли значень простору сесії разом з іменами живих резервувань без значення вже VALUES_MAX → `NV_SPACE_FULL` | REFUSAL до виконання |
| Reserved | Stored | виклик завершився без помилки, і резервування ще своє ([§02_10](#SP_NVAL_02_10)) | StoreCapture; резервування знято |
| Reserved | — | виклик завершився без помилки, але резервування вже вилучено як покинуте ([§02_10](#SP_NVAL_02_10)) | StoreCapture нічого не пише; `{ deny: CAPTURE_SKIPPED(reservation lost) }` |
| Reserved | — | відмова, помилка, надто короткий прихований результат, перезапуск процесу чи перезавантаження модуля | резервування знято; резервування, старше за завантаження модуля в поточному процесі, вважається покинутим ([§02_10](#SP_NVAL_02_10)) |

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
| Resolve | затінення | `x` у SESSION і PROJECT | значення SESSION; `※PROJECT::x` — PROJECT | unit |
| Resolve | вбудоване | `※project_root`, `※RUNTIME::date` | корінь; дата | unit |
| Resolve | джерело-команда | `command = ['echo','token-12345']` | вміст `token-12345`; друге розв'язання бере кеш | unit |
| Expand | вкладені посилання | `a = '※b/x'`, `b = '/p'` | `/p/x` | unit, keep |
| Expand | цикл і глибина | `a='※b'`, `b='※a'`; ланцюг `a0`…`a4`; ланцюг `a0`…`a5` | `NV_CYCLE`; розгорнуто; `NV_DEPTH` | unit |
| Expand | захоплене непрозоре | захоплене `c` з вмістом `※a` | `※a` буквально | unit |
| Expand | аргумент оболонки | `v = "it's"`, `echo ※v@sh` | `echo 'it'\''s'` | unit |
| Expand | запасний вміст | `※nope«main»`; `※nope` | `main`; `NV_UNKNOWN_NAME` | unit |
| Expand | виключені поля | Bash `description`, Agent `prompt` з `※a` | не змінені | unit |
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

### 05_02. Invariant Checks  {#SP_NVAL_05_02}

| Invariant | Verification method | Test |
|-----------|---------------------|------|
| I1 | Expand на входах з невідомими, зарезервованими й циклічними посиланнями ніколи не повертає вхід з `※` + літера поза екрануванням без помилки | unit |
| I2 | Mask на результатах, де приховане стоїть у тексті, в об'єкті результату, у відмові, у помилці інструмента (у її тексті й у `context`), у звіті субагента, у доставці тімейта, у видимому захопленні й у відповіді `read`/`list` | unit; live (план, фаза 1) |
| I3 | транскрипт після виклику з посиланням тримає посилання | live (план, фаза 1) |
| I4 | порівняння байтів файлу до й після WriteEntry поза зміненим записом; зіпсований файл не змінюється | unit |
| I5 | `write`, `share` і захоплення `@show` з послабленням; `write` у `RUNTIME` | unit |
| I6 | резервування після відмови, помилки, короткого прихованого результату | unit |
| I7 | Expand на захопленому значенні з посиланнями в SESSION і після `share` у PROJECT | unit |

### 05_03. Integration Scenarios  {#SP_NVAL_05_03}

| Scenario | Preconditions | Steps | Expected result | Test |
|----------|---------------|-------|-----------------|------|
| Модель пише форми за описом інструмента | мод увімкнено; sonnet; довша сесія | задачі на кожну форму без підказок у промпті | форми записано за граматикою | live (план, фаза 1) |
| Режим default без діалогу | правило дозволу питає про Bash | `ls ※PROJECT::repo_dir` | виконано без діалогу; DEC_02 концепту | live (план, фаза 1) |
| Режим auto | `--permission-mode auto` | той самий виклик; потім виклик з `※` без мода | без відмови класифікатора; без мода — команда з буквальним `※` | live (план, фаза 1) |
| Правило заборони на розгорнутий вхід | `deny` на шлях, який дає значення | виклик із посиланням на цей шлях | відмова ядра, текст замасковано, якщо значення приховане | live (план, фаза 1) |
| Довідка захоплення | — | `gh auth token ※→tok`, потім `curl -H "Authorization: Bearer ※tok" …` | модель читає «… withheld its result: named-values: captured …»; другий виклик іде з токеном, результат замасковано | live (план, фаза 1) |
| Субагент | значення в PROJECT | запуск субагента, що вживає `※repo_dir` | промпт із SPAWN_LINE; виклик субагента розгорнуто; звіт замасковано | live (план, фаза 1) |
| Фоновий звіт | приховане значення в PROJECT | фоновий субагент виводить файл, куди попередня команда записала приховане значення, і звітує вивід | `agent.report` маскує текст | live (план, фаза 1) |
| Доставка тімейта | команда агентів, тімейт в окремій панелі; приховане значення `s` у PROJECT; лідер розв'язав `※PROJECT::s` попередньою командою, тімейт — ні | тімейт виводить файл, куди попередня команда записала вміст `s`, і надсилає вивід лідерові | `session.receive` у процесі лідера маскує текст; лідер читає `※PROJECT::s` | live (план, фаза 1) |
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
| `PROJECT` іншого кореня з тим самим ключем | `root` інший | порожній простір | unit |
| Дві сесії пишуть `GLOBAL` | два WriteEntry разом | обидва записи в файлі; другий чекає замка | unit |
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

> **Status:** resolved (agent)
> **Date:** 2026-12-12

**Question:** як модель отримує довідку замість результату захопленого виклику?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — `{ deny: CAPTURE_CARD }` після виконання | хост приймає це для будь-якого інструмента: модель читає «<called tool> ran, and a plugin withheld its result: <card>»; результат у транскрипт не йде |
| B — `{ result: card }` | ядро перевіряє результат за схемою виходу інструмента: для інструментів зі схемою текст довідки не пройде |

**Decision:** A.
**Rationale:** типи хоста 2.1.339 обіцяють утримання результату для будь-якого інструмента, а B ламається на схемах виходу. Перевірку наживо робить фаза 1 плану ([§05_03](#SP_NVAL_05_03)); якщо там утримання не дійде до моделі чи хост позначить виклик помилкою, яка заважає агентові, рішення переглядається.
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

**Decision:** A: усі приховані значення простору сесії та приховані значення людини, які сесія розв'язала (пам'ять процесу плюс `space.json.used`), — у результаті кожного виклику кожного агента й у звіті субагента.
**Rationale:** секрет з'являється й у викликах без посилань, наприклад у `cat` файлу, куди його записала попередня команда. Маскувати всі приховані значення людини, навіть не розв'язані, означало б запускати кожну команду-джерело на старті сесії.
**Rejected because:** B — пропускає вивід пізніших команд; C — зайві запуски джерел.

### DEC_04 — Межі імені, уточнень і запасного вмісту  {#SP_NVAL_DEC_04}

> **Status:** resolved (agent)
> **Date:** 2026-12-12

**Question:** відкриті питання спайку — форма `※{ім'я}`, порядок уточнення й запасного вмісту, `»` у запасному вмісті.

**Decision:** закривальної форми `※{ім'я}` немає; уточнення йдуть перед запасним вмістом (`※n@sh«x»`); запасний вміст закінчується на першому `»` і не має екранування; уточнення — лише слова зі словника, інакше `@` — текст.
**Rationale:** найпростіша граматика, яку модель пише без помилок (точність 7/7 у спайку). Значення з символами імені одразу після посилання в команді оболонки записується через лапки (`※dir""_bak`); у запасному вмісті з `»` агент записує значення. Якщо живі перевірки фази 1 плану покажуть, що агентам бракує межі імені чи `»` у запасному вмісті, рішення переглядається.
**Rejected because:** `※{ім'я}` — +3 токени й друга форма того самого.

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
| C — зберігати на диску в теці сесії | старі секрети маскуються й після перезапуску; секрети довше лежать у файлах; межа й витіснення однаково потрібні |

**Decision:** A. RETIRED_MAX записів і RETIRED_CHARS_MAX символів; однаковий вміст — один запис; понад межу найстаріші записи виходять. Межу названо в TOOL_DESCRIPTION і в 3.2 концепту.
**Rationale:** рецензія специфікації (раунд 5) показала, що без межі пам'ять і робота маскування ростуть з кожним повторним прихованим захопленням у те саме ім'я. Розробник вибрав рекомендований варіант: «Витіснення найстарішого (Рекомендовано)» (2026-12-12). Функція не обмежується, а звужується лише маскування давно заміненого вмісту.
**Rejected because:** B — зупиняє функцію заради маскування. C — секрети довше лежать на диску, а межа однаково потрібна.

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
