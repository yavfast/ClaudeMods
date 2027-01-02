# Task: Інфографіка в контексті агента замість тексту

> **Task ID:** `task_20270102_141535_context-infographic`
> **Created:** 2027-01-02 14:16
> **Last updated:** 2027-01-02 14:47
> **Status:** `done`
> **Contributors:** `911c870e`
> **Autonomy:** `checkpoints`
> **Decision zone:** `concept` — always the developer's

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `spike` — [docs/context_infographic.spike.md](../../docs/context_infographic.spike.md) |
| **Pipeline phase** | `research` |
| **Role style** | `exploratory` — default |
| **Stage** | `working` — моди встановлено й використовуються щодня |
| **Traceable ID** | `n/a` |

## Intent

- **Goal (why):** тримати інформацію в контексті агента компактніше, ніж текстом: графічно, інфографікою (inferred: менше токенів за ту саму користь)
- **Target state:** відомо, скільки коштує зображення в контексті робочих моделей, що агент читає з нього надійно, а що ні, і яким шляхом мод може його покласти
- **Expected result:** відповідь на три питання з вимірами й варіанти для концепту

## Subtasks

### Subtask: Спайк
> Author: `911c870e` — Created: 14:16 — Last updated: 14:47 — Status: `done`

**Goal:** документація, чужий досвід і власний вимір: ціна, точність, шлях зображення в контекст.

**Phase start:** `▶ research · chat українська / docs українська · style exploratory · rules PROC-01, DOC-01 · skills context-editing, session-view, claude-code · tools — · stage working`

**Progress:**
- [x] Рамка спайку
- [x] Вимір ціни й точності на Opus 5.6 і Sonnet 5.6 (278 запитів, ≈ $12,7)
- [x] Шлях зображення в контекст через хост (зонд-плагін, 4 сесії)
- [x] Висновок у спайку, навичка `image-context-evidence`, пункт 223 навички хоста, запис кешу
- [x] Рецензія: раунд 1 FAIL (3 `must`, 5 `should`, 7 `prefer`), виправлено; доміряно схему на 9 вузлів
- [x] Рецензія: раунд 2 WARNINGS (1 `should`, 5 `prefer`), виправлено
- [x] Згода розробника на коміт

**Work list:** `research` · walked · 0 carry; відкрите — todo `TD_20270102_144122_image-context-hybrid`

**Activity:**
- 14:16 — задачу відкрито запитом розробника `/dev-flow research`
- 14:47 — задачу завершено, коміт дозволив розробник

## Review Rounds

| Round | Scope | Mode | Level | Baseline | Verdict | Carry-over |
|-------|-------|------|-------|----------|---------|------------|
| 1 | full | full | quick — документація й знання проєкту, коду модів немає | dcc3b5e + робоче дерево | FAIL | 3 `must`: хибний запис про дозвіл у пункті 223, не показані картки 60 %, висновок про стрілки на завеликій схемі; 5 `should`: гроші проти місця, причина довшого виводу, умови виміру, версія твердження про згортку, підгонка розміру хостом |
| 2 | виправлення раунду 1, нова серія й зонди | full | quick | робоче дерево після раунду 1 | WARNINGS | — (`should` і `prefer` виправлено) |

## Blocking Issues

—
