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

## Outcome

SP_CTX_DEC_47: довгі summary/text/description приймаються, поле схеми радить 8000 символів (MAX_TEXT — запобіжник прототипу без функції для правок); Fit брифу `/compact` хоста пропускає пункт, що не влазить; правило STRUCT-06; рецензія — 2 раунди, тести 205/205.

**Commits:** 5af0c38 (2026-12-03)

---

Full history: ../session_history/session_2026-12-22.md (лише на машині розробника: git цієї теки не відстежує); повний файл до стиснення — `git show 76c87c2:.dev_flow/tasks/task_20261203_152135_summary-limit.md`.
