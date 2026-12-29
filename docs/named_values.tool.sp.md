# Specification: Іменовані значення (мод named-values) — інструмент values

> **Code:** SP_NVAL (дочірній файл набору)
> **Status:** active
> **Created:** 2026-12-12
> **Updated:** 2026-12-29
> **Umbrella:** [SP_NVAL](./named_values.sp.md)
>
> Інструмент `values` (§02_08) специфікації [SP_NVAL](./named_values.sp.md): операції `list`, `read`, `write`, `delete`, `share`, `guide`, їх входи, відповіді й помилки; картка виклику `values` для людини (§02_11). Читати, коли змінюєте інструмент агента (модуль `hooks/tool.ts`) чи його картку (`hooks/card.ts`).

## Contents

Розділи цього файлу:

- [02_08. Інструмент values](#SP_NVAL_02_08)
- [02_11. ValuesCard: картка виклику values](#SP_NVAL_02_11)

## 02. Contracts — інструмент values

### 02_08. Інструмент values  {#SP_NVAL_02_08}

**Purpose:** перелік, читання, запис, видалення й спільний вжиток значень і посібник навички для агента й субагентів (3.4, 3.9 концепту). Опис — TOOL_DESCRIPTION, статичний. Мод реєструє інструмент із `isDeferred: false`: він завжди стоїть у переліку інструментів моделі (TOOL_DESCRIPTION — 3 878 символів, у межі DESCRIPTION_MAX із запасом для наступних правок, з реченнями про виключені поля, про константи й вбудовані константи, теки навичок і сесії серед них, і про шаблони команд, [C_NVAL_DEC_18](./named_values.concept.md#C_NVAL_DEC_18), [C_NVAL_DEC_20](./named_values.concept.md#C_NVAL_DEC_20), [C_NVAL_DEC_21](./named_values.concept.md#C_NVAL_DEC_21); живий прогін фази 7, коли опис мав 1 634 символи, виміряв близько 1 280 кешованих токенів визначення інструмента в кожному запиті, `.dev_flow/cache/live-test/named-values-live/protocol.md`). Без цього хост ставить інструмент плагіна за пошуком інструментів, і форми посилань модель бачить лише після того, як сама його завантажить (жива проба фази 1, plugin-hooks 162; розробник: «Завжди в переліку (Рекомендовано)»). Хук прив'язки відповідає на `list`, `read` і `guide` у `tool.call` мода, до перевірки дозволу (`valuesNext`, [§02_04](./named_values.hooks.sp.md#SP_NVAL_02_04)): вони нічого не змінюють. `write`, `delete` і `share` ідуть через перевірку дозволу хоста, як будь-який виклик: OnToolCheck замінює `ask` ядра на `allow` з ALLOW_OWN_REASON ([§02_06](./named_values.hooks.sp.md#SP_NVAL_02_06)), а відповідає на дозволений виклик хук `tool.run` мода тим самим інструментом. Тож діалогу за замовчуванням немає, `deny` лишається, правило `ask` людини на інструмент показує діалог, а в режимі плану зміна не виконується без людини: термінал показує діалог, stream-json одразу відмовляє (`Cannot call mcp__named-values__values while in plan mode.`; межі хоста, plugin-hooks 159, 164, живий прогін фази 7); правило `ask` людини на інструмент у stream-json, де діалогу немає, дає відмову; правило заборони людини на інструмент знімає його з переліку (типи хоста 2.1.339, `$.tool.register`). Хуки `tool.call` плагінів під модом у ланцюгу не бачать `list`, `read` і `guide`, на які мод відповів без `next` (димовий запуск фази 6, plugin-hooks 170).

**Input:**
| Parameter | Type | Required | Default | Constraints |
|-----------|------|----------|---------|-------------|
| op | `list` \| `read` \| `write` \| `delete` \| `share` \| `guide` | yes | — | — |
| name | string | для всіх, крім `list` і `guide` | — | граматика імені |
| space | `SESSION` \| `PROJECT` \| `GLOBAL` \| `RUNTIME` | no | `write`: `SESSION`; `read`, `delete`, `share`: простір, куди веде затінення; `list`: усі простори | `share`: простір джерела; `list`: фільтр |
| prefix | string | no | `""` | `list`: фільтр імен за початком |
| value | string | для `write` | — | ≤ VALUE_MAX |
| params | `{name, description, default?}[]` | no | новий запис — `[]`; наявний — без змін | `write`: параметри шаблону команди за правилами [templates §01_12](./named_values.templates.sp.md#SP_NVAL_01_12); непорожні — `value` стає тілом, `note` обов'язкова; `[]` — значення без параметрів |
| note | string | no | новий запис — `""`; наявний — без змін; `share` — примітка джерела | один рядок, ≤ 500 символів |
| hidden | bool | no | новий запис — `false`; наявний — без змін; `share` — прапорець джерела | `write`, `share`: `false` для наявного прихованого — `NV_LOOSEN` |
| readonly | bool | no | так само, як `hidden` | `write`, `share`: наявне значення з `readonly` не змінюється зовсім, тож і `false` для нього — `NV_READONLY` |
| overwrite | bool | no | `false` | `write`, `delete`, `share`: дозвіл змінити чуже значення |
| lines | string | no | — | `read`: `<від>-<до>`, з 1 |
| search | string | no | — | `read`: підрядок, з урахуванням регістру |
| to | `PROJECT` \| `GLOBAL` | для `share` | — | простір призначення |
| move | bool | no | `false` | `share`: видалити джерело після копії |
| topic | `scenarios` \| `reference` \| `templates` | для `guide` | — | GUIDE_TOPICS ([SP_NVAL_DEC_20](./named_values.sp.md#SP_NVAL_DEC_20)) |

**Output** (текст):
| Op | Результат |
|----|-----------|
| list | рядок на значення: `※<SPACE>::<name>  <visible\|hidden> <RW\|RO>  <size> chars  <owner коротко>  ["<перегляд>"]  [— <note>]  [(shadowed by <SPACE>)]`; значення людини з джерелом, яке перелік не запускає, замість розміру має `env source` чи `command source`; власник коротко — `person`, агент цієї сесії (`main` чи id субагента) або для іншої сесії перші 8 символів її id, `…` і `/<агент>`, а для захопленого значення ще ` (capture)` (походження, 3.4 концепту); перегляд — лише видимого, перший рядок до PREVIEW_MAX символів, у лапках як рядок JSON; MaskText множини маскування виклику діє на весь вміст до того, як мод бере перший рядок, обрізає його й бере в лапки, тож обрізання чи екранування лапок не розриває прихованого вмісту; вбудовані — з вмістом, теки навичок теж ([storage §02_15](./named_values.storage.sp.md#SP_NVAL_02_15)); шаблон команди — з підписом замість імені, `※<SPACE>::<name>(<підпис>)` ([templates §02_18](./named_values.templates.sp.md#SP_NVAL_02_18)); нечитаний простір — рядок `<SPACE> unreadable: <файл>:<рядок>: <причина>`; порядок — `SESSION`, `PROJECT`, `GLOBAL`, `RUNTIME`, за абеткою; не більше LIST_MAX рядків, далі — LIST_TAIL; жодного рядка — NO_VALUES |
| read | вміст видимого значення до READ_MAX символів; MaskText множини маскування виклику діє на весь вміст до `lines`, `search`, обрізання й лічби READ_CUT, тож рядки, пошук і обрізання бачать RefText, а не частини прихованого вмісту, і пошук підрядка прихованого значення дає NO_MATCH; `lines` — рядки з номерами, кожен `<номер>\t<рядок>`; `search` — до SEARCH_MAX таких рядків, що містять текст, а з `lines` — лише в цих рядках; понад SEARCH_MAX — SEARCH_MORE, жодного — NO_MATCH; понад READ_MAX — обрізано з READ_CUT; вкладені посилання — як записано, нерозгорнутими; вбудовані імена читаються; видиме значення людини з джерелом — через Resolve ([§02_02](./named_values.storage.sp.md#SP_NVAL_02_02)); відповідь проходить Mask ([§02_04](./named_values.hooks.sp.md#SP_NVAL_02_04)), тож прихований вміст у видимому значенні показано як RefText; шаблон команди — спершу рядки TemplateHelp ([templates §02_18](./named_values.templates.sp.md#SP_NVAL_02_18)), тоді рядок `runs:` і відповідь на тіло за правилами вище; прихований шаблон — рядки TemplateHelp і `runs: (hidden)`, без `NV_HIDDEN_READ` |
| write | `written ※<SPACE>::<name> (<visible\|hidden>, <size> chars)`; запис без `params`, що лишив параметри шаблону, — другий рядок KEPT_PARAMS `kept the template's parameters: <підпис>` (правило STRUCT-07: агент, що писав звичайне значення, бачить, що воно лишилося шаблоном) |
| delete | `deleted ※<SPACE>::<name>` |
| share | `copied\|moved ※<FROM>::<name> to ※<TO>::<name>` |
| guide | текст документа `<topic>.md` теки навички SKILL_NAME цілком ([§01_11](./named_values.data.sp.md#SP_NVAL_01_11)); мод читає файл із теки плагіна під час кожного виклику, тож правка документа діє без перезапуску; межу GUIDE_MAX перевіряє скрипт навички; відповідь проходить маскування OnToolCall, як кожна відповідь інструмента ([SP_NVAL_DEC_11](./named_values.sp.md#SP_NVAL_DEC_11)) |

**Errors:**
| Code | Condition | Guidance |
|------|-----------|----------|
| NV_BAD_OP | невідома операція, бракує обов'язкового поля чи поле іншого типу; примітка не в один рядок до 500 символів; `lines` не у формі `<від>-<до>` чи за кінцем значення; NUL у вмісті для `PROJECT` чи `GLOBAL` (підмножина TOML NUL не тримає, [storage §01_03](./named_values.storage.sp.md#SP_NVAL_01_03)); `share` у той самий простір (`share into the same space`): простір джерела — `to`; `guide` без `topic` чи з темою поза GUIDE_TOPICS | схема інструмента; для `share` — інший `to` |
| NV_BAD_NAME, NV_RESERVED | ім'я поза граматикою; зарезервоване ім'я (SPACES, BUILTINS, ім'я з префіксом SKILL_PREFIX, [storage §01_06](./named_values.storage.sp.md#SP_NVAL_01_06)) | інше ім'я |
| NV_NOT_FOUND | `read`, `delete`, `share` — імені немає (`read` вбудованої константи, якої хост чи диск не дав, і імені з префіксом SKILL_PREFIX без теки й без значення — з причиною BUILTIN_ABSENT); `share` зі `space: RUNTIME` | `list` |
| NV_HIDDEN_READ | `read` прихованого значення, крім шаблону команди | вміст не показується; вживати `※name` |
| NV_BAD_PARAMS | `write` з `params`, що порушують правила шаблону ([templates §01_12](./named_values.templates.sp.md#SP_NVAL_01_12)): причина з таблиці правил; `write` без примітки чи з порожньою приміткою для шаблону; `params` не масив об'єктів з рядковими `name` і `description` та рядковим чи null `default`, коли він є (null — параметр без типового): `params is an array of { name, description, default? } with string fields` | причина; поле `params` і `note` за довідкою |
| NV_READONLY | зміна, видалення чи перенесення значення з `readonly`; будь-яка зміна `RUNTIME` | лише людина знімає `readonly` у файлі |
| NV_FOREIGN | значення записав інший власник, а `overwrite` немає | відмова називає власника; `overwrite: true` |
| NV_LOOSEN | агент знімає `hidden` наявного значення; `readonly: false` дає `NV_READONLY` | лише людина послаблює права |
| NV_HIDDEN_SHORT | приховане значення коротше HIDDEN_MIN | довший вміст чи видиме значення |
| NV_TOO_BIG | вміст понад VALUE_MAX; `write` чи `share` у файл людини, який після запису перейшов би FILE_MAX байтів ([§02_09](./named_values.storage.sp.md#SP_NVAL_02_09)) | захоплення обрізає, запис відмовляє; для файлу — менший вміст чи інший простір |
| NV_SPACE_UNREADABLE | файл простору не розбирається; у просторі сесії — запис без файлу вмісту `values/<name>` ([storage §01_04](./named_values.storage.sp.md#SP_NVAL_01_04)); `write` чи `share` у файл `PROJECT`, що належить іншому кореню з тим самим ключем ([§01_01](./named_values.sp.md#SP_NVAL_01_01)) | людині виправити файл |
| NV_LOCKED | замок файлу не взято за LOCK_WAIT_MS | повторити |
| NV_SPACE_FULL | `write`, `share` чи захоплення нового імені в простір, що вже тримає VALUES_MAX значень (у просторі сесії лічба — імена `values` і живих резервувань разом, [§02_10](./named_values.storage.sp.md#SP_NVAL_02_10)) | видалити непотрібні значення |
| NV_CAPTURE_BUSY | `write`, `delete` чи `share` імені простору сесії, яке зараз захоплює виклик ([§04_02](./named_values.sp.md#SP_NVAL_04_02)) | дочекатися кінця того виклику |

**Processing logic:**
```
guide(topic):
    IF topic NOT IN GUIDE_TOPICS: NV_BAD_OP           # бракує чи невідома тема
    text = read(<plugin root>/skills/SKILL_NAME/<topic>.md)   # через порт; відхилено — GUIDE_FAILED(topic) і рядок налагодження з файлом і причиною
    RETURN text                                      # цілком; маскування — в OnToolCall (§02_04)
write(name, space, value, note?, flags, overwrite):
    CheckName(name); IF space == RUNTIME: NV_READONLY
    WITH lock(space file):                           # §02_09: замок на тіло операції, без вкладення
        WriteRules(name, space, {content: value}, note, flags, overwrite, origin = agent, params)
WriteRules(name, space, def, note, flags, overwrite, origin, params):   # усередині тіла з замком файлу space; власного замка не бере
    IF space == SESSION AND live reserved[name]: NV_CAPTURE_BUSY   # ім'я захоплює виклик (DEC_13 концепту; живе — §02_10)
    cur = read entry
    IF cur:
        CheckRights(cur, overwrite, flags.hidden)
        absent flags ← cur; note absent → cur.note; params absent → cur.params
    ELSE IF count(names(values) ∪ names(live reserved)) >= VALUES_MAX: NV_SPACE_FULL   # reserved — лише в SESSION
    IF flags.hidden AND def.content AND len(def.content) < HIDDEN_MIN: NV_HIDDEN_SHORT
    IF params non-empty: reason = TemplateRules(params, note, def)   # templates §01_12; NV_BAD_PARAMS(reason) — до запису
        # визначення env чи command перевіряє Resolve, як джерело людини (§02_02)
    WriteEntry(space file, {def, note ?? "", hidden, readonly, params ?? [], owner: caller, origin, updated: now})
        # з ключів value, env, command лишається один — з def; інші ключі запису видаляються
CheckRights(cur, overwrite, hidden?):               # права наявного значення: одне правило для write, delete, share і Reserve (§04_02); hidden — видимість, якої просить зміна
    IF cur.readonly: NV_READONLY                     # будь-яка зміна, `readonly: false` теж
    IF cur.owner != caller AND NOT overwrite: NV_FOREIGN(cur.owner)
    IF cur.hidden AND hidden == false: NV_LOOSEN
delete(name, space, overwrite):
    CheckName(name); IF space == RUNTIME: NV_READONLY   # до замків; ім'я з SKILL_PREFIX чи BUILTINS — NV_RESERVED і для значення, записаного раніше (storage §01_06)
    WITH lock(space file): DeleteRules — захоплюване ім'я → NV_CAPTURE_BUSY; CheckRights(cur, overwrite); видалення запису й вмісту
share(name, space?, to, move, note?, flags, overwrite):
    CheckName(name)                                  # NV_BAD_NAME; NV_RESERVED для SPACES, BUILTINS і імен з SKILL_PREFIX — вбудоване не ділиться
    IF space == RUNTIME: NV_NOT_FOUND                # у RUNTIME лише вбудовані, а їх CheckName уже відмовив
    IF space == to: NV_BAD_OP(share into the same space)
    WITH locks of src space and `to`, each once, in the order SESSION, PROJECT, GLOBAL:   # простір джерела при space = null — Lookup нижче
        IF space IN [null, SESSION] AND live reserved[name]: NV_CAPTURE_BUSY   # до Lookup і запису в `to`: ім'я, яке захоплює виклик, ще може не мати значення
        src = Lookup(name, space)                    # визначення як записано: джерело не запускається
        IF move: CheckRights(src, overwrite)   # до запису в `to`: відмовлене перенесення нічого не копіює
        target flags = src flags OR requested flags  # лише посилення
        origin = src.origin == capture ? capture : agent   # непрозорість захопленого переходить разом із ним (I7)
        WriteRules(name, to, src.def, note ?? src.note, target flags, overwrite, origin, src.params)   # усередині тіла з замком `to`; шаблон переходить з параметрами
        IF src.space == SESSION AND target flags.hidden: NoteUsed(to, name)   # усередині тіла з замком сесії: копія маскується й після перезавантаження модуля
        IF move: DeleteRules(name, src.space, overwrite)                  # усередині тіла з замком src
    IF move AND src.space IN [PROJECT, GLOBAL] AND target flags.hidden AND RefText(src.space, name) ∈ used:
        NoteUsed(to, name)                           # після зняття замків просторів людини, з власним замком сесії: копія маскується й після перезавантаження модуля; замок не взято — зміна відкладена, відповідь — успіх
```
`src.def` — визначення джерела як записано: `{content}` для `value` і для значення сесії (вміст `values/<name>`), `{env}` чи `{command}` для джерела людини. Тож `share` визначення `env` чи `command` у файл `to` пише той самий ключ, а не вміст.

**Lookup(name, space)** — затінення Resolve без розв'язання: запис файлу людини з `value`, `env` чи `command` як записано, у SESSION — запис і вміст `values/<name>`; імені немає — `NV_NOT_FOUND`; запис сесії без файлу вмісту — `NV_SPACE_UNREADABLE` ([storage §01_04](./named_values.storage.sp.md#SP_NVAL_01_04)). Lookup не запускає джерела й не викликає NoteUsed: `share` не віддає вмісту моделі, а визначення `env` чи `command` копіюється нерозв'язаним; лише копія прихованого значення сесії, а з `move` — і копія прихованого значення людини, чий RefText є в `used`, додається в `used` кроком `share` (вміст, який множина маскування вже тримала, лишається замаскованим). Коли `space` — null, мод спершу бере замок сесії й шукає ім'я в знімку SESSION, прочитаному під цим замком: є — далі все під ним разом із замком `to`; немає — знімає його, визначає простір джерела `s` за знімками PROJECT і GLOBAL (`s` = `to` — `NV_BAD_OP` `share into the same space` до замків), бере замки `s` і `to` за тим самим порядком і повторює Lookup(name, s) лише в `s` (імені там уже немає — `NV_NOT_FOUND`). Тож резервування не з'явиться між перевіркою й видаленням, а жоден замок не береться двічі.

**Відповідь** інструмента — текст: успіх за таблицею Output, відмова — VALUES_ERROR з кодом таблиці помилок і порадою, збій порту (читання чи запис файлу) — VALUES_FAILED із рядком налагодження без вмісту, а для документа навички — GUIDE_FAILED ([§01_08](./named_values.data.sp.md#SP_NVAL_01_08)); обидві відмови хук прив'язки віддає як помилку виклику. Збій самого хука `tool.run` (виняток поза портами чи вихід за бюджет) — теж VALUES_FAILED(op), з рядком налагодження, що називає вид збою й його повідомлення. Старий вміст прихованого значення, яке `write` чи `share` замінив або `delete` видалив, іде в `retired` одразу, як і вміст, замінений StoreCapture ([§02_05](./named_values.hooks.sp.md#SP_NVAL_02_05)): між заміною й наступною побудовою множини маскування його могли б і не побачити.

Власник `caller` — `<session_id>/<агент виклику>`. Агент тієї самої сесії з тим самим ідентифікатором — той самий власник; агент іншої сесії — інший ([SP_NVAL_DEC_06](./named_values.sp.md#SP_NVAL_DEC_06)).

### 02_11. ValuesCard: картка виклику values  {#SP_NVAL_02_11}

**Purpose:** людина бачить вхід виклику `values`, якого картка MCP-інструмента хоста у VS Code не показує ([C_NVAL_DEC_17](./named_values.concept.md#C_NVAL_DEC_17), [3.4](./named_values.mechanisms.concept.md#C_NVAL_03_04)). Модель картки не бачить; відповіді інструмента не змінюються.

**Хук:** `ui.render` з матчером `{ component: 'ToolUse' }`. Подія іншого інструмента (`e.props.tool` — не повна назва `values`) — `next(e)` без змін і без читань. Для `values`: `row = await next(e)` (рядок хоста), потім рядки ValuesCard; порожні рядки — `row`; інакше — `Box` стовпцем: `row`, під ним `Box` з відступом 2 і по `Text` на рядок картки (елементи поверхні з `$.ui.resolve(e)`). Збій побудови — `row` і рядок налагодження `named-values: values card: <помилка>`: картка лише показує, тож збій нічого не відмовляє.

**Inputs ValuesCard(input, text, state, expanded, pairs):**
- `input` — `e.props.input`, вхід, як його надіслала модель; форма не гарантована: поле не того типу картка читає як відсутнє;
- `text` — OutputText(`e.props.output`): рядок — він сам; масив блоків — тексти блоків `type: 'text'` разом; об'єкт із масивом `content` — так само; інше чи `undefined` — `null`;
- `state` — `running` (`isRunning`), `failed` (`isErrored` чи `isInterrupted`), інакше `done`;
- `expanded` — `isExpanded === true` (повний вигляд, ctrl+o);
- `pairs` — пари маскування останньої побудови множини маскування цієї сесії (`MaskMemory.prev`, коли її сесія — поточна; інакше порожньо, [§02_05](./named_values.hooks.sp.md#SP_NVAL_02_05)); нових читань картка не робить.

**Перший рядок за операцією** (`op` рядкового типу; інше чи відсутнє — картка порожня):
| `op` | Перший рядок |
|------|--------------|
| `list` | `list[ <space>][ prefix <prefix>]` |
| `read` | `read <ціль>[ lines <lines>][ search "<search>"]` |
| `write` | `write <ref>[  <прапорці>]` |
| `delete` | `delete <ціль>[  <прапорці>]` |
| `share` | `share <ціль> → <to>[  <прапорці>]` |
| `guide` | `guide[ <topic>]` |

`<ціль>` — RefText(`space`, `name`), коли вхід дає `space`, інакше `※<name>`; `<ref>` запису — RefText(`space` ?? `SESSION`, `name`). Без `name` рядкового типу в `read`, `write`, `delete`, `share` картка порожня. Прапорці — слова полів зі значенням `true` у порядку `hidden`, `readonly`, `overwrite`, `move`, через `, `, після двох пропусків. `note` рядкового типу в `write` і `share` дає другий рядок CARD_NOTE. `params` у `write` — масив, кожен елемент якого має рядкове `name`, — дає наступний рядок CARD_PARAMS: імена параметрів через `, `, параметр із рядковим `default` — `ім'я=<default рядком JSON до PREVIEW_MAX>` ([templates §02_18](./named_values.templates.sp.md#SP_NVAL_02_18)); елемент іншої форми картка пропускає. `read` і `list` вмісту в картці не показують: він і так у відповіді.

**Вміст запису** — лише за `state = done`, коли перший рядок `text` має форму відповіді `written` ([§02_08](#SP_NVAL_02_08) Output, `written <ref> (<visible|hidden>, <n> chars)`):
- `visible` — рядкове `input.value`: MaskText з `pairs`, потім щонайбільше CARD_LINES_MAX рядків і CARD_VALUE_MAX символів (`expanded`: READ_MAX символів, рядки без межі); кінцевий символ нового рядка завершує останній рядок — порожнього рядка не дає й до решти не рахується; обрізаний — рядок CARD_MORE з кількістю символів, що лишилися;
- `hidden` — рядок CARD_HIDDEN з `<n>` відповіді, без жодного символу вмісту.

`running`, `failed` чи `text` іншої форми — вмісту немає: видимість невідома, а запис без `hidden` в ім'я, що вже приховане, лишає значення прихованим ([SP_NVAL_DEC_12](./named_values.sp.md#SP_NVAL_DEC_12)).

**Маскування:** кожен рядок картки (перший, примітка, вміст) проходить MaskText з `pairs`, тож відомий мові прихований вміст не з'являється й у примітці чи пошуку. Межа: прихованого вмісту, якого множина ще не мала (до першої побудови в процесі, після перезавантаження модуля), картка не маскує; той самий текст уже є у вході моделі й у транскрипті. Межа терміналу: рядок хоста над карткою друкує вхід виклику, тож і `value` прихованого запису (plugin-hooks-ui 181); картка цього рядка не ховає. У VS Code рядок хоста MCP-інструмента входу не показує.

**Output:** дерево `Box` і `Text`: у VS Code — картка під рядком інструмента (plugin-hooks-ui 93), у терміналі — рядки розмови (94). Модуль `hooks/card.ts` будує його глобальною фабрикою `h` без JSX (plugin-hooks-ui 107: локальна назва `h` затінює фабрику).

**Errors:** відмов немає; збій — рядок хоста й рядок налагодження.

## Changelog

| Date | Change |
|------|--------|
| 2026-12-12 | Поділ SP_NVAL (PL_NVAL фаза 1, крок A; [PL_NVAL_DEC_02](./named_values.plan.md#PL_NVAL_DEC_02)): §02_08 інструмент `values`: операції list, read, write, delete, share, помилки перенесено дослівно з [named_values.sp.md](./named_values.sp.md), якорі без змін |
| 2026-12-12 | Рецензія, раунд 9 (TD_20261212_171051_named-values-round9): `share` у той самий простір — `NV_BAD_OP` до запису, і для затінення, що веде в `to` (у Lookup — до замків); `share` зі `space: RUNTIME` — `NV_NOT_FOUND` до замків; WriteRules бере `note` явно (`write` — запитана, `share` — запитана, інакше примітка джерела); копія прихованого значення сесії — NoteUsed під замком сесії; коментарі замків — за правилом «без вкладення» (§02_09) |
| 2026-12-12 | Жива проба PL_NVAL, фаза 1, крок B: інструмент реєструється з `isDeferred: false` (розробник: «Завжди в переліку (Рекомендовано)»). Беклог TD_20261212_174135_named-values-round10: `share` з `move` прихованого значення людини з `used` додає копію в `used` (NoteUsed після зняття замків просторів людини); `delete` перевіряє ім'я й `RUNTIME` до замків |
| 2026-12-12 | Рецензія кроку C, раунд 11: NoteUsed після `share` з `move` за зайнятого замка — відповідь успіх, зміна відкладена (F2) |
| 2026-12-12 | Код фази 3 PL_NVAL: `NV_TOO_BIG` і для `write` чи `share`, після якого файл людини перейшов би FILE_MAX байтів (§02_08; storage §02_09) |
| 2026-12-12 | Код фази 3 PL_NVAL: `NV_SPACE_UNREADABLE` і для `write` чи `share` у файл `PROJECT` іншого кореня з тим самим ключем (§02_08; storage §02_09) |
| 2026-12-12 | Рецензія фази 3, раунд 15: запис сесії без файлу вмісту — `NV_SPACE_UNREADABLE` у Lookup і в таблиці помилок (S7, DOC-01) |
| 2026-12-12 | Код фази 5 PL_NVAL (рішення агента, Autonomy: full): форми відповідей `list` і `read` (власник коротко, `env source` / `command source`, рядок нечитаного простору, `<номер>\t<рядок>`, `search` у межах `lines`), VALUES_ERROR і VALUES_FAILED; NV_BAD_OP для поля іншого типу, примітки, `lines` і NUL у файл людини; `share` відмовляє NV_CAPTURE_BUSY за живого резервування імені до Lookup і перевіряє умови перенесення до копії; старий прихований вміст після `write` і `delete` — у `retired` одразу |
| 2026-12-13 | Рецензія фази 5, раунд 19: `read` і `list` маскують вміст до рядків, пошуку, обрізання й перегляду (F1 must, I2); перелік позначає захоплене значення ` (capture)` (P4); `share` поверх прихованого значення в `to` — старий вміст у `retired` одразу (S3) |
| 2026-12-13 | Фаза 6 PL_NVAL: на виклик `values` відповідає хук `tool.call` мода до перевірки дозволу, без діалогу (рішення агента, Autonomy: full; димовий запуск — plugin-hooks 170) |
| 2026-12-13 | Рецензія фази 6, раунд 21: `list` і `read` — до перевірки дозволу, `write`, `delete`, `share` — через неї з allow мода й відповіддю хука `tool.run` (F3: правило `ask` людини й режим плану діють і на зміни власного інструмента; рішення агента, Autonomy: full) |
| 2026-12-13 | Беклог рецензії фази 6, раунд 22 (N6): відповідь `.catch` хука `tool.run` — VALUES_FAILED(op) з рядком налагодження |
| 2026-12-13 | Живий прогін фази 7: виміряна ціна визначення інструмента (≈1 280 кешованих токенів у запиті замість оцінки ≈400); режим плану й правило `ask` людини для змін — обидва хости |
| 2026-12-13 | Навичка мода ([C_NVAL_DEC_16](./named_values.concept.md#C_NVAL_DEC_16)): операція `guide` з темою `topic` — документ навички цілком, до перевірки дозволу, GUIDE_FAILED; `NV_BAD_OP` для теми; Purpose, Input, Output, Errors, Processing logic |
| 2026-12-13 | Рецензія фази 8, раунд 1 (F2): Purpose — довжина TOOL_DESCRIPTION після фази 8 (1 790 символів); виміри фази 7 позначено довжиною опису тоді |
| 2026-12-13 | §02_11 ValuesCard — картка виклику `values` для людини: перший рядок за операцією, примітка, вміст видимого запису з обрізанням, приховане — CARD_HIDDEN; видимість — з відповіді ([C_NVAL_DEC_17](./named_values.concept.md#C_NVAL_DEC_17), [SP_NVAL_DEC_12](./named_values.sp.md#SP_NVAL_DEC_12)) |
| 2026-12-13 | Фаза 10 PL_NVAL: Purpose — довжина TOOL_DESCRIPTION з реченням про константи (2 105 символів); рядки `list` дає й StartList ([hooks §02_12](./named_values.hooks.sp.md#SP_NVAL_02_12)) |
| 2026-12-13 | Рецензія фаз 9–10, раунд 1: межа терміналу — рядок хоста друкує вхід, і `value` прихованого запису теж (F3); кінцевий символ нового рядка не дає порожнього рядка (P2); таблиця першого рядка — прапорці `delete`, `guide` без теми (P4) |
| 2026-12-13 | Вбудовані константи ([C_NVAL_DEC_20](./named_values.concept.md#C_NVAL_DEC_20)): Purpose — довжина TOOL_DESCRIPTION після фази 11 |
| 2026-12-13 | Purpose — довжина TOOL_DESCRIPTION 3 230 символів: навіщо аліас і ім'я за змістом (TD_20261213_150346_alias-semantics) |
| 2026-12-13 | рецензія фази 11, раунд 1: NV_NOT_FOUND — причина BUILTIN_ABSENT для `read` (S5) |
| 2026-12-14 | C_NVAL_DEC_21: §02_08 — `NV_RESERVED` для імен з SKILL_PREFIX, `NV_NOT_FOUND` з причиною для імені теки без теки, теки навичок у `list`; Purpose — довжина TOOL_DESCRIPTION 3 431 символ (теки навичок і сесії серед імен RUNTIME і готових аліасів) |
| 2026-12-14 | §02_08 — `delete` імені з SKILL_PREFIX чи BUILTINS відмовляє `NV_RESERVED` і для значення, записаного раніше (PL_NVAL фаза 12, крок A) |
| 2026-12-17 | Шаблони команд (задача task_20261217_162611_command-templates): §02_08 — поле `params` запису, шаблон у `list` і `read`, `NV_BAD_PARAMS`, WriteRules і `share` з параметрами; §02_11 — рядок CARD_PARAMS |
| 2026-12-17 | Реалізація фази 13: §02_08 — тема `templates` у `topic` ([SP_NVAL_DEC_20](./named_values.sp.md#SP_NVAL_DEC_20)), причина `NV_BAD_PARAMS` для `params` іншої форми, TOOL_DESCRIPTION — 3 874 символи |
| 2026-12-17 | рецензія фази 13, раунд 1: §02_08 Output `write` — другий рядок KEPT_PARAMS, коли запис лишив параметри шаблону (STRUCT-07); `default` елемента `params` — рядок чи null |
| 2026-12-17 | рецензія фази 13, раунд 2: §02_11 — картка читає форму `written` з першого рядка відповіді (другий — KEPT_PARAMS) |
| 2026-12-17 | рецензія фази 13, раунд 7 (поради): §02_08 — довжина TOOL_DESCRIPTION 3 897 (обсяг I8 у реченні про шаблони) |
| 2026-12-23 | Права наявного значення — одне правило CheckRights для `write`, `delete`, `share` і Reserve (§02_08; порада P5 рецензії раунду 19, task_20261223_085828_guide-size); поведінка та сама, умову про `readonly: false` прибрано: її завжди випереджає `NV_READONLY` |
| 2026-12-24 | Purpose — довжина TOOL_DESCRIPTION 4 358: виключені поля (TD_20261224_150609_agent-prompt-description) |
| 2026-12-28 | Purpose — довжина TOOL_DESCRIPTION 4 086, у межі DESCRIPTION_MAX (task_20261228_115020_values-description) |
| 2026-12-28 | Purpose — довжина TOOL_DESCRIPTION 4 092 ([DEC_24](./named_values.concept.md#C_NVAL_DEC_24) концепту; task_20261228_143521_handback-references) |
| 2026-12-28 | Purpose — довжина TOOL_DESCRIPTION 3 774: запас до межі хоста (task_20261228_153305_text-headroom) |
| 2026-12-29 | Purpose — довжина TOOL_DESCRIPTION 3 878 з реченням про відповідь на прохання відкрити навичку (`task_20261229_105706_skill-refusal-mods`) |
