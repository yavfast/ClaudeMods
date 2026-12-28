# Task: посилання named-values у `show` і `session_view` мода visual

> **Task ID:** `task_20261228_111100_show-references`
> **Created:** 2026-12-28 11:11
> **Last updated:** 2026-12-28 11:46
> **Status:** `done`
> **Contributors:** `d7114bae`
> **Autonomy:** `checkpoints`
> **Decision zone:** `concept` — always the developer's

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `spec` — [SP_NVAL_DEC_25](../../docs/named_values.sp.md#SP_NVAL_DEC_25), [SP_VIS_02_01](../../docs/visual.sp.md#SP_VIS_02_01) |
| **Pipeline phase** | `done` |
| **Role style** | `meticulous` — default |
| **Stage** | `working` — обидва моди встановлено, працюють у кожній сесії |
| **Traceable ID** | SP_NVAL / SP_VIS |

## Intent

- **Goal (why):** агент іншого проєкту передав у `show` малюнок посиланням на захоплене значення, а людина побачила зламану картинку без жодної помилки (звіт сесії, 2026-12-28; TD_20261228_110357_show-references).
- **Target state:** посилання у вході `show` і `session_view` розгортаються; коли порядок плагінів цього не дає, `show` каже про це агентові.
- **Expected result:** живий прогін — у записі `show` стоїть вміст значення; за старого порядку — попередження `reference-left`.

## Subtasks

### Subtask: Аналіз, виправлення, перевірка
> Author: `d7114bae` — Created: 11:11 — Status: `done`

**Progress:**
- [x] Причина: `visual` вище за `named-values` в `enabledPlugins` і відповідає на `show` у `tool.call` без `next`; `export` (у `tool.run`) те саме посилання розгорнув — `observed`
- [x] Design sign-off — розробник: «Ок» на варіант A разом із C (перестановка ключа у `~/.claude/settings.json` і попередження)
- [x] Код: `referenceLeft` (`hooks/show.ts`), `writtenInput` (`hooks/streams.ts`), прив'язка в `register.tsx`; тест у `tests/tools.test.ts`
- [x] Набір тестів задачі (`tools`, `streams`, `card`): 19 pass; tsc — чисто; `plugin validate` — passed
- [x] Живий прогін `show-refs` на 2.1.358, stream-json, sonnet: старий порядок — `reference-left`; новий — `show` і назва плану `session_view` розгорнуті, літеральний знак без попередження. VS Code — `unobserved`
- [x] Ключ `visual@claudemods` переставлено після `named-values@claudemods`
- [x] Рецензія, раунд 1 (чистий контекст, standard): 0 must · 5 should · 6 prefer
- [x] Виправлення раунду 1; набір тестів (`tools`, `streams`, `actions`, `session.measure`, `card`, `pane`): 45 pass; tsc — чисто; validate — passed
- [x] Термінал (`term.py`, 2.1.358, sonnet): до виправлення відмовлений `show` — «Interrupted — partial picture»; після — `Nothing drawn: named-values: refused before running: …`, запису немає
- [x] Рецензія, раунд 2 (дельта): 0 must · 2 should · 2 prefer; виправлено
- [x] Раунд 3 — confirm у головному контексті: виправлення дослівно за приписом; тест на гонку, набір зелений
- [x] Commit sign-off 11:46 — розробник: «Ок. Продовжуй» (дві правки концепту C_NVAL, коміт і відправлення в `origin/main`)

**Рішення виконавця:**
- D1 — попередження мовчить, коли вхід відрізняється від написаного моделлю: інакше малюнок з літеральним знаком дістав би хибне попередження. owner: executor · level: spec
- D2 — `export` і `session_view` попередження не мають: `export` проходить `named-values` за будь-якого порядку, а виправлений порядок покриває `session_view`. owner: executor · level: spec

- D3 — ознака відмови вище `show` — `isErrored` рядка, а не префікс чужого тексту: `show` відповідає лише результатом. owner: executor · level: spec
- D4 — потік з дописаним входом без виклику запису `interrupted` не лишає. owner: executor · level: spec
- D5 — рядок брифу субагента пропускається лише за іменем інструмента, а не за шляхом зі словом `session_view`: `visual` тепер бачить промпт із константами. owner: executor · level: code

**Fix records (раунд 1 → 2):**
- F1 — `refusedAbove`, `cardState`, `endTurn` (`hooks/places/cards.ts`); власник SP_VIS_02_18, SP_VIS_04_01; тест у `streams.test.ts`; живий прогін у терміналі
- F2, F3, F6 — Consequence SP_NVAL_DEC_25 переписано; SP_VIS_02_01
- F4 — концепт C_NVAL: зона розробника; текст погоджено на commit sign-off і внесено
- F5 — рядок реєстру todos; F7 — SP_NVAL_02_04; F8 — `TOOL_NAMED` (`hooks/session/remind.ts`), SP_SESS_02_05; F9 — тест і рядок очікувань; F10, F11 — виправлено

**Fix records (раунд 2 → 3):**
- R2-1 — `cardState`: помилка рядка ніколи не доходить до малювання з входу, хоч би чиє читання файлу йшло; тест «The error comes while the queued row…» у `streams.test.ts`
- R2-2 — рядок Changelog перенесено в парасольку SP_VIS; R2-3 — SP_NVAL_DEC_25; R2-4 — цей файл

**Spotted:** TOOL_DESCRIPTION named-values довший за 4 096 символів, які хост передає моделі, — беклог PL_NVAL

**Keep reasons:** «a call refused above show…» — regression (рецензія F1); «a reference of named-values left in the text…» — regression (дефект звіту: збій без помилки)

## Shared Activity Log

- 2026-12-28 11:11 [d7114bae] — created task
- 2026-12-28 11:46 [d7114bae] — done: рецензія раундів 1–3, живі прогони stream-json і термінал на 2.1.358, згода розробника на коміт
