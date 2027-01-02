# Представлення сесії — Implementation Plan: фаза 2 — Вимір і нагадування ведучому

> **Code:** PL_SESS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-11-30
> **Umbrella:** [PL_SESS](./session_view.plan.md)

### Phase 2 — Вимір і нагадування ведучому (`hooks/session/measure.ts`, `remind.ts`) [DONE]  {#PL_SESS_P2}

**Depends on:** [Phase 1](./session_view.p01.plan.md#PL_SESS_P1)
**Implements:**
- [SP_SESS_01_02](./session_view.sp.md#SP_SESS_01_02) (`sess/measure.json`), [01_07](./session_view.measure.sp.md#SP_SESS_01_07), [01_08](./session_view.measure.sp.md#SP_SESS_01_08).
- [02_03](./session_view.measure.sp.md#SP_SESS_02_03): вузли агентів, метрики спроб, хвилинні кошики, активність, пункти й `planDraft`. Решту 02_03 реалізують інші фази: прогрес — фаза 1 (рахує) і фаза 6 (поле ViewData); фокус зі шляхів — фаза 3; `firstPrompt` і події оповідача — фаза 4; рядок «зараз» і словесний підсумок часу — фаза 6; звірку запитів на `turn.start` і `turn.complete` — фаза 9; діалог вибору — фаза 10.
- [02_05](./session_view.keeper.sp.md#SP_SESS_02_05).
- [02_06](./session_view.core.sp.md#SP_SESS_02_06): запис виміру, відновлення — `gap`, вузли `waiting`, пам'ять модуля.
- [04_02](./session_view.measure.sp.md#SP_SESS_04_02), [DEC_05](./session_view.core_decisions.sp.md#SP_SESS_DEC_05), [DEC_06](./session_view.core_decisions.sp.md#SP_SESS_DEC_06), [DEC_07](./session_view.core_decisions.sp.md#SP_SESS_DEC_07), [DEC_19](./session_view.core_decisions.sp.md#SP_SESS_DEC_19) (рішення розробника посеред фази: час ходу головного агента ділиться на межах етапу; частку відносить `runOp` у `tool.ts`).
- Факти хоста [01_04](./session_view.sp.md#SP_SESS_01_04): проби Q1–Q2, `agent.spawn`, `ExitPlanMode`, `context` без `deny`.

**Verify:**
- [SP_SESS_05_01](./session_view.core_checks.sp.md#SP_SESS_05_01):
  - рядки «02_03» — токени без подвійного обліку, хід через межу етапу, порядок подій запуску, метрики субагента в етапі запуску, план режиму планування, фоновий агент, метрики поза етапами;
  - рядки «02_05» — нагадування, відмова інструмента; `AskUserQuestion` нагадування не несе, `ExitPlanMode` — несе;
  - рядки «02_06» — зміна двох файлів і зміна одного; компактизація.
- Рядок «02_06 відновлення після перезавантаження модуля»: у цій фазі — частини `gap` і вузол `waiting`; повний рядок — фаза 10.
- [SP_SESS_05_02](./session_view.sp.md#SP_SESS_05_02): «Підсумок токенів етапу = сума `usage` запитів головного агента й субагентів у його спробах, без віднімання».
- Поза специфікацією: хук `tool.call` частини не чекає запису виміру (перевірено тимчасовим тестом кита, один прогін: виклик повертається, поки тека сесії не відповідає).
- Поза специфікацією: виклик `show` вимір рахує рівно один раз — хук без матчера стоїть раніше за хук `show`.
- Поза специфікацією: два виклики головного агента, що завершилися поспіль, поки ланцюг пише `view.json`, несуть одне нагадування.

Мета фази: мод сам знає агентів, час, токени й виклики етапу без участі ведучого. Ведучому, що надовго замовк, він нагадує посеред роботи.

What to do:
- `hooks/session/measure.ts`: реакції на події таблиці 02_03 над копією стану:
  - вузли агентів: поява субагента з першої події, доповнення з `agent.spawn`, звіт `agent.report`, повторний запуск;
  - метрики спроб: `mainUsage`, `subUsage`, `mainTime`, `subTime`, `tools`; кошик `""` поза етапами;
  - хвилинні кошики;
  - інтервали активності `work` / `person` / `gap`;
  - пункти `tasklist` (`TodoWrite`, `TaskCreate` / `TaskUpdate`) і пункти `agent`;
  - `planDraft` з результату `ExitPlanMode`;
  - фонові вузли з `$.agent.list()` на `turn.complete` головного агента, поки сторінка відкрита.

  Рядок «зараз» і словесний підсумок часу — поля ViewData (фаза 6). Тут лише інтервали, з яких їх рахують.
- `hooks/session/remind.ts`: умови й тексти 02_05. Повертає текст для `context` або нічого. Відповідь `deny` — без змін, `lastRemindAt` не оновлюється.
- `hooks/session/state.ts`:
  - `measure.json` — не частіше `MEASURE_SAVE_MS` і обов'язково на `turn.complete` головного агента;
  - реакція виміру — крок того самого ланцюга змін сесії ([02_06](./session_view.core.sp.md#SP_SESS_02_06)), якого хук не чекає; запис іде за правилом вище;
  - відновлення на завантаженні: `gap` від `savedAt`, вузли `running` → `waiting`, порожня пам'ять модуля, `turnSeen = false`.
- `hooks/session/port.ts`:
  - `agents()` — `$.agent.list()`;
  - `clients()` — лічильник підключень сторінки в пам'яті модуля; до фази 8, що живить його рядками `CLIENTS`, він 0. Нагадування, оповідач, опитування `$.agent.list()` і стан сторінки на смужці читають його звідси.
- `hooks/register.tsx` (лише коли частину ввімкнено):
  - `turn.start`, `turn.complete`: гілки частини в наявних хуках без матчера — друга реєстрація події без матчера в модулі заборонена, і впав би весь мод;
  - `turn.step`: гілка частини в наявному генераторі (кінець запиту з `usage`) без зміни потоку `show`;
  - нові хуки `agent.spawn`, `agent.report`;
  - новий `tool.call` без матчера (наявний має матчер `mcp__visual__show`): виклики, особливі інструменти, нагадування. Його реєструють раніше за хук `show`: той відповідає без `next(e)`, тож хук після нього виклику `show` не побачив би.

  Кожен хук, що може відмовити, має `.catch`: він пропускає подію через `next(e)` і пише рядок налагодження (ERR-01).
- Тести — `tests/session.measure.test.ts`: послідовності подій проб Q1–Q2 з числами з проби (`cacheRead` 498709 і 519264), відновлення, нагадування.

Sketch:

    ON tool.call(e):                                          -- §02_03, §02_05
        IF e.tool = session_view: RETURN next(e)
        session.chain(s => measure.toolCall(s, e.agentId ?? main, e.tool))   -- §02_06, not awaited
        res = await next(e)
        IF e.tool = ExitPlanMode AND main: session.chain(s => measure.planDraft(s, res))
        IF main AND e.tool != AskUserQuestion AND NOT res.deny
                AND remind.due(now, clients(), max(keeper.lastRemindAt, mem.remindAt)):
            mem.remindAt = now                                -- synchronous: two close calls never both remind
            session.chain(s => s.keeper.lastRemindAt = now)
            RETURN { ...res, context: [...res.context, remind.text()] }
        RETURN res

Risks:
- Порядок хуків одного модуля (хук без матчера й хук з матчером на ту саму подію) не перевірено. Якщо тест чи проба покаже, що хук `show` стоїть зовні, хук `show` дістає власну гілку виміру, а хук без матчера пропускає `mcp__visual__show`. Знято: типи хоста кажуть, що реєстрації плагіна вкладаються в порядку, перша — зовнішня; живий прогін порахував виклик `show` один раз ([SP_SESS_01_04](./session_view.sp.md#SP_SESS_01_04)).
- Хук `tool.call` без матчера стоїть на кожному виклику кожної сесії з увімкненою частиною. Він не чекає запису й не читає файлів; `$.agent.list()` викликається лише на `turn.complete` головного агента з відкритою сторінкою.
- Бюджет хука `tool.call` — 10 с власного часу ([пункт 100](../.dev_flow/skills/claude-code/plugin-hooks-api.md#p100)).
- Субагента переднього плану під час його ходу в списку хоста не перевірено ([01_04](./session_view.sp.md#SP_SESS_01_04)): дерево будується з подій (DEC_05).

## Changelog

| Date | Change |
|------|--------|
| 2026-11-30 | Створено: фаза 2 плану PL_SESS |
| 2026-11-30 | Виконано: `hooks/session/measure.ts` (реакції на події, відновлення), `remind.ts` (умови, текст, відповідь із нагадуванням), крок реакції на ланцюгу й запис `measure.json` у `state.ts`, `agents()`/`clients()` порту, кошик і час спроби в операції `stage`; хуки в `register.tsx`; тести `session.measure` (проби Q1–Q2), решта рядків 05_01 — тимчасовими перевірками; живий прогін (`.dev_flow/cache/live-test/sess-p2/`). Ризик порядку хуків знято; DEC_19 розробника — час ходу ділиться на межах етапу |
| 2026-11-30 | Рецензія: метрики операції `stage` — за правилом `measure.json` (виклик стоїть на `view.json`), тека реакції — у мить події (CONC-01), частка ходу на диску (`measure.turn`), `TaskUpdate` після успішного виклику, спільні `runningStageOf`/`lastAttemptOf`; живий прогін r2 підтвердив поділ часу ходу |
