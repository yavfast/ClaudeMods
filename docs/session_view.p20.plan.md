# Представлення сесії — Implementation Plan: фаза 20 — Запит оповідача для запиту-команди

> **Code:** PL_SESS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-12-09
> **Umbrella:** [PL_SESS](./session_view.plan.md)

### Phase 20 — Запит оповідача для запиту-команди [DONE]  {#PL_SESS_P20}

**Depends on:** [Phase 4](./session_view.p04.plan.md#PL_SESS_P4) (оповідач), [Phase 19](./session_view.p19.plan.md#PL_SESS_P19) (інструкція й вхід оповідача).
**Implements:**
- Ядро: [SP_SESS_01_06](./session_view.core.sp.md#SP_SESS_01_06) і [02_03](./session_view.measure.sp.md#SP_SESS_02_03) (`narration.firstPrompt` запиту-команди), [02_04](./session_view.keeper.sp.md#SP_SESS_02_04) («Запит-команда», рядок інструкції), [DEC_47](./session_view.core_decisions.sp.md#SP_SESS_DEC_47).
- Парасолька: константа `COMMAND_LIST_MS` ([SP_SESS_01_05](./session_view.sp.md#SP_SESS_01_05)), факт хоста про розмітку запиту-команди й опис у списку команд ([01_04](./session_view.sp.md#SP_SESS_01_04)).

**Verify:**
- [SP_SESS_05_01](./session_view.core_checks.sp.md#SP_SESS_05_01): рядок 02_04 «запит-команда» — unit.
- Регресія: рядки 05_01 оповідача (план з подій, історія й точки перевірки) і звірки запитів сторінки на `turn.start` — зелені; хід із текстом без розмітки дає `firstPrompt` як до фази.
- Живий прогін: легка форма L14 ([SP_SESS_05_03](./session_view.sp.md#SP_SESS_05_03)) у VS Code-хості stream-json — перший запит `/survey tally` з відкритою сторінкою, `narration.firstPrompt` у `sess/view.json` — `/survey tally — command: <опис>`; інакше `unobserved` з причиною.
- Тести, яких торкнулась фаза (тимчасова тека з `hooks/` і цими файлами тестів), `tsc`, `claude plugin validate mods/visual` — зелені на кінцевому дереві.

Мета фази — беклог `TD_20261209_133434_narrator-command-request` (живий прогін L14 задачі `task_20261209_120957_progress-statuses`): коли сесію почато командою (`/dev-flow do <URL>` у 4sharedFlutter), оповідач будує план з розмітки команди, а не зі змісту запиту. Розробник обрав рядок команди з її описом зі списку команд хоста (DEC_47, задача `task_20261209_134449_narrator-command-request`).

What to do:

1. **Константа** — `hooks/session/constants.ts`: `COMMAND_LIST_MS = 500`.
2. **Рядок команди** — `hooks/session/text.ts` (чисті функції): `commandOf(text)` → `{ name, args } | null` і `requestOf(text, about)` за псевдокодом 02_04 «Запит-команда».
3. **Запит ходу** — `hooks/session/requests.ts` `turnStarted`: необов'язковий параметр `request` (запит ходу для оповідача, типово `text`) іде в `onTurnStart` (`hooks/session/measure.ts`; його текст — лише запит оповідача, `firstPrompt ← clipText(cleanText(…), FIRST_PROMPT_MAX)`); звірка запитів сторінки бере `text`.
4. **Опис команди** — `hooks/session/narrator.ts` `turnRequest(io, commands, text)`: `commandOf(text) ≠ null` → список команд у перегонах з `io.after(COMMAND_LIST_MS)`; `description` запису з тією самою назвою або `null`; відмова чи тайм-аут — рядок у журнал налагодження (ERR-01); → `requestOf(text, about)`, інакше `text` без виклику. `hooks/register.tsx`, хук `turn.start` під `sessionOn`: для головного агента чекає `turnRequest(io, () => $.command.list(), e.text)` і передає запит у `turnStarted` до `next(e)` (STRUCT-02: рішення — у модулі з тестом).
5. **Інструкція оповідача** — `hooks/session/narrator.ts` `NARRATOR_INSTRUCTION`: рядок про `request` виду `/<name> <arguments> — command: <description>` (англійською, дослівно в коді).
6. **Тест** — `tests/session.narrator.test.ts`: рядок 05_01 «запит-команда» (розмітка з переносами й описом, без опису, без аргументів, не розмітка, довгі аргументи) і `turnStarted` з `request`.

**Живий прогін L14** (2026-12-09, легка форма: хост VS Code 2.1.340 у stream-json, сторінка відкрита одним клієнтом SSE, перший запит `/survey tally` — команда проєкту з `.claude/commands/`). `narration.firstPrompt` — `/survey tally — command: Survey the project and report what it does and what is untested`: без розмітки, з описом зі списку команд хоста, рядка про відмову чи тайм-аут списку в журналі налагодження немає. Оповідач склав план «з подій» «Explore the project structure → Work out what the project does → Find the parts without tests → Report the findings» (у прогоні фази 19 з розмітки тієї самої команди — «Gather the survey data → Count the results»). Запит-навичка (`/dev-flow do <URL>`) наживо не перевірявся (`unobserved`: прогін запустив би всю навичку); її розмітка — та сама форма ([SP_SESS_01_04](./session_view.sp.md#SP_SESS_01_04), сесія 4sharedFlutter).
