# Task: Ліміт тексту правки `context_edit`: агент дізнається про 8000 символів лише з відмови

> **Task ID:** `task_20261203_152135_summary-limit`
> **Created:** 2026-12-03 15:21
> **Last updated:** 2026-12-03 15:48
> **Status:** `done`
> **Contributors:** `e8e0a15f`
> **Autonomy:** `checkpoints`

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `code` — `mods/context-editor/hooks/tools.ts` (EDIT_SCHEMA), `hooks/edits.ts` (textError, ADVISED_TEXT), `hooks/capabilities.ts` (Fit); spec SP_CTX_DEC_47 |
| **Pipeline phase** | `fix` |
| **Role style** | `n/a` — default |
| **Stage** | `working` — мод працює щодня на машині розробника, зовнішніх користувачів немає |
| **Traceable ID** | `SP_CTX_02_02`, `SP_CTX_01_02` (обмеження полів правки) |

## Intent

- **Goal (why):** у проєкті 4sharedFlutter агент, закриваючи задачу, кладе картку задачі в `collapse` і отримує `Rejected: edit 1: summary is too long (max 8000 chars).` — зайвий виклик і переписування картки майже при кожному закритті задачі.
- **Target state:** розробник (design sign-off): «Опис поля з рекомендованою довжиною. Але помилок при порушенні не повинно бути» — довгий текст правки приймається, схема `context_edit` радить 8000 символів.
- **Expected result:** у наступних сесіях закриття задачі не дає відмови `summary is too long`; картка задачі здебільшого тримається в рекомендованих 8000.

## Description

Факти (транскрипти `~/.claude/projects/-home-yavfast-Projects-4sharedFlutter/`, 2026-11-25…2026-12-03): 8 відмов у 4 сесіях, щоразу `collapse` (картка задачі чи запис етапу; 120–485 рядків), перший текст 8242–12353 символи, повтор — 4442–6179; решта правок пакета (drop хост-рядків) ставала в чергу як і має. Агент 4sharedFlutter (відповідь 2026-12-03): про ліміт не знав — у схемі поле `summary` без `maxLength`, ліміт видно лише в `note` тегу `disposable`; скорочена картка (~5k) не втратила нічого потрібного; найкорисніше — ліміт у схемі. Поведінка мода відповідає специфікації (MAX_TEXT = 8000, `docs/context_editor.constants.sp.md`; текст відмови — `docs/context_editor.edits.sp.md`, таблиця CheckShape). — `e8e0a15f`

## Subtasks

### Subtask: Діагностика й виправлення
> Author: `e8e0a15f` — Created: 15:21 — Last updated: 15:48 — Status: `done`

**Goal:** знайти причину відмов і зробити ліміт видимим агентові до виклику.

**Phase start:** `▶ fix:analysis · chat українська / docs українська · style n/a · rules concurrency, structure, error-handling, performance (mods/*/hooks/**) · skills claude-code (fresh), context-editing · tools phase-start (failing → вручну) · stage working`

**Progress:**
- [x] Аналіз: причина — ліміт не оголошено агентові (схема, навичка); відмова не каже довжини
- [x] Design sign-off — «Як повідомити ліміт?» → «Опис поля з рекомендованою довжиною. Але помилок при порушенні не повинно бути. Яка причина такого обмеження?»; «Чи лишати 8000?» → «Потрібно вияснити саму причину»; після пояснення (MAX_TEXT — запобіжник прототипу 7842616 без обґрунтування; для тексту правок розмір черги вже тримає MAX_QUEUE_BYTES) — «Яку довжину радити?» → «8000». Затверджено: `checkShape` не відхиляє довгі summary/text/description; поля схеми `context_edit` радять ADVISED_TEXT = 8000; MAX_TEXT лишається для note, resume_prompt, слота стану
- [x] Реалізація: `ADVISED_TEXT` і `textError` без межі довжини (`hooks/edits.ts`), опис поля TEXT у схемі `context_edit` (`hooks/tools.ts`); тести TST-15 (`tests/edits.test.ts`) і схеми (`tests/boundary.test.ts`)
- [x] Перевірка: tsc чистий; `edits`, `boundary`, `queue` — 173/173; `claude plugin validate` — passed
- [x] Docs sync: SP_CTX_DEC_47 (`decisions-21.sp.md`), 01_02 (`structures.sp.md`), 01_12 (`constants.sp.md`), 02_02–02_03 (`edits.sp.md`), покажчик рішень (`context_editor.sp.md`), `docs/_index.md`
- [x] Рецензія, раунд 1 (full, quick): WARNINGS — виправлено: Fit CompactBrief пропускає пункт, що не влазить (`hooks/capabilities.ts`, SP_CTX_02_55, тест у `tests/capabilities.test.ts`), PROC-01, назва TST-15, обсяг у файлі задачі; поза quick — покажчики DEC_47, відкат SP_CTX_06_01, коментар `tools.ts`
- [x] Раунд 2 (confirm): `capabilities`, `defer`, `edits`, `boundary`, `queue` — 205/205; tsc чистий
- [x] Harvest: правило STRUCT-06 (should, `rules/structure.md`); рядок `mods/context-editor` у `skills/build/run-map.md`
- [x] Commit sign-off — «Так, комітити»

**Activity:**
- 15:21 — агент 4sharedFlutter вважав, що впав увесь пакет; транскрипт показує, що відхилено лише `collapse`, решта стала в чергу
- 15:44 — рецензія знайшла другого читача тексту правки — CompactBrief (SP_CTX_02_55): строгий порядок Fit дав би витіснення брифу одним довгим записом; виправлено пропуском пункту, наслідок записано в SP_CTX_DEC_47
- 15:48 — задачу закрито на commit sign-off; агентові 4sharedFlutter — підсумок після коміту

## Review Rounds

| Round | Scope | Mode | Level | Baseline | Verdict | Carry-over (identity → severity, recurrence, prescribed fix[, bypassed list]) |
|-------|-------|------|-------|----------|---------|--------------------------------------------------------------------------------|
| 1 | full (round 1) | full | quick — дві модулі хуків, одна перевірка знята, опис поля в схемі | — (не знято) | WARNINGS | `hooks/capabilities.ts:481#logic:fit` → should, 1, пропускати пункт, що не влазить · task file PROC-01 → should, 1, час з `date` |
| 2 | fixes of round 1 | confirm | — | `0d05f6f748d4ff0133f9c635b5446545f41889ce` | PASS | — |

## Proportionality

- none — послаблень немає — [e8e0a15f] 2026-12-03
