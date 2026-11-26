# Мод графічного показу — Specification: нотація — програма, словник v1, підготовка й лексика, розбір, перевірка, потоковий розбір, TOOL_TEXT

> **Code:** SP_VIS (дочірній файл набору)
> **Status:** draft
> **Created:** 2026-11-25
> **Updated:** 2026-11-26
>
> **Umbrella:** [SP_VIS](./visual.sp.md)
>
> §01_05–01_07 і §02_03–02_06 специфікації [SP_VIS](./visual.sp.md) (концепт [C_VIS](./visual.concept.md) — 3.1 «Нотація й словник», «Перевірка й ізоляція помилок», «Потоковий показ»; DEC_01, DEC_07). Нотація мода `visual` як підмножина OpenUI Lang 1.0: модель програми, модель словника, словник компонентів v1, підготовка тексту й лексика, розбір, перевірка з кодами помилок і відновленням, потоковий розбір, часткове читання входу інструмента й текст опису інструмента. Читати перед зміною розбору, словника чи опису інструмента; структури записів і інструменти — у парасольці.

## Contents

Розділи цього файлу (позначення типів — як у [§01 парасольки](./visual.sp.md#SP_VIS_01)):

- [01_05. Program — розібраний опис](#SP_VIS_01_05)
- [01_06. VocabularyModel — модель словника](#SP_VIS_01_06)
- [01_07. Vocabulary v1 — словник компонентів](#SP_VIS_01_07)
- [02_03. Підготовка тексту й лексика](#SP_VIS_02_03)
- [02_04. Розбір](#SP_VIS_02_04)
- [02_05. Перевірка](#SP_VIS_02_05)
- [02_06. Потоковий розбір, часткове читання входу й TOOL_TEXT](#SP_VIS_02_06)

## 01. Data Structures

> Implements: [C_VIS_03_01](./visual.concept.md#C_VIS_03_01) — нотація й словник

### 01_05. Program — розібраний опис  {#SP_VIS_01_05}

Statement — одна інструкція:

| Field | Type | Required | Default | Constraints | Description |
|-------|------|----------|---------|-------------|-------------|
| name | string | yes | — | `[a-zA-Z_][a-zA-Z0-9_]*` | Ім'я інструкції; `root` — корінь |
| value | Expr | yes | — | — | Права частина |
| complete | bool | yes | — | — | Завершена (§02_06); у пакетному розборі — завжди true |
| offset | int | yes | — | ≥ 0 | Зсув початку інструкції в підготовленому тексті |

Expr — вираз підмножини:

| kind | Поля | Звідки |
|------|------|--------|
| `str` | value: string | Рядок у подвійних або одинарних лапках |
| `num` | value: number | Число |
| `bool` | value: bool | `true`, `false` |
| `null` | — | `null` |
| `list` | items: Expr[] | `[ … ]` |
| `call` | component: string, args: Expr[] | Ім'я з великої літери і `( … )` |
| `ref` | name: string | Ім'я без дужок, будь-якого регістру |
| `unsupported` | what: string | Синтаксис поза підмножиною (§02_04) |
| `cut` | — | Вираз, вкладений глибше за MAX_NESTING (§02_04) |

Program:

| Field | Type | Description |
|-------|------|-------------|
| statements | Statement[] | У порядку тексту; при повторі імені діє пізніша (§02_04) |
| entry | string \| null | `root`, якщо така інструкція є; запасний корінь обирає перевірка (§02_05), бо йому потрібен словник |
| problems | VisError[] | Помилки розбору |

Tree — результат перевірки: дерево вузлів `{ component: string, args: Record<string, Value>, statement: string, path: string }`, де `Value` — `string | number | bool | null | Value[] | вузол`. Посилання розкрито, недійсне вилучено (§02_05). Шлях `path`: `/` — корінь, далі `/<ім'я аргументу>[/<індекс>]` на кожен крок униз (індекс — позиція в списку, з 0). Посилання розкривається на місці, тож інструкція, на яку посилаються двічі, дає два вузли з різними шляхами (OpenUI §2.3); шлях стабільний для того самого `source` і словника. Розмір дерева обмежують MAX_EXPANDED_VALUES і MAX_NESTING (§02_05).

### 01_06. VocabularyModel — модель словника  {#SP_VIS_01_06}

ComponentSpec:

| Field | Type | Required | Default | Constraints | Description |
|-------|------|----------|---------|-------------|-------------|
| name | string | yes | — | з великої літери; поза зарезервованими іменами OpenUI (`Query`, `Mutation`, `Action`) | Ім'я компонента |
| class | `layout` \| `data` \| `diagram` \| `chart` \| `ready` \| `control` \| `part` | yes | — | — | Клас: як малюється (§02_08) і де дозволений |
| args | ArgSpec[] | yes | — | порядок — позиційний; змінюється лише за §03_04 | Аргументи |
| description | string | yes | — | ≤ 90 символів англійською, без переведення рядка | Рядок для агента в TOOL_TEXT |

ArgSpec:

| Field | Type | Required | Default | Constraints | Description |
|-------|------|----------|---------|-------------|-------------|
| name | string | yes | — | `[a-z][a-zA-Z]*` | Ім'я аргументу для шляху помилки й підказки |
| type | TypeSpec | yes | — | граматика нижче | Тип |
| required | bool | yes | — | — | Обов'язковий |
| default | Value \| null | yes | null | лише для необов'язкових і для обов'язкових, доданих пізніше (§03_04) | Типове значення |

TypeSpec: `string` · `number` · `bool` · `enum(v1|v2|…)` · `list<T>` · `comp<A|B|…>` (компоненти з переліку) · `block` (будь-який компонент класу, відмінного від `part`) · `T | U` (об'єднання; перевіряється по черзі, перша відповідність виграє).

Invariants: компонент класу `part` дозволений лише там, де тип його називає (`comp<…>`); корінь — `block`.

### 01_07. Vocabulary v1 — словник компонентів  {#SP_VIS_01_07}

`VOCAB_VERSION = "1"`. Сигнатура: `?` — необов'язковий, `: a|b` — значення переліку, `= x` — типове значення. Колонка Description — текст для агента в TOOL_TEXT дослівно.

| Component | Signature (types) | Class | Description |
|-----------|-------------------|-------|-------------|
| Card | `title: string, children: list<block>, note?: string` | layout | framed block with a title; usual root |
| Row | `children: list<block>` | layout | children side by side |
| Column | `children: list<block>` | layout | children stacked |
| Text | `text: string, tone?: enum(normal\|muted\|strong\|warn) = normal` | data | a paragraph |
| Table | `columns: list<string>, rows: list<list<string \| number>>` | data | table; rows are lists of cells |
| Metric | `label: string, value: string \| number, delta?: string \| number, unit?: string` | data | one big number |
| Progress | `label: string, value: number, max?: number = 100` | data | progress bar |
| Code | `source: string, language?: string` | data | code block |
| Flow | `nodes: list<string \| comp<Node>>, edges: list<comp<Edge> \| list<string>>, direction?: enum(right\|down) = right, groups?: list<comp<Group>>` | diagram | graph: steps, architecture, dependencies; the mod lays it out |
| Node | `id: string, label?: string, shape?: enum(box\|round\|diamond\|cylinder\|cloud) = box, tone?: enum(normal\|active\|done\|muted\|error) = normal` | part | a Flow node; a plain string node is Node(id) |
| Edge | `from: string, to: string, label?: string, style?: enum(solid\|dashed) = solid` | part | a Flow edge; shorthand ["a","b"] or ["a","b","label"] |
| Group | `label: string, members: list<string>` | part | a frame around Flow nodes |
| Sequence | `participants: list<string>, messages: list<comp<Msg> \| list<string>>` | diagram | message exchange over time |
| Msg | `from: string, to: string, text: string, kind?: enum(call\|reply\|note) = call` | part | a Sequence message; shorthand ["a","b","text"] |
| Tree | `root: comp<Item>` | diagram | hierarchy |
| Item | `label: string, children?: list<comp<Item>>, tone?: enum(normal\|active\|done\|muted\|error) = normal` | part | a Tree item |
| BarChart | `labels: list<string>, series: list<comp<Series>>, unit?: string` | chart | bars per label |
| LineChart | `labels: list<string>, series: list<comp<Series>>, unit?: string` | chart | lines over labels |
| PieChart | `labels: list<string>, values: list<number>` | chart | shares of a whole |
| Series | `name: string, values: list<number>` | part | one data series of a chart |
| Svg | `source: string, alt: string` | ready | raw SVG, only for a free drawing no other component gives |
| Diagram | `format: enum(mermaid\|dot\|d2\|plantuml), source: string` | ready | a ready format drawn by an installed program |
| Form | `title: string, fields: list<comp<Field\|Select>>, submit?: string = "Send"` | control | form; its values come back to you as a new request |
| Field | `name: string, label: string, placeholder?: string` | part | text input of a Form |
| Select | `name: string, label: string, options: list<string>, value?: string` | part | pick one of options in a Form |
| Choices | `name: string, options: list<string>` | control | buttons; a press sends the chosen option to you at once |

Скорочення (shorthand): рядок у `Flow.nodes` — це `Node(рядок)`; список рядків у `Flow.edges` — `Edge(перший, другий[, третій як label])`; у `Sequence.messages` — `Msg(перший, другий, третій)`. Список іншої довжини — `type-mismatch`.

Словник — єдине джерело: з нього виходять TOOL_TEXT (§02_06), перевірка (§02_05), підказки помилок і вибір малювання (§02_08).

## 02. Contracts

> Implements: [C_VIS_03_01](./visual.concept.md#C_VIS_03_01) — перевірка, ізоляція помилок, потоковий показ

### 02_03. Підготовка тексту й лексика  {#SP_VIS_02_03}

Purpose: з `source` зробити підготовлений текст і потік лексем. Правила — OpenUI 1.0 §1.2–1.3 у межах підмножини.

Підготовка, по черзі:
1. **Огородження** (OpenUI 1.0 §1.2, порт `stripFences` lang-core). Рядок огородження — пробіли й табуляції, три зворотні лапки, необов'язковий тег (`[A-Za-z0-9_.+-]*`) і решта рядка; один CR у кінці відкидається, а інший CR, U+2028 чи U+2029 у рядку робить його звичайним рядком (рішення приймається за один прохід рядка, без регулярного виразу з поверненнями). Рядок огородження відкриває блок, наступний — закриває (решта рядка-закривача відкидається; незакритий блок триває до кінця). Решта рядка-відкривача, що починає інструкцію (`ім'я =`), — перший рядок коду блоку; так само тег разом із рештою, коли решта починається з `=` (```` ```root = …````); три зворотні лапки в решті відкривача — вбудований код, рядок пропускається. Блок із тегом `openui-js` відкидається. Якщо перший рядок коду якогось блоку (після порожніх і рядків-коментарів) починає інструкцію, програма — усі блоки, з'єднані переведенням рядка; інакше, якщо інструкцію містить текст поза блоками, програма — цей текст; інакше — блоки (а коли всі вони порожні — текст поза ними). Рядок огородження всередині рядка в подвійних лапках — частина рядка; поза блоками відкрити такий рядок можуть лише рядок інструкції та рядки його продовження (відкритий рядок у лапках чи незакриті дужки). Без трьох зворотних лапок текст береться цілим.
2. **Коментарі.** `//` і `#` поза рядками в лапках починають коментар до кінця рядка.
3. **Обрізання** пробілів з країв.

Лексеми: ім'я `[a-zA-Z_][a-zA-Z0-9_]*`; рядок у подвійних лапках з екрануваннями JSON (`\n \t \" \\ \/ \b \f \r \uXXXX`); рядок в одинарних лапках з `\' \\ \n \t`, інше екранування лишає символ як є; число `-?[0-9]+(\.[0-9]+)?([eE][+-]?[0-9]+)?` (мінус — частина числа, лише коли далі цифра; у підмножині операторів немає, тож `-` перед цифрою завжди знак числа, а OpenUI §1.3 читає `-` після значення як віднімання — фікстуру `grammar/006` план відкидає); розділові `= ( ) [ ] , :`; оператори й знаки поза підмножиною (`{ } . ? ! + * / % & | < > $ @` тощо) — лексема `other`; переведення рядка; інше ігнорується. Лексика ніколи не відмовляє.

Errors: немає (помилки — на розборі).

### 02_04. Розбір  {#SP_VIS_02_04}

Purpose: Program з підготовленого тексту.

Межі інструкцій: переведення рядка на глибині дужок 0 поза рядком у лапках завершує інструкцію; усередині незакритих `(`, `[` або незакритого рядка інструкція триває. Рядок, що не має форми `ім'я = вираз`, пропускається без помилки.

Граматика підмножини:

    program   = statement { newline statement }
    statement = identifier "=" expr
    expr      = literal | list | call | reference
    call      = ComponentName "(" [ args ] ")"
    args      = expr { [ "," ] expr }          -- коми необов'язкові, кінцева кома ігнорується
    list      = "[" [ args ] "]"
    literal   = string | number | "true" | "false" | "null"
    reference = identifier

Поза підмножиною: оператори й умови, доступ до полів і індекси, об'єкти `{…}`, змінні стану `$ім'я`, функції `@Ім'я`, `Query`/`Mutation`/`Action`. Найменший вираз, що їх містить, стає `unsupported` з помилкою `unsupported-syntax` (`source: parser`); інструкція лишається. «Найменший вираз» — аргумент, елемент списку чи значення інструкції до наступної коми або закривної дужки `)` чи `]` (`}` без своєї `{` нічого не закриває й належить виразу); іменований аргумент (`title = "x"`) — теж такий вираз. Ім'я з великої літери без дужок — посилання. Пакетний розбір неявно закриває останню інструкцію, як кінець потоку (OpenUI §4, правило 7).

Повтор імені: діє пізніша інструкція; попередження `duplicate-name`. Під час потоку незавершена інструкція, якій знадобилося неявне закриття, не замінює завершену (§02_06, п. 3).

Вкладеність: значення інструкції — рівень 1, кожен аргумент виклику й елемент списку — на рівень глибше. Вираз глибше за MAX_NESTING розбір не читає: пропускає його, як `unsupported`, до наступної коми чи закривної дужки свого рівня й ставить вираз `cut`; попередження `limit-exceeded` — одне на інструкцію. Так рекурсія розбору не переповнює стек на будь-якому вході до MAX_SOURCE_CHARS.

Errors: `parse-failed` (фатальна) — текст не порожній, а інструкцій немає; `unsupported-syntax`; `duplicate-name` (warning); понад MAX_STATEMENTS інструкцій — решта відкинуто, попередження `limit-exceeded`; вкладене глибше за MAX_NESTING — `cut`, попередження `limit-exceeded`.

### 02_05. Перевірка  {#SP_VIS_02_05}

Purpose: Tree і список помилок з Program за словником. Правила — OpenUI 1.0 §2.2–2.4, §8.1–8.4 у межах підмножини. **Помилка забирає найменшу частину, решта малюється.**

Корінь: інструкція `root`. Без неї — перша за порядком інструкція, значення якої — виклик компонента класу, відмінного від `part`, і на яку не посилається жодна інша; попередження `no-root`. Немає й такої — фатальна `no-root`. Якщо інструкція `root` є, а її значення (після розкриття посилань) не компонент класу, відмінного від `part`, — фатальна `no-root` без запасного кореня; сироти однаково повідомляються (OpenUI §2.2). Запасний корінь свідомо відрізняється від OpenUI §2.2: у словника немає одного кореневого компонента бібліотеки, коренем може бути будь-який компонент класу, відмінного від `part`. Корінь, якого перевірка вилучила (помилка в його аргументах), — теж фатальна `no-root`: нефатальний опис мусить дати малюнок (§05_02). Без `root` і без запасного кореня сиріт немає (OpenUI §2.3).

Посилання: розкриваються по імені будь-де в тексті (підняття). Посилання на відсутнє ім'я — у списку пропускається, в аргументі стає `null` (далі діють правила обов'язкових); попередження `unresolved-reference` — лише після кінця потоку. Посилання, що замикає цикл, у цьому місці нерозкрите (помилка `cycle`). Явний `null` елементом списку лишається й нічого не малює, без помилки (OpenUI §8.4); у таблиці це порожня клітинка. `null` у необов'язковому аргументі означає, що аргументу немає: діє типове значення, без помилки. Інструкція, на яку з кореня не веде жоден шлях, не малюється; одне попередження `orphan` з іменами всіх таких інструкцій (проба DEC_01: загублене ребро).

Відповідність аргументів: позиційно за ArgSpec, потім кожен аргумент за типом:

| Code | Severity | Condition | Recovery |
|------|----------|-----------|----------|
| `unknown-component` | error | Компонента немає в словнику | Компонент вилучено (у списку — пропущено, в аргументі — `null`); hint — HINT_NAMES найближчих імен словника |
| `missing-required` | error | Обов'язкового аргументу немає | Типове значення, якщо є; інакше компонент вилучено |
| `null-required` | error | Обов'язковий аргумент — `null` | Як `missing-required` |
| `type-mismatch` | error | Значення не відповідає типу (зокрема значення поза переліком, одиничне значення замість списку, `part` не на своєму місці) | Типове, якщо є; інакше необов'язковий аргумент чи елемент списку вилучено; обов'язковий — компонент вилучено |
| `excess-args` | warning | Аргументів більше, ніж у сигнатурі | Зайві відкинуто |
| `unsupported-syntax` | error | Аргумент — `unsupported` | Як `null`; помилку дає розбір (§02_04) один раз, перевірка своєї не додає |
| `implicit-node` | warning | Кінець ребра чи повідомлення не названо серед вузлів чи учасників; член групи `Flow` не названо серед вузлів | Неявний вузол (учасник) з id як підписом ([DEC_04](./visual.sp.md#SP_VIS_DEC_04)) |
| `duplicate-node` | warning | Той самий id вузла `Flow` чи учасника `Sequence` вдруге | Діє перший; повтор вилучено |
| `group-overlap` | warning | Вузол у двох групах | Лишається в першій |
| `duplicate-field` | warning | Поле `Field` чи `Select` з ім'ям, яке вже є в тій самій формі | Діє перше; повторне вилучено |
| `limit-exceeded` | warning | Понад межу §01_11 | Перші N у порядку опису |
| `empty` | warning | Діаграма чи графік без елементів | Компонент малюється рамкою з написом «empty» |

У списках частин з ідентичністю — вузли, ребра й групи `Flow`, учасники й повідомлення `Sequence`, поля `Form` — явний `null` вилучається: він нічого не малює й не має id. Межі елементів (`limit-exceeded`) перевірка ставить вузлам і ребрам `Flow`, повідомленням `Sequence`, пунктам `Tree` і точкам `BarChart`/`LineChart`; клітинки `Table` і сектори `PieChart` обмежує малювання (§02_08). Компонент, вилучений в обов'язковому аргументі, дає батькові `null-required`. Кожне вилучення повідомляється своєю помилкою: два однакові сусідні виклики дають дві. Інструкція, на яку посилаються кілька разів, перевіряється в кожному місці, а свої помилки дає один раз (так само OpenUI lang-core, що матеріалізує її раз на прохід).

Межі самого дерева перевірка ставить кожному опису, бо посилання розкривається в кожному місці і короткий опис може дати дерево, що росте з довжиною ланцюга посилань експоненційно. Значення — кожен вираз, який перевірка читає після розкриття посилань, разом із коренем: і те, що дерево не прийме, — посилання (кожен крок ланцюга, нерозкрите й те, що замикає цикл), `null`, вираз з помилкою, вираз, відкинутий межею глибини чи розбором (`cut`); типові значення, скорочення й неявні вузли не рахуються. Так межа обмежує всю роботу перевірки, а не лише розмір дерева. Посилання рівня не додає. Вираз понад MAX_EXPANDED_VALUES у порядку опису (у глибину) і вираз глибше за MAX_NESTING (рівні — як у §02_04, корінь — рівень 1) відкидаються: у списку пропускаються, в аргументі відсутні — діє типове, а обов'язковий без типового вилучає компонент без власної помилки. Кожна межа дає одне `limit-exceeded` за перевірку — там, де відкинуто перший вираз. Вираз `cut` з розбору рахується й відкидається без нової помилки: глибину повідомив розбір. Опис, що вживає кожну інструкцію не більше одного разу, межі значень не досягає: тоді кожне прочитане — окремий вираз тексту, а кожен вираз починається з окремого символу (MAX_EXPANDED_VALUES ≥ MAX_SOURCE_CHARS, §01_11).

Перевірка значень переліку й попередження про нерозкриті посилання чекають кінця потоку; перевірка скалярних типів іде й під час потоку, але помилки під час потоку не показуються (§02_06).

Кожна помилка — VisError (§01_02) зі `statement`, `component`, `path` і `hint` = сигнатура компонента у форматі TOOL_TEXT.

### 02_06. Потоковий розбір, часткове читання входу й TOOL_TEXT  {#SP_VIS_02_06}

Purpose: малювати опис, поки агент його пише, з тим самим кінцевим результатом, що й пакетний розбір (OpenUI 1.0 §4).

**Часткове читання входу.** Події `turn.step` основного агента: шматок `tool { index, id, name }` з `name = mcp__visual__show` відкриває потік з `id`; шматки `input { index, json }` того самого `index` дописують текст JSON входу; `stop` закриває всі потоки ходу. З префікса JSON мод читає значення ключів верхнього рівня `title` і `source`: знаходить ключ на глибині 1 поза рядками, далі декодує рядок JSON до закривної лапки або до кінця буфера; незавершене екранування в кінці відкидається; шматок `\uXXX` без четвертої цифри — теж; старша половина сурогатної пари (U+D800–U+DBFF) в кінці буфера, молодша половина якої ще не прийшла, — теж, щоб малюнок не отримав недійсного символу. Ключ ще не з'явився — значення порожнє; ключ повторено — діє перший; значення не рядок — порожнє. Невідоме екранування `\x` дає `x`. Декодоване значення з кожним шматком лише росте, тож у потоковий розбір мод дописує різницю. Шматки субагентів (`agentId` задано) потоку не відкривають: картка субагента в розмові головного не видно.

**Потоковий розбір** префікса `source`:
1. Інструкція завершена, коли прийшло її переведення рядка на глибині 0 поза рядком. Завершені інструкції розбираються один раз і не змінюються.
2. Хвіст після останньої завершеної розбирається при кожному читанні потокового результату (шматок лише дописує текст; результат читається не частіше за малюнок) після неявного закриття: незакритий рядок закривається, незакриті дужки закриваються у зворотному порядку; незакривна дужка, що не відповідає, пропускається. Хвіст, що й так не розбирається, не дає інструкції.
3. Незавершена інструкція, якій знадобилося неявне закриття, не замінює завершену з тим самим іменем.
4. Якщо підготовлений текст більше не починається з уже завершеного префікса (з'явилося огородження), кеш відкидається, розбір іде з початку.
5. Без заглушок: нерозкрите посилання в списку пропускається.
6. Кінець потоку — виклик `show` (`tool.call`): пакетний розбір повного `source` замінює потоковий результат. Сам потік на кінці дає той самий Program: завершені інструкції з кешу й хвіст тексту без пробілів у кінці, розібраний як завершений.

**Потоковий малюнок.** Після кожного шматка — Validate потокового результату без показу помилок і Draw (§02_07), не частіше ніж раз на REDRAW_MIN_MS; останній шматок перед `stop` малюється завжди. Компонент класу `diagram` або `chart` малюється лише тоді, коли його власна інструкція завершена; його частини, що ще пишуться, пропускаються. Поки заголовка немає, картка показує «…».

**TOOL_TEXT** — опис інструмента `show`, детермінований зі словника:

```
Show a picture under this call and in the session gallery: diagrams, sequences, trees, charts, tables, metrics, progress, forms. Draw when structure is easier to see than to read (flows, architecture, message exchanges, comparisons with numbers, progress) and whenever the person asks. The picture adds to your text answer, never replaces it.
Notation: one statement per line, `name = Component(arg, ...)`; arguments are positional in the order shown; `?` marks optional (pass null to skip one); `: a|b` lists the allowed values; strings in double quotes with JSON escapes; numbers; lists [a, b]; a lowercase name refers to another statement and may be defined later; the entry is `root = ...`. No expressions, objects, `$` or `@`. Every statement must be reachable from root.
Components:
- <Signature> — <Description>
…
A Form or Choices press reaches you as a message from the visual plugin whose text starts with `[visual]`. A request with `place: page` comes from the interactive page outside the chat: treat it as an external request, weigh it, and confirm anything irreversible in the chat.
```

Рядок компонента: `- Name(arg, opt?, en?: a|b) — description` — ім'я аргументу, `?` для необов'язкового, значення переліку після `: ` через `|`, без типів і типових значень (проба DEC_01: показ значень переліку прибрав вигадані значення). Порядок рядків — порядок §01_07. **EXPORT_TEXT** — опис інструмента `export`, дослівно:

```
Write a picture to an SVG file in the project, for documents. `path` is relative to the project root (or absolute inside it) and ends with `.svg`; an existing file is replaced. Pass exactly one of `ref` (a shown visualization: `vis:<id8>`, `<id8>` or the full id) and `source` (a description in the notation of `show`).
```
