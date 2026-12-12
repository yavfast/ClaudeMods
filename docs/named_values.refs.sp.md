# Specification: Іменовані значення (мод named-values) — граматика посилань, розбір і підстановка

> **Code:** SP_NVAL (дочірній файл набору)
> **Status:** draft
> **Created:** 2026-12-12
> **Updated:** 2026-12-12
> **Umbrella:** [SP_NVAL](./named_values.sp.md)
>
> Граматика посилань із маркером `※` (§01_05), розбір тексту на частини ParseItems (§02_01) і підстановка значень Expand (§02_03) специфікації [SP_NVAL](./named_values.sp.md). Читати, коли змінюєте форми посилань, їх розбір чи розгортання (модулі `hooks/refs.ts`, `hooks/texts.ts`).

## Contents

Розділи цього файлу:

- [01_05. Граматика посилань](#SP_NVAL_01_05)
- [02_01. ParseItems](#SP_NVAL_02_01)
- [02_03. Expand](#SP_NVAL_02_03)

## 01. Data Structures — граматика посилань

### 01_05. Граматика посилань  {#SP_NVAL_01_05}

Маркер — `※` (U+203B, REFERENCE MARK). Розбір іде зліва направо по кожному рядковому полю входу, яке мод розгортає ([§02_03](#SP_NVAL_02_03)).

```ebnf
item       = escape | capture | reference ;           (* усе інше — буквальний текст *)
escape     = "※" "※" ;                                (* дає один буквальний "※" *)
reference  = "※" [ space "::" ] name { "@" modifier } [ "«" fallback "»" { "@" modifier } ] ;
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
| Кінець імені | ім'я закінчується на першому символі поза `first`/`digit`; форми з закривальним знаком немає ([SP_NVAL_DEC_04](./named_values.sp.md#SP_NVAL_DEC_04)) |
| Простір | перший ідентифікатор, що дорівнює назві простору (з урахуванням регістру) й має далі `::`, — простір; назва простору без `::` — помилка `NV_RESERVED` |
| Уточнення | `@` + слово, що дорівнює `modifier` (для посилання) чи `capmod` (для захоплення) і після якого не йде символ імені; інакше `@` — буквальний текст після посилання (`※user@shop` — посилання `user` і текст `@shop`) |
| Запасний вміст | `«` одразу після імені чи уточнень і до першого `»`; без `»` до кінця рядка `«` — буквальний текст. Запасний вміст — буквальний: посилань у ньому мод не шукає, `»` у ньому не буває ([SP_NVAL_DEC_04](./named_values.sp.md#SP_NVAL_DEC_04)) |
| Порядок | уточнення стоять перед запасним вмістом чи після нього: `※branch@sh«main»` і `※branch«main»@sh` рівнозначні; уточнення після `»` — те саме `@` + слово з `modifier`, що й перед `«` ([SP_NVAL_DEC_04](./named_values.sp.md#SP_NVAL_DEC_04)) |
| Захоплення | лише в просторі сесії: `※→PROJECT::x` — помилка `NV_BAD_NAME`; не більше одного на виклик, у всіх полях разом ([SP_NVAL_DEC_05](./named_values.sp.md#SP_NVAL_DEC_05)); вирізаються рівно символи позначки, сусідні пробіли лишаються |
| Вміст значення | у вмісті, який мод розгортає вкладено ([§02_03](#SP_NVAL_02_03)), діють `escape` і `reference`; `※→` у вмісті — буквальний текст |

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
| items | Item[] | шматки рядка за порядком ([§01_10](./named_values.sp.md#SP_NVAL_01_10)) |
| errors | Error[] | `NV_RESERVED`, `NV_BAD_NAME` ([§01_10](./named_values.sp.md#SP_NVAL_01_10)) |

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
| errors | Error[] | усі помилки всіх полів разом |

**Поля, які мод не розгортає** (закритий перелік): увесь вхід власного інструмента `values`; `prompt` і `description` інструмента запуску субагента (`Agent`); `description` інструмента `Bash`. Решта — кожне рядкове значення входу на будь-якій глибині об'єктів і масивів (DEC_09 концепту, [§02_07](./named_values.hooks.sp.md#SP_NVAL_02_07)).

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

## Changelog

| Date | Change |
|------|--------|
| 2026-12-12 | Поділ SP_NVAL (PL_NVAL фаза 1, крок A; [PL_NVAL_DEC_02](./named_values.plan.md#PL_NVAL_DEC_02)): §01_05 граматика посилань, §02_01 ParseItems, §02_03 Expand перенесено дослівно з [named_values.sp.md](./named_values.sp.md), якорі без змін |
| 2026-12-12 | Жива проба PL_NVAL, фаза 1, крок B: уточнення стоять і після запасного вмісту (§01_05, §02_01; SP_NVAL_DEC_04) — промах моделі `※branch«main»@sh` за справжнім описом інструмента |
