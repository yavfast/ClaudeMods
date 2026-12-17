# Task: Шаблони команд named-values: специфікація, план, реалізація

> **Task ID:** `task_20261217_162611_command-templates`
> **Created:** 2026-12-17 16:26
> **Last updated:** 2026-12-17 22:20
> **Status:** `done`
> **Contributors:** `fc63a7c2`
> **Autonomy:** `checkpoints`

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `plan` — `docs/named_values.p13.plan.md` (фаза 13) і парасолька `docs/named_values.plan.md` (DEC_09, DEC_10); специфікація — набір SP_NVAL з `named_values.templates.sp.md`; концепт — C_NVAL 3.11, DEC_22, DEC_23 |
| **Pipeline phase** | `done` |
| **Role style** | `meticulous` — default для `verify` |
| **Stage** | `prototype` — мод named-values установлено на машині розробника в області user; зовнішніх користувачів немає |
| **Traceable ID** | `PL_NVAL` фаза 13 (`PL_NVAL_P13`); специфікація `SP_NVAL`; концепт `C_NVAL` §3.11 |
| **Todo** | `TD_20261217_160135_command-templates-spec` (promoted) |

## Intent

- **Goal (why):** людина розуміє, що запускає агент: семантичне ім'я шаблону з названими й описаними параметрами замість складної команди з незрозумілими прапорцями. Слова розробника (2026-12-17): «Основна проблема, яку вирішують аліаси - це те, що користувач не розуміє команд або назви та значення аргументів, тому це є спробою заміни та семантично зрозумілі поняття.» Токени — ціна, не мета.
- **Target state:** мод named-values виконує шаблони команд за C_NVAL 3.11, DEC_22, DEC_23: виклик `※ім'я(k=v, …)` у Bash, значення параметрів як дані (`sh -c` з аргументами), довідка шаблону окремими полями (запис `values`, файли просторів), відмова з довідкою до запуску, рядок команди шаблону для людини.
- **Expected result:** специфікація SP_NVAL для шаблонів команд, фаза плану PL_NVAL, код у `mods/named-values` з тестами, рецензія, перевірка наживо, коміт за згодою розробника (inferred: межі фаз — з запису todo «Architectural — spec, plan, implement, verify»).

## Description

Розробник: `/dev-flow do TD_20261217_160135_command-templates-spec` (2026-12-17). Запис todo: провести шаблони команд (аліаси з параметрами) за концептом C_NVAL 3.11, DEC_22, DEC_23 через специфікацію SP_NVAL, план PL_NVAL і реалізацію з тестами; прототип `.dev_flow/proto/param-aliases/` — Promote, код довідки прототипу (рядки-заголовки у вмісті) переписати на окремі поля (DEC_22 Д2). — `fc63a7c2`

## Subtasks

### Subtask: Специфікація, план і реалізація шаблонів команд
> Author: `fc63a7c2` — Created: 16:26 — Last updated: 22:20 — Status: `done`

**Goal:** специфікувати шаблони команд у SP_NVAL, спланувати фазу PL_NVAL, реалізувати й перевірити.

**Phase start:** `▶ verify · chat українська / docs українська · style meticulous · rules concurrency CONC-01–03, structure STRUCT-01–09, error-handling ERR-01, performance PERF-01–03 (mods/*/hooks/**), docs DOC-01/DOC-02, process PROC-01 (на шляхах) · skills build RunMap (stale), claude-code plugin-hooks* (stale), context-editing NamedValuesEvidence (current) · tools — · stage prototype`

**Progress:**
- [x] Маршрут do: Architectural, концепт готовий (C_NVAL active, 3.11 закомічено 4f11e4d) → spec → plan → design sign-off → implement → test → review → verify → commit sign-off; чеклисти `do` і `spec` перегенеровано; upstream 0 incoming · 1 unpushed
- [x] Spec: дочірній файл `docs/named_values.templates.sp.md` (§01_12, §01_13, §02_16–§02_19) і правки парасольки, data, refs, storage, hooks, tool, verify; SP_NVAL_DEC_16 (розробник: «Масив вбудованих таблиць»), DEC_17–DEC_19 (агент); `docs/_index.md`
- [x] Plan: фаза 13 — `docs/named_values.p13.plan.md` (кроки A–J, позначки прототипу — усі `rewrite`); парасолька: DEC_09 (архів Changelog замість поділу SP_NVAL), DEC_10 (розклад коду: `templates.ts` + ExpandCall у `refs.ts`) — рішення агента; беклог у крок A (N2–N4, N6; вікно маскування картки); архіви `named_values.{sp,plan}.log.md`; `docs/_index.md`
- [x] Design sign-off — 17:36: розробник «Так, реалізуй фазу 13 (Recommended)»; схвалено план фази 13 (`docs/named_values.p13.plan.md`, кроки A–J з беклогом у кроці A), рішення агента SP_NVAL_DEC_17–DEC_19, PL_NVAL_DEC_09–DEC_10, позначки прототипу `rewrite`; рішення розробника SP_NVAL_DEC_16 — «Масив вбудованих таблиць»
- [x] Implement кроки A–G фази 13: беклог (A), тексти (B), `params` у сховищі (C), `templates.ts` (D), ExpandCall у `refs.ts` (E), хуки, інструмент, картка, переліки (F), тести (G: нові `templates.test.ts`, `templatehooks.test.ts`, тести `toml`, `resolve`, `constants`); новий `hooks/measure.ts` — текстові міри з `toml.ts` (щоб `templates.ts` імпортував лише базовий шар, PL_NVAL_DEC_10); тестовий набір задачі 178/178, `tsc` чистий, `validate` проходить
- [x] Implement кроки H–I: навичка — нова тема `templates` (`templates.md`, SP_NVAL_DEC_20, розробник: «Нова тема templates (Recommended)»), `reference.md` 8 996/9 000, `SKILL.md` 4 000/4 000, перевірка «шаблони в навичці» у `skill-check.sh`; README, CLAUDE.md, `_framework.md` (шари: `measure`, `templates`), карта проєкту (перевірка `session_view` op `map` — ok); усі 15 файлів тестів мода 179/179, `tsc` чистий, `validate` і `skill-check` проходять
- [x] Review — 7 раундів (рівень standard); раунд 7: WARNINGS, блокувальних немає; поради виправлено після раунду 7 (21:51)
- [x] Verify — серія 1 (CLI 2.1.347, stream-json, sonnet) pass: прогін A1 — I8 наживо 44/44 байт у байт, 0 виконань, дефіс, відмови `$(…)`, зворотна лапка, шаблон без дужок з довідкою; прогін B1 — §05_03 «Виклик шаблону наживо» (цикл зі змінною, значення-посилання, невідомий параметр → довідка → виправлено); серія 2 — unobserved за рішенням розробника → TD_20261217_221814_template-person-view; PL_NVAL P13 `[DONE]`, план `completed`
- [x] Commit sign-off — 22:20: розробник «Так, комітимо (Recommended)»; push — «Ні, без push (Recommended)»; прототип `.dev_flow/proto/param-aliases` — «Видалити (Recommended)», після коміту

**E1 Fast variant and docs sync:** після останньої правки коду — усі 15 файлів тестів мода 177/177, `tsc` (типи хоста 2.1.347) чистий, `claude plugin validate` проходить, `skill-check.sh` проходить. Docs sync: README.md (шаблони команд, тема `templates`), CLAUDE.md (шаблони, `measure.ts`, `templates.ts`, три документи навички), `docs/_framework.md` (шари `measure`, `templates`; навичка; TemplateLog), `.session-view/map.json` (nval.refs, nval.skill; op `map` — ok), C_NVAL 3.6 і 3.9 + Changelog (`named_values.mechanisms.concept.md`), SP_NVAL data §01_08 (SPAWN_LINE), §01_11, tool §02_08, storage §02_09, hooks §02_13, парасолька DEC_20, PL_NVAL «Розклад модулів» (`measure.ts`), `docs/_index.md` (DEC_01–20, архіви Changelog)

**Permanent tests (Keep-Test для коміту, `references/test-economy.md`):** 28 нових — `spec` для рядків §05_01 з позначкою `keep`, `complex` для розбору, прив'язки, злиття й форматування; тимчасові перевірки (не збережено): «ConstantHint: шаблон» і «Тексти: шаблони» (тривіальні — один прогін і читання), вікно маскування картки (48 випадків, крок A)
  - `Keep-Test: spec mods/named-values/tests/templates.test.ts::ParseItems: виклик шаблону`
  - `Keep-Test: spec mods/named-values/tests/templates.test.ts::ParseCall: лапки й екранування`
  - `Keep-Test: spec mods/named-values/tests/templates.test.ts::ExpandCall: прив’язка`
  - `Keep-Test: spec mods/named-values/tests/templates.test.ts::ExpandCall: місце виклику`
  - `Keep-Test: spec mods/named-values/tests/templates.test.ts::TemplateLog: рядки`
  - `Keep-Test: complex mods/named-values/tests/templates.test.ts::ParseCall: помилки`
  - `Keep-Test: complex mods/named-values/tests/templates.test.ts::ExpandCall: параметри від десятого`
  - `Keep-Test: complex mods/named-values/tests/templates.test.ts::ExpandCall: CheckCall`
  - `Keep-Test: complex mods/named-values/tests/templates.test.ts::ExpandCall: значення-посилання`
  - `Keep-Test: complex mods/named-values/tests/templates.test.ts::ExpandCall: тіло з посиланнями`
  - `Keep-Test: complex mods/named-values/tests/templates.test.ts::ExpandCall: межа роботи`
  - `Keep-Test: complex mods/named-values/tests/templates.test.ts::TemplateHelp і TemplateRow`
  - `Keep-Test: complex mods/named-values/tests/templates.test.ts::I8: ворожі значення`
  - `Keep-Test: complex mods/named-values/tests/templates.test.ts::I9: кожне місце`
  - `Keep-Test: complex mods/named-values/tests/templates.test.ts::Шаблони: дефіс на початку`
  - `Keep-Test: complex mods/named-values/tests/templates.test.ts::Правила шаблону`
  - `Keep-Test: spec mods/named-values/tests/templatehooks.test.ts::values write: правила шаблону`
  - `Keep-Test: complex mods/named-values/tests/templatehooks.test.ts::values write: параметри лишаються`
  - `Keep-Test: complex mods/named-values/tests/templatehooks.test.ts::values read, list: шаблон`
  - `Keep-Test: complex mods/named-values/tests/templatehooks.test.ts::values share: шаблон у PROJECT`
  - `Keep-Test: complex mods/named-values/tests/templatehooks.test.ts::StartList, OnAgentSpawn: шаблони`
  - `Keep-Test: complex mods/named-values/tests/templatehooks.test.ts::ValuesCard: `params``
  - `Keep-Test: complex mods/named-values/tests/templatehooks.test.ts::OnToolCall: виклик шаблону`
  - `Keep-Test: complex mods/named-values/tests/templatehooks.test.ts::OnToolCall: відмова виклику`
  - `Keep-Test: spec mods/named-values/tests/toml.test.ts::Файл людини: `params``
  - `Keep-Test: spec mods/named-values/tests/toml.test.ts::WriteEntry: `params``
  - `Keep-Test: complex mods/named-values/tests/resolve.test.ts::Шаблон сесії`
  - `Keep-Test: complex mods/named-values/tests/constants.test.ts::ConstantHint: вміст із `/` у кінці`


Work list `spec` walked — end items 3 (E1 3) · E4 9/9 self-check · check 0 · report 4 · open 1 → carried (поділ парасольки SP_NVAL: 8 760 слів > soft_split 8 000) — Index row: `docs/_index.md` рядок SP_NVAL і карта ID templates; Glossary: — (терміни шаблонів уже в глосарії з концепту); Used by: — (дочірній файл набору)

Work list `plan` walked — end items 2 (E1 1) · E4 5/5 self-check, design sign-off — stop · check 1 → carried (TOOL_DESCRIPTION) · report 4 · open 1 closed — поділ парасольки SP_NVAL: маршрут — PL_NVAL_DEC_09 (архів Changelog, 8 760 → 7 528 слів); Index row: `docs/_index.md` рядок PL_NVAL (in-progress, тринадцять фаз, архів) і SP_NVAL (архів); Transition Checkpoint: — (уроки покрито наявними: подвоєна позначка в інструментах)

Work list `implement` walked — end items 7 (— 0) · E4 4/4 self-check · check 2 · report 3 · open 0 — Transition Checkpoint: маршрут `tsc` хоста 2.1.347 → навичка plugin-hooks (Key Concepts) і CLAUDE.md, TD_20261217_135701 promoted; документи навички довші за поріг обрізання субагента → todo TD_20261217_182046_guide-subagent-cut; подвоєна позначка в AskUserQuestion і `cd` у підтеку — покрито наявними уроками; правил — немає

Work list `review` walked — end items 6 (E4 4: розробник — поради й дозвіл на живі сценарії — стоп) · check 0 · report 4 (бриф — знахідки раунду повністю на диску; бриф — op `map` і nvtest; `claude-code/testing` тайм-аут; review-convergence — перелік `type`) · open 0 — Transition Checkpoint: пастка 11 навички NamedValuesEvidence (гарантія даних не тримається лексером оболонки; обсяг I8 на розгорнутій команді); бриф раунду 7 просив confirm, а виправлення must — full (крок 0b), рецензент провів full — урок брифу

Work list `verify` walked — end items 7 (E1 2) · E4 7/7 self-check (commit sign-off — стоп) · check 1 closed (серія 2: `unobserved` з причиною, ручні кроки у звіті, todo TD_20261217_221814_template-person-view) · report 0 · open 0 — Transition Checkpoint: RunMap (рядок named-values: маршрут `tsc` через `extract_dts.py`, набір задачі, живий драйвер, тривалості) і NamedValuesEvidence (виміри реалізації) оновлено; група кешу `named-values-templates`; правил — немає

**Activity:**
- 22:20 — commit sign-off: розробник «Так, комітимо (Recommended)», без push; задачу закрито (дашборд, каталог; найстаріший рядок Recently Completed — у session_history)
- 22:18 — verify: серія 1 — прогони A1 (`cffb7939`) і B1 (`0217d4ec`) pass ([протокол](../cache/live-test/named-values-templates/protocol.md)); серія 2 — unobserved за рішенням розробника → TD_20261217_221814_template-person-view; Result фази 13 за хостом і серією (DOC-02), P13 `[DONE]`, план PL_NVAL `completed`; власні файли прогонів у `~/.claude/named-values/` і `~/.claude/projects/` прибрано
- 22:12 — стоп Review → Verify: розробник — поради рецензії й межа I8: «Приймаю (Recommended)»; живі серії: «Лише серія 1» — серія 2 («Що бачить людина»: VS Code після `/reload-plugins`, термінал з правилом `ask`) не запускається, `unobserved` за рішенням розробника; тригер L1 C_NVAL_DEC_23 лишається відкритим. Чекліст `.dev_flow/checklists/verify.md` створено
- 21:51 — review раунд 7: WARNINGS — must раунду 6 закрито загальним правилом обсягу I8; 46 проб (bash, zsh -f, zsh eval): кожна, що виконується, або відмовлена, або поза I8; 5 порад (окрема команда Bash, виклик у подвійних лапках серед джерел, обсяг у DEC_22 і §02_17 через I8, «never as code» в описі інструмента й навичці — TOOL_DESCRIPTION 3 897, концепт 3.11) виправлено без нового раунду: 177/177, skill-check; review завершено → verify
- 21:40 — review раунд 6 (confirm): must 1 і 2 раунду 5 закрито; новий must (recurrence 2 за місцем і типом): вставлений вміст без `@sh`, що лишає відкритими лапку чи heredoc перед викликом, — I8 його не виключав → обсяг I8 одним загальним правилом (місце виклику — у команді, як її розгорнув мод) в I8, §01_13, концепті 3.11, навичці, README, CLAUDE.md; причина CALL.backquote називає й виклик перед тим, що приносить лапку; альтернатива розробника (відмова виклику після будь-якого посилання без `@sh` — ціна: аліас-команда перед викликом) не взята; W2 і два prefer виправлено
- 21:30 — review раунд 5: FAIL — атаки раунду 4 відмовлено; 2 must: (1) recurrence 2 — посилання `@sh` у подвійних лапках зі зворотною лапкою перед викликом (ознака `!item.sh` — обхідний перелік) → ознаку `backquote` ставить будь-який вставлений вміст, `@sh` теж (шлях: рішення з самого тексту, окрім слів виклику); (2) `@sh` у подвійних лапках з `"` у вмісті знімає лапки зі слів пізнішого виклику → обсяг I8 названо (I8, §01_13, навичка, reference.md рядок `@sh`: «outside quotes»), бо мод не розбирає оболонки; W1 (псевдокод кроку E і Verify плану), W2 (переліки обсягу, README, CLAUDE.md) виправлено; 177/177, skill-check
- 21:16 — review раунд 4: FAIL — B1 закрито будовою (47 проб у bash і zsh, 0 виконань); новий must: виклик у зворотних лапках — оболонка обробляє `\` і першу `` ` `` вмісту, вміст виконано як код → SP_NVAL_DEC_23 (агент): зворотна лапка в полі до виклику (текст агента чи вставлений вміст без `@sh`) відмовляє виклик, обхід `$(…)`; попередження: zsh читає `$10`, `$#f`, `$f[2]`, `$f:h`, `$fé` інакше за мод (§01_13 і навичка: пишіть `${f}`), виклик у лапках, heredoc, `eval`, `sh -c` — поза I8 (обсяг I8 названо), W6 крок D плану, коментар `texts.ts`; 177/177, `tsc` чистий, skill-check
- 21:02 — review раунд 3: FAIL — must B1 recurrence 2: порядок слів DEC_22 (D) захищав лише слова одного виклику, а розгортання, кінець якого мод і оболонка бачать по-різному (`#`, `case` у `$(…)`, у zsh — лапки в `${…}`), «ковтало» решту команди — наступні виклики, `@sh`, типові, приховані значення виконано як код (bash, zsh); розробник обрав «Лише змінні (Recommended)» (інші варіанти: правило на всю команду — пропозиція рецензента; відмова лише `$(…)`) → SP_NVAL_DEC_22 переписано (resolved developer), DEC_21 — superseded, концепт 3.11 «змінна оболонки»; код: частина `shell` — лише параметр, інше розгортання й зворотні лапки — CALL.shellVar, порядок слів і пролог раунду 2 прибрано; 177/177, `tsc` чистий, skill-check; проба bash і zsh: змішані слова з ворожим вмістом — 0 виконань
- 19:19 — review раунд 2: FAIL — must B1 (кінець `$(…)` у значенні виклику мод бачить парними дужками, а оболонка — повним розбором: проба виконала вміст значення як код) → SP_NVAL_DEC_22 (рішення агента, варіант D): значення з розгортанням не бере посилань, слова без розгортань стоять першими; W1–W9 виправлено (лічба довідки, I9 для значення-посилання, що не розібралося, `failed` у refs §02_01/§02_03, заглушка `@M` у DEC_21, рядки verify і tool §02_11, Implements плану, походження в `checkTemplate`, один предикат першого символу імені в `texts.ts`, порожній рядок); 177/177, `tsc` чистий, skill-check; проба bash: обидва хибні розгортання — синтаксична помилка, вміст не виконано
- 19:19 — Friction рецензентів: раунд 1 — обрізання двох виводів Bash context-editor (читали архіви), тайм-аут тестів `claude-code/testing` (обхід: менші входи), `session_view` op `map` субагентові відмовлено, константа nvtest незрозуміла з брифу, підсумковий звіт раз відмовлено через позначки (TD_20261217_155500); раунд 2 — перелік `type` знахідки в review-convergence не знайдено, `tail` сховав випадки, правка проби через `re.sub` з `\u` впала, nvtest через `cat`
- 18:54 — review раунд 1: FAIL — 1 must, решта advisory (criticality supporting); виправлено must (SP_NVAL_DEC_21, рішення агента: відмова посилання в розгортанні оболонки), I7 (походження шаблону), I9 (довідка й після помилки розбору), рядок журналу без переносів, PERF-02/03, `raw` NV_TOO_BIG, регресію лічильника картки, STRUCT-07 (відповідь називає лишені параметри), повтор форми вмісту (`shownContent`), документи (14 should, 13 prefer); поділ концепту — беклог PL_NVAL; тести 177/177, `tsc` чистий, skill-check
- 18:29 — review раунд 1 запущено: два рецензенти з чистим контекстом (код; документи), рівень standard — дифф 60 файлів завеликий для одного; знімок `ec740ec5afe356e4610bcee9ec99ac319c1f5639`
- 18:27 — implement завершено (кроки A–I фази 13; без живого кроку J — він у verify); review розпочато: рівень standard, раунд 1 full
- 18:27 — TD_20261217_135701 (тригер «наступна перевірка типів мода або правка CLAUDE.md» спрацював) → promoted: скрипт `.dev_flow/cache/live-test/host-types/extract_dts.py` (той самий файл типів, 0,7 с), група кешу `host-types`, CLAUDE.md (Commands), plugin-hooks (Key Concepts «Типи без глобального `tsc`»)
- 18:24 — тригер TD_20261217_155500 спрацював у цій задачі: розробник обрав «Речення в рядку субагента (Recommended)» — SPAWN_LINE (`texts.ts`, data §01_08, C_NVAL 3.6) нагадує, що підсумковий звіт теж розгортається; todo лишається з новим тригером (варіант «звіт — буквальне місце»)
- 18:22 — тестова економія: два тривіальні постійні тести (`templatehooks.test.ts`: «ConstantHint: шаблон», «Тексти: шаблони») прибрано як тимчасові перевірки; решті 28 — причини `spec`/`complex`
- 18:20 — кроки H–I фази 13 зроблено: розробник обрав окрему тему навички `templates` (SP_NVAL_DEC_20), бо `reference.md` без втрат не вміщав шаблонів (9 555 > GUIDE_MAX 9 000); README, CLAUDE.md, `_framework.md`, карта проєкту; усі тести мода 179/179; нова todo `TD_20261217_182046_guide-subagent-cut` (документи навички довші за поріг обрізання результату субагента)
- 18:10 — кроки A–G фази 13 зроблено: тестовий набір задачі 178/178, `tsc` (типи хоста 2.1.347 з кадру zstd у виконуваному файлі `claude`) чистий, `validate` проходить; текстові міри винесено з `toml.ts` у новий `measure.ts`, бо `templates.ts` за PL_NVAL_DEC_10 імпортує лише базовий шар, а `toml.ts` бере з нього правила шаблону (інакше цикл `refs → templates → toml → refs`)
- 17:40 — implement розпочато: чекліст `implement` перегенеровано (джерела новіші: phases/implement.md, work-list.md; додано testing.md для E4 Code → Test); фаза 13 PL_NVAL → [IN PROGRESS]
- 16:55 — plan завершено: фаза 13 у `docs/named_values.p13.plan.md`; поділ парасольки SP_NVAL замінено архівом Changelog за `changelog_overflow` (PL_NVAL_DEC_09, рішення агента; те саме для плану); DEC_10 — розклад коду шаблонів (агент); пункти беклогу з тригерами, що спрацьовують від правок `calls.ts` і `card.ts`, — у крок A; ризик — бюджет `reference.md` (8 987 з 9 000)
- 16:42 — spec завершено: розвилка TOML-форми параметрів — розробник обрав «Масив вбудованих таблиць» (рекомендація агента — підтаблиці); SP_NVAL_DEC_17–DEC_19 — рішення агента; парасолька SP_NVAL перейшла soft_split (8 760 слів) — поділ перенесено в план
- 16:26 — старт задачі з todo `TD_20261217_160135_command-templates-spec`; upstream (origin/main): 0 incoming · 1 unpushed (4f11e4d)

## Review Rounds

| Round | Level | Mode | Scope | Baseline | Result | Carry-over |
|-------|-------|------|-------|----------|--------|------------|
| 1 | standard — нова граматика виклику, прив'язка оболонки, TOML, нові контракти; виклики в кількох модулях; criticality supporting | full | full, два рецензенти (код; документи) | `ec740ec5afe356e4610bcee9ec99ac319c1f5639` | FAIL: 1 must (посилання в розгортанні оболонки значення виклику не перевірено — I1), 23 should і 14 prefer → advisory (supporting); виправлено всі, крім поділу концепту (беклог PL_NVAL) | must: `templates.ts` shellAt → refs.ts — посилання всередині `$(…)`, `${…}`, `` `…` `` значення виклику доходить до оболонки нерозгорнутим і неперевіреним; виправлення: ParseCall відмовляє `a reference inside a shell expansion of <param>: …`, `※` — буквальний; рядок §01_13/§02_16, тест (SP_NVAL_DEC_21) — recurrence 1 |
| 2 | standard — дельта змінює лексер частин оболонки, довідку після помилки розбору, лічбу межі, лічбу картки й два контракти в кількох модулях; criticality supporting | full | delta ∪ carry-over, один рецензент | `6705377fc23a7842966eaebbc6d09e37b577929e` | FAIL: carry-over must раунду 1 закрито як приписано; новий must B1; W1–W9 (should/prefer → advisory) — виправлено всі | must B1: `templates.ts` balanced/shellAt → refs.ts слово значення — кінець `$(…)` мод і оболонка бачать по-різному (`case`, `#`, `` \` ``), вміст посилання опиняється в підстановці; виправлення: SP_NVAL_DEC_22 — значення з розгортанням без посилань (CALL.shellRef), слова без розгортань першими, Prelude з місцями слів; тести ParseCall «помилки», ExpandCall «прив'язка», I9 — recurrence 1 |
| 3 | standard — дельта переставляє й прив'язує слова виклику, нова відмова лексера, довідка невдалих викликів з лічбою, походження в перевірці `share`; criticality supporting | full | delta ∪ carry-over, один рецензент | `5de33d7d72ee8178cd92089b3bdd5460e92973fd` | FAIL: carry-over B1 не закрито (recurrence 2); W1–W5, W7–W9 закрито, W6 частково; prefer: `dollarAt` бере `isNameStart` (граматика посилань) | must B1: `templates.ts` balanced/shellAt → refs.ts — розгортання з хибним кінцем «ковтає» решту команди після виклику; рішення розробника: SP_NVAL_DEC_22 E — частина `shell` лише параметр (`$name`, `${name}`, `$1`, `${10}`, `$*`…), інше — CALL.shellVar; W6 — псевдокод кроку E плану знову збігається (порядок слів прибрано); prefer — `shellAt` бере власний SHELL_NAME_AT — recurrence 2 |
| 4 | standard — дельта замінює граматику частин `shell`, повертає порядок слів і пролог, переписує DEC_22 і рядок концепту; criticality supporting | full | delta ∪ carry-over, один рецензент | `f15613605db17c11c97d18ba2c3c165f01b3bfae` | FAIL: B1 закрито (варіант E: 47 проб, 0 виконань), prefer раунду 3 закрито; новий must; 3 should і 1 prefer → advisory — виправлено всі | must: `refs.ts expandCall` слово в підстановці `` `…` `` (контекст виклику) — вміст виконано як код, `\` змінено; виправлення: SP_NVAL_DEC_23 — CALL.backquote, ознака поля `backquote` (refs §02_03), рядки §01_13, §02_17, verify; тести «місце виклику» — recurrence 1 |
| 5 | standard — дельта додає ознаку зворотної лапки поля й відмову виклику, нове рішення DEC_23, обсяг I8; criticality supporting | full | delta ∪ carry-over, один рецензент | `1611cbb8ce316e5d683375df3167a3a64b3ed273` | FAIL: атаки раунду 4 відмовлено; 2 must; W1 should, W2 prefer → advisory — виправлено всі | must 1 (recurrence 2): `refs.ts:456` ознака `backquote` пропускала вміст `@sh`, а в подвійних лапках його лапки — текст (bypassed list: `item.args === null && !item.sh`); виправлення: ознаку ставить будь-який вставлений вміст, окрім слів виклику; must 2 (recurrence 1): `refs.ts:511` `@sh` у подвійних лапках з `"` у вмісті — обсяг I8 названо в I8, §01_13, DEC_23, навичці, reference.md, README, CLAUDE.md |
| 6 | standard — дельта розширює ознаку зворотної лапки на весь вставлений вміст, обсяг I8 для `@sh` у подвійних лапках; criticality supporting | confirm | delta ∪ carry-over, один рецензент | `eafc1788dbe055b5ef468af0096326543358482f` | FAIL: must 1 і 2 раунду 5 закрито, W1 закрито; новий must; W2 і 2 prefer → advisory — виправлено всі | must (recurrence 2, `refs.ts:512` гілка без `@sh` проти I8): вставлений вміст, що лишає відкритими лапку чи heredoc перед викликом, — обсяг I8 переписано одним загальним правилом у документах (мод не розбирає оболонки) |
| 7 | standard — дельта переписує обсяг I8 одним правилом (специфікація, концепт 3.11, навичка, README, CLAUDE.md) і текст CALL.backquote; criticality supporting | full (бриф — confirm; крок 0b — full для виправлення must) | delta ∪ carry-over, один рецензент | `d693401e530c3105d7f683bff1124661b5bf637c` | WARNINGS: must раунду 6 закрито; 5 порад (should/prefer → advisory) — виправлено після раунду | — |

## Coordination Notes

## Blocking Issues

## Shared Activity Log

- 2026-12-17 [fc63a7c2] — {s:pin} задачу закрито: шаблони команд named-values — специфікація SP_NVAL (`named_values.templates.sp.md`, DEC_16–DEC_23), фаза 13 PL_NVAL (план `completed`), код (`templates.ts`, `measure.ts`, ExpandCall у `refs.ts`), 28 постійних тестів, тема навички `templates`; рецензія 7 раундів (must: лише змінна оболонки — розробник, зворотна лапка, обсяг I8); verify серія 1 pass (I8 наживо 44/44, §05_03), серія 2 — todo TD_20261217_221814_template-person-view
