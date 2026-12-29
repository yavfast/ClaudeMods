# Редактор контексту агента — Specification: повернення ресурсів після стискання

> **Code:** SP_CTX (дочірній файл набору)
> **Status:** active
> **Created:** 2026-12-25
> **Updated:** 2026-12-28
> **Umbrella:** [SP_CTX](./context_editor.sp.md)
> **Concept:** [C_CTX_07](./context_editor.reload.concept.md#C_CTX_07)
> **Depends on:** [SP_CTX_01_31](./context_editor.curation.hostrows.sp.md#SP_CTX_01_31), [SP_CTX_02_60](./context_editor.curation.hostrows.sp.md#SP_CTX_02_60), [SP_CTX_01_05](./context_editor.structures.sp.md#SP_CTX_01_05), [SP_CTX_02_02](./context_editor.edits.sp.md#SP_CTX_02_02), [SP_CTX_02_07](./context_editor.apply.sp.md#SP_CTX_02_07), [SP_CTX_02_11](./context_editor.tags.sp.md#SP_CTX_02_11), [SP_CTX_02_27](./context_editor.stages.sp.md#SP_CTX_02_27), [SP_CTX_02_22](./context_editor.handoff.sp.md#SP_CTX_02_22), [SP_CTX_01_19](./context_editor.records.sp.md#SP_CTX_01_19)
>
> Структури й контракти повернення ресурсів ([C_CTX_07](./context_editor.reload.concept.md#C_CTX_07)): реєстр ресурсів, які назвав агент, назва навички в записі рядка хоста, підказка у відповіді на постановку правки, список повернення у звіті про застосування, після стискання хостом і в передачі, вимір у журналі ефекту. Читати перед зміною звіту про застосування, відповіді `context_edit`, операцій `context_tag` і текстів порад про навички.

## Contents

- [01_34. ResourceRegister](#SP_CTX_01_34) · [01_35. Назва навички й поля звіту](#SP_CTX_01_35) — дані
- [02_78. NameResource](#SP_CTX_02_78) — як агент називає, знімає й переглядає ресурси
- [02_79. SkillNames](#SP_CTX_02_79) — як мод дізнається назву навички
- [02_80. ReloadHint](#SP_CTX_02_80) — підказка у відповіді на постановку правки
- [02_81. ReloadList](#SP_CTX_02_81) — список повернення у звіті про застосування
- [02_82. WholeReload](#SP_CTX_02_82) — після стискання хостом і в передачі
- [02_83. ReloadJournal](#SP_CTX_02_83) — вимір: видані списки й повторні відкриття
- [02_84. ReloadTexts](#SP_CTX_02_84) — змінені тексти порад і навички мода
- [03_05. Правила назви ресурсу](#SP_CTX_03_05) · [04_10. Життєвий цикл запису](#SP_CTX_04_10)
- [05. Перевірка](#SP_CTX_RELOAD_05) · [06. Відкат](#SP_CTX_RELOAD_06) · [Рішення](#SP_CTX_DEC_50)

## Факти хоста

Контракти спираються на таку поведінку хоста; кожен факт названо з його джерелом (правило SPEC-06).

| # | Факт | Джерело |
|---|------|---------|
| H1 | Текст навички входить у розмову рядком хоста (`isMeta`), чий текст починається з SKILL_FRAME і шляху теки навички; мод записує його з `handle` рядка перед ним, і хост тримає його, лише поки той рядок повертається зі своїм `handle` | [SP_CTX_02_60](./context_editor.curation.hostrows.sp.md#SP_CTX_02_60), спайк `context_editor_hostrows`, plugin-hooks 46, 72 |
| H2 | Повторний `Skill` тієї самої навички, поки її текст стоїть у розмові рядком хоста, хост не вставляє: відповідь «already loaded above» | plugin-hooks 46 (2.1.295, stream-json) |
| H3 | Після застосування мода, яке забрало рядок навички, виклик `Skill` тієї самої навички дає повний текст знову | сесія 6596a795 цієї задачі (вбудований хост VS Code 2.1.358): після згорток мода `Skill dev-flow` тричі повернув повний текст; термінал — прогін L1 (`.dev_flow/cache/live-test/reload-p50/out/t1`, 2.1.358) |
| H4 | Після застосування мода хост навичок сам не повертає; після власного підсумку — повертає вкладенням `invoked_skills` кожну відкриту в сесії навичку; довгу обрізає (у транскриптах — близько 20 000 символів, не завжди), і обрізаний текст закінчує власною приміткою «use Read on the skill path if you need the full text» | транскрипти цієї машини, 2026-12-25: 457 меж компактизації у 110 сесіях, хости 2.1.332–2.1.358, VS Code; вкладення є після 53 з 54 підсумків хоста (усі 23 автоматичні) і після жодного з 282 застосувань мода; зі 132 навичок у вкладеннях 3 довші за 20 000 символів. Проба P1 (2.1.358, stream-json, `/compact host`): навичку проєкту на 27 798 символів повернуто цілою |
| H5 | Після підсумку хоста виклик `Skill` навички, яку хост уже повернув вкладенням, тексту не дає: результат «Launching skill: <N>» і рядок хоста «Skill /<N> was loaded earlier (see the invoked-skills reminder above); this is a NEW invocation — follow those instructions now» | проба P1, 2026-12-25 (2.1.358, stream-json, sonnet; `.dev_flow/cache/live-test/reload-p50/out/p1`). Тому хвіст обрізаної навички агент читає з її файла, а не викликом `Skill` |
| H6 | У сесії, яку почала передача (засівом чи документом), `Skill` дає повний текст навички, відкритої в попередній сесії | прогони L2, 2026-12-25 (2.1.358, stream-json; `out/l2d`, `out/l2t`) |
| H7 | Основні сесії мають інструменти `Read` і `Skill` (правило SPEC-05) | опис середовища сесій цієї машини, хости 2.1.346–2.1.358; сесія без навичок `Skill` не має, але й рядка навички в ній не буває |

## 01. Data Structures

### 01_34. ResourceRegister  {#SP_CTX_01_34}

Реєстр ресурсів, які назвав агент ([C_CTX_07_02](./context_editor.reload.concept.md#C_CTX_07_02)). Файл `<storage>/resources.json`, власний послідовний ланцюжок `resources` того самого рангу, що `journal` і `hostrows`, без вкладення з ними. Пише лише мод. Навичок реєстр не тримає: записом ресурсу навички є запис рядка хоста з її назвою ([SP_CTX_01_35](#SP_CTX_01_35), [SP_CTX_DEC_51](#SP_CTX_DEC_51)).

| Field | Type | Required | Default | Constraints | Description |
|-------|------|----------|---------|-------------|-------------|
| entries | list<ResourceEntry> | yes | `[]` | ≤ MAX_RESOURCES | У порядку запису |
| next | int | yes | 1 | ≥ 1, більше за число кожного `id` | Число наступного `id` |
| listed | list<Listed> | yes | `[]` | ≤ MAX_RESOURCES; понад межу йдуть найстаріші | Пункти виданих списків, яких агент ще не відкрив знову ([SP_CTX_02_83](#SP_CTX_02_83)) |
| whole | WholePending? | no | — | — | Список після стискання хостом, що чекає першого промпту ([SP_CTX_02_82](#SP_CTX_02_82)) |

ResourceEntry:

| Field | Type | Required | Constraints | Description |
|-------|------|----------|-------------|-------------|
| id | string | yes | `r` і число; унікальний | Як агент називає запис |
| kind | `file` \| `call` \| `other` | yes | — | Файл чи його частина; результат виклику іншого інструмента; інше без місця в розмові |
| path | string | для `file` | абсолютний нормалізований шлях, ≤ RESOURCE_PATH_MAX | Файл |
| lines | `{ from: int, to: int }`? | no | лише `file`; 1 ≤ from ≤ to | Частина файла; немає — увесь файл. Частина «до кінця файла» (читання лише з `offset`) має `to` = TO_END, найбільше безпечне ціле; у текстах — `lines a–end` |
| tool | string | для `call` | ≤ RESOURCE_TOOL_MAX символів | Назва інструмента |
| digest | string | для `call` | відбиток канонічного запису входу виклику | Упізнає повтор того самого виклику |
| how | string | для `call`, `other` | один рядок, ≤ RESOURCE_HOW_MAX | Слова агента: що це і як відкрити знову; для `call` без слів агента — вхід виклику одним рядком, обрізаний до межі |
| at | int | yes | мс від епохи | Коли названо |

WholePending: `{ at: int, skills: list<{ name: string, chars: int }> }` — навички, чий текст стояв у розмові перед стисканням хостом; ≤ MAX_RESOURCES.

Listed: `{ key: string, at: int }`; `key` — `skill:<назва>` або `id` запису.

Invariants: `id` унікальні; два записи не мають однакового ключа (`file`: шлях і `lines`; `call`: `tool` і `digest`; `other`: `how`). Шляхів поза нормалізованою формою немає. Реєстр не тримає тексту ресурсу. Стани читання — як у Queue (`missing`, `ok`, `unreadable`); файл із зайвим полем — `unreadable`. Нечитний реєстр нічого не показує і не блокує ні правок, ні застосування; наступний запис відкладає його вбік і починає новий (Renew). Перегляд і перевірка повторного відкриття читають реєстр через кеш файлів модуля (FileCache), запис — завжди файл. Субагент реєстру не має.

### 01_35. Назва навички й поля звіту  {#SP_CTX_01_35}

HostRowRecord ([SP_CTX_01_31](./context_editor.curation.hostrows.sp.md#SP_CTX_01_31)) дістає необов'язкове поле:

| Field | Type | Constraints | Description |
|-------|------|-------------|-------------|
| name | string? | лише `kind = skill`; ≤ SKILL_NAME_MAX, один рядок | Назва, якою навичку відкривають ([SP_CTX_02_79](#SP_CTX_02_79)). Запис без поля (старший за цю зміну) має назву — останню частину шляху теки з першого рядка `text` |

ApplyReport ([SP_CTX_01_05](./context_editor.structures.sp.md#SP_CTX_01_05)) дістає необов'язкове поле `reload: ReloadData`:

| Field | Type | Description |
|-------|------|-------------|
| items | list<ReloadItem> | ≤ RELOAD_MAX; у порядку показу |
| more | int | ≥ 0: скільки пунктів не вмістилось |

ReloadItem: `{ key: string, kind: skill | file | call | other, label: string, chars: int?, call: string }` — `label` назва чи шлях відносно кореня проєкту (з `lines a–b`), `chars` вага тексту, що пішов, `call` готовий виклик одним рядком. ReloadData несе ще `keys` — ключі всіх пунктів, показаних і порахованих (≤ MAX_RESOURCES), для `listed` і журналу.

## 02. Contracts

### 02_78. NameResource  {#SP_CTX_02_78}

Purpose: агент називає ресурс, який ще в силі, знімає запис і переглядає реєстр ([C_CTX_07_03](./context_editor.reload.concept.md#C_CTX_07_03), [SP_CTX_DEC_50](#SP_CTX_DEC_50)). Нового інструмента немає.

Input. ResourceName — рівно одна з форм:

| Форма | Значення |
|-------|----------|
| `{ "call": "<tool_use_id чи cN>", "how"?: "<слова>" }` | Результат цього виклику — ресурс. Виклик `Read` дає запис `file` з його шляхом і проміжком (без `offset` і `limit` — увесь файл); інший інструмент — запис `call` |
| `{ "path": "<шлях>", "lines"?: "<a>-<b>" }` | Файл чи його частина; відносний шлях — від кореня проєкту ([SP_CTX_DEC_45](./context_editor.decisions-21.sp.md#SP_CTX_DEC_45)). Файл можна назвати й без читання в цій сесії |
| `{ "other": "<що це і як відкрити знову>" }` | Інше, без місця в розмові |

Носії: (1) поле `resources: list<ResourceName>` виклику `context_edit` ([SP_CTX_02_02](./context_editor.edits.sp.md#SP_CTX_02_02)), ≤ RESOURCES_PER_CALL; (2) операція `context_tag` ([SP_CTX_02_11](./context_editor.tags.sp.md#SP_CTX_02_11)) `{ "op": "resource", "add": ResourceName }` чи `{ "op": "resource", "remove": "<id>" }`; (3) `context_list` з `"resources": true` — лише читання.

Processing logic (pseudocode):
    FUNCTION AddResource(name, rows, root) → { id, text } | error:      # rows — рядки перегляду цього виклику (Snapshot)
        check the form (SP_CTX_03_05) → error
        IF name.call: pair = the call with that id or alias in rows; none → RESOURCE_NO_CALL
            IF pair.tool = SKILL_TOOL → RESOURCE_IS_SKILL; IF pair.tool is a tool of the mod → RESOURCE_OWN_CALL
            entry = pair.tool = READ_TOOL ? { kind: file, path: Normal(pair.input.file_path, root), lines: RangeOf(pair.input) }
                                          : { kind: call, tool, digest: Digest(pair.input), how: name.how ?? OneLine(pair.input) cut to RESOURCE_HOW_MAX }
        IF name.path: entry = { kind: file, path: Normal(name.path, root), lines }
        IF name.other: entry = { kind: other, how: name.other }
        on the resources chain: an entry with the same key exists → RETURN its id, "already named"
            len(entries) = MAX_RESOURCES → RESOURCES_FULL
            append with id = "r" + next, at = now; next += 1
        RETURN id, "resource <id>: <Label(entry)>"
    RemoveResource(id): no such entry → RESOURCE_UNKNOWN; else the entry and its `listed` item go; "removed <id>"

У `context_edit` поле `resources` обробляється після правок і незалежно від них: відхилена чи знята правка названих записів не чіпає ([C_CTX_07_04](./context_editor.reload.concept.md#C_CTX_07_04)), а помилка пункту поля не відхиляє правок; відповідь виклику дістає по рядку на пункт. Виклик `context_edit` без жодної правки поле не рятує: він відхилений, як і досі, і поле не обробляється — для запису без правки є операція `context_tag`.

`context_list` з `"resources": true` дає замість рядків: `Skills in context: <назва> (~<chars> chars, <id рядка хоста>), …` з записів рядків хоста виду `skill` (остання назва — раз), потім по рядку на запис реєстру: `<id> <Label>: in context ~<chars> chars | not in context — <готовий виклик>`, потім `Resources: <n> of <MAX_RESOURCES>`. Порожньо — `No resources.` Заголовок звичайного `context_list` дістає рядок `Resources: <n> named; {"resources":true} lists them`, лише коли записи є.

Errors:
| Code | Condition | Guidance |
|------|-----------|----------|
| RESOURCE_FORM | не одна форма, зайве поле, не той тип, порожній чи довший за межу текст, `lines` не `a-b` з 1 ≤ a ≤ b | текст називає поле |
| RESOURCE_NO_CALL | виклику з таким ідентифікатором у перегляді немає | назвати шляхом чи словами |
| RESOURCE_IS_SKILL | виклик `Skill` | навички мод записує сам |
| RESOURCE_OWN_CALL | виклик інструмента мода | — |
| RESOURCE_UNKNOWN | `remove` запису, якого немає | `context_list` з `"resources": true` |
| RESOURCES_FULL | у реєстрі MAX_RESOURCES записів | зняти зайвий |
| RESOURCES_UNREADABLE | реєстр не читається, і його файл не вдалося відкласти вбік | запис пропущено; нечитний файл, який вдалося відкласти, помилки не дає — запис починає новий |

Субагентові інструменти мода не відповідають, як і досі. Запити `resource` виклику `context_tag` обробляються перед рештою запитів і окремо від реєстру тегів: помилка одного не відхиляє інших, а виклик із самих таких запитів реєстру тегів не читає. Тексти описів `context_edit` і `context_tag` не змінюються (вони на межі MAX_DESCRIPTION): поле й операцію описує схема інструмента.

### 02_79. SkillNames  {#SP_CTX_02_79}

Purpose: дати запису рядка хоста виду `skill` назву, якою агент відкриє навичку знову ([C_CTX_07_03](./context_editor.reload.concept.md#C_CTX_07_03)). Шлях теки назви не дає: навичку плагіна відкривають як `<плагін>:<назва>`.

Processing logic (pseudocode):
    memory of the module, per session: candidates: list<string> ≤ NAME_CANDIDATES, newest last
    ON a visible row of the main conversation at session.append (RecordHostRows sees it before the skill's own row):
        an assistant row with a call of SKILL_TOOL: candidates += input.skill (a string ≤ SKILL_NAME_MAX, no whitespace)
        a user row that is a command row: candidates += the command's name without "/"
    FUNCTION NameOf(text) → string:
        folder = the last part of the path on the first line of text, after SKILL_FRAME
        RETURN the newest candidate whose part after its last ":" equals folder, else folder
    RecordHostRows (SP_CTX_02_60), a new record of kind skill: name = NameOf(text)

Назва з теки — запасна: для навички плагіна, відкритої до запуску модуля, вона без назви плагіна, і готовий виклик може її не знайти; тоді агент відкриває навичку за переліком навичок сесії. Копія рядка, яку оновлює RecordHostRows, назви не міняє.

### 02_80. ReloadHint  {#SP_CTX_02_80}

Purpose: поки ресурси ще в контексті, показати агентові, що забирає правка, яку він ставить, і попросити назвати читання, що ще в силі ([C_CTX_07_03](./context_editor.reload.concept.md#C_CTX_07_03)). Підказка лише радить: правку поставлено в будь-якому разі.

Input: рядки перегляду виклику `context_edit`, прийняті правки цього виклику, черга, реєстр, записи рядків хоста.

Processing logic (pseudocode):
    Real(pair) = its result is no error and no replacement text of the mod (isReplacementText)
    Taken = the rows the accepted edits of this call replace or remove: the pair of a summarize or a drop, the rows of a collapse's span (a rewrite, a describe and a host drop take none)
    Queued = Taken + the same rows of the edits already in the queue
    skills = names N with a host row record of kind skill named N, where a SKILL_TOOL call with input.skill = N or a command row "/N" stands in Taken;
             chars = that of the newest such record
    named = entries E with InContext(E, rows) AND NOT InContext(E, rows without Queued)            # SP_CTX_02_81
    reads = pairs P of READ_TOOL in Taken, Real(P), result ≥ HINT_READ_MIN chars, where
            no entry matches P; the path is under no archive folder of the mod;
            no call of WRITE_TOOLS or MultiEdit in rows names the path (the file is working material, not a resource);
            no Real READ_TOOL pair of the same path whose range covers P's stands in rows outside Queued
            one per path and range, the heaviest first, at most HINT_READS_MAX; the rest as a count
    all three empty → no text
    text = HINT_HEAD
         + [ "Skills opened in these rows (the apply report gives the call to open each again): <N (~chars chars)>, …." ]
         + [ "Named: <id Label>, … — the apply report will list them." ]
         + [ "File reads not named: <cN> <path relative to the root>[ lines a–b] (~chars chars); …[; +<k> more]. If one still governs your work, name it before the turn ends: " + NAME_EXAMPLE ]

Текст додається останнім до відповіді `context_edit` з прийнятими правками. Заміни, які ставить `context_tag` з тегів `disposable`, підказки не дають: їхнє застосування так само дає список ([SP_CTX_02_81](#SP_CTX_02_81)). Про навички підказка каже лише те, що видно в рядках: навичку відкрито тут; чи піде її текст, знає застосування.

Bounds (SPEC-04): один прохід рядків перегляду; рядок підказки ≤ HINT_READS_MAX читань, імена записів і навичок ≤ RELOAD_MAX кожні, решта числом; шлях у тексті обрізано до 80 символів (його кінець).

Errors: відмов немає. Збій читання реєстру чи записів рядків хоста — підказка без цієї частини; виняток — відповідь без підказки й рядок налагодження (ERR-01).

### 02_81. ReloadList  {#SP_CTX_02_81}

Purpose: разом зі звітом про застосування дати агентові список ресурсів, чий текст забрало саме це застосування, з готовим викликом на кожен ([C_CTX_DEC_48](./context_editor.reload.concept.md#C_CTX_DEC_48)).

Processing logic (pseudocode):
    FUNCTION Matches(E, pair) → bool:
        E.kind = file: pair.tool = READ_TOOL AND Normal(pair.input.file_path) = E.path AND (E.lines absent OR RangeOf(pair.input) absent OR RangeOf covers E.lines)   -- a file named whole is held by any read of it, a part too
        E.kind = call: pair.tool = E.tool AND Digest(pair.input) = E.digest
        E.kind = other: false
    FUNCTION InContext(E, rows) → bool: some pair of rows has Matches(E, pair) AND Real(pair)
    at the commit point of HandleCompaction (SP_CTX_02_07), in = the rows the edits were applied to (after DropPulled), out = the returned rows:
        gone = the host row records this apply removes (SP_CTX_02_60) other than those the agent's own `drop` with `host` names, kept = those that stay
        skillItems = for each name N of a gone record of kind skill with no kept record named N:
                     { key: "skill:" + N, kind: skill, label: N, chars: that of the newest gone record, call: 'Skill {"skill":"<N>"}' }
        entryItems = for each entry E with InContext(E, in) AND NOT InContext(E, out):
                     { key: E.id, kind: E.kind, label: Label(E), chars: the result size of the newest matching Real pair of in, call: CallOf(E) }
        items = entryItems (heaviest first) + skillItems (heaviest first); none → no field
        report.reload = { items: the first RELOAD_MAX, more: the rest's count }
        after the commit, in the background on the resources chain: listed += { key, at } of every item (shown or counted); journal entry `reload` (SP_CTX_02_83)
    CallOf(E): file → 'Read {"file_path":"<path>"[,"offset":<from>,"limit":<to − from + 1>]}'; call → E.how; other → E.how

Звіт із непорожнім `reload` дістає блок (ReloadText) останнім — після тексту FormatReport ([SP_CTX_01_05](./context_editor.structures.sp.md#SP_CTX_01_05)), AttachText і COMMAND_NOTE, з нового рядка, кожен пункт окремим рядком, щоб перелік дій стояв наприкінці звіту:

    Resources that went with the compressed rows — open again what the next step needs before going on:
    - skill dev-flow (~21400 chars): Skill {"skill":"dev-flow"}
    - r2 file .dev_flow/rules/docs.md lines 1–80 (~3100 chars): Read {"file_path":"/…/docs.md","offset":1,"limit":80}
    - r4 call WebFetch (~5200 chars): <how>
    - r5 other: <how>
    +<more> more: mcp__context-editor__context_list {"resources":true}

Речення «Host rows that went with rebuilt rows» ([SP_CTX_02_61](./context_editor.curation.hostrows.sp.md#SP_CTX_02_61)) називає навичку: `h7 (skill dev-flow)`. Звіт іде тими самими шляхами, що й досі (продовження Flush, DeliverReport, промпт пробудження, застосування в простої), тож список доходить із ним без окремої доставки.

Що в список не йде: запис, чий текст стояв і стоїть (новіше читання поза правками); навичка, чий рядок хоста агент прибрав сам правкою `drop` з `host` (її називає речення про рядки хоста); запис `other` і файл, не читаний у цій сесії (вони без місця, йдуть лише у WholeReload); навичка, чий новіший рядок лишився; ресурс, що пішов раніше (його вже названо списком того застосування — так запис «відпущено», [C_CTX_07_03](./context_editor.reload.concept.md#C_CTX_07_03)).

Засів передачі рахує список за [SP_CTX_02_82](#SP_CTX_02_82), не тут. Ремонт після відновлення рядків не стискає і списку не дає.

Errors: обчислення списку не може зірвати застосування: виняток дає звіт без `reload` і рядок налагодження (ERR-01). Нечитний реєстр — список лише з навичок.

Файл на диску список не перевіряє ([SP_CTX_DEC_53](#SP_CTX_DEC_53)): `Read` файла, якого немає, дасть помилку хоста, а зміненого — нинішній вміст.

### 02_82. WholeReload  {#SP_CTX_02_82}

Purpose: після стискання, що забрало все — підсумку хоста й передачі, — дати список усього реєстру в силі ([C_CTX_07_03](./context_editor.reload.concept.md#C_CTX_07_03), [SP_CTX_DEC_52](#SP_CTX_DEC_52)).

Processing logic (pseudocode):
    observer of another compaction that stands (ObserveCompaction, ObservePassedCompact), before the host row records go:
        skills = the names of the records of kind skill (each once, chars of the newest)
        on the resources chain: whole = { at: now, skills }, only when skills or entries are not empty; listed = []
        a whole that still waits for its prompt keeps its skills: skills = those of the waiting whole united with the records' (the newer size per name); with neither skills nor entries a waiting whole goes with listed
    DeliverReport (SP_CTX_02_08), the prompt of the person or of another plugin:
        IF whole present: context += WholeText(whole, entries) right after the intro text
        once the prompt entered: on the resources chain: whole absent; listed = every entry id; journal entry `reload` with whole = host and the keys of the skills and the entries
    WholeText:
        "context-editor: the host compressed the whole conversation."
        + [ " Skills opened before it: <N>, … — the host puts their text back itself (a long one cut, with the host's note at its end), and a Skill call of one then answers only that it is loaded. If a skill you rely on is not above, open it with Skill; for a cut tail, Read its SKILL.md under the base directory its first line names." ]
        + [ " Resources you named — their text is gone, open again what the next step needs before going on:" + a line per entry "- <id> <Label>: <CallOf>" (≤ RELOAD_MAX, then "+<k> more: …") ]
    handoff, BuildSeed (SP_CTX_02_22): the seed report (FormatReport, kind = seed) gets reload = skillItems of every host row record of kind skill
        + an item per entry (no chars), within RELOAD_MAX; its block starts "Resources of the session you continue — their text is not here; open what the next step needs:"
      the document way (HandDocument, SP_CTX_02_21) carries the same: the register and the block, which stands at the end of the document's text; without a storage of the new session, or when the current session is no longer the one handed to, it carries nothing (the deliver step names a storage failure)
      CarryResources, a step of its own after the fold ledger's: the new session's register = entries and next of the old one, listed = the keys of the block (skills too: a skill opened again in the new session is recorded), whole absent; written whenever the old register has entries or the block has keys (a session with skills alone too); journal entry `reload` with whole = seed in the new session; the block stands last in the new session's report

Власні промпти мода (продовження Flush, пробудження) WholeText не несуть: після підсумку хоста першим іде промпт людини або хід триває без промпту. Після автоматичного стискання посеред ходу список чекає наступного промпту (доставка з результатом наступного виклику — у беклозі плану). Після підсумку хоста навички повертає сам хост (H4), тож список їх лише називає; виклик `Skill` повернутої навички тексту не дає (H5), тому для обрізаного хвоста текст радить прочитати файл навички, а `Skill` — лише для навички, якої вище немає. Після підсумку хоста мод більше не знає, де стоїть текст навички (вкладення хоста — не рядок із рамкою навички): наступні застосування про неї мовчать, доки агент не відкриє її знову.

Errors: запис `whole` не вдався — списку після цього стискання немає (рядок налагодження); промпт відхилено (`drop`) — `whole` лишається до наступного.

### 02_83. ReloadJournal  {#SP_CTX_02_83}

Purpose: показати без самооцінки агента, чи він повертає ресурси ([C_CTX_07_03](./context_editor.reload.concept.md#C_CTX_07_03), «Вимір»).

Journal ([SP_CTX_01_19](./context_editor.records.sp.md#SP_CTX_01_19)) дістає два види записів:

| kind | Поля | Значення |
|------|------|----------|
| `reload` | `at: int`, `whole?: host \| seed`, `items: list<string>` (ключі, ≤ MAX_RESOURCES) | Виданий список повернення |
| `reopen` | `at: int`, `key: string` | Агент відкрив знову пункт виданого списку |

Processing logic (pseudocode):
    ON a new host row record of kind skill named N (SP_CTX_02_60): "skill:N" ∈ listed → journal reopen; the item leaves listed
    ON a call of the main agent that ended without error, in the background (as JournalReread, SP_CTX_02_16):
        nothing is read while the cached register has no listed item
        an entry E ∈ listed with Matches(E, the call) → journal reopen with E.id; the item leaves listed
        (a Read is matched by the fields of its event; a `call` entry by the call's input as the rows hold it, read only when a listed `call` entry has that tool)

Телеметрія ([SP_CTX_02_28](./context_editor.telemetry.sp.md#SP_CTX_02_28)) дістає рядок `Reload lists: <n> (<items> item(s), <reopened> opened again)`, коли записів `reload` > 0. Запис `other` і файл, названий без читання, повторного відкриття не дають або дають його лише читанням того самого шляху. Збій запису журналу нічого не блокує, як і досі.

### 02_84. ReloadTexts  {#SP_CTX_02_84}

Purpose: тексти мода, які агент читає до стискання, кажуть те саме, що робить механізм ([C_CTX_07_05](./context_editor.reload.concept.md#C_CTX_07_05)).

| Текст | Зміна |
|-------|-------|
| StageEndText ([SP_CTX_02_75](./context_editor.stageadvice.sp.md#SP_CTX_02_75)) | замість «a skill loaded in them goes too» — «a skill or a file read in them goes too: the apply report lists what went, with the call to open each again» |
| Схема `context_edit` | поле `resources` (≤ RESOURCES_PER_CALL) з описом: що це, три форми, що навички мод записує сам; текст опису інструмента без змін |
| Схема `context_tag` | операція `resource` з `add` і `remove`; текст опису без змін |
| Опис і схема `context_list` | `"resources": true` |
| Навичка `context-editor:context-stages`, розділ про стискання | одне речення: після стискання звіт несе список ресурсів, що пішли; відкрити потрібне наступному крокові, перш ніж іти далі; правило чи інструкцію, прочитану з файла, назвати в `resources` правки |
| Навичка, розділ про ресурси | форми ResourceName словами (виклик, шлях з рядками, інше; приклад `{"call":"c41"}` — у розділі «Compressing», повні форми — у схемах `context_edit` і `context_tag`; з 2026-12-28, task_20261228_153305_text-headroom), `context_list` з `"resources": true`, що робити зі звітом застосування (з фази 51 PL_CTX без речення про читання файла обрізаної навички: його каже WholeText, [SP_CTX_02_82](#SP_CTX_02_82)) |
| Вступ сесії | після стискання хостом поруч з проханням відкрити навичку ([SP_CTX_02_86](./context_editor.stageadvice.sp.md#SP_CTX_02_86); до фази 51 — INTRO_TEXT) іде WholeText |

Межі навички (9 000 символів, опис ≤ 250) чинні; їх перевіряє `tests/skill-limits.sh`.

## 03. Validation Rules

### 03_05. Правила назви ресурсу  {#SP_CTX_03_05}

- ResourceName — об'єкт рівно з одним із полів `call`, `path`, `other`; `how` лише з `call`, `lines` лише з `path`; інше поле — RESOURCE_FORM.
- `call`, `path`, `other`, `how` — непорожні рядки після обрізання пробілів; `path` ≤ RESOURCE_PATH_MAX; `other` і `how` ≤ RESOURCE_HOW_MAX; довший — RESOURCE_FORM, не обрізання: слова агента мод не скорочує мовчки. `call` ≤ RESOURCE_CALL_MAX. Розрив рядка в `other` і `how` стає пробілом; у `path` — RESOURCE_FORM, як і шлях, що після Normal порожній.
- `lines` — `<a>-<b>`, цілі, 1 ≤ a ≤ b.
- `Normal(path, root)`: відносний шлях — від кореня проєкту; частини `.` і `..` зведено; та сама функція для входу `Read` і для назви агента, тож один файл має один ключ.
- `RangeOf(input)`: `offset` і `limit` входу `Read` дають `{ from: offset, to: offset + limit − 1 }`; лише `limit` — від рядка 1; лише `offset` понад 1 — `{ from: offset, to: TO_END }`; жодного чи `offset` 1 без `limit` — немає (увесь файл).
- Поле `resources` — список 1..RESOURCES_PER_CALL; не список, порожній чи довший — помилка всього поля, правки виклику чинні.
- Хто пише: лише основний агент через інструменти мода; людина й субагент реєстру не змінюють. Реєстр лежить лише у сховищі сесії; у контекст іде лише текст підказки, списку й відповіді на перегляд.

## 04. State Transitions

### 04_10. Життєвий цикл запису ресурсу  {#SP_CTX_04_10}

Стан запису реєстру не зберігається, а виводиться з рядків розмови ([SP_CTX_DEC_51](#SP_CTX_DEC_51)).

| Стан | Умова | Перехід |
|------|-------|---------|
| у контексті | InContext(E, рядки) | застосування забрало всі відповідні пари → «пішов», пункт списку цього застосування |
| пішов, у списку | ключ у `listed` | агент відкрив знову (той самий шлях чи виклик) → «у контексті», запис `reopen`; не відкрив — стан лишається, наступні списки застосувань про нього мовчать |
| без місця | `other`; файл, не читаний у сесії | у списку лише після стискання хостом і в передачі |
| знятий | `remove` | запису немає |

Навичка: «у контексті», поки є запис рядка хоста з її назвою; застосування, що забрало останній такий запис, називає її у своєму списку; новий рядок навички повертає її «в контекст». Підсумок хоста прибирає всі записи рядків хоста: навички названо у WholeText, далі мод про них мовчить до нового відкриття. Кінець сесії: реєстр іде зі сховищем сесії; передача переносить записи.

## 05. Verification  {#SP_CTX_RELOAD_05}

| Контракт | Випадок | Очікування | Test |
|----------|---------|------------|------|
| ResourceName | кожна форма; дві форми разом; зайве поле; порожній і задовгий текст; `lines` `0-3`, `5-2`, `a-b` | запис / RESOURCE_FORM з назвою поля | keep |
| AddResource | `call` на `Read` з проміжком і без; на інший інструмент; на `Skill`; на виклик мода; невідомий | `file` з `lines` / без; `call` з `digest`; RESOURCE_IS_SKILL; RESOURCE_OWN_CALL; RESOURCE_NO_CALL | |
| AddResource | той самий файл шляхом відносним і абсолютним; повтор | один запис, «already named» | keep |
| AddResource | реєстр повний; нечитний | RESOURCES_FULL; RESOURCES_UNREADABLE, правки виклику чинні | |
| `context_edit` | `resources` з правкою, яку відхилено; з помилкою в одному пункті | інші записи зроблено; правки не відхилено | |
| NameOf | кандидат `visual:picture-design` і тека `picture-design`; два кандидати з тією самою частиною; жодного | повна назва; новіший; назва теки | keep |
| ReloadHint | згортка з читанням правила, читанням файла, який агент потім змінив, малим читанням, читанням, повтореним поза правкою, викликом `Skill` | названо лише перше читання й навичку; приклад виклику розбирається як вхід `context_tag` | keep |
| ReloadHint | нічого з переліченого; понад HINT_READS_MAX читань | тексту немає; найважчі й «+k more» | |
| InContext, Matches | частина `10-40` і читання `1..100`, `20..30`, увесь файл; результат замінено текстом мода; результат з помилкою | так, ні, так; ні; ні | keep |
| ReloadList | застосування забрало єдине читання названого файла; одне з двох; рядок навички при другому, новішому | пункт; немає; немає | keep |
| ReloadList | понад RELOAD_MAX пунктів; пункт, що пішов минулим застосуванням | перші за вагою й «+more»; удруге не названо | |
| Звіт | звіт зі списком | блок останнім, після COMMAND_NOTE; речення про рядки хоста з назвою навички | |
| ReloadList | виняток в обчисленні | звіт без списку, застосування чинне | |
| WholeReload | спостерігач з двома навичками і двома записами; відхилений промпт; порожньо | текст з обома навичками й обома записами; `whole` лишається; `whole` не пишеться | |
| WholeReload | друге стискання до першого промпту, із записами й без | навички списку, що чекав, лишаються в `whole` | keep (regression) |
| Реєстр | відносний шлях у межах ліміту, з коренем проєкту — понад RESOURCE_PATH_MAX | RESOURCE_FORM, нічого не записано | у тесті ResourceName |
| Засів | передача документом з навичкою й записом | блок у кінці тексту документа; реєстр нової сесії | наживо L2 |
| Засів | передача з навичкою й записом | блок у звіті засіву; реєстр нової сесії з тими самими `id` | |
| ReloadJournal | список, потім `Read` того шляху; новий рядок навички | `reopen` раз на пункт; рядок телеметрії | |
| Реєстр | файл старої форми, зайве поле, дубль `id` | `unreadable`; наступний запис починає новий | |
| HostRowRecord | запис без `name` | читається; назва з теки | |

Invariant checks: підказка й список не змінюють ні черги, ні рядків, ні тегів; застосування без названих ресурсів і без рядків навичок дає звіт, дослівно рівний нинішньому; виклик `context_edit` без поля `resources` поводиться як досі; реєстр не росте понад MAX_RESOURCES; жоден текст мода не несе вмісту ресурсу.

Integration scenarios (наживо, sonnet, установлений мод; stream-json і термінал):
- **L1.** Сесія відкриває навичку проєкту викликом `Skill`, читає файл правил, називає його в `resources` згортки етапу. Очікування: відповідь `context_edit` несе підказку з навичкою; звіт застосування несе список з обома пунктами; агент відкриває їх; `Skill` дає повний текст (H3); журнал має `reload` і два `reopen`.
- **L2.** Передача (`context_handoff`) тієї сесії. Очікування: звіт засіву несе блок; `context_list` з `"resources": true` у новій сесії показує запис; `Skill` дає повний текст (H6).
- **P1.** Проба H5: навичка понад 20 000 символів, `/compact host`, перший промпт несе WholeText; `Skill` тієї навички — записати, що відповів хост, і за результатом уточнити речення WholeText.

## 06. Відкат  {#SP_CTX_RELOAD_06}

Повернення коду попередньої версії: файл `resources.json` стара версія не читає; поле `name` запису рядка хоста стара перевірка запису пропускає (вона дивиться лише відомі поля; перевірено за кодом до зміни), тож `hostrows.json` лишається читним. Журнал ефекту з записами `reload` чи `reopen` стара версія не читає (невідомий вид запису робить файл `unreadable`); записи журналу вона далі пропускає, доки файл не прибрано ([SP_CTX_01_19](./context_editor.records.sp.md#SP_CTX_01_19)) — перед відкатом прибрати ці записи з `journal.json` сесії або сам файл. Тексти порад повертаються з кодом. Інших даних до перенесення немає.

## Рішення

### DEC_50 — Як агент називає ресурс  {#SP_CTX_DEC_50}

> **Status:** resolved (agent)
> **Date:** 2026-12-25
> **Decision owner:** agent (spec-author)
> **Level:** specification

**Question:** Через що агент називає, знімає й переглядає ресурси?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — поле `resources` у `context_edit`, операція `resource` у `context_tag`, перегляд у `context_list` | нового інструмента немає; назва поруч із підсумком, який агент і так пише; окремий запис будь-коли |
| B — новий інструмент мода | ще одне визначення в кожному запиті; агент мусить згадати про окремий інструмент саме тоді, коли забуває |
| C — тег `resource` на парі читання | файл без читання й «інше» тегом не назвати; тег іде разом зі стиснутою парою |

**Decision:** A.

**Rationale:** Концепт вимагає обидва шляхи — у самій правці й окремим записом; наявні інструменти вже несуть списки поза контекстом, і їхні описи ростуть на кілька рядків замість нового визначення.

**Rejected because:** B коштує контексту в кожній сесії; C не покриває двох із чотирьох видів ресурсу.

### DEC_51 — Звідки мод знає, чи стоїть текст ресурсу в контексті  {#SP_CTX_DEC_51}

> **Status:** resolved (agent)
> **Date:** 2026-12-25
> **Decision owner:** agent (spec-author)
> **Level:** specification

**Question:** Зберігати місце тексту в записі чи виводити його з розмови?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — виводити: навичка — із записів рядків хоста з назвою, файл і виклик — з пар у рядках | нічого переносити після застосування, ремонту й відновлення сесії; навичкам не потрібен другий запис |
| B — зберігати ідентифікатори пар і рядків у записі | кожне застосування мусить переносити місця, як теги й нотатки; розбіжність після відновлення сесії |

**Decision:** A.

**Rationale:** Рядки застосування вже є на вході й виході обробника, а записи рядків хоста вже ведуть життєвий цикл навички; збережене місце дублювало б обидва й старіло б.

**Rejected because:** B додає ще один реєстр, який треба переносити, заради даних, що виводяться за один прохід.

### DEC_52 — Що несе список після стискання хостом  {#SP_CTX_DEC_52}

> **Status:** resolved
> **Date:** 2026-12-25
> **Decision owner:** developer
> **Level:** concept

**Question:** Чи просити агента відкривати навички знову після підсумку хоста?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — навички лише назвати й сказати, як дістати відсутню чи обрізану; повний список — для названого агентом | не дублює того, що хост повертає сам (H4) |
| B — готовий виклик на кожну навичку, як після застосування мода | після повернення хостом `Skill` тексту не дає (H5): рядки були б марні |

**Decision:** A (розробник, 2026-12-25: рішення міняє твердження концепту, тож після рецензії його винесено розробникові; він підтвердив A).

**Rationale:** Транскрипти показують, що хост повертає навички після власного підсумку майже завжди, а проба P1 — що виклик `Skill` після цього тексту не дає.

**Rejected because:** B дає рядки, виклики з яких нічого не повертають.

### DEC_53 — Чи перевіряє список файл на диску  {#SP_CTX_DEC_53}

> **Status:** resolved
> **Date:** 2026-12-25
> **Decision owner:** developer
> **Level:** concept

**Question:** Чи каже пункт списку, що файл змінився або зник після того, як його названо?

**Options considered:**
| Option | Consequence |
|--------|-------------|
| A — не перевіряти: пункт несе лише виклик | список рахується з рядків, без читань диска в обробнику компактизації; про зниклий файл скаже помилка `Read`, змінений дасть нинішній вміст |
| B — відбиток файла при назві й перевірка при списку | читання диска в обробнику чи окрема доставка списку поза звітом; користь — одне слово в пункті |

**Decision:** A (розробник, 2026-12-25: рішення міняє твердження концепту, тож після рецензії його винесено розробникові; він підтвердив A); рядки [C_CTX_07_04](./context_editor.reload.concept.md#C_CTX_07_04) про змінений і зниклий файл приведено до цього.

**Rationale:** Агентові потрібен нинішній вміст правила, а не той, що був; помилку читання він бачить сам.

**Rejected because:** B ускладнює точку фіксації застосування заради підказки, яку дає сам `Read`.

## Changelog

| Date | Change |
|------|--------|
| 2026-12-27 | 02_84 — START_MARK і INTRO_TEXT вилучено фазою 51 ([SP_CTX_02_86](./context_editor.stageadvice.sp.md#SP_CTX_02_86)): вимоги до навички названо за розділами |
| 2026-12-25 | Рецензія, раунд 2: реєстр переноситься й для сесії з самими навичками; передача документом перевіряє сесію; `path` з розривом рядка чи порожній — RESOURCE_FORM; RESOURCE_CALL_MAX; відкат — журнал стара версія пропускає |
| 2026-12-25 | Рецензія, раунд 1, і живі прогони: файл, названий цілим, тримає будь-яке його читання (код приведено до Matches); список, що чекає промпту, переживає друге стискання; ліміт шляху — для шляху з коренем; винятки списку (навичка, прибрана `drop` з `host`); передача документом несе реєстр і блок; H4, H5 за пробою P1 і новий текст WholeText (HOST_SKILL_KEEP прибрано); відкат — про журнал; DEC_52, DEC_53 — розробник, рівень концепту |
| 2026-12-25 | Створено: 01_34, 01_35, 02_78–02_84, 03_05, 04_10, перевірка, відкат, DEC_50–DEC_53 (задача `task_20261225_114033_reload-after-compact`) |
| 2026-12-25 | Уточнення з реалізації (рішення агента, рівень специфікації): блок списку стоїть останнім у звіті, після COMMAND_NOTE; описи `context_edit` і `context_tag` не змінено — поле й операцію описує схема; WholeText іде лише через DeliverReport; RangeOf для самого `limit` і частини «до кінця»; RESOURCES_UNREADABLE лише коли файл не вдалося відкласти; кандидати назв — із рядків `session.append`; повторне відкриття запису `call` бере вхід із рядків; відкат: поле `name` стара версія читає |
| 2026-12-28 | Рядок «Навичка, розділ про ресурси»: форми ResourceName словами, повні — у схемах інструментів (task_20261228_153305_text-headroom) |
