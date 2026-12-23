# Task: Ліміти підписки й самонастройка effort агента

> **Task ID:** `task_20261223_153700_limits-effort`
> **Created:** 2026-12-23 15:37
> **Last updated:** 2026-12-23 16:40
> **Status:** `done`
> **Contributors:** `8a09d8b0`
> **Autonomy:** `checkpoints`
> **Decision zone:** `concept` — always the developer's

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `spike` — [docs/limits_effort.spike.md](../../docs/limits_effort.spike.md) |
| **Pipeline phase** | `research` |
| **Role style** | `exploratory` — default |
| **Stage** | `working` — моди встановлено й використовуються щодня |
| **Traceable ID** | `n/a` |

## Intent

- **Goal (why):** агент має знати про залишок лімітів підписки й поводитися інакше, коли вони закінчуються; і сам підбирати глибину мислення (свою й субагентів) під складність задачі, без overthinking
- **Target state:** відомо, що з цього дає хост Claude Code, чого коштує й де межі; є варіанти для концепту
- **Expected result:** відповідь на два питання з доказами й рекомендація наступного кроку

## Subtasks

### Subtask: Спайк
> Author: `8a09d8b0` — Created: 15:37 — Last updated: 16:40 — Status: `done`

**Goal:** документація, типи хоста й живий зонд: ліміти в сесії, effort головного агента й субагентів, ціна зміни для кешу.

**Phase start:** `▶ research · chat українська / docs українська · style exploratory · rules PROC-01, DOC-01 · skills claude-code, context-editing · tools — · stage working`

**Progress:**
- [x] Рамка спайку, типи хоста 2.1.355
- [x] Документація, зонд `effort-probe` (16 прогонів на підставному API, 69 живих сесій), висновок у спайку, пункти 211–212 навички, запис кешу
- [x] На «Ok» розробника: `CLAUDE_CODE_SUBAGENT_EFFORT=medium` у налаштуваннях користувача, розділ «Effort of subagents» у `CLAUDE.md`; перевірено на підставному API: субагент без рівня — `medium`, з `effort: high` — `high`, сесія — `xhigh`
- [x] Рецензія: раунд 1 FAIL (9 `should`, 5 `prefer`), усе виправлено; раунд 2 `confirm` PASS
- [x] Коміт за згодою розробника

**Work list:** `research` · закрито: відкритих перевірок немає; поза спайком — виграш від нижчого рівня субагентів, якість на Opus (`medium` проти `xhigh`), рівень субагента через `turn.step`, поведінка на справжньому ліміті

**Activity:**
- 15:37 — задачу відкрито запитом розробника `/dev-flow research`

- 15:46 — перша серія про ліміти (8 сесій) зіпсована відмовою дозволу на `python3`; повторено 9 сесіями

- 15:53 — розробник указав на офіційну документацію про рекомендований рівень; спайк доповнено (Entry 8), виправлено дві хибні тези: «чисел не опубліковано» і неповний опис параметра `effort` в `Agent`

## Review Rounds

| Round | Scope | Mode | Level | Baseline | Verdict | Carry-over |
|-------|-------|------|-------|----------|---------|------------|
| 1 | full | full | quick — документація й знання проєкту, коду модів немає | f5c71c2 + робоче дерево | FAIL | 9 `should`: тривалість переписування `turn.step`, джерела двох цитат, одиниця середніх, змішані умови порівняння, завищені висновки, питання 3, пункт 211, межі правила в `CLAUDE.md` |
| 2 | правки раунду 1 | confirm | — | — | PASS | — |

## Blocking Issues

—
