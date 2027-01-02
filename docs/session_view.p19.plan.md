# Представлення сесії — Implementation Plan: фаза 19 — Статуси прогресу за роботою

> **Code:** PL_SESS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-12-09
> **Umbrella:** [PL_SESS](./session_view.plan.md)

### Phase 19 — Статуси прогресу за роботою [DONE]  {#PL_SESS_P19}

**Depends on:** [Phase 2](./session_view.p02.plan.md#PL_SESS_P2) (вимір і нагадування), [Phase 4](./session_view.p04.plan.md#PL_SESS_P4) (оповідач), [Phase 17](./session_view.p17.plan.md#PL_SESS_P17) (плани субагентів, нотатки дій).
**Implements:**
- [C_SESS 3.1](./session_view.core.concept.md#C_SESS_03_01), «Нагадування»: пряме прохання з етапами оповідача, план зі статусами одним викликом, прохання в запиті людини.
- Ядро: [SP_SESS_01_06](./session_view.core.sp.md#SP_SESS_01_06) (`narration.told`, `narration.activityAt`), [02_01](./session_view.core.sp.md#SP_SESS_02_01) і [02_02](./session_view.core.sp.md#SP_SESS_02_02) (`status` етапу в `plan` ведучого, опис інструмента), [02_04](./session_view.keeper.sp.md#SP_SESS_02_04) (точки перевірки, подія дій, `history`, інструкція), [02_05](./session_view.keeper.sp.md#SP_SESS_02_05) (текст нагадування, рядок доручення ведучому), [02_29](./session_view.keeper.sp.md#SP_SESS_02_29) і [04_06](./session_view.keeper.sp.md#SP_SESS_04_06) (`done`/`fail` етапу `planned` поруч з `running`, підсумок `then`, `close_a`), [02_30](./session_view.measure.sp.md#SP_SESS_02_30) («Межі»), [04_01](./session_view.core.sp.md#SP_SESS_04_01) (стан нового етапу з входу); рішення [DEC_43](./session_view.core_decisions.sp.md#SP_SESS_DEC_43)–[DEC_46](./session_view.core_decisions.sp.md#SP_SESS_DEC_46).
- Парасолька: константи `NARRATOR_ACTIVITY_CALLS`, `NARRATOR_ACTIVITY_MAX`, `NARRATOR_HISTORY` ([SP_SESS_01_05](./session_view.sp.md#SP_SESS_01_05)), факт хоста про `prompt.submit` ([01_04](./session_view.sp.md#SP_SESS_01_04)), відкат ([06_01](./session_view.sp.md#SP_SESS_06_01)).

**Verify:**
- [SP_SESS_05_01](./session_view.core_checks.sp.md#SP_SESS_05_01): рядки 02_02 «план зі статусами», 02_04 «подія дій», 02_04 «історія й точки перевірки», 02_05 «нагадування з етапами оповідача», 02_05 «рядок доручення ведучому», 04_06 «етап без старту» (змінений), 04_06 «`then` називає пропущені», 02_29 «закриття плану на кінці» — unit.
- Регресія: рядки 05_01 оповідача, нагадувань, плану ведучого й плану субагента, яких фаза не змінює, — зелені; `view.json` без `told` і `activityAt` читається.
- Живий прогін: L14 ([SP_SESS_05_03](./session_view.sp.md#SP_SESS_05_03)) у VS Code — щонайменше частина «запит несе рядок доручення» (плагін користувацького рівня поруч з `cc-plugin-sec-default`); решта L14 — на першій реальній довгій задачі розробника, інакше `unobserved` з причиною.
- Тести, яких торкнулась фаза (тимчасова тека з `hooks/` і цими файлами тестів), `tsc`, `claude plugin validate mods/visual` — зелені на кінцевому дереві.

Мета фази — діагностика сесії 4sharedFlutter (задача `task_20261209_120957_progress-statuses`, розробник): «В сесії проєкту 4sharedFlutter не повністю оновлено статуси прогресу задачі». Причини: ведучий не оголосив плану (нагадування не діяло), план оповідача застиг на етапі 2 у довгому ході, завершені рецензенти лишили незакінчені плани; на питання «Чи може агент повністю оновити стан сесії для вирішення таких колізій?» — `status` етапу в `plan` ведучого.

What to do:

**A. Оповідач (DEC_44)**

1. **Константи** — `hooks/session/constants.ts`: `NARRATOR_ACTIVITY_CALLS = 15`, `NARRATOR_ACTIVITY_MAX = 8`, `NARRATOR_HISTORY = 12`.
2. **Стан** — `hooks/session/types.ts`, `hooks/session/state.ts`: необов'язкові `narration.told` і `narration.activityAt` (перевірка полів пропускає відсутні; порожній стан — `[]` і `null`).
3. **Подія дій** — `hooks/session/measure.ts` (реакція на виклик головного агента після нотатки дії): поріг від `activityAt`, текст `actions: …` з `hooks/session/actions.ts` (без голих підписів, кожен текст раз, найновіші `NARRATOR_ACTIVITY_MAX`), `activityAt`; лише без плану ведучого; кінець ходу головного агента ставить `activityAt`. Реакція повертає ознаку події, щоб хук викликав перевірку оповідача.
4. **Історія й вхід** — `hooks/session/narrator.ts`: `applyOutput` дописує відіслані події в `told` (≤ `NARRATOR_HISTORY`); `narratorInput` — `history` з `minAgo`; `NARRATOR_INSTRUCTION` — пересування поточного етапу вперед, новий етап після виконаних і поточного, `history` як тло.
5. **Точки перевірки** — `hooks/register.tsx`: `narrate($)` після реакцій `agent.spawn`, `agent.report`, кінцевого стану фонового агента й події дій (лише прив'язка, правило STRUCT-02).

**B. Ведучий (DEC_43, DEC_46)**

6. **Текст нагадування** — `hooks/session/remind.ts`: `reminderDue` без плану ведучого — текст з переліком етапів чинного плану оповідача або без нього, за [02_05](./session_view.keeper.sp.md#SP_SESS_02_05).
7. **Рядок доручення ведучому** — `hooks/session/remind.ts`: чиста `keeperBrief(e, s, clients, promptDir, loadedDir)` → `context` або `null` (умови `origin.kind`, `isMeta`, план ведучого лише з сесії запиту — тека запиту = завантаженої, `session_view` у тексті; запит-команда — слова людини); `hooks/register.tsx`: хук `prompt.submit` бере теку запиту лише за `clients ≥ 1`, з `.catch` (відмова не потрібна: збій — рядок у журнал налагодження, подію передано без змін, ERR-01).
8. **План зі статусами** — `hooks/session/keeper.ts`: `checkStages` бере `status?`; `opPlan` — `BAD_INPUT` для двох `running` і для іншого статусу збереженого етапу, `STAGE_BUSY` біля збереженого `running`, спроба 1 нового етапу за статусом, частка ходу й `lastBoundaryAt` при новому `running`, підсумок «status from the input: …»; `hooks/session/tool.ts` (чи де живе схема): поле `status` у схемі `plan`; `TOOL_TEXT_SESS` — рядок `plan` і рядок субагента за [02_01](./session_view.core.sp.md#SP_SESS_02_01) (≤ 3500 символів).

**C. План субагента (DEC_45)**

9. **Переходи й підсумок** — `hooks/session/agentplan.ts`: `done`/`fail` етапу `planned` без старту поруч з `running`; підсумок `then` з «still planned before <t>: …»; `status` у `plan_a` не діє.
10. **Закриття на кінці** — `hooks/session/agentplanstate.ts` (новий модуль лише з імпортами типів, разом з `agentPlanOf` і `runningAgentStage`: `measure.ts` кличе його без циклу через `agentplan.ts` → `keeper.ts` → `measure.ts`): чиста `closeAgentPlan(view, agent, final, words, now)` (`words` — підписи мови сторінки; `onReport` і `onListed` беруть їх обов'язково); підписи `notMarked`, `stopped` — `hooks/session/labels.ts` (обидві мови); виклик у тому самому кроці, що ставить кінцевий стан вузла (`hooks/session/measure.ts`: `agent.report` і кінцевий стан зі списку хоста), зміна `view` у відповіді реакції.

**D. Тести**

11. `tests/session.narrator.test.ts` — подія дій, історія й точка перевірки після запуску субагента; `tests/session.measure.test.ts` — текст нагадування з етапами оповідача, рядок доручення ведучому; `tests/session.keeper.test.ts` — план зі статусами; `tests/session.agentplan.test.ts` — змінений «етап без старту», підсумок `then`, закриття плану на кінці. Нові рядки — без `keep`, крім зміненого «етап без старту» (уже `keep`).

**Ризик.** Чи прочитає ведучий рядок доручення й чи оголосить план, юніт-тести не кажуть: перевіряє L14 і перша довга задача розробника. Інструкцію оповідача модель може виконати не дослівно (вставити етап перед поточним) — тоді спроби зсуваються за позицією; план оповідача позначено «з подій», і перший план ведучого його замінює.

**Живий прогін L14** (2026-12-09, легка форма: хост VS Code 2.1.340 у stream-json, `visual` користувацького рівня поруч з `cc-plugin-sec-default`, сторінка відкрита одним клієнтом SSE). Рядок доручення ведучому дійшов до запиту моделі і з запитом-командою (`/survey tally`), і зі звичайним запитом. Оголошення плану не спостерігалось: модель виконала однокрокову роботу одним викликом оболонки (рядок просить план лише для кількох кроків) і першим викликом пішла за підказкою карти проєкту; оголошення плану на довгій задачі, подія дій і закриття плану рецензента живцем перевірить перша довга задача розробника. Прогін показав, що оповідач для запиту-команди дістає як `request` розмітку команди (`<command-name>/survey</command-name> <command-args>tally</command-args>`), а не її розгорнутий текст, і будує план з назви команди — поза цією фазою: [`TD_20261209_133434_narrator-command-request`](./session_view.plan.md#PL_SESS_BACKLOG).
