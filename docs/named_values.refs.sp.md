# Specification: Іменовані значення (мод named-values) — граматика посилань, розбір і підстановка

> **Code:** SP_NVAL (дочірній файл набору)
> **Status:** active
> **Created:** 2026-12-12
> **Updated:** 2026-12-28
> **Umbrella:** [SP_NVAL](./named_values.sp.md)
>
> Граматика посилань із маркером `※` (§01_05), розбір тексту на частини ParseItems (§02_01) і підстановка значень Expand (§02_03) специфікації [SP_NVAL](./named_values.sp.md); список параметрів виклику шаблону, його перевірку й прив'язку описує [templates](./named_values.templates.sp.md). Читати, коли змінюєте форми посилань, їх розбір чи розгортання (модулі `hooks/refs.ts`, `hooks/texts.ts`).

## Contents

Розділи цього файлу:

- [01_05. Граматика посилань](#SP_NVAL_01_05)
- [02_01. ParseItems](#SP_NVAL_02_01)
- [02_03. Expand](#SP_NVAL_02_03)

## 01. Data Structures — граматика посилань

### 01_05. Граматика посилань  {#SP_NVAL_01_05}

Маркер — `※` (U+203B, REFERENCE MARK). Розбір іде зліва направо по кожному рядковому полю входу, яке мод розгортає ([§02_03](#SP_NVAL_02_03)).

```ebnf
item       = escape | capture | call | reference ;    (* усе інше — буквальний текст *)
escape     = "※" "※" ;                                (* дає один буквальний "※" *)
reference  = "※" [ space "::" ] name { "@" modifier } [ "«" fallback "»" { "@" modifier } ] ;
capture    = "※" "→" name { "@" capmod } ;
call       = "※" [ space "::" ] name "(" … ")" ;      (* виклик шаблону команди: templates §01_13 *)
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
| Кінець імені | ім'я закінчується на першому символі поза `first`/`digit`; форми з закривальним знаком немає ([SP_NVAL_DEC_04](./named_values.sp.md#SP_NVAL_DEC_04)) |
| Простір | перший ідентифікатор, що дорівнює назві простору (з урахуванням регістру) й має далі `::`, — простір; назва простору без `::` — помилка `NV_RESERVED` |
| Уточнення | `@` + слово, що дорівнює `modifier` (для посилання) чи `capmod` (для захоплення) і після якого не йде символ імені; інакше `@` — буквальний текст після посилання (`※user@shop` — посилання `user` і текст `@shop`) |
| Запасний вміст | `«` одразу після імені чи уточнень і до першого `»`; без `»` до кінця рядка `«` — буквальний текст. Запасний вміст — буквальний: посилань у ньому мод не шукає, `»` у ньому не буває ([SP_NVAL_DEC_04](./named_values.sp.md#SP_NVAL_DEC_04)) |
| Порядок | уточнення стоять перед запасним вмістом чи після нього: `※branch@sh«main»` і `※branch«main»@sh` рівнозначні; уточнення після `»` — те саме `@` + слово з `modifier`, що й перед `«` ([SP_NVAL_DEC_04](./named_values.sp.md#SP_NVAL_DEC_04)) |
| Захоплення | лише в просторі сесії: `※→PROJECT::x` — помилка `NV_BAD_NAME`; ім'я з BUILTINS (`※→session_id`) — `NV_RESERVED`, бо `※session_id` веде до `RUNTIME`; ім'я з префіксом SKILL_PREFIX (`※→skill_x`) — `NV_RESERVED`, хоч би навички з таким іменем не було ([storage §01_06](./named_values.storage.sp.md#SP_NVAL_01_06)); не більше одного на виклик, у всіх полях разом ([SP_NVAL_DEC_05](./named_values.sp.md#SP_NVAL_DEC_05)); вирізаються рівно символи позначки, сусідні пробіли лишаються |
| Вміст значення | у вмісті, який мод розгортає вкладено ([§02_03](#SP_NVAL_02_03)), діють `escape` і `reference`; `※→` у вмісті — буквальний текст |
| Виклик шаблону | `(` одразу після імені, за яким після пропусків іде `)` чи `ім'я=`, відкриває список параметрів ([templates §01_13](./named_values.templates.sp.md#SP_NVAL_01_13)); посилання зі списком не має уточнень і запасного вмісту; інакше `(` — буквальний текст після посилання. Список розбирається й у вмісті значення, щоб Expand відмовив викликові там ([templates §02_17](./named_values.templates.sp.md#SP_NVAL_02_17)) |

## 02. Contracts — розбір і підстановка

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
| items | Item[] | шматки рядка за порядком ([§01_10](./named_values.data.sp.md#SP_NVAL_01_10)) |
| errors | Error[] | `NV_RESERVED`, `NV_BAD_NAME`, `NV_BAD_CALL` ([§01_10](./named_values.data.sp.md#SP_NVAL_01_10)) |
| failed | `{space: Space \| null, name: string}[]` | виклики шаблону, які розбір відмовив: список не розібрався, або значення-посилання в ньому дало помилку розбору; Expand дає довідку, коли ім'я — шаблон ([templates §02_16](./named_values.templates.sp.md#SP_NVAL_02_16)); поле є лише непорожнім |

**Errors:**
| Code | Condition | Guidance |
|------|-----------|----------|
| NV_RESERVED | назва простору без `::`; захоплення у вбудоване ім'я (BUILTINS) чи в ім'я з префіксом SKILL_PREFIX | написати `※SPACE::name`, інше ім'я захоплення чи `※※` |
| NV_BAD_NAME | ім'я довше NAME_MAX; простір без імені після `::`; захоплення з простором | виправити ім'я |
| NV_BAD_CALL | список параметрів виклику не розбирається: незакрита лапка чи розгортання, немає `)`, елемент не `ім'я=значення`, `\` у кінці ([templates §02_16](./named_values.templates.sp.md#SP_NVAL_02_16)); `raw` — `※ім'я(…)` | виправити виклик за довідкою шаблону |

**Processing logic:**
```
i = 0; items = []
WHILE i < len(text):
    IF text[i] != MARK: append literal text[i]; i += 1; CONTINUE
    next = text[i+1] or END
    IF next == MARK: append literal MARK; i += 2
    ELSE IF next == '→' AND NOT inValue: parse capture name and capmods from i+2 → item or error (space → NV_RESERVED / NV_BAD_NAME, BUILTINS or a SKILL_PREFIX name → NV_RESERVED)
    ELSE IF next in first: parse ident; IF ident in SPACES:
              IF text continues with '::' → parse name; ELSE error NV_RESERVED
           IF text continues with '(': a = ParseCall(text, after '(')       # templates §02_16
              a is args → append ref with args (no modifiers, no fallback); IF a value reference of it gave an error: add (space, name) to failed; CONTINUE after ')'
              a is bad  → error NV_BAD_CALL(a.reason, raw = MARK + name + '(…)'); add (space, name) to failed; append literal up to a.end; CONTINUE
              a is null → '(' stays literal text after the reference
           parse modifiers (known words only); parse fallback « … » if closed
           IF fallback parsed: parse modifiers again (known words only)   # ※n«x»@sh ≡ ※n@sh«x»
           append ref
    ELSE: append literal MARK; i += 1
merge adjacent literals
```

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
| calls | BoundCall[] | виклики шаблонів, розгорнуті в полі `command` команди Bash, за порядком ([templates §01_12](./named_values.templates.sp.md#SP_NVAL_01_12)): для рядка команди шаблону |
| errors | Error[] | усі помилки всіх полів разом |
| helps | string[] | рядки TemplateHelp шаблонів, виклик чи голе посилання яких дали помилку, і шаблонів викликів, що не розібралися, за порядком, кожен шаблон раз ([templates §02_17](./named_values.templates.sp.md#SP_NVAL_02_17)); шаблонів не більше, ніж посилань на них у вході (≤ EXPAND_REFS_MAX): REFUSAL закінчується цими рядками |

**Поля, які мод не розгортає** (закритий перелік): увесь вхід власного інструмента `values`; `prompt` і `description` інструмента запуску субагента (`Agent`); `message` інструмента `SubagentHandback`, яким субагент віддає підсумковий звіт ([DEC_24](./named_values.concept.md#C_NVAL_DEC_24) концепту; поле `message` — єдине в усіх 285 викликах транскриптів проєкту, 2.1.331–2.1.358; хост дає інструмент субагентові в режимі auto, а в типовому звітом стає кінцевий текст); `description` інструмента `Bash`. Решта — кожне рядкове значення входу на будь-якій глибині об'єктів і масивів (DEC_09 концепту, [§02_07](./named_values.hooks.sp.md#SP_NVAL_02_07)).

**Межа роботи** ([SP_NVAL_DEC_10](./named_values.sp.md#SP_NVAL_DEC_10)): на один виклик Expand вставляє не більше EXPAND_REFS_MAX посилань (кожне посилання на будь-якій глибині, разом із тим, що дало запасний вміст) і робить не більше EXPAND_CHARS_MAX символів роботи: символи розібраних рядків (рядкові поля входу, що містять `※`, і вміст кожного знайденого значення — раз на виклик, розбір запам'ятовується за RefText; поле без `※` мод не розбирає й не рахує, тож великий вхід без посилань межі не зачіпає) і символи, дописані до рядка на будь-якій глибині. Лічба йде до роботи, яку вона рахує; понад межу Expand зупиняється й повертає зібрані помилки разом із `NV_TOO_BIG` з причиною `expansion over limit`. Розв'язання одного імені (простір, ім'я) теж запам'ятовується на виклик. Помилки збираються всі, однакові — один раз: ключ — поля самої помилки (`code`, `raw`, `ref` за [§01_10](./named_values.data.sp.md#SP_NVAL_01_10)), тож посилання у вмісті значення, яке Expand проходить багато разів, дає одну помилку.

**Processing logic:**
```
refs = 0; chars = 0; parsed = map RefText → items; resolved = map (space, name) → r   # на один виклик
FOR each string field f of input that holds MARK (except the closed list):
    Charge(chars, len(f)); items, errs, failed = ParseItems(f, inValue=false); backquote = false
    FOR c IN failed: Charge(refs, 1); r = Resolve(c.name, c.space); r is a template → helps.add(r)   # I9; так само після розбору вмісту значення
    out = ''
    FOR item IN items:
        text  → Charge(chars, len(item.text)); out += item.text; IF '`' in item.text: backquote = true   # SP_NVAL_DEC_23
        capture → IF capture already set: errs += NV_CAPTURE_TWICE ELSE capture = item   # символи вирізано
        ref   → s = Insert(item, depth=0, stack=[], site={tool, path of f, backquote}); Charge(chars, len(s)); out += s
                IF item.args == null AND '`' in s: backquote = true   # вставлений вміст — текст команди; @sh у подвійних лапках теж
    replace f by out
RETURN errors non-empty ? {errors, helps} : {input, changed, capture, calls}

Insert(ref, depth, stack, site):
    Charge(refs, 1)                                                 # і посилання, що дасть запасний вміст
    IF depth > DEPTH_MAX: error NV_DEPTH                            # посилання у вході — глибина 0
    r = resolved[(ref.space, ref.name)] ?? Resolve(ref.name, ref.space)
        ON NV_UNKNOWN_NAME: IF ref.fallback != null → content = ref.fallback (буквально) ELSE error
        (інші помилки запасний вміст не рятує; посилання зі списком параметрів запасного вмісту не має)
    IF r found AND (ref.args != null OR r.value.params non-empty):
        RETURN templates §02_17: ExpandCall for a call; NV_BAD_CALL for a bare reference to a template or a list after a value without params
    IF r found AND r.value.origin != capture:                       # захоплене — непрозоре в будь-якому просторі
        IF r.ref in stack: error NV_CYCLE
        items = parsed[r.ref] ?? (Charge(chars, len(r.content)); ParseItems(r.content, inValue=true))
        content = items, text Charge(chars, len) and appended, ref Insert(·, depth+1, stack + [r.ref]) Charge(chars, len) and appended
    RETURN ref.sh ? ShellQuote(content) : content

ShellQuote(s) = "'" + s with every "'" replaced by "'\''" + "'"        # порожній рядок → ''

Charge(counter, n): counter += n
    IF refs > EXPAND_REFS_MAX OR chars > EXPAND_CHARS_MAX: error NV_TOO_BIG (reason 'expansion over limit'); Expand stops, RETURN {errors}   # raw — поточне посилання; виклик — `※ім'я(…)`, без значень
```

**Шаблони.** Insert розв'язує посилання зі списком параметрів, як будь-яке, а далі веде гілка шаблону ([templates §02_17](./named_values.templates.sp.md#SP_NVAL_02_17)): вона перевіряє місце виклику (`site`: інструмент `Bash`, поле `command`, глибина 0), імена параметрів і значення, ставить команду оболонки й додає BoundCall у `calls`. Значення параметрів і тіло шаблону розгортаються тими самими Insert і межею роботи, що й вміст значень.

Отже, ланцюг `a0 → a1 → a2 → a3 → a4` (посилання `※a0` у вході, `※a1` у вмісті `a0` і так далі) розгортається, а посилання `※a5` у вмісті `a4` має глибину 5 і дає `NV_DEPTH`. Вміст `a4` без посилань розгортається.

## Changelog

| Date | Change |
|------|--------|
| 2026-12-12 | Поділ SP_NVAL (PL_NVAL фаза 1, крок A; [PL_NVAL_DEC_02](./named_values.plan.md#PL_NVAL_DEC_02)): §01_05 граматика посилань, §02_01 ParseItems, §02_03 Expand перенесено дослівно з [named_values.sp.md](./named_values.sp.md), якорі без змін |
| 2026-12-12 | Жива проба PL_NVAL, фаза 1, крок B: уточнення стоять і після запасного вмісту (§01_05, §02_01; SP_NVAL_DEC_04) — промах моделі `※branch«main»@sh` за справжнім описом інструмента |
| 2026-12-12 | Код фази 2 PL_NVAL: межа роботи Expand — EXPAND_REFS_MAX посилань і EXPAND_CHARS_MAX символів роботи на виклик, розбір вмісту й розв'язання імені запам'ятовуються на виклик, понад межу — `NV_TOO_BIG` (§02_03; [SP_NVAL_DEC_10](./named_values.sp.md#SP_NVAL_DEC_10), розробник) |
| 2026-12-12 | Рецензія фази 2 PL_NVAL, раунд 13: захоплення у вбудоване ім'я — `NV_RESERVED` у ParseItems (§01_05, §02_01; F9, рішення агента: дім перевірки — розбір, як для назви простору); помилка Expand — одна на місце (§02_03; F2) |
| 2026-12-12 | Беклог TD_20261212_204531_named-values-round14 (N1): ключ однакових помилок Expand — поля самої помилки (`code`, `raw`, `ref` за §01_10), а не контейнер (§02_03); поведінка коду без змін |
| 2026-12-14 | C_NVAL_DEC_21: §01_05, §02_01 — захоплення в ім'я з префіксом SKILL_PREFIX — `NV_RESERVED` |
| 2026-12-17 | Шаблони команд ([C_NVAL_DEC_22](./named_values.concept.md#C_NVAL_DEC_22); задача task_20261217_162611_command-templates): §01_05 — `call` і рядок «Виклик шаблону»; §02_01 — ParseCall, `NV_BAD_CALL`; §02_03 — `site`, `calls`, гілка шаблону ([templates](./named_values.templates.sp.md)) |
| 2026-12-17 | рецензія фази 13, раунд 1: §02_01 — `Parsed.failed` (простір і ім'я виклику, список якого не розібрався), Expand дає довідку його шаблону; `helps` — рядки довідки (`string[]`) з межею; `raw` NV_TOO_BIG у виклику — `※ім'я(…)` |
| 2026-12-17 | рецензія фази 13, раунд 2: §02_01 — поле `failed` і рядки логіки, що його наповнюють (і значення-посилання, що не розібралося); §02_03 — довідка для `failed` з лічбою в EXPAND_REFS_MAX |
| 2026-12-17 | рецензія фази 13, раунд 4: §02_03 — ознака `backquote` поля для ExpandCall ([SP_NVAL_DEC_23](./named_values.sp.md#SP_NVAL_DEC_23)) |
| 2026-12-17 | рецензія фази 13, раунд 5: §02_03 — ознаку `backquote` ставить і вміст посилання з `@sh` |
| 2026-12-28 | §02_03 — `message` інструмента `SubagentHandback` серед полів, яких мод не розгортає ([DEC_24](./named_values.concept.md#C_NVAL_DEC_24); task_20261228_143521_handback-references) |
