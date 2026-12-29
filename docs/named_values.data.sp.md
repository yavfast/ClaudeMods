# Specification: Іменовані значення (мод named-values) — тексти, константи, структури й навичка

> **Code:** SP_NVAL (дочірній файл набору)
> **Status:** active
> **Created:** 2026-12-13
> **Updated:** 2026-12-29
> **Umbrella:** [SP_NVAL](./named_values.sp.md)
>
> Тексти, константи, структури розбору й розв'язання та навичка мода (§01_08–§01_11) специфікації [SP_NVAL](./named_values.sp.md). Читати, коли змінюєте тексти моделі й людини чи межі (`hooks/texts.ts`), структури розбору й розв'язання (`refs.ts`, `resolve.ts`, `space.ts`, `mask.ts`) чи навичку (`skills/using-values/`).

## Contents

Розділи цього файлу:

- [01_08. Тексти](#SP_NVAL_01_08)
- [01_09. Константи](#SP_NVAL_01_09)
- [01_10. Структури розбору й розв'язання](#SP_NVAL_01_10)
- [01_11. Навичка мода](#SP_NVAL_01_11)

## 01. Data Structures — тексти, константи, структури й навичка

### 01_08. Тексти  {#SP_NVAL_01_08}

Тексти, які бачать модель і хост, — англійською, як тексти інших модів проєкту ([SP_NVAL_DEC_07](./named_values.sp.md#SP_NVAL_DEC_07)). `<…>` — підстановка; `<tool>` — повна назва інструмента `values`, як її дає хост, бо REFUSAL, CAPTURE_CARD, SPAWN_LINE, START_LIST і START_TAIL агент читає там, де виклику цього інструмента перед ними немає (правило проєкту STRUCT-08).

| Текст | Зміст |
|-------|-------|
| TOOL_DESCRIPTION | Named values: short names for paths, results and secrets, kept outside your context. Write ※name in any string field of any tool call (yours or a subagent's) and the mod replaces it with the value before the tool runs; your own text keeps the reference. Not expanded: an Agent call's prompt and description, a subagent's final report, Bash's description, this tool's input. A subagent sees a reference in its prompt as written and uses it in its own calls; the mod adds to that prompt the constants and templates with their content (up to 300 characters of a constant; for a longer text tell it op read, or give a file) and the other names. Forms: ※name (looks in SESSION, then PROJECT, then GLOBAL) · ※SPACE::name (SESSION, PROJECT, GLOBAL; RUNTIME holds the aliases named below, session_id, agent_id, date) · ※name@sh (one shell-quoted argument) · ※name«text» (text used when the name does not exist) · ※※ (a literal ※). Names: [A-Za-z_][A-Za-z0-9_]*. Command templates: a value with parameters (list and read show its help). Call one only in a Bash command, as ※name(param=value, …): parameters by name; a value is text (shell quotes work), a shell variable ("$f") or another value ※other, and it reaches the command as one argument. A wrong call is refused before it runs, with the template's help. Capture: put ※→name anywhere in a call's input; the call runs as usual and its result becomes SESSION value name instead of reaching you (hidden by default; ※→name@show keeps it readable; add @overwrite to replace a value another agent or the person wrote); you get a card with its size. Hidden values are masked: results, errors, subagent reports and messages show ※SPACE::name in their place. Not masked: transformed or derived text (base64, parts), values under 8 characters, old content of a deleted or replaced value once the mod reloads or its memory fills, a value from an environment variable or a command before this session used it. Ops: list (names, flags, previews), read (a visible value), write, delete, share (copy or move to PROJECT or GLOBAL), guide (the skill's documents). Agents may make a value hidden or read-only, never the reverse. Required protocol for aliases (constants): an alias says what a value means, to you and to the person reading your calls, and a command alias with its arguments is checked once, so its flags, argument order and quoting stay right. 1. Trigger: when you see a long file path, a command with its arguments, a complex identifier (UUID, hash, database ID), a URL or a repeated parameter that you will need more than once, first create a short alias for it, named by what it means (repo_dir, test_cmd): a value with readonly: true (no agent can change or delete it). 2. Use: in every later tool call pass ※alias instead of the full value; every other string field of every tool expands, a file path too: Bash ls ※project_root@sh/docs; Write file_path ※scratchpad/notes.md. 3. One source: never repeat a full long value in a tool call once it has an alias; the alias keeps every call the same. RUNTIME's project_root, scratchpad, git_root, transcripts_dir, memory_dir and skill_<name> (each installed skill's folder: skill_dev_flow for dev-flow) are aliases already, when the session has them. Pass a constant to a script in its run command (python3 ※scratchpad@sh/check.py ※project_root@sh): in a file you write a reference becomes the value, so a script takes its paths as arguments, a document keeps the real path, and a hidden value never goes into documentation. Before you start a subagent with its own work folder, write the folder as a constant and name it in the brief. An unknown name refuses the call before it runs. Before you first name, capture or hand over a value, open the skill named-values:using-values. If, having read it, you will not work by it, tell the person in your reply why and what would make you. |
| REFUSAL | `named-values: refused before running: <reasons>. List names with <tool> op=list; write ※※ for a literal ※.` — `<reasons>` через `; `, кожна причина називає RefText чи ім'я й код ([§02_04](./named_values.hooks.sp.md#SP_NVAL_02_04)), без вмісту: помилка Expand — `<raw>: <code>`, далі ` at <ref>`, коли `ref` є й відрізняється від `raw`, і ` (<reason>)`, коли причина є (`raw` порожній — `input`); відмова резервування — `※→<name>: <code>`, для `NV_FOREIGN` — ще ` (written by <owner>)`; збій хука до `next` — `internal error`. Коли Expand відмовив виклику шаблону чи голому посиланню на шаблон (`helps`, [refs §02_03](./named_values.refs.sp.md#SP_NVAL_02_03)), після тексту з нового рядка стоїть `Help:` і рядки TemplateHelp кожного такого шаблону раз, за порядком `helps` ([templates §02_18](./named_values.templates.sp.md#SP_NVAL_02_18)); довідка прихованого шаблону теж — вона видима ([templates §01_12](./named_values.templates.sp.md#SP_NVAL_01_12)) |
| CAPTURE_CARD | `named-values: captured the result into ※SESSION::<name> (<hidden\|visible>, <size> chars, <lines> lines[, truncated to <VALUE_MAX> chars]). Use ※<name> in later calls[; read it with <tool> op=read].` Порада `read` — лише для видимого значення: приховане `read` відмовляє (`NV_HIDDEN_READ`). Хост ставить перед ним «<called tool> ran, and a plugin withheld its result:», де `<called tool>` — назва інструмента, чий результат утримано ([SP_NVAL_DEC_02](./named_values.sp.md#SP_NVAL_DEC_02)) |
| CAPTURE_SKIPPED | `named-values: nothing was captured into ※<name>: <reason>.` — завжди в `{ deny }`: після відмови чи помилки виклику — за його замаскованим текстом, для надто короткого прихованого результату, для втраченого резервування (`reservation lost`, [§02_10](./named_values.storage.sp.md#SP_NVAL_02_10)) і для замка, якого StoreCapture не взяв (`locked`), — сам ([§02_04](./named_values.hooks.sp.md#SP_NVAL_02_04)) |
| ALLOW_REASON | `named-values rewrote this call's input (references, escapes or a capture mark)` — для кожного виклику, вхід якого мод змінив (DEC_02 концепту) |
| ALLOW_OWN_REASON | `named-values: its own tool values changes only the mod's value spaces` — для `write`, `delete` і `share` власного інструмента ([§02_06](./named_values.hooks.sp.md#SP_NVAL_02_06)) |
| RESULT_WITHHELD | `named-values: the call ran, but its result is withheld: masking failed` — збій маскування після виконання ([§02_04](./named_values.hooks.sp.md#SP_NVAL_02_04)) |
| REPORT_WITHHELD | `named-values: the subagent's report is withheld: masking failed` — збій маскування звіту субагента ([§02_07](./named_values.hooks.sp.md#SP_NVAL_02_07)) |
| DELIVERY_WITHHELD | `named-values: a delivery's text is withheld: masking failed` — збій маскування доставки ([§02_07](./named_values.hooks.sp.md#SP_NVAL_02_07)) |
| RESULT_AS_TEXT | `named-values: the call succeeded, but notes other hooks attached to its result held hidden values, and no hook may change those notes, so its result and the notes come here as text, masked. The result:` — перший рядок `{ deny }` результату без помилки, у записі `context` якого мод щось замаскував ([§02_05](./named_values.hooks.sp.md#SP_NVAL_02_05)) |
| NOTES_HEAD | `named-values: notes other hooks attached, masked:` — рядок перед нотатками хуків нижче в тексті `{ deny }`, який будує Mask ([§02_05](./named_values.hooks.sp.md#SP_NVAL_02_05)) |
| ERROR_NO_TEXT | `named-values: the call failed with no error text` — голова `{ deny }` помилки без тексту, у `context` якої мод щось замаскував ([§02_05](./named_values.hooks.sp.md#SP_NVAL_02_05)) |
| LIST_TAIL | `+<N> more: narrow the list with prefix` — останній рядок переліку понад LIST_MAX ([§02_08](./named_values.tool.sp.md#SP_NVAL_02_08)) |
| NO_VALUES | `no values` — перелік без жодного рядка ([§02_08](./named_values.tool.sp.md#SP_NVAL_02_08)) |
| READ_CUT | `[cut at <READ_MAX> chars: <size> chars, <lines> lines in all; read parts with lines or search]` — після обрізаної відповіді `read` |
| SEARCH_MORE | `[+<N> more matching lines: narrow the search or use lines]` — після SEARCH_MAX рядків пошуку |
| NO_MATCH | `no line contains the text` — пошук без жодного рядка |
| VALUES_ERROR | `named-values: <op> refused: <code>[ (<деталь>)]; <порада>.` — відмова інструмента `values`: код і порада — за таблицею помилок §02_08 (порада — англійською, з межами, що їх називає код); деталь — причина BUILTIN_ABSENT для `read` вбудованої константи, якої хост не дав; власник (`written by <owner>`), файл і рядок, поле, ім'я, як його надіслано (до 64 символів, для `NV_BAD_NAME` і `NV_RESERVED`), кількість рядків значення (`lines` за кінцем), `share into the same space` чи розмір файлу простору (`space file over FILE_MAX bytes` — NV_TOO_BIG від WriteEntry), ніколи не вміст |
| VALUES_FAILED | `named-values: <op> failed: internal error; try again.` — збій порту інструмента `values`; причина — лише в рядку налагодження |
| GUIDE_FAILED | `named-values: guide failed: <topic>.md of the skill is missing or unreadable; the other ops work.` — документа навички немає чи він не читається ([§01_11](#SP_NVAL_01_11)); причина й шлях — лише в рядку налагодження |
| SPAWN_LINE | `Named values: ※name in any string field of any tool input (commands, file paths, file contents; not an Agent call's prompt or your final report) is replaced with its value outside your context (※SPACE::name; ※name@sh for one shell argument); list and read them with <tool>. Your final report goes as you write it: quote ※name there as is, not doubled (a SendMessage text does expand). Constants — write the reference instead of the path or command, and pass a constant to a script in its run command: <константа>, …. When a long path, a command with its arguments, an identifier (UUID, hash, database ID), a URL or a parameter will be needed more than once, first write it as a readonly alias named by what it means and pass ※alias from then on. Other values: <RefText без маркера>[ (hidden)], …. The skill named-values:using-values tells how to use them.` — константа — CONSTANT_ROW без примітки й затінення: спершу вбудовані константи, тоді значення з `readonly` просторів `SESSION`, `PROJECT`, `GLOBAL` ([storage §02_14](./named_values.storage.sp.md#SP_NVAL_02_14)); Other values — решта імен без затінених, вбудованих і констант, без жодного — `Other values: none.`; шаблони команд (з правом RO чи RW, видимі й приховані) — частина між константами й Other values: `Command templates — call one in a Bash command as ※name(param=value, …):`, далі рядки TemplateRow кожного шаблону без затінення ([templates §02_18](./named_values.templates.sp.md#SP_NVAL_02_18)), кожен з нового рядка; Other values — без шаблонів; позиції всіх частин разом — до SPAWN_NAMES_MAX і до SPAWN_LINE_MAX символів рядка: частина, на якій межа обірвала перелік, закінчується `, +<N> more` (N — усі непоказані позиції), і наступної частини немає ([hooks §02_07](./named_values.hooks.sp.md#SP_NVAL_02_07)); `<tool>` — повна назва інструмента `values` |
| START_LIST | `named-values: constants and values saved for this project (PROJECT) and for all sessions (GLOBAL). Write a constant's reference instead of its path or command in any tool field (※name@sh for one shell argument; a file path takes ※name as is); <tool> op=list gives the current list, op=read a visible value:` — перший рядок переліку на початку сесії ([hooks §02_12](./named_values.hooks.sp.md#SP_NVAL_02_12)); далі — рядки констант (CONSTANT_ROW), шаблонів команд (TemplateRow з затіненням, [templates §02_18](./named_values.templates.sp.md#SP_NVAL_02_18)) і рядки інших значень, як їх формує `list` ([§02_08](./named_values.tool.sp.md#SP_NVAL_02_08)), кожен з нового рядка; `<tool>` — повна назва інструмента `values` |
| START_TAIL | `+<N> more: <tool> op=list` — останній рядок переліку на початку сесії, коли решта рядків не вмістилася в START_LIST_MAX |
| CONSTANT_ROW | `<RefText> = <вміст>[  — <note>][  (shadowed by <SPACE>)]` — рядок константи в переліку на початку сесії і позиція в рядку субагента (там — без примітки й затінення) ([storage §02_14](./named_values.storage.sp.md#SP_NVAL_02_14)): `<вміст>` — вміст видимої константи рядком JSON (у лапках, з екрануванням) до CONSTANT_SHOW_MAX символів, довший — обрізаний, і за лапками стоїть CARD_MORE; прихована константа (і з джерелом теж) — `(hidden)` замість ` = <вміст>`, видима константа людини з джерелом — `(<env\|command> source)`, бо перелік джерел не запускає |
| BUILTIN_ABSENT | причина відмови для вбудованої константи, якої хост чи диск не дав ([storage §01_06](./named_values.storage.sp.md#SP_NVAL_01_06)): `scratchpad` — `this session has no scratchpad folder`; `git_root` — `this session is not in a git repository`; `transcripts_dir` і `memory_dir`, коли хост не дав шляху транскрипту, — `this session keeps no transcript on this machine`; `memory_dir`, коли теки пам'яті немає, — `this project has no memory folder`; ім'я з префіксом SKILL_PREFIX, якого не дає жодна тека навички і якого немає в просторах, — `no skill folder gives this name` (у коді — окрема константа SKILL_ABSENT); у відмові розгортання — після коду в дужках (`※scratchpad: NV_UNKNOWN_NAME (this session has no scratchpad folder)`), у відповіді `values op=read` — деталь `NV_NOT_FOUND` |
| CONSTANT_HINT | `named-values: this command spells out the content of <refs>; write the reference there next time (※name@sh for a path as one shell argument): the mod puts the content back before the command runs.` — нагадування після команди Bash, що містить буквально вміст константи ([hooks §02_13](./named_values.hooks.sp.md#SP_NVAL_02_13)); `<refs>` — RefText до HINT_NAMES_MAX констант через `, `, без вмісту |
| CARD_NOTE | `note: <note>` — рядок примітки в картці виклику `values` ([§02_11](./named_values.tool.sp.md#SP_NVAL_02_11)) |
| CARD_HIDDEN | `hidden, <n> chars` — у картці замість вмісту прихованого значення; `<n>` — розмір із відповіді `written` |
| CARD_PARAMS | `params: <підпис>` — рядок параметрів у картці запису шаблону: підпис TemplateHelp без імені й примітки ([tool §02_11](./named_values.tool.sp.md#SP_NVAL_02_11), [templates §02_18](./named_values.templates.sp.md#SP_NVAL_02_18)) |
| TEMPLATE_LOG_HEAD | `<raw> runs:` — перший рядок команди шаблону; `<raw>` — виклик, як його написав агент ([templates §02_19](./named_values.templates.sp.md#SP_NVAL_02_19)) |
| TEMPLATE_LOG_BIND | `  (sh runs the body below; each value is one argument)` — позначка перевірки в рядку команди шаблону ([C_NVAL_DEC_23](./named_values.concept.md#C_NVAL_DEC_23) L1), на місці прологу: мод перевірив виклик і передає кожне значення одним аргументом |
| CARD_MORE | `… <n> more chars` — у картці після обрізаного вмісту і в CONSTANT_ROW після обрізаного вмісту константи |

### 01_09. Константи  {#SP_NVAL_01_09}

| Константа | Значення | Що обмежує |
|-----------|----------|------------|
| MARK | `※` (U+203B) | маркер посилання |
| SPACES | `SESSION`, `PROJECT`, `GLOBAL`, `RUNTIME` | назви просторів; зарезервовані імена |
| BUILTINS | `project_root`, `scratchpad`, `git_root`, `transcripts_dir`, `memory_dir`, `session_id`, `agent_id`, `date` | вбудовані імена; зарезервовані, і тоді, коли хост значення не дав ([storage §01_06](./named_values.storage.sp.md#SP_NVAL_01_06)) |
| BUILTIN_CONSTANTS | `project_root`, `scratchpad`, `git_root`, `transcripts_dir`, `memory_dir`, тоді імена тек навичок (SkillFolder) за абеткою | вбудовані константи в цьому порядку: перелік на початку сесії, рядок субагента й нагадування показують їх із вмістом ([storage §02_14](./named_values.storage.sp.md#SP_NVAL_02_14), [SP_NVAL_DEC_15](./named_values.sp.md#SP_NVAL_DEC_15)) |
| SKILL_PREFIX | `skill_` | префікс імен вбудованих констант тек навичок; зарезервований цілком: нове ім'я значення не починається з нього в жодному просторі, хоч би навички з таким іменем не було ([storage §01_06](./named_values.storage.sp.md#SP_NVAL_01_06), [C_NVAL_DEC_21](./named_values.concept.md#C_NVAL_DEC_21)) |
| SKILL_FILE | `SKILL.md` | файл, з яким тека стає текою навички ([storage §02_15](./named_values.storage.sp.md#SP_NVAL_02_15)) |
| MEMORY_FOLDER | `memory` | підтека теки транскриптів проєкту, що дає `memory_dir` |
| NAME_MAX | 64 | довжина імені |
| DEPTH_MAX | 4 | найбільша глибина вкладеного посилання: посилання у вході виклику — глибина 0, посилання у вмісті значення глибини d — глибина d + 1 ([§02_03](./named_values.refs.sp.md#SP_NVAL_02_03)) |
| EXPAND_REFS_MAX | 10 000 | посилань, які Expand вставляє на один виклик, на будь-якій глибині, разом із тими, що дали запасний вміст ([§02_03](./named_values.refs.sp.md#SP_NVAL_02_03), [SP_NVAL_DEC_10](./named_values.sp.md#SP_NVAL_DEC_10)) |
| EXPAND_CHARS_MAX | 4 194 304 | символів роботи Expand на один виклик: розібрані (рядкові поля входу, що містять `※`, і вміст кожного значення — раз на виклик) і дописані до рядка на будь-якій глибині ([§02_03](./named_values.refs.sp.md#SP_NVAL_02_03), [SP_NVAL_DEC_10](./named_values.sp.md#SP_NVAL_DEC_10)) |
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
| SPAWN_LINE_MAX | 4000 | символів рядка субагента; позиції понад межу — кількістю ([hooks §02_07](./named_values.hooks.sp.md#SP_NVAL_02_07), [SP_NVAL_DEC_14](./named_values.sp.md#SP_NVAL_DEC_14)) |
| START_LIST_MAX | 4000 | символів переліку на початку сесії — START_LIST і рядки разом; рядок START_TAIL іде понад межу ([hooks §02_12](./named_values.hooks.sp.md#SP_NVAL_02_12), [SP_NVAL_DEC_13](./named_values.sp.md#SP_NVAL_DEC_13)) |
| CONSTANT_SHOW_MAX | 300 | символів вмісту однієї константи в CONSTANT_ROW; довший — обрізаний ([SP_NVAL_DEC_14](./named_values.sp.md#SP_NVAL_DEC_14)) |
| PARAMS_MAX | 20 | параметрів одного шаблону команди ([templates §01_12](./named_values.templates.sp.md#SP_NVAL_01_12)) |
| PARAM_TEXT_MAX | 500 | символів опису й типового значення параметра — один рядок, як примітка |
| CALL_AT_MAX | 16 | символів входу після місця помилки в причині `expected name=value at "…"` ([templates §01_13](./named_values.templates.sp.md#SP_NVAL_01_13)) |
| LOG_VALUE_MAX | 200 | символів значення в рядку команди шаблону; довше — обрізане ([templates §02_19](./named_values.templates.sp.md#SP_NVAL_02_19), [SP_NVAL_DEC_19](./named_values.sp.md#SP_NVAL_DEC_19)) |
| LOG_BODY_LINES_MAX | 20 | рядків тіла в рядку команди шаблону; решта — кількістю |
| SHELL_PROGRAM | `sh` | оболонка, що виконує тіло шаблону: системна `sh` за PATH зовнішньої оболонки ([templates §02_17](./named_values.templates.sp.md#SP_NVAL_02_17), [C_NVAL_DEC_22](./named_values.concept.md#C_NVAL_DEC_22)) |
| HINT_MIN | 12 | найкоротший вміст константи, про який мод нагадує ([hooks §02_13](./named_values.hooks.sp.md#SP_NVAL_02_13)) |
| HINT_NAMES_MAX | 3 | констант в одному нагадуванні |
| HINT_REPEAT_MAX | 3 | нагадувань про одну константу одному агентові сесії, поки модуль мода завантажено |
| HINT_COMMAND_MAX | 20 000 | символів команди, яку мод ще перевіряє на буквальний вміст констант |
| SOURCE_TIMEOUT_MS | 10 000 | команда-джерело прихованого значення |
| FAILED_RETRY_MS | 60 000 | мс, після яких побудова множини маскування знову запускає джерело, що в ній не відповіло ([§01_10](#SP_NVAL_01_10), `failed`) |
| LOCK_WAIT_MS | 3000 | очікування замка файлу простору |
| LOCK_STALE_MS | 10 000 | вік замка, який вважається покинутим |
| SESSION_KEEP_DAYS | 30 | днів без змін, після яких теку сесії прибирають |
| KEY_MAX | 120 | довжина RootKey |
| TOOL_NAME | `values` | назва інструмента мода |
| DESCRIPTION_MAX | 4096 | одиниць UTF-16 TOOL_DESCRIPTION: довшого опису модель не бачить, хост передає лише його початок (plugin-hooks 14) |
| SKILL_NAME | `using-values` | тека й ім'я навички мода; хост показує її як `named-values:using-values` ([§01_11](#SP_NVAL_01_11)) |
| SKILL_DESC_MAX | 250 | символів опису навички, який хост завжди показує в переліку навичок |
| SKILL_MAX | 4000 | символів файлу `SKILL.md`: загальний короткий опис ([SP_NVAL_DEC_11](./named_values.sp.md#SP_NVAL_DEC_11)) |
| GUIDE_TOPICS | `scenarios`, `reference`, `templates` | теми операції `guide`; документи `<тема>.md` теки навички ([SP_NVAL_DEC_20](./named_values.sp.md#SP_NVAL_DEC_20)) |
| GUIDE_MAX | 7900 | символів одного документа навички: менше за SUB_CUT_AT (8000), з якого context-editor ріже результат субагента ([SP_NVAL_DEC_11](./named_values.sp.md#SP_NVAL_DEC_11)) |
| CARD_VALUE_MAX | 600 | символів вмісту видимого значення в картці виклику `values` ([§02_11](./named_values.tool.sp.md#SP_NVAL_02_11)); розгорнута картка — READ_MAX |
| CARD_LINES_MAX | 10 | рядків вмісту в картці виклику `values`; розгорнута картка — без межі рядків |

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
| `ref` | args | Arg[] \| null | список параметрів виклику шаблону ([templates §01_12](./named_values.templates.sp.md#SP_NVAL_01_12)); null — посилання без списку |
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
| reason | string \| null | причина джерела, файлу (назва файлу й рядок), межі роботи (`expansion over limit`) чи вбудованої константи, якої хост не дав (BUILTIN_ABSENT), без вмісту й без виводу команди |

**ResolveContext** — те, що бачить одна операція (виклик інструмента чи операція `values`): поля операції (`session`, `root`, `scratchpad`, `gitRoot`, `transcriptsDir`, `memoryDir`, `agent`, `snapshots`) і посилання на пам'ять процесу (`sources`, `failed`, `used`, `retired`, `skills`), спільну для всіх операцій процесу. Пам'ять процесу — пам'ять модуля мода в процесі хоста: її скидає і кінець процесу, і перезавантаження модуля. Після скидання `sources` читаються наново, а `used` відновлюється з `space.json.used`; відкладені додавання `used`, ще не записані у файл, губляться разом із пам'яттю, тож вміст таких значень не маскується, доки сесія не розв'яже їх знову; `retired` не відновлюється — старий вміст видалених і замінених прихованих значень після цього не маскується: сховище, що переживає перезавантаження модуля, довше тримало б секрети на диску (тека сесії чи `$.store` хоста) або відкривало б їх кожному плагіну (`$.state` хоста) — відхилений варіант C [SP_NVAL_DEC_09](./named_values.sp.md#SP_NVAL_DEC_09). Поля ResolveContext:

| Field | Type | Description |
|-------|------|-------------|
| session | string | id сесії |
| root | string | корінь проєкту сесії |
| scratchpad | string \| null | тека scratchpad сесії (`$.session.info().scratchpadDir`); null — хост її не дав; читається раз на операцію, коли знадобилася ([storage §01_06](./named_values.storage.sp.md#SP_NVAL_01_06)) |
| gitRoot | string \| null | корінь робочої копії git, у якій лежить корінь проєкту (`$.vcs.detect({ path: root })` з коренем проєкту операції, `vcs` = `git`; порт HostInfo `workingCopy(path)`; не `$.session.repo()`, що йде за `cd` оболонки, plugin-hooks 186); null — корінь проєкту поза репозиторієм git; читається раз на операцію, коли знадобився |
| transcriptsDir | string \| null | тека транскриптів проєкту — тека файлу `$.session.info().transcriptPath`: це транскрипт головної розмови й у події субагента (типи хоста 2.1.339, SessionInfo); null — шлях порожній (сесія не тримає транскрипту на цій машині); читається раз на операцію, коли знадобилася ([storage §01_06](./named_values.storage.sp.md#SP_NVAL_01_06)) |
| memoryDir | string \| null | `<transcriptsDir>/MEMORY_FOLDER`, коли це тека (`$.fs.stat`, `kind` = `dir`); null — немає `transcriptsDir` чи теки; читається раз на операцію, коли знадобилася |
| agent | string | агент виклику: `main` чи id субагента |
| snapshots | map SPACES → `{entries: map name → NamedValue}` \| `{unreadable: {file, line, reason}}` | знімки файлів просторів, узяті один раз на операцію ([§02_02](./named_values.storage.sp.md#SP_NVAL_02_02)); множина маскування результату виклику, побудована після виконання інструмента, бере знімки наново — ті самі сесія й корінь ([§02_05](./named_values.hooks.sp.md#SP_NVAL_02_05)) |
| sources | map (space, name) → (source, string) | вміст джерел у пам'яті процесу, один запис на значення; `source` — `env:<NAME>` чи argv команди: змінене людиною джерело читається наново й замінює запис, а старий прихований вміст іде в `retired`; запис значення, якому читаний знімок уже не дає джерела (значення зникло чи тепер має `value`), вилучається при наступній побудові множини маскування, а нечитаний простір свої записи лишає; записів не більше, ніж значень у двох файлах людини (≤ 2 × VALUES_MAX) |
| failed | map RefText → (запис файлу людини, час збою) | приховане значення людини з `used`, чиє джерело не відповіло в побудові множини маскування, і час збою: наступні побудови не запускають його, доки файл людини тримає той самий запис (змінений файл розбирається наново, і запис стає новим) і не минуло FAILED_RETRY_MS; розв'язання виклику джерело запускає, як завжди, і його вдалий вивід побудова бере з `sources`; поки джерело не відповідає, його вміст не маскується (після перезапуску процесу чи перезавантаження модуля `sources` порожні) — межа маскування, не довша за FAILED_RETRY_MS після того, як джерело знову відповідає; запис виходить, коли джерело відповіло чи посилання вже немає в `used`; записів не більше, ніж у `used` ([§02_05](./named_values.hooks.sp.md#SP_NVAL_02_05)) |
| used | set of RefText | приховані значення людини, розв'язані в цьому процесі, і копії, які `share` додав у `used` ([§02_08](./named_values.tool.sp.md#SP_NVAL_02_08)) (для Mask значень із джерелом: приховане `value = …` Mask бере з файлу людини й без `used`, [DEC_03](./named_values.sp.md#SP_NVAL_DEC_03)), з відкладеними змінами — додаваннями й вилученнями, ще не записаними в `space.json.used` ([§02_10](./named_values.storage.sp.md#SP_NVAL_02_10)) |
| retired | list of (content, RefText), від найстарішого | останній вміст прихованих значень будь-якого простору, які процес бачив і які потім видалено чи замінено ([§04_01](./named_values.sp.md#SP_NVAL_04_01)); тримається, поки модуль мода завантажено, — до кінця процесу чи перезавантаження модуля (для Mask); однаковий вміст — один запис із найновішим RefText, який стає найновішим і за порядком витіснення; понад RETIRED_MAX записів чи RETIRED_CHARS_MAX символів найстаріші записи виходять, і їхній вміст більше не маскується ([SP_NVAL_DEC_09](./named_values.sp.md#SP_NVAL_DEC_09)); запис, чиє значення (той самий RefText) новий знімок має видимим із тим самим вмістом, вилучається при наступній побудові множини маскування, бо видимі значення мод не маскує |
| skills | map (тека навичок людини, корінь) → SkillFolder[] | теки навичок, які знайшов FindSkills ([storage §02_15](./named_values.storage.sp.md#SP_NVAL_02_15)): один пошук на пару тек за процес; операції, що прийшли під час пошуку, чекають того самого результату; скидання пам'яті процесу (кінець процесу, перезавантаження модуля) шукає наново |

**SkillFolder** — тека навички, що дає вбудовану константу ([storage §02_15](./named_values.storage.sp.md#SP_NVAL_02_15)):

| Field | Type | Description |
|-------|------|-------------|
| name | string | SKILL_PREFIX і ім'я теки, у якому кожен символ поза `[A-Za-z0-9_]` замінено на `_` (`dev-flow` → `skill_dev_flow`); ≤ NAME_MAX |
| folder | string | абсолютний шлях `<тека навичок>/<ім'я теки>` без `/` у кінці; символьне посилання не розкривається |
| scope | `person` \| `project` | чия тека навичок дала ім'я |

**Constant** — константа чи шаблон команди (з правом RO чи RW), які мод показує з вмістом ([storage §02_14](./named_values.storage.sp.md#SP_NVAL_02_14)):

| Field | Type | Description |
|-------|------|-------------|
| ref | string | RefText (`※RUNTIME::project_root`, `※PROJECT::repo_dir`) |
| builtin | bool | вбудована константа |
| content | string \| null | вміст видимої константи; null — прихована чи з джерелом |
| source | `env` \| `command` \| null | джерело константи людини, яке перелік не запускає |
| note | string | примітка; у вбудованої — порожня |
| shadowedBy | SPACES \| null | простір, чиє значення з тим самим іменем діє замість неї (`RUNTIME` — для імені, яке стало вбудованим) |
| params | Param[] | параметри шаблону команди ([templates §01_12](./named_values.templates.sp.md#SP_NVAL_01_12)); порожньо — константа; у шаблону `content` — тіло, null — прихований шаблон |

### 01_11. Навичка мода  {#SP_NVAL_01_11}

Навичка `named-values:using-values` ([3.9 концепту](./named_values.mechanisms.concept.md#C_NVAL_03_09), [C_NVAL_DEC_15](./named_values.concept.md#C_NVAL_DEC_15)) — файли теки `mods/named-values/skills/<SKILL_NAME>/`. Хост знаходить навичку сам у теці `skills/` плагіна, показує її опис у переліку навичок як `named-values:<SKILL_NAME>`, а текст `SKILL.md` віддає, коли агент відкриває навичку. Документи навички віддає операція `guide` інструмента `values` ([tool §02_08](./named_values.tool.sp.md#SP_NVAL_02_08)).

| Файл | Зміст | Межа |
|------|-------|------|
| `SKILL.md` | frontmatter: `name: <SKILL_NAME>`, `description:` — один рядок: коли відкривати навичку (перед першим іменуванням, захопленням чи передачею значення) і що в ній. Тіло — загальний короткий опис: що дають іменовані значення агентові в роботі з власним контекстом (назви понять і значень, проміжні результати поза контекстом, передача субагентам за іменем, секрет без показу); як почати (`values` з `op: list`; значення проєкту й глобальні вже стоять у переліку на початку сесії); коротко — що назвати, коли захоплювати, що передавати субагентові; константи — навіщо (ім'я за змістом, зрозуміле агентові й людині; команда з аргументами без помилок у прапорцях і лапках) і обов'язковий протокол аліасів: довгий шлях, команда з аргументами, складний ідентифікатор (UUID, хеш, ідентифікатор бази даних), адреса чи параметр, що знадобиться більше одного разу, — спершу короткий аліас з іменем за змістом, значення з `readonly: true`, далі посилання в будь-якому полі виклику, шлях файлу теж, і жодного повного значення, коли аліас уже є; вбудовані константи `project_root`, `scratchpad`, `git_root`, `transcripts_dir`, `memory_dir` і `skill_<ім'я>` для кожної теки навички (`skill_dev_flow`); скриптові константу передає команда запуску, документ тримає справжній шлях, приховане значення — ніколи в документацію; робочу теку субагента — константою перед запуском і в брифі ([3.10 концепту](./named_values.mechanisms.concept.md#C_NVAL_03_10)); граматику дає опис інструмента; документи — `values` з `op: guide` і `topic` | опис ≤ SKILL_DESC_MAX символів; файл ≤ SKILL_MAX |
| `scenarios.md` | сценарії, кожен — мета, кроки викликами, що бачить агент; на початку — вказівка на тему `templates`; назвати значення, яке повторюється; тримати великий результат поза контекстом (захоплення, читання частинами, вжиток далі за іменем); передати значення субагентові й отримати результат за іменем; користуватися секретом, не бачачи його; зберегти факт для наступних сесій (`share` у `PROJECT` чи `GLOBAL`); визначити константу для шляху й для команди з параметрами (ім'я за змістом; шлях — з `@sh`, команда з аргументами — без нього, зокрема безпечна форма команди; константа проєкту — `space: PROJECT`; хибна константа — нове ім'я; вбудовані константи вже є); скрипт бере шляхи аргументами, а команда запуску передає константи (документ тримає справжній шлях; посилання у вміст файлу — лише в конфігурацію чи `.env`, файл отримує значення; `※※` лишає посилання текстом; приховане — лише у файл, призначений для секрету); робоча тека субагента — константою; відмова виклику і що робити (невідоме ім'я, чуже значення, зайняте захоплення, джерело, яке не відповіло) | ≤ GUIDE_MAX |
| `reference.md` | довідник: форми посилань і захоплення, серед них рядок виклику шаблону з вказівкою на тему `templates`; простори, затінення, вбудовані значення `RUNTIME` і вбудовані константи; операції інструмента з їхніми входами; права (видимість, RO, власник, позначка перезапису), константа — значення з RO з іменем за змістом; посилання у файлах, які пише агент (правила для скрипта, документа й секрету — вказівкою на `scenarios`); перелік на початку сесії з константами; нагадування про буквальний вміст константи в команді Bash; маскування і його межі; що бачить людина (діалоги, файли просторів); коди, з якими мод відмовляє виклику, і що робити з кожним, `NV_BAD_CALL` теж; коди, які дає лише сам інструмент (`NV_BAD_OP`, `NV_BAD_PARAMS`, `NV_NOT_FOUND`, `NV_HIDDEN_READ`), пояснює його відмова | ≤ GUIDE_MAX |
| `templates.md` | шаблони команд ([SP_NVAL_DEC_20](./named_values.sp.md#SP_NVAL_DEC_20)): що таке шаблон (`params`, примітка, тіло POSIX, довідка в `list`, `read`, переліках); виклик (де стоїть, параметри, види значень, як виконується); перевірки до виконання — відмови `NV_BAD_CALL` з довідкою після `Help:` і що робити; сценарії: виклик з довідки, у циклі, значення-посилання, виправити виклик за відмовою, записати шаблон на прохання людини (`params`, примітка, тіло, яке читає параметри в лапках і ставить `--` перед значеннями з дефісом, право RO; `NV_BAD_PARAMS`); що бачить людина — рядок команди шаблону, діалог правила `ask`, правило заборони | ≤ GUIDE_MAX |

Тексти навички — англійською ([SP_NVAL_DEC_07](./named_values.sp.md#SP_NVAL_DEC_07)). Тести мода файлів не читають (`claude plugin test` запускає їх без файлової системи), тож навичку перевіряє скрипт `mods/named-values/tests/skill-check.sh`:

- ім'я у frontmatter і назва теки — SKILL_NAME з `hooks/texts.ts`;
- опис непорожній і не довший за SKILL_DESC_MAX символів; `SKILL.md` не довший за SKILL_MAX; кожен документ GUIDE_TOPICS є і не довший за GUIDE_MAX;
- `SKILL.md` і кожен документ називають інструмент повною назвою OWN_TOOL (`mcp__named-values__values`) у кожному прикладі виклику: агент читає навичку там, де виклику інструмента перед нею немає (правило STRUCT-08 для текстів хуків, тут — за тією самою причиною); скрипт перевіряє, що кожен файл навички містить OWN_TOOL;
- кожне слово `NV_…` у файлах навички — код ERROR_CODES; кожне уточнення `@<слово>` одразу після посилання — з MODIFIERS, а одразу після позначки захоплення — з CAPTURE_MODIFIERS (граматика [refs §01_05](./named_values.refs.sp.md#SP_NVAL_01_05) лишає інше уточнення буквальним текстом); кожна назва перед `::` у посиланні — з SPACES; `reference.md` називає кожну операцію OPS, а `SKILL.md` — кожну тему GUIDE_TOPICS;
- `SKILL.md` і `reference.md` називають кожне ім'я BUILTIN_CONSTANTS і `skill_<ім'я>`;
- `templates.md` називає `NV_BAD_CALL`, `NV_BAD_PARAMS`, `Help:` і поле `"params"`.

Скрипт друкує лічбу символів і повертає ненульовий код на будь-якому порушенні.

## Changelog

| Date | Change |
|------|--------|
| 2026-12-13 | Структурна подія: файл створено поділом парасольки SP_NVAL — §01_08–§01_11 дослівно, якорі без змін ([PL_NVAL_DEC_06](./named_values.plan.md#PL_NVAL_DEC_06)) |
| 2026-12-13 | Картка виклику `values` ([C_NVAL_DEC_17](./named_values.concept.md#C_NVAL_DEC_17)): §01_08 CARD_NOTE, CARD_HIDDEN, CARD_MORE; §01_09 CARD_VALUE_MAX, CARD_LINES_MAX |
| 2026-12-13 | Фаза 10 PL_NVAL ([C_NVAL_DEC_18](./named_values.concept.md#C_NVAL_DEC_18), [C_NVAL_DEC_19](./named_values.concept.md#C_NVAL_DEC_19), розробник): §01_08 — речення про константи в TOOL_DESCRIPTION і SPAWN_LINE, START_LIST, START_TAIL; §01_09 — START_LIST_MAX; §01_11 — константи й перелік на початку сесії в навичці |
| 2026-12-13 | Рецензія фаз 9–10, раунд 1: `<tool>` — і в START_LIST та START_TAIL (P5) |
| 2026-12-13 | Вбудовані константи з вмістом і нагадування ([C_NVAL_DEC_20](./named_values.concept.md#C_NVAL_DEC_20)): §01_08 — TOOL_DESCRIPTION (вбудовані константи, шлях файлу, команда запуску скрипта, тека субагента), SPAWN_LINE і START_LIST з константами, CONSTANT_ROW, CONSTANT_HINT; §01_09 — BUILTINS із `scratchpad` і `git_root`, BUILTIN_CONSTANTS, SPAWN_LINE_MAX, CONSTANT_SHOW_MAX, HINT_*; §01_10 — `scratchpad`, `gitRoot` ResolveContext і Constant; §01_11 — навичка |
| 2026-12-13 | TOOL_DESCRIPTION і SPAWN_LINE — навіщо аліас і ім'я за змістом, тригер «команда з аргументами» (TD_20261213_150346_alias-semantics); TOOL_DESCRIPTION — 3 230 символів; §01_11 — те саме в рядках навички |
| 2026-12-13 | TOOL_DESCRIPTION, крок 3 протоколу — «One source» замість «Keep context lean» (розробник: ««Одне джерело» (Рекомендовано)»; мета мода — не економія токенів); 3 230 символів |
| 2026-12-13 | CONSTANT_ROW: прихована константа з джерелом — `(hidden)` |
| 2026-12-13 | §01_08: рядок BUILTIN_ABSENT (живий прогін фази 11) |
| 2026-12-13 | рецензія фази 11, раунд 1: §01_10 Error.reason і VALUES_ERROR — причина BUILTIN_ABSENT (S5); gitRoot — від робочої копії кореня проєкту (S10) |
| 2026-12-13 | Рецензія фази 11, раунд 2 (N1): HostInfo `workingCopy(path)`, корінь проєкту від операції |
| 2026-12-14 | C_NVAL_DEC_21: §01_08 — TOOL_DESCRIPTION (RUNTIME і готові аліаси), BUILTIN_ABSENT (три причини); §01_09 — BUILTINS, BUILTIN_CONSTANTS, SKILL_PREFIX, SKILL_FILE, MEMORY_FOLDER; §01_10 — `transcriptsDir`, `memoryDir`, `skills`, структура SkillFolder; §01_11 — вбудовані константи в SKILL.md |
| 2026-12-14 | Рецензія фази 12, раунд 1: §01_08 — причина для імені з SKILL_PREFIX названа константою SKILL_ABSENT; §01_11 — перевірка вбудованих констант у `skill-check.sh` |
| 2026-12-17 | Тема навички `templates` ([SP_NVAL_DEC_20](./named_values.sp.md#SP_NVAL_DEC_20), розробник): §01_08 — тема в TOOL_DESCRIPTION; §01_11 — документ `templates.md`, вказівки в `scenarios.md` і `reference.md`, перевірка скрипта |
| 2026-12-17 | Шаблони команд (задача task_20261217_162611_command-templates): §01_08 — речення шаблонів у TOOL_DESCRIPTION, довідка в REFUSAL, частина шаблонів у SPAWN_LINE, шаблони в START_LIST, CARD_PARAMS, TEMPLATE_LOG_HEAD, TEMPLATE_LOG_BIND; §01_09 — PARAMS_MAX, PARAM_TEXT_MAX, LOG_VALUE_MAX, LOG_BODY_LINES_MAX, SHELL_PROGRAM; §01_10 — `args` Item `ref`, `params` Constant; §01_11 — шаблони в навичці |
| 2026-12-17 | Фаза 13 PL_NVAL (розробник, TD_20261217_155500): §01_08 SPAWN_LINE — речення «Your final report is a tool input too: write ※※ for each literal ※ in it, or the report is refused.»: звіт субагента, що цитує виклик шаблону чи посилання поодинокою позначкою, мод відмовляє цілком |
| 2026-12-17 | рецензія фази 13, раунд 1: §01_08 — TEMPLATE_LOG_BIND — позначка перевірки (термін L1), GUIDE_TOPICS з `templates`; §01_09 — CALL_AT_MAX |
| 2026-12-17 | рецензія фази 13, раунд 7 (поради): TOOL_DESCRIPTION — «never as code where a command stands» (обсяг I8) |
| 2026-12-20 | Виправлення TD_20261219_143834, задача task_20261220_085852_named-values-context-mask ([DEC_24](./named_values.sp.md#SP_NVAL_DEC_24)): §01_08 — RESULT_AS_TEXT, NOTES_HEAD; ERROR_NO_TEXT замість ERROR_NOTES_WITHHELD |
| 2026-12-23 | task_20261223_085828_guide-size ([DEC_11](./named_values.sp.md#SP_NVAL_DEC_11), Revised): §01_09 — GUIDE_MAX 7900; §01_11 — що прибрано з `reference.md` і `scenarios.md` як повтор |
| 2026-12-24 | §01_08: TOOL_DESCRIPTION називає поля, яких мод не розгортає, і що має субагент; SPAWN_LINE — виняток для промпту Agent (TD_20261224_150609_agent-prompt-description) |
| 2026-12-28 | task_20261228_115020_values-description: §01_08 — TOOL_DESCRIPTION скорочено до 4 086 символів, бо кінець опису до моделі не доходив: прибрано повтори схеми й навички (`prefix`, `lines`, `search`, теми `guide`) і другий перелік вбудованих імен, правило імен — коротшим записом; протокол аліасів дослівно той самий; §01_09 — DESCRIPTION_MAX |
| 2026-12-28 | §01_08: TOOL_DESCRIPTION називає підсумковий звіт субагента серед полів, яких мод не розгортає (4 092 символи), SPAWN_LINE — що звіт іде як написано ([DEC_24](./named_values.concept.md#C_NVAL_DEC_24); task_20261228_143521_handback-references) |
| 2026-12-28 | §01_08: TOOL_DESCRIPTION скорочено до 3 774 символів, щоб лишити запас до DESCRIPTION_MAX: межі маскування названо коротше (усі чотири лишилися, подробиці — в `reference.md`), порядок параметрів шаблону й «never as code» — лише в `templates.md`, довший текст для субагента — одним реченням тут і в `scenarios.md` §3, `transcripts_dir` і `memory_dir` без пояснень у дужках: імена й шляхи в START_LIST кажуть це самі (task_20261228_153305_text-headroom) |
| 2026-12-29 | §01_08: TOOL_DESCRIPTION — речення про відповідь на прохання відкрити навичку (3 878 символів); текст SKILL_ASK — у [hooks §02_20](./named_values.hooks.sp.md#SP_NVAL_02_20) ([C_NVAL_DEC_25](./named_values.concept.md#C_NVAL_DEC_25); `task_20261229_105706_skill-refusal-mods`) |
