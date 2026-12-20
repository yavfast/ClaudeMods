# Task: Маскування `named-values` над чужим `context` результату (TD_20261219_143834)

> **Task ID:** `task_20261220_085852_named-values-context-mask`
> **Created:** 2026-12-20 08:58
> **Last updated:** 2026-12-20 09:27
> **Status:** `done`
> **Contributors:** `claude-session-c15f6098`
> **Autonomy:** `checkpoints`

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | [SP_NVAL_02_05](../../docs/named_values.hooks.sp.md#SP_NVAL_02_05) — Mask; todo [TD_20261219_143834_named-values-context-mask](../todos/_index.md) |
| **Pipeline phase** | `fix` — done |
| **Role style** | `meticulous` — default for `fix:verify` |
| **Stage** | `working` — моди працюють щодня на машині розробника, зовнішніх користувачів немає |
| **Traceable ID** | `C_NVAL` / `SP_NVAL` / `PL_NVAL` |

## Intent

- **Goal (why):** коли плагін нижче за `named-values` у ланцюгу `tool.call` додав до результату `context` з прихованим значенням (повернене `next-steps` при `named-values` вище — прогін nv3i), агент має отримати результат і нотатки замаскованими, а не відмову без змісту.
- **Target state:** розробник (`/dev-flow fix`, 2026-12-20): «fix TD_20261219_143834_named-values-context-mask»; запис TD: «Маскування `named-values` ламається, коли плагін нижче додав до результату `context` з прихованим значенням … витоку немає, губиться результат».
- **Expected result:** виклик, нотатки якого (від хуків нижче) містять приховане значення, повертає агентові вивід інструмента й ці нотатки з RefText замість вмісту; хост не відхиляє відповідь мода; `RESULT_WITHHELD` лишається лише для справжнього збою маскування; витоку прихованого вмісту немає.

## Description

Причину підтверджено зондом `.dev_flow/cache/live-test/ctx-keep-probe/` (прогін c1, CLI 2.1.347, sonnet, stream-json; два плагіни `--plugin-dir`: `ctxb` нижче додає запис `context`, `ctxa` вище відповідає по-різному): хост відмовляє хукові `tool.call`, чия відповідь змінює чи викидає запис `context`, який дав `next` — «returned a context without an entry a hook below attached (a hook adds to the context its next gave it; it may not leave an entry out)» (134 символи, як `errorChars=134` у nv3i). `ref` ні до чого: переписаний запис з `ref` теж відмова (v2), той самий масив чи рівна копія без `ref` — приймається (v3, v7), доданий у кінець запис — приймається (v5, v6), викинутий `context` — відмова з `ref` і без (v4, v8). Гіпотеза запису TD («бракує `ref`») хибна. — claude-session-c15f6098

## Subtasks

### Subtask: виправлення маскування нотаток хуків нижче
> Author: `claude-session-c15f6098` — Created: 08:58 — Last updated: 09:27 — Status: `done`

**Goal:** Mask повертає результат і нотатки замаскованими так, щоб хост прийняв відповідь; специфікація й тести за фактом хоста.

**Phase start:** `▶ review · chat українська / docs українська · style meticulous · rules CONC-01..03, STRUCT-01..09, ERR-01, PERF-01..03 (mods/*/hooks/**), DOC-01/02 (docs/**), PROC-01 · skills claude-code (plugin-hooks-context, -steps, -api), build/run-map · tools — (індекс порожній) · stage working`

**Progress:**
- [x] Аналіз: `mods/named-values/hooks/mask.ts` (`mask`), `hooks/calls.ts` (`onToolCall`, `constantHintOf`), `hooks/register.ts` (`.catch` → `callWithheld`), SP_NVAL_02_05, типи хоста 2.1.347 (`ToolCallResult.context`: «Kept whole from `next`»), журнал nv3i
- [x] Зонд ctx-keep-probe c1: причина — правило хоста «записи `context` від `next` лише доповнюються», не `ref`
- [x] Design sign-off — рішення розробника (діалог «Виправлення», 2026-12-20): «Результат і нотатки (Рекомендовано)» — `{ deny }` несе замаскований вивід інструмента й усі нотатки хуків нижче, замасковані; та сама допоміжна функція для гілки помилки (нотатки замість ERROR_NOTES_WITHHELD і тихої втрати); відкинуто «Лише для успіху» і «Точна причина відмови»
- [x] Специфікація: SP_NVAL_02_04, 02_05, тексти (data §01_08), verify §05_01, DEC_24
- [x] Код (`fix:implement`, style formal): `hooks/mask.ts` — DenyText, `{ deny }` з RESULT_AS_TEXT, замаскованим текстом і нотатками, коли запис `context` хука нижче мав входження; гілка помилки — та сама DenyText (ERROR_NO_TEXT); `textOf` перенесено з `calls.ts` у `mask.ts` (STRUCT-01); `hooks/texts.ts` — RESULT_AS_TEXT, NOTES_HEAD, ERROR_NO_TEXT замість ERROR_NOTES_WITHHELD; `tests/mask.test.ts` — випадки SP_NVAL_05_01
- [x] Verify (`fix:verify`, style meticulous): набір задачі — увесь мод (зміна `texts.ts`, карта запусків): `claude plugin test mods/named-values` 177/177 (1,96 с), `tsc` (тимчасовий tsconfig, типи 2.1.347) чисто, `claude plugin validate` пройшов, `skill-check.sh` пройшов; живий прогін `ctx-keep-probe/verify.py` v1 (stream-json, sonnet): хост узяв `{ deny }`, агент прочитав `CTXS ok` і нотатку з RefText, гілка помилки — так само, секрет лише у вводі `write`; файли сесії прогону прибрано
- [x] Docs sync: специфікації named_values (hooks §02_04/§02_05, data §01_08, verify §05_01, парасолька DEC_24), next_steps.sp.md §03_03, next_steps.verify.sp.md §05_04, CLAUDE.md (абзац next-steps), навичка хоста — пункт 206 оновлено, 207 новий; концепт, плани, `_index`/`_glossary`/`_framework`, навичка `using-values` — без змін (форму відповіді концепт не називає; нових префіксів, термінів, модулів немає; `reference.md` 8992/9000, текст відмови пояснює себе сам); TD → `promoted`; зонд у `.dev_flow/cache/_index.yaml`
- [x] Рецензія: раунд 1 (чистий субагент, full, `standard`) — WARNINGS, 7 рекомендаційних під критичністю `supporting`; застосовано 1–3, 5–7 і власну знахідку (рядок §05_01 «приховане лише в `context` помилки» за DEC_24), 4 (гілка захоплення губить нотатки, було до зміни) → межа в DEC_24 Consequence + TD_20261220_092210_capture-notes; раунд 2 `confirm` у головному контексті: 177/177, `tsc` чисто, validate; мутант без другого MaskText падає на новій перевірці
- [x] Збір досвіду (Step 6): правило — ні (інваріант — правило хоста, пункт 207 навички); навичка — пункти 206/207; профіль — форма `grep -E '{…'` (ugrep); todo — TD_20261220_092210_capture-notes, свідчення до TD_20261217_155500 (позначка захоплення у звіті субагента); карта запусків — без змін (рецепт тимчасової теки вже там)

- [x] Коміт — підпис розробника «ok» (2026-12-20)

## Work list

### fix:analysis
- [x] `open` — варіант виправлення → рішення розробника «Результат і нотатки»

## Review Rounds

| Round | Mode | Level | Scope | Baseline | Result | Carry-over |
|-------|------|-------|-------|----------|--------|------------|
| 1 | full | `standard` — змінено контракт відповіді Mask (SP_NVAL_02_05) і тексти (§01_08), виклики в одному модулі, критичність `supporting` | full | `4a9133ff3c12435e8387442b89f394ab5577533b` | WARNINGS (7 advisory) | — |
| 2 | confirm | — | застосовані рекомендації | `7538d9cb5f83b35d201df996cd87ec004be56759` | PASS | — |

## Proportionality

- created зонд `ctx-keep-probe` (плагіни `ctxa`, `ctxb`, `ctxs`, драйвери `drive.py`, `verify.py`, протоколи `out/`) — `.dev_flow/cache/live-test/ctx-keep-probe/` (git ігнорує) — [claude-session-c15f6098] 2026-12-20

## Activity

- 08:58 [claude-session-c15f6098] — задачу створено з TD_20261219_143834; чекліст `.dev_flow/checklists/fix.md` згенеровано; зонд ctx-keep-probe c1 спростував гіпотезу `ref`: хост відхиляє зміну чи пропуск запису `context`, що його дав `next`
- 09:03 [claude-session-c15f6098] — design sign-off: «Результат і нотатки (Рекомендовано)»; контракт SP_NVAL_02_05 змінюється → рішення DEC_24 у специфікації перед кодом
- 09:10 [claude-session-c15f6098] — код, тести, живий прогін v1 і docs sync готові; рецензія далі
- 09:25 [claude-session-c15f6098] — рецензія: раунд 1 WARNINGS, рекомендації застосовано (знахідка 4 → TD_20261220_092210_capture-notes), раунд 2 confirm PASS; збір досвіду; далі підпис коміту
- 09:27 [claude-session-c15f6098] — підпис коміту: «ok»; задачу закрито
