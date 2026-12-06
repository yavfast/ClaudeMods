# Implementation Plan: Середовище агента  {#PL_ENV}

> **Code:** PL_ENV
> **Status:** completed
> **Created:** 2026-12-06
> **Updated:** 2026-12-06
>
> **Concept:** [C_ENV](./context_environment.concept.md)
> **Specification:** [SP_ENV](./context_environment.sp.md)
> **Depends on:** —
> **Used by:** —
>
> Реалізація огляду середовища в моді context-editor шістьма фазами: жива проба подій і переліків хоста (закриває SP_ENV_DEC_07), чисте ядро огляду, збір сесії й машини, актуалізація із замками, зв'язування з хостом (вказівка, крок кінця ходу, навичка, команда), живий прогін у терміналі й stream-json.

## Goal

Агент не користується частиною можливостей сесії й машини, бо не знає про них або забуває: відкладені інструменти, інструменти модів, навички, MCP-сервери, програми машини; опис можливостей застаріває з кожною новою версією хоста. Коли план виконано, мод context-editor тримає навичку `context-editor:environment` з оглядом можливостей сесії й машини, згрупованим за видами задач; огляд оновлюється сам з новою версією хоста й за командою людини `/refresh-environment`; перший промпт сесії (і перший після чужого стиснення) називає навичку одним рядком. Очікуваний результат: у новій сесії прихований контекст першого промпту несе вказівку; навичка показує актуальні інструменти, навички, MCP-сервери, плагіни й програми машини з порадами; після оновлення хоста огляд переписується наприкінці першого ходу.

## Technology Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Мова й місце | TypeScript, модулі `mods/context-editor/hooks/environment.ts` (чисте ядро) і `hooks/envcollect.ts` (збір за портами); тести `tests/environment.test.ts`, `tests/envcollect.test.ts` | шаблон портів мода (CLAUDE.md, Ports pattern); правило STRUCT-02 |
| Дайджест відбитка | 64-бітний FNV-1a над UTF-16 кодовими одиницями, через `BigInt` (ES2022), 16 шістнадцяткових символів | без крипто-API хоста; порівняння змін, не захист |
| Дисципліна виклику помічника | функція `helperDiscipline(io, request, parse)` у `hooks/helper.ts`; `helperCall` стає її викликом з `parseReply`, AdviceCall — з `parseAdvice` | одна реалізація повтору й причин збою (SP_ENV_03_03), поведінка SP_HELP_02_01 без змін |
| Замок | загальна `takeLock`/`releaseLock` у новому `hooks/lock.ts` над портом `{ lock, mtime, rename, remove }`; прибирання (`cleanup.ts`) переходить на неї | один алгоритм для SP_CTX_02_50 і SP_ENV_02_02, без копії |
| Запис файлів | `$.fs.write` у `<file>.tmp` + `mv` через `$.process.run`; тека — `mkdir -p` з `umask 077`, `chmod 700` (як PrepareStorage) | атомарна заміна (SP_ENV_02_06); файли далеко менші за 4 MiB |
| Процеси машини | `$.process.run(argv, { timeoutMs })`; перевірка наявності — один `sh -c` з `command -v` | межі часу хоста (SP_ENV_02_04) |
| Переліки хоста | `$.tool.list()`, `$.command.list()`, `$.state.get({ plugin: 'engine', key: 'servers' \| 'plugins' })`, хук `tool.describe` | SP_ENV_02_03; проба фази 1 підтверджує форму |
| Модель помічника | HELP_MODEL (`sonnet`) | пам'ять проєкту: власні виклики моделі мода — sonnet |

## Required Knowledge

| Kind | Ref | Applies to | Note |
|------|-----|-----------|------|
| rule | CONC-01 | фази 4, 5 | корінь проєкту й тека — один раз на операцію |
| rule | CONC-02 | фаза 4 | запис після останньої перевірки; Refresh не під бюджетом хоста, але `finally` знімає замок |
| rule | STRUCT-01 | фази 2, 5 | нові тексти мода (`modText`) і предикати — одне місце (`environment.ts`, `rows.ts` для префіксів) |
| rule | STRUCT-02 | фази 2–5 | рішення в чистих модулях з тестом; `register.ts` лише зв'язує |
| rule | STRUCT-03 | фази 4, 5 | корінь — `projectRoot($)`, ніколи `cwd()` |
| rule | STRUCT-05 | фаза 5 | лише запасний C: `context_list` з `environment` відмовляє субагентові |
| rule | STRUCT-06 | фаза 5 | лише запасний C: поле `environment` у схемі `context_list` |
| rule | ERR-01 | фази 4, 5 | фонові збої — рядок налагодження з міткою й помилкою, без змісту |
| rule | PERF-01, PERF-03 | фази 2, 3 | розбір описів і виводів — `indexOf`, а не регулярний вираз із суміжними квантифікаторами; членство — `Set` |
| rule | PERF-02 | фаза 3 | ENV_COLLECT_MS рахує час від початку збору, кожен запит |
| rule | PROC-01 | усі | час у документах і файлі завдання — з годинника чи git |
| skill (apply) | `claude-code/plugin-hooks.md` (+ теми `api`, `commands`, `context`, `dev`) | фази 1, 5 | застаріла (state stale): перед фазою 5 звірити з пробою фази 1 |
| skill (apply) | `context-editing/` | фаза 5 | вступ сесії, порядок кінця ходу |
| skill (update) | `claude-code/plugin-hooks-api.md` | фаза 1 | нові пункти: `skill.prompt` для навички власного плагіна (ім'я в матчері, термінал і stream-json), `$.tool.list()` і відкладені інструменти, `tool.describe` з `isDeferred`, engine state `servers`/`plugins` |
| tool | `claude plugin validate`, `claude plugin test`, `tsc` (тимчасовий tsconfig з bundled-типами), `tests/skill-limits.sh` | фази 2–5 | команди з CLAUDE.md |

## Progress

- [x] [Phase 1 — Жива проба подій і переліків хоста](#PL_ENV_P1)
- [x] [Phase 2 — Чисте ядро огляду](#PL_ENV_P2)
- [x] [Phase 3 — Збір сесії й машини](#PL_ENV_P3)
- [x] [Phase 4 — Актуалізація, замки, перевірка тригера](#PL_ENV_P4)
- [x] [Phase 5 — Зв'язування з хостом](#PL_ENV_P5)
- [x] [Phase 6 — Живий прогін](#PL_ENV_P6)

## Phases

### Phase 1 — Жива проба подій і переліків хоста [DONE]  {#PL_ENV_P1}

**Depends on:** none
**Implements:** [SP_ENV_DEC_07](./context_environment.sp.md#SP_ENV_DEC_07) (розв'язання), [SP_ENV_DEC_08](./context_environment.sp.md#SP_ENV_DEC_08) (підтвердження)
**Verify:** [SP_ENV_05_03](./context_environment.sp.md#SP_ENV_05_03) P1, P2 — плюс: протокол проби з версією хоста в кеші `.dev_flow/cache/live-test/env-probe/` і рядок у `_index.yaml` кешу

Пробний плагін `env-probe/probe/` (`--plugin-dir`, рівень користувача; мод тут — керований плагін) з навичкою `skills/envprobe/SKILL.md` і хуками:

| Що | Як | Записати |
|----|----|----------|
| `skill.prompt` власної навички | хук без матчера, що логує `skill`, `pluginName`, `path`, `source`, і хук з матчером на кожен варіант імені, що повертає `{ text: 'PROBE-REWRITTEN' }` | яке ім'я в матчері спрацьовує; чи агент читає переписаний текст; через Skill, як `/name`, у субагенті |
| переліки | у `turn.complete` головної розмови: `$.tool.list()` (кількість, `mcp`, `registeredBy`, чи є відкладені й власні інструменти плагіна), `$.command.list()` (чи є навички), `$.state.get` engine `servers`/`plugins` | форма й повнота; виняток чи `undefined` |
| відкладені | хук `tool.describe`: `tool`, `isDeferred`, `mcpServer`, скільки подій за хід | чи несе `isDeferred`; частота |

Прогін — термінал під screen і stream-json (`drive.py` з `dec10-probe`), змінні `CLAUDE*` знято (plugin-hooks 90). Результат: SP_ENV_DEC_07 → `resolved` (A чи C) з датою й посиланням на протокол; якщо `$.tool.list()` уже несе відкладені — SP_ENV_DEC_08 уточнюється (пам'ять `tool.describe` лишається джерелом позначки). Знахідки — у навичку plugin-hooks (пункти з номерами, версія хоста). Вибір C змінює фазу 5 (рядок «C» нижче) і тіло SKILL.md.

**Result (2026-12-06, хост 2.1.337):** SP_ENV_DEC_07 → A. Подію пробного плагіна рівня `user` `cc-plugin-sec-default` пропустив (`out/s1.*`), тож `skill.prompt` перевірено тимчасовим хуком у керованому моді рівня `prepend` (лише зі змінною `EP_CE_OUT`, прибрано після проби): stream-json `out/s2.*`, термінал `out/t1.*`, Skill tool, `/name`, субагент — переписаний текст доходить, ключ — `context-editor:<name>`. Переліки (`out/s1.hooks.jsonl`): `$.tool.list()` несе відкладені й власні інструменти плагіна, інструмент `$.tool.register` має `mcp: true`; `tool.describe` несе `isDeferred` і `provider` `mcp:<сервер>`, раз на інструмент за процес. Специфікацію змінено (SP_ENV changelog 2026-12-06), знахідки — пункти 143–145 навички `plugin-hooks` (`plugin-hooks-lists.md`).

### Phase 2 — Чисте ядро огляду (`hooks/environment.ts`, `hooks/helper.ts`) [DONE]  {#PL_ENV_P2}

**Depends on:** Phase 1 (форма переліків і доставки — для тексту навички й назв полів)
**Implements:** [SP_ENV_01](./context_environment.sp.md#SP_ENV_01), [SP_ENV_02_01](./context_environment.sp.md#SP_ENV_02_01), [SP_ENV_02_07](./context_environment.sp.md#SP_ENV_02_07) (крім порту виклику), [SP_ENV_02_08](./context_environment.sp.md#SP_ENV_02_08), [SP_ENV_02_10](./context_environment.sp.md#SP_ENV_02_10) (текст рядка)
**Verify:** [SP_ENV_05_01](./context_environment.sp.md#SP_ENV_05_01) рядки ReadInventory, AdviceCall, ParseAdvice / VerifyAdvice, EnvSkillText, DiffLine, EnvPointer; [SP_ENV_05_02](./context_environment.sp.md#SP_ENV_05_02) шлях кореня не в текстах; [SP_ENV_05_04](./context_environment.sp.md#SP_ENV_05_04) великий MCP-сервер, вхід понад ENV_INPUT_MAX — плюс: `tests/helper.test.ts` проходить без змін після виносу дисципліни

What to create:
| Entity | Module | Purpose |
|--------|--------|---------|
| типи ProjectInventory, MachineInventory, Advice, EnvTool…; константи §01_09; тексти §01_08; ENV_PROGRAMS | `environment.ts` | структури й тексти в одному місці (STRUCT-01) |
| `parseProject`, `parseMachine` | `environment.ts` | ReadInventory: одне правило розбору (`missing`/`ok`/`unreadable`, збіг ключа) |
| `rootKey`, `digest`, `sessionText`, `machineText` | `environment.ts` | ключ кореня, відбитки |
| `adviceInput`, `parseAdvice`, `verifyAdvice` | `environment.ts` | вхід помічника з обрізанням, розбір, перевірка назв |
| `helperDiscipline` | `helper.ts` | спільна дисципліна; `helperCall` через неї |
| `adviceCall` | `environment.ts` | AdviceCall над `HelperIO` |
| `envSkillText`, `facts`, `machineFacts`, `fit`, `diffLine` | `environment.ts` | текст навички |
| `envPointer`, `envLine` | `environment.ts` | вказівка й рядки для людини |

Pseudocode sketch:
    digest(text): h = 0xcbf29ce484222325n; FOR each code unit c: h = ((h ^ BigInt(c)) * 0x100000001b3n) & (2n**64n − 1n); RETURN hex(h).padStart(16, '0')

**Result (2026-12-06):** `hooks/environment.ts` — структури, константи, тексти, ENV_PROGRAMS, `parseProject`/`parseMachine` (власний `EnvRead`: `missing` без значення), `rootKey`, `digest`, відбитки, `adviceInput`, `parseAdvice`, `verifyAdvice`, `adviceCall`, `envSkillText` (Facts, MachineFacts і Fit — внутрішні), `diffLine`, `envPointer`, `envCounts`, `envLine`; `hooks/helper.ts` — `replyObject` і `helperDiscipline`, `helperCall` через них. Тести `tests/environment.test.ts` (13), `helper.test.ts` без змін; `ask`, `errands`, `recall` проходять; `tsc` чистий. Уточнення специфікації — рядок changelog SP_ENV «Фаза 2».

### Phase 3 — Збір сесії й машини (`hooks/envcollect.ts`) [DONE]  {#PL_ENV_P3}

**Depends on:** Phase 2
**Implements:** [SP_ENV_02_03](./context_environment.sp.md#SP_ENV_02_03), [SP_ENV_02_04](./context_environment.sp.md#SP_ENV_02_04)
**Verify:** [SP_ENV_05_01](./context_environment.sp.md#SP_ENV_05_01) рядки CollectSession / Carry, CollectMachine; [SP_ENV_05_04](./context_environment.sp.md#SP_ENV_05_04) HOME невідомий, версія хоста невідома

What to create:
| Entity | Module | Purpose |
|--------|--------|---------|
| `SessionPort` { version, tools, commands, engine(key), described, home, diskFree(root), now } | `envcollect.ts` | усе, що CollectSession бере в хоста |
| `collectSession`, `carry`, `about`, `serverOf`, `pluginName` | `envcollect.ts` | SP_ENV_02_03 |
| `MachinePort` { run(argv, timeoutMs), read(path), env(name), version, now } | `envcollect.ts` | процеси, файли й змінні машини |
| `collectMachine`, `parsePresence`, `versionOf`, `parseOsRelease`, `parseMeminfo`, `parseDf` | `envcollect.ts` | SP_ENV_02_04; воркери ENV_PARALLEL з бюджетом ENV_COLLECT_MS |

Notes:
- `env(name)` у реєстрації — три виклики `$.env.get` з літералами (`'DISPLAY'`, `'WAYLAND_DISPLAY'`, `'SHELL'`): валідатор приймає лише літерали.
- Тест бюджету — фейковий годинник порту, без справжніх пауз.

**Result (2026-12-06):** `hooks/envcollect.ts` — `collectSession`, `carry`, `about`, `serverOf`, `pluginName`, `collectMachine`, `parsePresence`, `versionOf`, `parseOsRelease`, `parseMeminfo`, `parseDf`, `diskFreeOf` (DiskFree сесії через `run` машини), `ENV_PRESENCE_SCRIPT`; `Collected<T>` = `{ ok } | { failed }`. Система — з `uname -s`, тому `MachinePort` без `platform`, зате з `version` (версія хоста для поля `host`). `tests/envcollect.test.ts` — 8 тестів (рядки CollectSession / Carry, CollectMachine з SP_ENV_05_01; HOME і версія хоста невідомі — лише для збору: `host: unknown`, шляхи без заміни; поведінка EnvCheck і команди без HOME — фаза 4). VersionOf перевірено на виводах цієї машини (`ssh -V` → 10.6, `xmllint` → 2.15.4, `java -version` → 17.0.20.1).

### Phase 4 — Актуалізація, замки, перевірка тригера (`hooks/environment.ts`, `hooks/lock.ts`) [DONE]  {#PL_ENV_P4}

**Depends on:** Phase 3
**Implements:** [SP_ENV_02_02](./context_environment.sp.md#SP_ENV_02_02), [SP_ENV_02_05](./context_environment.sp.md#SP_ENV_02_05), [SP_ENV_02_06](./context_environment.sp.md#SP_ENV_02_06), [SP_ENV_04](./context_environment.sp.md#SP_ENV_04)
**Verify:** [SP_ENV_05_01](./context_environment.sp.md#SP_ENV_05_01) рядки EnvCheck / Due, Refresh; [SP_ENV_05_02](./context_environment.sp.md#SP_ENV_05_02) `.environment` — не сесія (тест у `cleanup.test.ts`); [SP_ENV_05_04](./context_environment.sp.md#SP_ENV_05_04) дві сесії, помічник відмовив — плюс: `tests/cleanup.test.ts` проходить після переходу на `lock.ts`

What to create:
| Entity | Module | Purpose |
|--------|--------|---------|
| `takeLock`, `releaseLock`, `LockIO` | `lock.ts` | замок із перехопленням покинутого; `cleanup.ts` переходить на нього |
| `EnvIO` { files (read, write tmp, move, mkdir), lock, collectSession, collectMachine, advice, hostVersion, root, log, debug, now } | `environment.ts` | порти Refresh і EnvCheck |
| `envMemory()` { checked, running, described } | `environment.ts` | пам'ять модуля §01_06; `rememberDescribed` з межею ENV_DEFERRED_MAX |
| `due`, `envCheck`, `refresh` | `environment.ts` | SP_ENV_02_05, SP_ENV_02_06 |

**Result (2026-12-06):** `hooks/lock.ts` — `LockIO` {lock (mkdir), mtime, rename, remove}, `takeLock(io, lock, now, staleMs)`, `releaseLock(io, lock, debug?)`; `cleanup.ts` узяв їх (`CleanupIO = LockIO & {…}`), `tests/cleanup.test.ts` проходить без змін і має тест `.environment` (SP_ENV_05_02). У `environment.ts`: `EnvMemory`/`envMemory`, `rememberDescribed(mem, tool, isDeferred, provider)`, `envDir(home)`, `projectFile`, `machineFile`, `EnvFiles` {read (null — відсутній, виняток — нечитний), write, move, mkdir}, `EnvIO` {dir, root, files, lock, collectSession, collectMachine, advice, hostVersion, log, debug, now} — будується раз на операцію; `readProject`/`readMachine`, `due`, `refresh` (ніколи не відхиляється: `failed` з причиною `no home folder` / `storage` / `write` / `internal error`), `refreshAndLog`, `envCheck` (обіцянка, яку зв'язування не чекає), `environmentCommand(io, mem, args)` з текстами ENV_USAGE, ENV_NO_HOME, ENV_ALREADY, ENV_STARTED. Тести: `tests/envrefresh.test.ts` (10), фікстури винесено в `tests/env-fixtures.ts`. Специфікацію синхронізовано (02_02, 02_05, 02_06, 02_11, changelog); SP_CTX_02_50 — примітка про `lock.ts`.

### Phase 5 — Зв'язування з хостом (`hooks/register.ts`, `hooks/flush.ts`, `hooks/stages.ts`, `hooks/tools.ts`, навичка) [DONE]  {#PL_ENV_P5}

**Depends on:** Phases 1, 4
**Implements:** [SP_ENV_02_09](./context_environment.sp.md#SP_ENV_02_09), [SP_ENV_02_10](./context_environment.sp.md#SP_ENV_02_10), [SP_ENV_02_11](./context_environment.sp.md#SP_ENV_02_11), [SP_ENV_03_03](./context_environment.sp.md#SP_ENV_03_03)
**Verify:** [SP_ENV_05_01](./context_environment.sp.md#SP_ENV_05_01) рядки EnvPointer, EnvironmentCommand; `flush.test.ts`: крок `environment` останній і не чекає; `stages.test.ts`/тест вступу: текст + вказівка — плюс: `claude plugin validate`, `claude plugin test`, `tsc`, `tests/skill-limits.sh` (обидві навички) проходять

What to change:
| Місце | Зміна |
|-------|-------|
| `flush.ts` TurnEndIO | необов'язковий порт `environment`, останній крок `afterTurn` після `wake`, лише не перерваний хід |
| `register.ts` `turn.complete` | порт `environment` → `envCheck(envIO($, root), envMem, session, aborted)` у фоні, `.catch` → рядок налагодження; `envIO` бере `lockIO($)` (винесений з `cleanupIO`), `files` над `$.fs`/`$.process` (запис через `umask 077`, `move` — `mv -f`), `collectSession`/`collectMachine` над портами фази 3, `advice` — HelperIO помічника |
| `register.ts` `prompt.submit` (порт `intro`) | text → text + `\n\n` + `envPointer(...)`; збій читання — text без змін |
| `register.ts` `tool.describe` | хук без зміни події: `isDeferred` і `provider` (`mcp:<сервер>`) → `rememberDescribed`; завжди `next(e)` |
| `register.ts` `skill.prompt` | хук з матчером `{ skill: 'context-editor:environment' }`: не ProbeMode і `pluginName` = `context-editor` → `{ text: envSkillText(...) }`, `.catch` → `next(e)` |
| `register.ts` `session.start` + `command.run` | `$.command.register(ENV_COMMAND)` (не в ProbeMode); обробник `/refresh-environment` → `{ text: environmentCommand(envIO($, root), envMem, args) }` |
| `tools.ts` | ENV_COMMAND |
| `skills/environment/SKILL.md` | frontmatter `name`, `description` = ENV_SKILL_DESCRIPTION; тіло ENV_SKILL_BODY |
| `tests/skill-limits.sh` | ті самі межі для `skills/environment/SKILL.md` |
| `.session-view/map.json` | нові модулі в карті проєкту; перевірка `session_view` op `map` |
| CLAUDE.md | рядки про `environment.ts`, `envcollect.ts`, `lock.ts`, команду й навичку |

**Result (2026-12-06):** `flush.ts` — порт `environment` останнім кроком AfterTurn (`void step`, не чекає); `register.ts` — `shellOk`, `lockIO` (винесено з `cleanupIO`), `homeOf`, `runOn`, `engineValue`, `sessionPort`, `machinePort`, `envIO`, `envAtTurnEnd`, `envPointerOf`; хуки `command.run` `environment`, `skill.prompt` з матчером `context-editor:environment`, `tool.describe` (без зміни події), `ENV_COMMAND` у `session.start`, вказівка в порті `intro`. `environment.ts` — `openSkill`, `pointerFor`, `withPointer`, ENV_NO_ROOT; `envcollect.ts` — `currentOf`. Навичка `skills/environment/SKILL.md`; `tests/skill-limits.sh` перевіряє обидві навички й збіг тексту з константами. Тести: `flush.test.ts` (крок `environment`), `envrefresh.test.ts` (EnvPointer у вступі, текст при відкритті), `envcollect.test.ts` (`currentOf`); повний набір 1260 pass, `validate` і `tsc` чисті. Карта проєкту: `ctx.env`, `docs.env`, `lock.ts` у `ctx.store`. Уточнення специфікації — рядок changelog SP_ENV «Фаза 5».

### Phase 6 — Живий прогін [DONE]  {#PL_ENV_P6}

**Depends on:** Phase 5
**Implements:** [SP_ENV_05_03](./context_environment.sp.md#SP_ENV_05_03)
**Verify:** [SP_ENV_05_03](./context_environment.sp.md#SP_ENV_05_03) L1–L6 у терміналі й stream-json — плюс: ціна одного виклику помічника на інвентарі цієї машини (рядок для людини) і розмір тексту навички записано в протокол

На цій машині мод — керований плагін: кожна нова сесія вантажить робоче дерево, тож прогін іде звичайними сесіями `claude --debug` (термінал під screen і stream-json) у тимчасовому проєкті та в цьому репозиторії; L4 — ручна зміна `host` у файлі проєкту `.environment/projects/<key>.json`. Протокол — `.dev_flow/cache/live-test/env-live/`.

**Result (2026-12-06):** протокол `.dev_flow/cache/live-test/env-live/` (`drive.py` stream-json, `term.py` термінал під screen, `extra/` — плагін з навичкою для L5, `mcp.json` — сервер `envlive`; `out/s1`–`s5`, `t1`–`t2`); тимчасовий проєкт — `env-live/w` (корінь сесії — сама тека). L1–L7 і T пройшли ([SP_ENV_05_03](./context_environment.sp.md#SP_ENV_05_03), абзац «Прогін фази 6»). Прогін знайшов три вади, виправлені в цій фазі: хост відмовив реєструвати `/environment` поруч із навичкою `environment`, і виняток обірвав увесь `session.start` (сховище, можливості, ремонт, StartRun, прибирання) — команда `/refresh-environment` (ENV_COMMAND_NAME), реєстрація у власному `try`, `tests/skill-limits.sh` звіряє літерали матчерів (SP_ENV_DEC_09); рядок для людини мав префікс двічі — без modText; переліки термінала й stream-json різні, а вбудований хост VS Code буває старішим за CLI — Due збирає лише на новішій версії (NewerHost, SP_ENV_DEC_10, тест у `envrefresh.test.ts`). Виміри: ціна помічника $0.05–0.07, збір із порадами 22–28 с після кінця ходу, текст навички 14 085–14 821 символ, 13–15 груп порад. Повний набір: 1261 тест, `validate`, `tsc`, `skill-limits.sh`.

## Backlog

- Збір машини на Windows — return when: мод запускають на Windows.
- Автоматична актуалізація, коли між версіями хоста змінились плагіни чи MCP-сервери (не лише рядок розбіжності) — return when: розробник скаже, що огляд відстає попри рядок розбіжності й `/refresh-environment`.
- Перелік програм-кандидатів, який розширює людина (налаштування плагіна) — return when: розробникові бракує програми, якої немає в ENV_PROGRAMS.
- Інвентар на кожну пару «корінь + поверхня» (термінал і stream-json/VS Code мають різні переліки; SP_ENV_DEC_10 C) — return when: рядок розбіжності між поверхнями заважатиме агентові чи розробникові.
- Розділити SP_ENV на парасольку й дочірні файли (стан `split-planned`: 10 036 слів після фази 6, понад `soft_split` 8000, нижче `hard_split` 12 000) — return when: наступна суттєва правка SP_ENV після реалізації, або файл перейде `hard_split`.
- Рядки налагодження для тихих збоїв збору (`settle` у `hooks/envcollect.ts`: читання стану рушія, версії хоста, `df`, полів ОС; порти `SessionPort`/`MachinePort` дістануть `debug`) — зауваження 3 рецензії перед комітом (ERR-01, should, peripheral) — return when: огляд покаже `not reported by the host` чи порожнє поле, а причину не видно.
- Запасна доставка огляду для мода рівня `user` (варіант C SP_ENV_DEC_07: тіло навички відсилає до `context_list` з `environment: true`) — return when: мод працюватиме там, де `cc-plugin-sec-default` пропускає його `skill.prompt`, а правки при цьому застосовуються.

## Changelog

| Date | Change |
|------|--------|
| 2026-12-06 | Initial version |
| 2026-12-06 | Фаза 1 виконана: SP_ENV_DEC_07 → A; фази 3–5 — пам'ять `described`, без власних інструментів, хук `skill.prompt` з матчером `context-editor:environment`; C — у беклог |
| 2026-12-06 | Фаза 5 виконана: зв'язування; без кореня проєкту — статичне тіло навички, без вказівки, команда `no project root` |
| 2026-12-06 | Фаза 6 виконана: живий прогін L1–L7 і T; команда `/refresh-environment`, реєстрація у `try`, рядки без modText, Due лише на новішій версії хоста; беклог — інвентар на поверхню |
| 2026-12-06 | Рецензія перед комітом (раунд 1): сім зауважень виправлено, рядки налагодження збору — у беклог |
