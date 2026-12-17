# Specification: Іменовані значення (мод named-values) — шаблони команд

> **Code:** SP_NVAL (дочірній файл набору)
> **Status:** active
> **Created:** 2026-12-17
> **Updated:** 2026-12-17
> **Umbrella:** [SP_NVAL](./named_values.sp.md)
>
> Шаблони команд за [3.11 концепту](./named_values.mechanisms.concept.md#C_NVAL_03_11), [C_NVAL_DEC_22](./named_values.concept.md#C_NVAL_DEC_22) і [C_NVAL_DEC_23](./named_values.concept.md#C_NVAL_DEC_23): параметри шаблону (§01_12), граматика виклику `※ім'я(параметр=значення, …)` (§01_13), розбір списку параметрів ParseCall (§02_16), перевірка й прив'язка ExpandCall (§02_17), довідка шаблону (§02_18) і рядок команди шаблону для людини (§02_19). Читати, коли змінюєте виклик шаблону, його перевірку, прив'язку значень, довідку чи рядок журналу (модулі `hooks/templates.ts`, `hooks/refs.ts`, `hooks/calls.ts`). Поле параметрів у файлах просторів — у [storage](./named_values.storage.sp.md#SP_NVAL_01_03), у записі інструментом — у [tool](./named_values.tool.sp.md#SP_NVAL_02_08).

## Contents

Розділи цього файлу:

- [01_12. Шаблон команди](#SP_NVAL_01_12) — параметр, правила шаблону, частини значення, розгорнутий виклик
- [01_13. Граматика виклику](#SP_NVAL_01_13) — список параметрів у дужках, лапки й змінні оболонки, посилання в значенні
- [02_16. ParseCall](#SP_NVAL_02_16) — розбір списку параметрів
- [02_17. ExpandCall](#SP_NVAL_02_17) — перевірка виклику, значення як дані, команда оболонки
- [02_18. TemplateHelp і TemplateRow](#SP_NVAL_02_18) — довідка й рядок шаблону в переліках
- [02_19. TemplateLog](#SP_NVAL_02_19) — рядок команди шаблону в журналі чату

## 01. Data Structures — шаблон і виклик

### 01_12. Шаблон команди  {#SP_NVAL_01_12}

**Шаблон команди** — іменоване значення ([§01_02](./named_values.sp.md#SP_NVAL_01_02)) з непорожнім полем `params`. Вміст — тіло: одна чи кілька команд оболонки POSIX, які читають параметр за іменем у лапках (`"$target"`); `note` — що шаблон робить. Значення без `params` чи з порожнім `params` — звичайне значення, а з `readonly` — константа ([3.10 концепту](./named_values.mechanisms.concept.md#C_NVAL_03_10)).

**Param** — один параметр шаблону:

| Field | Type | Required | Default | Constraints | Description |
|-------|------|----------|---------|-------------|-------------|
| name | string | yes | — | `[a-z][a-z0-9_]*`, ≤ NAME_MAX; унікальне в шаблоні ([SP_NVAL_DEC_18](./named_values.sp.md#SP_NVAL_DEC_18)) | ім'я параметра у виклику й змінна оболонки в тілі |
| description | string | yes | — | один рядок, 1…PARAM_TEXT_MAX символів | що означає параметр і які значення він бере |
| default | string \| null | no | null | один рядок, 0…PARAM_TEXT_MAX символів, без NUL; null — параметр обов'язковий | значення, коли виклик параметра не дає |

**Правила шаблону** (запис інструментом — `NV_BAD_PARAMS` з причиною, [tool §02_08](./named_values.tool.sp.md#SP_NVAL_02_08); файл людини — помилка розбору з рядком ключа `params`, [storage §01_03](./named_values.storage.sp.md#SP_NVAL_01_03); `space.json` — нечитаний запис, [storage §01_04](./named_values.storage.sp.md#SP_NVAL_01_04)):

| Правило | Причина відмови |
|---------|-----------------|
| 1…PARAMS_MAX параметрів; порядок — порядок запису, і довідка та прив'язка йдуть за ним | `more than <PARAMS_MAX> parameters` |
| ім'я параметра — за граматикою Param | `parameter <name>: a name of lowercase letters, digits and _, starting with a letter` |
| імена не повторюються | `parameter <name> given twice` |
| опис непорожній, один рядок до PARAM_TEXT_MAX символів; типове значення — один рядок до PARAM_TEXT_MAX символів | `parameter <name>: the description must be one line of 1–<PARAM_TEXT_MAX> characters`, `parameter <name>: the default must be one line of at most <PARAM_TEXT_MAX> characters` |
| `note` непорожня: довідка — частина шаблону (розробник, [C_NVAL_DEC_22](./named_values.concept.md#C_NVAL_DEC_22)) | `a template needs a note: what it does` |
| вміст — `content` (у файлі людини `value`): шаблон без джерела `env` чи `command` | `a template body is its value, not a source` |
| походження — не `capture`: вміст захоплення непрозорий ([§03_02](./named_values.sp.md#SP_NVAL_03_02) I7), тож тілом шаблону бути не може | `a template is not a captured value` |

Захоплення шаблону не дає: StoreCapture пише значення без `params`. Права — ті самі `hidden` і `readonly` ([C_NVAL_DEC_06](./named_values.concept.md#C_NVAL_DEC_06)): прихований шаблон ховає тіло, а примітку й параметри агент бачить, як примітку прихованого значення ([§02_18](#SP_NVAL_02_18)).

**Item `ref`** розбору ([data §01_10](./named_values.data.sp.md#SP_NVAL_01_10)) має поле `args: Arg[] | null` — список параметрів виклику; null — посилання без списку.

**Arg** — один параметр у виклику:

| Field | Type | Description |
|-------|------|-------------|
| name | string | ім'я, як записано; невідоме шаблонові ім'я відмовляє CheckCall ([§02_17](#SP_NVAL_02_17)) |
| pieces | Piece[] | частини значення за порядком; порожній список — порожнє значення |
| raw | string | символи `ім'я=значення` у вході |

**Piece** — частина значення:

| Kind | Field | Type | Description |
|------|-------|------|-------------|
| `text` | text | string | буквальний текст після зняття лапок і екранувань оболонки ([§01_13](#SP_NVAL_01_13)) |
| `shell` | text | string | змінна оболонки, як записано (`$f`, `${f}`, `$1`, `${10}`, `$*`); мод лишає її зовнішній оболонці |
| `ref` | space, name, sh, fallback, raw | як у Item `ref` | посилання на значення; його вміст іде даними |

**BoundCall** — розгорнутий виклик, який Expand передає хуку виклику для рядка команди шаблону ([§02_19](#SP_NVAL_02_19)):

| Field | Type | Description |
|-------|------|-------------|
| raw | string | виклик, як його написав агент: від `※` до `)` |
| ref | string | RefText шаблону |
| hidden | bool | шаблон прихований |
| values | `{param: string, shown: string, kind: given \| default, shell: string[]}[]` | значення в порядку параметрів шаблону: `shown` — частини `text` як є, вміст значень-посилань, розгортання оболонки як записані; `shell` — розгортання оболонки цього значення за порядком, без повторів |
| body | string | тіло після розгортання вкладених посилань |

### 01_13. Граматика виклику  {#SP_NVAL_01_13}

Виклик — посилання за граматикою [§01_05](./named_values.refs.sp.md#SP_NVAL_01_05), за іменем якого одразу стоїть список параметрів у дужках (розробник: «Список параметрів повинен бути у дужках»).

```ebnf
call       = "※" [ space "::" ] name "(" ws [ arg { sep arg } [ sep ] ] ws ")" ;
sep        = { ws1 | "," } ;                      (* непорожній ряд ком і пропусків *)
arg        = pname ws "=" value ;
pname      = first { first | digit } ;            (* граматику Param перевіряє CheckCall *)
value      = { squoted | dquoted | escaped | expansion | ref | "※※" | bare } ;
squoted    = "'" { ref | "※※" | будь-який символ, крім "'" } "'" ;
dquoted    = '"' { "\" ( "$" | "`" | '"' | "\" | NL ) | expansion | ref | "※※" | будь-який символ, крім '"' } '"' ;
escaped    = "\" будь-який символ ;                (* поза лапками; "\" і перенос — нічого *)
expansion  = "$" first { first | digit } | "${" ( first { first | digit } | digit { digit } ) "}" | "$" ( digit | "*" | "#" | "?" | "$" | "!" | "-" ) ;
             (* інше після "$", що оболонка розгорнула б, — "$(", "$((", "${" з чимось, крім імені, "$@" — і "`" відмовляють виклик: SP_NVAL_DEC_22 *)
ref        = "※" [ space "::" ] name [ "«" fallback "»" ] [ "@" modifier ] ;
bare       = будь-який символ, крім пропуску, табуляції, переносу (LF, CR), ",", ")", "'", '"', "\", "$", "`" ;
ws         = { пропуск | табуляція | LF | CR } ;  ws1 = ws, щонайменше один символ ;
```

| Правило | Зміст |
|---------|-------|
| Коли `(` відкриває список | `(` стоїть одразу після імені, без пропуску, і за ним після пропусків іде `)` або `pname ws "="`. Інакше `(` — буквальний текст після посилання: `※dir(copy)` — посилання `dir` і текст `(copy)` |
| Що після списку | посилання зі списком не має уточнень і запасного вмісту: `@`, `«` чи будь-що інше після `)` — буквальний текст |
| Роздільник | кома чи пропуск; кілька поспіль — один роздільник; кома в кінці списку дозволена. Перенос рядка — пропуск, тож виклик пишеться й у кілька рядків |
| Кінець значення без лапок | пропуск, табуляція, перенос (LF чи CR), `,` чи `)`; у лапках кома, дужки й пропуски належать значенню (концепт: «кома й дужки в лапках належать значенню»). `ім'я=` перед роздільником — порожнє значення |
| Лапки й екранування | як в оболонці POSIX: в одинарних — усе буквально до наступної `'`; у подвійних `\` екранує лише `$`, `` ` ``, `"`, `\` і перенос, а інший `\` лишається; поза лапками `\x` дає `x`, `\` з переносом не дає нічого. Апостроф пишеться будь-яким способом оболонки: `"it's"`, `'it'\''s'`, `it\'s` |
| Змінна оболонки | `expansion` поза лапками чи в подвійних — частина `shell`: зовнішня оболонка розгортає її один раз, у мить виконання. Частина `shell` — лише параметр: `$name`, `${name}`, `$1`, `${10}`, `$*`, `$#`, `$?`, `$$`, `$!`, `$-`, `$0`; мод читає його за POSIX: ім'я з ASCII-літер, цифр і `_`, після `$` — одна цифра, без індексу й модифікатора. Слово, яке мод пише навколо (`"$f"`), кожна оболонка закінчує там само, тож вміст поруч лишається даними; та zsh читає частину такого тексту інакше — `$10` як десятий параметр, `$#f` як довжину, `$f[2]` як індекс, `$f:h` як модифікатор, `$fé` як ім'я з не-ASCII літерою, — і тіло отримує інше значення, ніж агент мав на увазі: перед текстом одразу за змінною пишуть `${f}`. Інше розгортання — `$(…)`, `$((…))`, `${…}` з чимось, крім імені, `$@` (кілька слів) — і зворотні лапки відмовляють виклик з причиною `a value of <параметр> takes only a shell variable ($name or ${name}): set the variable before the call`: вираз агент кладе в змінну перед викликом (`d=$(date +%F); ※deploy(file="$d.tgz")`; [SP_NVAL_DEC_22](./named_values.sp.md#SP_NVAL_DEC_22)). `$` без імені, дужки чи спецсимволу — буквальний текст; в одинарних лапках `$` — текст, як в оболонці |
| Посилання в значенні | діє в будь-яких лапках, бо мод читає вхід раніше за оболонку, поруч зі змінною теж (`"$dir/"※name`); `※※` — буквальний `※`; форми — `※name`, `※SPACE::name`, `※name«текст»`; уточнення `@sh` розбір бере, а ExpandCall відмовляє ([§02_17](#SP_NVAL_02_17)): значення йде даними, не текстом команди; `※→` у значенні — буквальний текст |
| Помилки розбору | незакрита `'`, `"`, `${`; немає `)` до кінця поля; елемент не у формі `ім'я=значення`; `\` у кінці поля → `NV_BAD_CALL` з причиною `no closing <знак> in <параметр>`, `no closing )`, `expected name=value at "<до CALL_AT_MAX символів>"`, `a lone \ at the end`; розгортання, що не є змінною, — `a value of <параметр> takes only a shell variable ($name or ${name}): set the variable before the call` |
| Де стоїть виклик | у полі `command` команди Bash, там, де оболонка чекає простої команди: окремо, у циклі, після `&&`, у підоболонці, у `$(…)`. Мод замінює його однією простою командою ([§02_17](#SP_NVAL_02_17)). Зворотна лапка в полі до виклику — у тексті агента чи у вставленому вмісті посилання, з `@sh` теж, — відмовляє виклик з причиною `a command template is not called after a backquote in the command: write $(…) instead, or call the template before what brings the backquote`: у підстановці `` `…` `` оболонка спершу обробляє `\` і закінчує її першою `` ` `` слова, тож одинарні лапки вже не обмежують вмісту ([SP_NVAL_DEC_23](./named_values.sp.md#SP_NVAL_DEC_23)). Місце виклику оболонка читає в команді, як її розгорнув мод: вміст посилання без `@sh` — текст команди, а лапки посилання `@sh` і слів виклику в подвійних лапках — текст. Текст до виклику, що лишає відкритими лапку, heredoc без лапок чи підстановку, — текст агента, вставлений вміст, `@sh` чи виклик, написані в подвійних лапках, — і виклик аргументом `eval`, `sh -c`, `ssh` дають місце, де оболонка розбирає слова виклику інакше, і значення там стають кодом. З такого тексту мод читає лише зворотні лапки; за решту відповідає автор команди, і I8 таких викликів не охоплює. Після посилання, вмісту якого агент не бачив (прихованого), виклик ставлять першим чи в окремій команді Bash (окремим викликом Bash) |

Розгортання оболонки в значенні одне слово й лишається одним аргументом: `file=$f` і `file="$f"` дають те саме, на відміну від оболонки, де незакавичене `$f` ділиться на слова. Мод цього не повідомляє: значення — одне ціле за визначенням (значення шаблону — дані, [C_NVAL_DEC_22](./named_values.concept.md#C_NVAL_DEC_22) П5).

## 02. Contracts — розбір, перевірка, прив'язка, довідка, журнал

### 02_16. ParseCall  {#SP_NVAL_02_16}

**Purpose:** розбирає список параметрів виклику за граматикою [§01_13](#SP_NVAL_01_13). Чиста функція; частина ParseItems ([refs §02_01](./named_values.refs.sp.md#SP_NVAL_02_01)): посилання, за іменем якого стоїть `(`, кличе ParseCall і в рядку входу, і у вмісті значення, щоб Expand відмовив виклику там, де його не кличуть.

**Input:**
| Parameter | Type | Required | Constraints |
|-----------|------|----------|-------------|
| text | string | yes | рядок, який розбирає ParseItems |
| from | int | yes | індекс одразу після `(` |

**Output:** `{kind: args, args: Arg[], end}` — `end` одразу після `)`; `{kind: bad, reason, end}` — `end` там, де розбір зупинився (кінець рядка для незакритого); null — `(` не відкриває списку.

**Processing logic:**
```
IF text[from:] does not match /^[ \t\n\r]*(\)|[A-Za-z_][A-Za-z0-9_]*[ \t\n\r]*=)/: RETURN null      # `(` — буквальний текст
i = from; args = []
LOOP:
    skip whitespace and commas
    IF i == len(text): RETURN bad('no closing )', len(text))
    IF text[i] == ')': RETURN args(args, i + 1)
    m = /^[A-Za-z_][A-Za-z0-9_]*[ \t\n\r]*=/ at i; IF none: RETURN bad('expected name=value at "<text[i:i+CALL_AT_MAX]>"', i)
    start = i; i = after m; pieces = []
    WHILE i < len(text) AND text[i] NOT IN {' ', '\t', '\n', '\r', ',', ')'}:
        "'"  → up to the next "'" (none → bad('no closing \' in <name>')): references and "※※" inside become ref pieces and text; the rest text
        '"'  → up to the unescaped '"' (none → bad('no closing " in <name>')): "\" + one of $ ` " \ → that char; "\" + newline → nothing;
               other "\" → "\"; a variable → shell piece; another expansion or "`" → bad('a value of <name> takes only a shell variable …') ("${" unclosed → bad('no closing } in <name>')); reference → ref piece; "※※" → text "※"
        "\"  → next char as text ("\" + newline → nothing); "\" at the end → bad('a lone \ at the end')
        "$"  → a variable → shell piece; "$(", "${" with more than a name, "$@" → bad('a value of <name> takes only a shell variable …'); a lone "$" → text   # SP_NVAL_DEC_22
        "`"  → bad('a value of <name> takes only a shell variable …')
        MARK → "※※" → text "※"; reference by §01_05 (no capture) → ref piece; otherwise text "※"
        other → text
    args.add({name: m.name, pieces: merged adjacent text, raw: text[start:i]})
```

Посилання в значенні розбирається за правилами [§01_05](./named_values.refs.sp.md#SP_NVAL_01_05): простір, ім'я, запасний вміст `«…»`, уточнення `@sh` (розбір бере, ExpandCall відмовляє). Межа роботи Expand рахує символи, які ParseCall розбирає, як символи поля, що його містить ([refs §02_03](./named_values.refs.sp.md#SP_NVAL_02_03)).

**Виклик, що не розібрався.** ParseItems запам'ятовує простір і ім'я виклику, список якого ParseCall відмовив (`Parsed.failed`, [refs §02_01](./named_values.refs.sp.md#SP_NVAL_02_01)); Expand після розбору поля чи вмісту розв'язує це ім'я раз: шаблон — його довідка йде в `run.helps` (I9); невідоме ім'я чи значення без параметрів — довідки немає, а відмову дає сама помилка розбору.

### 02_17. ExpandCall  {#SP_NVAL_02_17}

**Purpose:** перевіряє виклик шаблону до виконання й ставить на його місце одну просту команду оболонки, у якій кожне значення — окремий аргумент, а тіло читає його за іменем ([C_NVAL_DEC_22](./named_values.concept.md#C_NVAL_DEC_22) Ф2, З1, П5). Частина Insert у Expand ([refs §02_03](./named_values.refs.sp.md#SP_NVAL_02_03)): Insert кличе її для посилання зі списком параметрів, а голе посилання на шаблон відмовляє сам.

**Input:**
| Parameter | Type | Required | Constraints |
|-----------|------|----------|-------------|
| ref | Item `ref` | yes | з `args` |
| t | NamedValue | yes | розв'язаний шаблон: `params` непорожнє |
| site | `{tool: string, path: string[], depth: int, stack: RefText[], backquote: bool}` | yes | інструмент виклику; шлях поля від кореня входу; глибина посилання (0 — у полі входу); RefText значень, у вмісті яких воно стоїть, до DEPTH_MAX + 1; `backquote` — у полі до виклику стоїть `` ` `` тексту агента чи вставленого вмісту посилання, з `@sh` теж ([refs §02_03](./named_values.refs.sp.md#SP_NVAL_02_03)) |
| run | `{refs: int, chars: int, parsed: Map<RefText, Parsed>, resolved: Map<(space, name), Resolved>, errors: NvError[], calls: BoundCall[], helps: string[]}` | yes | стан одного Expand ([refs §02_03](./named_values.refs.sp.md#SP_NVAL_02_03)): лічильники межі роботи, запам'ятовані розбори й розв'язання, помилки, розгорнуті виклики, рядки довідки (кожен шаблон раз) |

**Output:** рядок для вставки (порожній після помилки); BoundCall у `run.calls`; помилки в `run.errors`.

**Errors** (кожна відмова — до виконання; `raw` помилки самого виклику — `※ім'я(…)`; `ref` кожної помилки виклику — його перевірки, значень і тіла — RefText шаблону, а вкладеного посилання значення чи тіла — значення, що його містить, як у Expand; шаблон, виклик якого дав помилку, і шаблон голого посилання ExpandCall кладе в `run.helps`, і REFUSAL закінчується їхньою довідкою, [data §01_08](./named_values.data.sp.md#SP_NVAL_01_08)):
| Code | Condition | Reason |
|------|-----------|--------|
| NV_BAD_CALL | список параметрів поза полем `command` інструмента `Bash` | `a command template is called only in a Bash command` |
| NV_BAD_CALL | виклик у вмісті значення, тілі шаблону теж (глибина > 0) | `called inside the content of <ref>`; `ref` помилки — значення, що його містить |
| NV_BAD_CALL | зворотна лапка в полі до виклику (`site.backquote`) | `a command template is not called after a backquote in the command: write $(…) instead, or call the template before what brings the backquote` ([SP_NVAL_DEC_23](./named_values.sp.md#SP_NVAL_DEC_23)) |
| NV_BAD_CALL | список параметрів у значення без параметрів (Insert) | `not a command template: it takes no parameter list`; довідки немає — значення не шаблон |
| NV_BAD_CALL | голе посилання на шаблон, з `@sh` чи без, у будь-якому полі й на будь-якій глибині (Insert) | `a command template is called as ※<name>(param=value, …), without @sh` |
| NV_BAD_CALL | невідомий, пропущений обов'язковий чи повторений параметр (CheckCall) | `unknown parameter <імена>`, `missing <імена>`, `given twice <імена>` через `; ` |
| NV_BAD_CALL | значення-посилання веде до шаблону | `<raw> is a command template, not a value of <param>` |
| NV_BAD_CALL | значення-посилання з `@sh` | `a value of <param> takes no @sh: it is passed as data` |
| NV_BAD_CALL | помилка ParseCall | її причина; довідка — коли ім'я виклику розв'язується в шаблон ([§02_16](#SP_NVAL_02_16)) |
| NV_UNKNOWN_NAME, NV_SPACE_UNREADABLE, NV_SOURCE_FAILED, NV_HIDDEN_SHORT, NV_CYCLE, NV_DEPTH, NV_TOO_BIG | Resolve значення-посилання чи вкладеного посилання тіла; цикл; глибина; межа роботи | як у Expand; значення-посилання з запасним вмістом при `NV_UNKNOWN_NAME` бере запасний; `raw` помилки `NV_TOO_BIG`, що настала у виклику, — `※ім'я(…)`, без значень |

**Processing logic:**
```
Insert(ref, depth, stack, site):                                   # refs §02_03: після Resolve, його помилок і запасного вмісту, до перевірки циклу
    r = Resolve(ref.name, ref.space)                               # помилка → error; NV_UNKNOWN_NAME із запасним вмістом → RETURN ref.fallback
    template = r.value.params non-empty
    IF ref.args != null AND NOT template: error NV_BAD_CALL(not a command template …); RETURN ''
    IF ref.args == null AND template: error NV_BAD_CALL(… is called as ※<name>(param=value, …), without @sh); run.helps.add(r.ref); RETURN ''
    IF ref.args != null: RETURN ExpandCall(ref, r.value, site)       # тіло, що кличе свій шаблон, — `called inside the content of …`, не NV_CYCLE
    … перевірка циклу й звичайне розгортання значення

ExpandCall(ref, t, site):
    ON any error below: run.helps.add(t.ref)                    # довідка шаблону в REFUSAL
    IF site.tool != 'Bash' OR site.path != ['command']: error(called only in a Bash command); RETURN ''
    IF site.depth > 0: error(called inside the content of <last of site.stack>); RETURN ''
    IF site.backquote: error(not called after a backquote …); RETURN ''
    bad = CheckCall(t.params, ref.args); IF bad: error NV_BAD_CALL(bad); RETURN ''
    words = []; values = []
    FOR (i, p) IN t.params:                                        # порядок шаблону, не виклику
        a = arg of ref.args named p.name
        IF a == null: words.add(ShellQuote(p.default)); values.add(p.name, p.default, default); CONTINUE
        w = ''; shown = ''
        FOR piece IN a.pieces:
            text  → w += ShellQuote(piece.text); shown += piece.text
            shell → w += '"' + piece.text + '"'; shown += piece.text  # зовнішня оболонка розгорне один раз, одним словом
            ref   → v = ValueOf(piece, p.name, site); IF v == null: RETURN ''
                    Charge(chars, len(v)); w += ShellQuote(v); shown += v     # до лапок, як кожне вставлене значення
        words.add(w == '' ? "''" : w); values.add(p.name, shown, given, shell texts of a.pieces)
    body = ExpandContent(t, depth = 1, stack = [t.ref])            # як вміст значення (refs §02_03); виклик і голе посилання на шаблон у ньому — помилки вище
    cmd = SHELL_PROGRAM + " -c " + ShellQuote(Prelude(t) + "\n" + body) + " " + ref.name + " " + join(words, " ")
    Charge(chars, len(cmd)); run.calls.add(BoundCall(ref, t, values, body)); RETURN cmd

Prelude(t) = join([p.name + "=${" + i + "}" FOR i, p IN t.params numbered from 1], " ") + "; shift " + len(t.params)

CheckCall(params, args):                                           # null — імена підходять
    unknown = args not named in params; twice = second and later args of one name; missing = params without default not given
    RETURN all empty ? null : join(non-empty of ['unknown parameter ' + unknown, 'missing ' + missing, 'given twice ' + twice], '; ')

ValueOf(piece, param, site):
    Charge(refs, 1)
    IF piece.sh: error NV_BAD_CALL(a value of <param> takes no @sh …); RETURN null
    v = Resolve(piece.name, piece.space): NV_UNKNOWN_NAME → piece.fallback ?? error; інша помилка → error   # null після помилки
    IF v.params non-empty: error NV_BAD_CALL(<piece.raw> is a command template, not a value of <param>); RETURN null
    IF v.origin == capture: RETURN v.content                       # непрозоре (I7)
    RETURN ExpandContent(v, depth = 1, stack = [v.ref])            # вкладені посилання вмісту розгортаються; результат — дані
```

**Команда оболонки.** `sh -c '<пролог>⏎<тіло>' <ім'я> <слово₁> … <словоₙ>`: SHELL_PROGRAM — системна `sh`, яку знаходить PATH зовнішньої оболонки ([C_NVAL_DEC_22](./named_values.concept.md#C_NVAL_DEC_22)); `$0` — ім'я шаблону без простору (`ref.name`, за граматикою імені — одне слово без лапок), тож повідомлення оболонки його називають; пролог присвоює позиційні параметри змінним шаблону й зсуває їх, тож `"$@"` тіла порожнє ([SP_NVAL_DEC_17](./named_values.sp.md#SP_NVAL_DEC_17)). Присвоєння з позиційного параметра оболонка не ділить на слова й не розгортає шаблонами імен, тож вміст значення не стає кодом за жодних символів; слово `'…'` закриває текст і вміст посилань, а `"…"` лишає зовнішній оболонці лише змінну, яку агент написав сам; межі обох кожна оболонка бачить так, як мод, в обсязі I8 ([§03_02](./named_values.sp.md#SP_NVAL_03_02)) ([SP_NVAL_DEC_22](./named_values.sp.md#SP_NVAL_DEC_22)). Змінні тіла — змінні оболонки, не середовища: у дочірні процеси тіла значення не йдуть. Код виходу виклику — код `sh`. Тіло виконується в тій самій робочій теці, що й команда Bash.

**Що лишає незмінним.** Виклик із помилкою нічого не вставляє, і весь вхід відмовлено (I1); значення-посилання й вкладені посилання тіла резервувань і захоплень не дають; NoteUsed прихованих значень людини — як у Resolve ([storage §02_02](./named_values.storage.sp.md#SP_NVAL_02_02)).

### 02_18. TemplateHelp і TemplateRow  {#SP_NVAL_02_18}

**TemplateHelp(ref, t)** — довідка шаблону, рядки:
1. `<ref>(<підпис>) — <note>`: підпис — імена параметрів через `, ` у порядку шаблону, параметр із типовим значенням — `ім'я=<типове>`, де типове — рядок JSON до PREVIEW_MAX символів, обрізаний з `…` у лапках (`※PROJECT::deploy(target, file, note="none") — Checks a release file, then uploads it`);
2. рядок на параметр: `  <ім'я>: <description>`.

**TemplateRow(c, withNote)** — шаблон у переліку на початку сесії й рядку субагента: рядки TemplateHelp, потім `  runs: <тіло>`: тіло видимого шаблону — рядком JSON до CONSTANT_SHOW_MAX символів, довше — обрізане з CARD_MORE, як вміст у CONSTANT_ROW; прихованого — `(hidden)`. З `withNote` перший рядок має ще `  (shadowed by <SPACE>)`, коли шаблон затінено; примітка шаблону в першому рядку стоїть завжди — вона і є довідка. Відповідь `read` шаблону — рядки TemplateHelp, `  runs:` і звичайна відповідь `read` вмісту (межа READ_MAX, `lines`, `search`; [tool §02_08](./named_values.tool.sp.md#SP_NVAL_02_08)).

**Підпис у `list`.** Рядок `list` шаблону ([tool §02_08](./named_values.tool.sp.md#SP_NVAL_02_08)) має замість `※<SPACE>::<name>` перший рядок підпису без примітки, `※<SPACE>::<name>(<підпис>)`; решта стовпців — як для значення.

Довідку бачать: агент у відмові виклику (REFUSAL, [data §01_08](./named_values.data.sp.md#SP_NVAL_01_08)), у переліку на початку сесії ([hooks §02_12](./named_values.hooks.sp.md#SP_NVAL_02_12)), у рядку субагента ([hooks §02_07](./named_values.hooks.sp.md#SP_NVAL_02_07)), у відповіді `read`; людина — у картці запису `values` ([tool §02_11](./named_values.tool.sp.md#SP_NVAL_02_11)). Кожен рядок довідки проходить MaskText того, хто його показує.

### 02_19. TemplateLog  {#SP_NVAL_02_19}

**Purpose:** рядок команди шаблону — запис журналу в чаті для людини: виклик, як його написав агент, значення, позначка перевірки й тіло ([C_NVAL_DEC_23](./named_values.concept.md#C_NVAL_DEC_23) L1). Модель записів журналу не бачить (`$.ui.log`).

**Коли.** OnToolCall ([hooks §02_04](./named_values.hooks.sp.md#SP_NVAL_02_04)) після Expand без помилок і після Reserve, до `next`: для кожного BoundCall виклику за порядком. Записи з'являються до перевірки дозволу, тож виклик, який людина відхилила в діалозі чи зупинило правило заборони, свій рядок теж має; поки відкритий діалог дозволу, хост записів не показує (спайк, Q5).

**Рядки** — кожен окремим `$.ui.log`, бо символу нового рядка хост у записі не тримає (plugin-hooks 190). Виклик і розгортання оболонки, записані в кілька рядків, стають одним: кожен ряд переносів (LF, CR) — один пропуск; CR у рядку тіла — пропуск:

| Рядок | Текст |
|-------|-------|
| перший | TEMPLATE_LOG_HEAD: `<raw> runs:` |
| значення | `  <param> = <shown>`: `shown` — рядком JSON до LOG_VALUE_MAX символів, довше — обрізане з `…` у лапках; типове — ще ` (default)`; значення з розгортанням оболонки — ще ` (the shell sets <shell через ", "> when it runs)` |
| позначка перевірки | TEMPLATE_LOG_BIND: `  (sh runs the body below; each value is one argument)` — мод перевірив виклик і передає кожне значення одним аргументом (L1) |
| тіло | `  $ <рядок тіла>` — до LOG_BODY_LINES_MAX рядків; далі `  … <n> more lines`; прихований шаблон — один рядок `  $ (hidden body of <ref>)` |

**Маскування.** Пари — MaskSet виклику, побудований раз, коли BoundCall є ([hooks §02_05](./named_values.hooks.sp.md#SP_NVAL_02_05)). MaskText діє на кожне значення цілком і на тіло цілком до поділу на рядки й обрізання, тож прихований вміст, що займає кілька рядків, не розпадається на шматки, яких множина не знає; потім — на кожен готовий рядок ще раз. Термінал зберігає записи у файлі сесії, тож маскування захищає й файл.

**Збій.** Побудова чи запис кидає → рядок налагодження без вмісту (`named-values: template log failed: <error>`), виклик іде далі: рядок команди шаблону лише показує.

**Межі.** У VS Code запис журналу посеред ходу не перевіряли ([C_NVAL_DEC_23](./named_values.concept.md#C_NVAL_DEC_23), тригер L1 — verify); діалог правила `ask` показує повне розгортання, приховані значення відкрито (S1, межа названа).

## Changelog

| Date | Change |
|------|--------|
| 2026-12-17 | Файл створено задачею task_20261217_162611_command-templates за [3.11 концепту](./named_values.mechanisms.concept.md#C_NVAL_03_11), C_NVAL_DEC_22, C_NVAL_DEC_23: §01_12, §01_13, §02_16–§02_19; рішення SP_NVAL_DEC_16–DEC_19 |
| 2026-12-17 | рецензія фази 13, раунд 1: §01_12 — правило «походження не `capture`» (I7) з причиною; §01_13 — посилання всередині розгортання оболонки відмовлено ([SP_NVAL_DEC_21](./named_values.sp.md#SP_NVAL_DEC_21)), кінець значення — табуляція й CR теж, CALL_AT_MAX; §02_16 — виклик, що не розібрався, дає довідку свого шаблону; §02_17 — типи `site` і `run`, порядок Insert за refs §02_03, Charge значення-посилання до лапок, `raw` NV_TOO_BIG у виклику, `$0` — ім'я без простору, «не шаблон» без довідки; §02_18 — форма відповіді `read` — у tool §02_08; §02_19 — позначка перевірки (термін L1), переноси в записі — пропуск |
| 2026-12-17 | рецензія фази 13, раунд 2: §01_13 — значення з розгортанням оболонки не бере посилання й поза ним, причина спільна з DEC_21; §02_16 — перевірка наприкінці значення; §02_17 — слова без розгортань першими, Prelude з місцями слів ([SP_NVAL_DEC_22](./named_values.sp.md#SP_NVAL_DEC_22)) |
| 2026-12-17 | рецензія фази 13, раунд 3: §01_12, §01_13 — частина `shell` лише змінна оболонки, інше розгортання й зворотні лапки відмовлено (CALL.shellVar), посилання поруч зі змінною знову дозволене; §02_16 — псевдокод; §02_17 — порядок слів раунду 2 прибрано, Prelude(t) ([SP_NVAL_DEC_22](./named_values.sp.md#SP_NVAL_DEC_22)) |
| 2026-12-17 | рецензія фази 13, раунд 4: §01_13 «Де стоїть виклик» — зворотна лапка до виклику відмовляє його, виклик у лапках, heredoc, `eval`, `sh -c`, `ssh` — поза I8 ([SP_NVAL_DEC_23](./named_values.sp.md#SP_NVAL_DEC_23)); «Змінна оболонки» — мод читає змінну за POSIX, zsh читає частину текстів інакше; §02_17 — `site.backquote`, помилка, псевдокод |
| 2026-12-17 | рецензія фази 13, раунд 5: §01_13 «Де стоїть виклик», §02_17 `site` — зворотна лапка у вмісті `@sh` теж відмовляє виклик; `@sh` у подвійних лапках і виклик після нього — поза I8 ([SP_NVAL_DEC_23](./named_values.sp.md#SP_NVAL_DEC_23)) |
| 2026-12-17 | рецензія фази 13, раунд 6: §01_13 «Де стоїть виклик» — місце виклику в розгорнутій команді одним загальним правилом (вставлений вміст без `@sh` — текст команди); причина CALL.backquote називає й другий обхід — виклик перед тим, що приносить зворотну лапку |
| 2026-12-17 | рецензія фази 13, раунд 7 (поради): §01_13 — слова виклику в подвійних лапках серед джерел, «окрема команда Bash»; §02_17 — обсяг через I8 |
