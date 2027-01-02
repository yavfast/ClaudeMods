# Представлення сесії — Implementation Plan: фаза 1 — Каркас частини, стан та інструмент ведучого

> **Code:** PL_SESS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-11-30
> **Umbrella:** [PL_SESS](./session_view.plan.md)

### Phase 1 — Каркас частини, стан та інструмент ведучого (`hooks/session/`) [DONE]  {#PL_SESS_P1}

**Depends on:** [PL_VIS](./visual.plan.md) — мод `visual`, фази 1–13
**Implements:** [SP_SESS_01_01](./session_view.sp.md#SP_SESS_01_01), [01_02](./session_view.sp.md#SP_SESS_01_02) (`sess/view.json`; читання трьох файлів стану), [01_03](./session_view.sp.md#SP_SESS_01_03) (default — за [DEC_01](./session_view.plan.md#PL_SESS_DEC_01)), [01_05](./session_view.sp.md#SP_SESS_01_05), [01_06](./session_view.core.sp.md#SP_SESS_01_06), [01_09](./session_view.core.sp.md#SP_SESS_01_09), [02_01](./session_view.core.sp.md#SP_SESS_02_01) (інструмент, таблиця операцій, `TOOL_TEXT_SESS` з рядками операцій цієї фази), [02_02](./session_view.core.sp.md#SP_SESS_02_02) (`plan`, `stage`, `item`, `note`), [02_06](./session_view.core.sp.md#SP_SESS_02_06) (ланцюг змін, черги запису, читання, `.bad`, зміна сесії), [03_01](./session_view.sp.md#SP_SESS_03_01) (хто пише `sess/`), [03_02](./session_view.sp.md#SP_SESS_03_02) (версія файлів стану), [03_03](./session_view.core.sp.md#SP_SESS_03_03), [04_01](./session_view.core.sp.md#SP_SESS_04_01), [DEC_04](./session_view.core_decisions.sp.md#SP_SESS_DEC_04), [DEC_14](./session_view.interaction.sp.md#SP_SESS_DEC_14) (рівень `choice` нового стану), [02_03](./session_view.measure.sp.md#SP_SESS_02_03) («Прогрес»: розрахунок; поле ViewData — фаза 6)
**Verify:**
- [SP_SESS_05_01](./session_view.core_checks.sp.md#SP_SESS_05_01): рядки «02_02 plan» (новий план, заміна зі збереженням, план без етапу, що виконується, повтор), «04_01» (`start`, коли інший виконується; `done` з `then`; `then` не можна; повернення; повернення без причини), «02_06 пошкоджений файл».
- [SP_SESS_05_02](./session_view.sp.md#SP_SESS_05_02): «Етап, що виконується, щонайбільше один»; «Вимкнена частина нічого не реєструє й не пише» (реєстрація з `sessionView: false`).
- Поза специфікацією: `claude plugin validate mods/visual` з полем `userConfig`.
- Поза специфікацією: жива проба — у новому процесі значення `sessionView` доходить до `register(on, options)`, `/config` має рядок «Session view · visual», виклик `op plan` пише `sess/view.json`.
- Поза специфікацією: опис інструмента ≤ 3500 символів, рядки операцій — з таблиці операцій.
- Поза специфікацією: виклик з відповіддю `unchanged` оновлює `keeper.lastCallAt` і `keeper.calls`, відмова — ні.
- Поза специфікацією: рядки SP_VIS §05_01–05_04 лишаються зеленими.

Мета фази: ведучий оголошує план і веде етапи зі спробами, пункти й нотатки. Стан переживає перезавантаження модуля. Вимкнена частина не лишає в сесії нічого.

What to do:
- `.claude-plugin/plugin.json`: поле `userConfig.sessionView` — boolean, `default: false` ([DEC_01](./session_view.plan.md#PL_SESS_DEC_01)), опис рядка `/config`.
- `hooks/session/constants.ts`: усі константи [01_05](./session_view.sp.md#SP_SESS_01_05) (STRUCT-01).
- `hooks/session/types.ts`:
  - типи [01_01](./session_view.sp.md#SP_SESS_01_01);
  - `ViewState` з `Task`, `Plan`, `Stage`, `Attempt`, `Item`, `Note`;
  - порожні форми `MeasureState` ([01_07](./session_view.measure.sp.md#SP_SESS_01_07)) і `RequestLog` ([01_18](./session_view.interaction.sp.md#SP_SESS_01_18)), щоб ланцюг і читання з першої фази охоплювали всі три файли.
- `hooks/session/text.ts`: обробка рядків ведучого — обрізати краї, прибрати керівні символи, замінити переведення рядка пробілом. Робити проходом за індексом (PERF-01). Тут же перевірка форм `StageId` і `ObjectId`.
- `hooks/session/port.ts`: порт `SessionIO`. Ця фаза дає файли теки сесії (через `HostIO` і помічники `hooks/store.ts`), годинник і журнал налагодження; наступні фази додають решту.
- `hooks/session/state.ts`:
  - читання трьох файлів: відсутній → порожній стан; не JSON, не за схемою чи інша `version` → `.bad` і порожній; інша помилка читання → порожній стан у пам'яті без запису;
  - один послідовний ланцюг змін на сесію; черга запису на файл (один запис у польоті, наступний — з найсвіжішим станом);
  - операція ведучого чекає свого запису й лише тоді замінює копію в пам'яті; збій запису → відмова `STORAGE`;
  - зміна сесії (`session.start` або `turn.start` з іншим `session_id`) → нова тека й нове читання (CONC-01).
- `hooks/session/keeper.ts`:
  - операції `plan`, `stage` (переходи 04_01 з `then`, `return` з `reason`), `item`, `note` з правилами `unchanged`;
  - прогрес ([02_03](./session_view.measure.sp.md#SP_SESS_02_03), «Прогрес»);
  - тексти результату 01_09;
  - облік `keeper.lastCallAt` і `keeper.calls` на кожному виклику з відповіддю `ok` чи `unchanged` ([02_01](./session_view.core.sp.md#SP_SESS_02_01): «Кожен виклик, крім `help` і `layout`»; відмова стану не змінює), позначка `snapshotDue`.
- `hooks/session/tool.ts`:
  - таблиця операцій: `op`, поля, JSON-схема, обробник, рядок опису. Це одне джерело для схеми входу, перевірки й `TOOL_TEXT_SESS` ([02_01](./session_view.core.sp.md#SP_SESS_02_01));
  - загальні рядки опису (вступ, «Call it at boundaries», «Page requests») — з цієї фази; рядки операцій додає фаза, що реалізує операцію;
  - невідома `op` → `BAD_INPUT`.
- `hooks/session/tool.ts`: метадані `SESSION_TOOL` (назва `session_view`, опис і схема з таблиці операцій). Ядро `hooks/tools.ts` їх не імпортує: `session/` — шар над ядром, `SESSION_TOOL` бере `register.tsx`.
- `hooks/register.tsx`:
  - `register(on, options)` читає `options.sessionView`;
  - `true` → `$.tool.register(SESSION_TOOL)` гілкою в наявному хуку `session.start` (друга реєстрація події без матчера в модулі заборонена) і новий хук `tool.call` на `mcp__visual__session_view`: відповідь раніше за перевірку дозволів, як у `show`, бо інструмент пише лише в теку сесії мода; відмова — `{ deny }` (рішення агента під час реалізації: `tool.run` питав би людину дозволу на кожен виклик ведучого в режимі `default`);
  - `false` → частина нічого не реєструє.
- Тести:
  - `tests/session.keeper.test.ts` — рядки Verify;
  - `tests/session.state.test.ts` — пошкоджений файл; дві зміни поспіль бачать одна одну;
  - реєстрація з `sessionView: false`, `true` і без опцій — тимчасова перевірка через тестовий кіт (`test(name, { options }, …)`): це прив'язка без причини лишати тест назавжди (Test Economy).
- Жива проба. Новий процес `claude -p` з частиною, увімкненою лише для нього; перевірити, що щоденні сесії не зачеплено. Перевірки:
  - рядок `/config`;
  - виклик `op plan`;
  - файл `sess/view.json`.

  Спосіб увімкнення й драйвер записати в `.dev_flow/cache/_index.yaml`. Знахідку про `userConfig` мода з маркетплейсу-теки — у навичку `claude-code/plugin-hooks-api`.

Sketch:

    FUNCTION RunOp(session, input):                           -- §02_01
        op = OPS[input.op]; IF none: RETURN refused(BAD_INPUT)
        RETURN session.chain(async state =>                   -- one chain per session (§02_06)
            checked = op.check(input)                         -- §03_03, before any change
            IF checked.refused: RETURN checked.text
            out = op.apply(copy(state), checked, now)         -- ok | unchanged | refused
            IF out.kind = refused: RETURN out.text            -- state unchanged
            IF op.countsAsKeeperCall:                         -- every op but help and layout (§02_01)
                out.state.keeper.lastCallAt = now; out.state.keeper.calls += 1
            IF NOT await session.write([view], out.state): RETURN refused(STORAGE)
            session.state = out.state; memory.snapshotDue = true
            RETURN out.text)

Risks:
- Хост може віддавати `userConfig` мода з маркетплейсу-теки не так, як описують типи 2.1.331. Жива проба фази перевіряє це до коду операцій. Розбіжність — зупинка й питання розробникові.
- Модуль перезавантажується посеред ходу ([пункт 96](../.dev_flow/skills/claude-code/plugin-hooks-dev.md#p96)). Стан на диску й ланцюг змін мусять пережити це вже в першій фазі.

## Changelog

| Date | Change |
|------|--------|
| 2026-11-30 | Створено: фаза 1 плану PL_SESS |
| 2026-11-30 | Виконано: код `hooks/session/`, `userConfig.sessionView`, тести `session.keeper` і `session.state`, жива проба (`.dev_flow/cache/live-test/sess-p1/`); хук `tool.call` замість `tool.run`, реєстрація — тимчасовою перевіркою; рецензія: виклик субагента — `NOT_KEEPER`, гілку плану оповідача перенесено у фазу 4 |
