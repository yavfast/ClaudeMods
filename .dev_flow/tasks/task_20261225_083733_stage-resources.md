# Task: Сесійний вигляд — підсумок використаних ресурсів у чаті на кінці етапу й завдання

> **Task ID:** `task_20261225_083733_stage-resources`
> **Created:** 2026-12-25 08:37
> **Last updated:** 2026-12-25 11:42
> **Status:** `done`
> **Contributors:** `claude-session-6596a795`
> **Autonomy:** `checkpoints`
> **Decision zone:** `concept` — always the developer's

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `plan` — `docs/session_view.p25.plan.md` (фаза 25); специфікація — `docs/session_view.summary.sp.md` |
| **Pipeline phase** | `done` |
| **Role style** | `meticulous` — default |
| **Stage** | `working` — моди встановлені й працюють у кожній сесії цієї машини, зовнішніх користувачів немає |
| **Traceable ID** | `C_SESS`, `SP_SESS`, `PL_SESS` |

## Intent

- **Goal (why):** розробник, 2026-12-24: «після завершення етапу чи завдання у чат потрібно вивести інформацію про використані ресурси: час, токени, виклики інструментів (які та кількість), кількість прочитаних та змінених файлів, які навички використовувались, інфу про ресурси субагентів». Ціну етапу й завдання видно там, де йде робота, без відкривання сторінки сесії (inferred).
- **Target state:** коли ведучий закінчує етап плану й коли план завершено, людина бачить у чаті підсумок: час, токени, виклики інструментів за назвами з кількістю, кількість прочитаних і змінених файлів, використані навички, ті самі числа для субагентів; на кінці завдання — разом за всі етапи.
- **Expected result:** у сесії розробника з планом `session_view` (етапи `/dev-flow`) кожне завершення етапу й кінець завдання дають у чаті підсумок із цими числами; числа збігаються зі сторінкою сесії.

## Description

Виконання запису беклогу PL_SESS `TD_20261224_195042_stage-resources`. Мод `visual` уже лічить час, токени й кількість викликів спроби етапу та метрики кожного агента; бракує викликів за назвами й файлів на етап, навичок і самого показу в чаті. — claude-session-6596a795

## Subtasks

### Subtask: концепт, специфікація, план, код
> Author: `claude-session-6596a795` — Created: 08:37 — Last updated: 11:42 — Status: `done`

**Goal:** підсумок ресурсів етапу й завдання в чаті, зібраний модом із власного виміру.

**Phase start:** `▶ review · chat українська / docs українська · style meticulous · rules concurrency, structure, error-handling, performance, process, docs, spec-sweep, testing · skills claude-code/plugin-hooks (current), session-view/ProgressViewEvidence (current), build/run-map (current) · tools — · stage working`

**Review Rounds:**

| Round | Level | Mode | Scope | Baseline | Result | Carry-over |
|-------|-------|------|-------|----------|--------|------------|
| 1 | `standard` — виконуваний код, новий контракт, критичність `peripheral` | full | full | `3f237b406de750023fa4b847cc5d3f77a4b46ce2` | WARNINGS: 0 `must`, 7 `should`, 4 `prefer` — усі виправлено | — |
| 2 | — | confirm | виправлення раунду 1 | `68d9745f6a7445abf51656d37eeb940b99ebd4fb` | підтверджено: правки відповідають приписаним, набір задачі 119 з 119, `tsc` і валідатор чисті | — |

**Progress:**
- [x] Маршрут `do`: зміна architectural — concept → spec → plan → design sign-off → implement → test → review → verify → commit sign-off; запис беклогу позначено `promoted`
- [x] Концепт: `docs/session_view.core.concept.md` §2.1, §2.2, 3.2, 3.9, 4.1, 4.2, C_SESS_DEC_39 (розробник: «A — Картка мода під позначкою»); парасолька, `_glossary.md` («Підсумок ресурсів»), `_index.md`
- [x] Work list `concept` walked — end items 15 (— 1) · check 0 · report 4 · open 1: розвилка «хто й де виводить підсумок» → answered: A — картка мода під викликом, що завершив етап (developer)
- [x] Специфікація: новий дочірній файл `docs/session_view.summary.sp.md` (01_20, 01_21, 02_36–02_38, 05_07, DEC_57–59); вказівники в парасольці й ядрі; L18; відкат у 06_01
- [x] Work list `spec` walked — end items 16 (— 2) · check 1 · report 1 · open 0: проба «навичка командою людини» → розмітка команди в `turn.start` (plugin-hooks 150; стан цієї сесії, `narration.firstPrompt`); термінал — L18
- [x] План: `docs/session_view.p25.plan.md`, парасолька (`active`, Progress, Phases, беклог `TD_20261225_085734_sess-spec-split`), `_index.md`
- [x] Work list `plan` walked — end items 12 (— 1) · check 0 · report 2 · open 1: design sign-off → answered: «Ok. Продовжуй» (developer)
- [x] Design sign-off — C_SESS_DEC_39: A (картка мода під викликом, що завершив етап); погоджено: специфікацію `session_view.summary.sp.md` з рішеннями агента DEC_57–59, тлумачення (кінець завдання = завершений план; навичка там, де відкрита; різні файли; без перемикача), фазу 25 плану; розробник: «Ok. Продовжуй»
- [x] Код фази 25, кроки 1–7: `hooks/session/use.ts`, `summary.ts`, `summarybody.tsx` (нові); `types.ts`, `constants.ts`, `focus.ts` (`fileOf`), `measure.ts` (`shareTurn`), `stagetime.ts` (`claimSegment`, `attemptTime` перенесено з `viewdata.ts`), `narrator.ts` (`turnCommand`), `state.ts`, `labels.ts`, `tool.ts`, `register.tsx`; `tsc` чистий
- [x] Постійні тести: `tests/session.use.test.ts` (2), `tests/session.summary.test.ts` (3) — 5 з 5 зелені
- [x] Тимчасові тести решти рядків 05_07 (межі `USE_FILES`, `USE_KINDS`, `USE_SKILLS`; вбудована команда, запізнілий і невдалий список; переприв'язаний субагент несе файли й навички; `ENDS_KEPT`; виклик без запису) — зелені, прибрані
- [x] Регресійний набір задачі: 21 файл тестів, що імпортують змінені модулі, — 119 з 119; `tsc` чистий; `claude plugin validate mods/visual` — passed; `skill-check.sh` — ok
- [x] Специфікацію й план уточнено за кодом (changelog `session_view.summary.sp.md`); docs sync: `CLAUDE.md`, `docs/_framework.md`, `.dev_flow/skills/build/run-map.md`; карта проєкту — ok (51 об'єкт)
- [x] Work list `implement` walked — end items 10 (— 0) · check 1 · report 2 · open 0: монтування картки тестом неможливе (стан сесії без `$.fs`) → дерево тієї ж форми, що `cardBody` з `Markdown` у `card.test.tsx`; сама картка — живий прогін L18
- [x] Фаза test: лише тести задачі (вище); постійні тести — 5, кожен з підставою (`spec` ×2, `complex` ×3)
- [x] Рецензія, раунд 1 (субагент, `standard`): 0 `must`; виправлено всі 11 знахідок — використання під етапом оповідача, запис для плану, завершеного пропуском (рішення розробника), слова концепту про сторінку (рішення розробника), SP_VIS_02_12, джерело `source: builtin` з припущенням, рецепт монтування в run-map, статус специфікації `active`, статус фази, дрібні розбіжності, повідомлення помилок, одна функція часу вузла; раунд 2 — `confirm`
- [x] Work list `review` walked — end items 9 (— 0) · check 1 · report 2 · open 2: два питання концепту → answered: «Підсумок завдання», «Виправити концепт» (розробник, 09:58); дерево картки змонтовано пробою рецензента на `vscode` і `terminal`
- [x] L18, термінал (tmux, sonnet, хост 2.1.358): обидві картки намальовано, числа відповідають викликам, навичка команди `l18` у першому етапі, відповідь інструмента без чисел — результат у `session_view.p25.plan.md`, крок 10
- [x] Проба списку команд (`cmdprobe`): `source: builtin` мають і навички хоста → SP_SESS_DEC_60 замінив DEC_59: названо кожну команду, з якої почато хід; фільтр прибрано з `narrator.ts`; набір задачі 119 з 119, `tsc` чистий
- [x] Перевірка наживо (L18): термінал (10:14) і VS Code після `/reload-plugins` (11:31, знімок вікна: картка етапу й таблиця завдання під викликом, що завершив план); фаза 25 плану `[DONE]`, PL_SESS `completed`
- [x] Commit sign-off: «Так» (розробник, 11:40); коміт без `docs/context_editor.plan.md` і без push
- [x] Work list `verify` walked — end items 14 (— 3: регресійні й інтеграційні тести окремо від набору задачі не велись; цикл виправлень не знадобився; ескалації вгору не було) · check 1 · report 5 · open 0: рішення агента (уточнення коду, DEC_60 замість DEC_59), знахідки й тертя рецензента → named: commit sign-off; постійні тести → named: commit message; картка на `vscode` → побачено 11:31

**Activity:**
- 08:37 — задачу відкрито з запису `TD_20261224_195042_stage-resources`; клас architectural: нове, що бачить людина
- 08:56 — спец: нові контракти — в окремому дочірньому файлі, бо ядро специфікації (≈28 тис. слів) давно за порогом поділу 12 тис.; сам поділ — у беклог
- 08:43 — розвилка концепту: розробник обрав A (картка мода під викликом, що завершив етап); B — рядок мода, C — текст агента відхилено

## Coordination Notes

- 08:37 [claude-session-6596a795] — upstream: 0 incoming · 1 unpushed (oldest 18 хв)

## Blocking Issues

No blockers yet.

## Proportionality

## Relevant Context

| Type | Name / Path | Note (added by) |
|------|-------------|-----------------|
| Concept | `docs/session_view.core.concept.md` | 3.2 вимір, DEC_08 метрики за етапами й агентами, DEC_30 міра токенів, DEC_36–37 межі етапу — `claude-session-6596a795` |
| Spec | `docs/session_view.core.sp.md` | 01_07 стан виміру (`toolKinds`, `FocusMark`), 02_03 вимір, 02_04 рядок «files this turn» — `claude-session-6596a795` |
| Plan | `docs/session_view.plan.md` | беклог: запис `TD_20261224_195042_stage-resources` з оцінкою на мить запису — `claude-session-6596a795` |
| Skill | `.dev_flow/skills/claude-code/plugin-hooks.md` | пункти 62, 190 (`$.ui.log`: один рядок, посеред ходу — між викликом і результатом), 140 (іменований рядок малює лише термінал), 181 (картка `ToolUse` під `OUT` у VS Code), 123 (після перезавантаження вікна старі картки не малюються) — `claude-session-6596a795` |
| Skill | `.dev_flow/skills/session-view/progress-view-evidence.md` | правило 3: метрики — інструментуванням, не самооцінкою агента — `claude-session-6596a795` |

## Shared Activity Log

- 08:37 [claude-session-6596a795] — created task
- 08:48 [claude-session-6596a795] — {s:pin} concept: підсумок ресурсів — картка мода під викликом представлення, що завершив етап (C_SESS_DEC_39, розробник: A); у ній головний агент, субагенти етапу й разом: час, токени, виклики за назвами, файли читано/змінено, навички; виклик, що завершив план, має й підсумок завдання; модель картки не бачить. Нові виміри на етап: назви інструментів, різні файли, навички. Відкрите для спец: чи видно навичку, відкриту командою людини
- 08:58 [claude-session-6596a795] — {s:pin} spec + plan: `session_view.summary.sp.md` — використання головного агента в метриці спроби (`main`), субагента — у вузлі (`files`, `skills`), файли геш-ключами (DEC_57); запис кінця етапу `view.ends` за `tool_use_id`, числа картки зі стану на мить малювання, текст у пам'яті модуля (DEC_58); навичка команди людини — з розмітки `turn.start` (DEC_59). Фаза 25 — `session_view.p25.plan.md`, 10 кроків; L18
- 11:42 [claude-session-6596a795] — subtask "підсумок ресурсів у чаті" → done: картка під викликом, що завершив етап чи план, перевірена наживо в терміналі й VS Code; фаза 25 PL_SESS `[DONE]`; тертя рецензента: типи хоста на диску 2.1.351 за хоста 2.1.358, довгі рядки `plugin-hooks-ui.md`, бриф без списку тестових файлів

---

*This is a shared file. Each contributor owns their own subtask block and their own tagged entries in shared sections (Description paragraphs, Coordination Notes, Blocking Issues, Proportionality records, Relevant Context rows, Activity Log entries). Do not refactor others' content. Coordinate via Coordination Notes. See `phases/status.md` (dev-flow skill) for the full protocol.*
