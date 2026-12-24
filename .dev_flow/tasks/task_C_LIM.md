# Task: Мод про ліміти плану — концепт

> **Task ID:** `task_C_LIM`
> **Created:** 2026-12-23 19:39
> **Last updated:** 2026-12-24 10:19
> **Status:** `in-progress`
> **Contributors:** `8a09d8b0`
> **Autonomy:** `checkpoints`
> **Decision zone:** `concept` — always the developer's

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `concept` — [docs/usage_limits.concept.md](../../docs/usage_limits.concept.md) |
| **Pipeline phase** | `concept` |
| **Role style** | `deliberate` — default |
| **Stage** | `working` — моди встановлено й використовуються щодня |
| **Traceable ID** | `C_LIM` |

## Intent

- **Goal (why):** агент має знати про залишок лімітів плану й поводитися інакше, коли вони закінчуються (запит розробника у спайку [limits_effort](../../docs/limits_effort.spike.md))
- **Target state:** концепт мода, який доповнює те, що хост робить на ліміті сам
- **Expected result:** концепт із закритими розвилками, готовий до специфікації

## Subtasks

### Subtask: Концепт
> Author: `8a09d8b0` — Created: 19:39 — Last updated: 23:06 — Status: `in-progress`

**Goal:** що робить мод, коли попереджає, що радить агентові, де живе.

**Phase start:** `▶ concept · chat українська / docs українська · style deliberate · rules DOC-01, DOC-02, PROC-01 · skills claude-code (stale, звірено з 2.1.355) · tools — · stage working`

**Progress:**
- [x] Факти хоста на ліміті й справжні зупинки — спайк, Entry 9
- [x] Розвилки DEC_01–DEC_04 вирішив розробник; текст концепту, рядки покажчика й глосарія
- [x] DEC_05 — A (розробник); DEC_08 — документація й один прогін замість набору проб
- [x] DEC_10 — B, менший мод; ліміти на сторінці сесії — C_SESS_DEC_38 (розробник)
- [ ] **Next:** рішення розробника DEC_11, далі специфікація SP_LIM — phases/specification.md § Start Checklist
- [x] Рецензія концептів, раунди 1–3; коміт у `main` за дозволом розробника 2026-12-24
- [x] Ліміти в SP_SESS (02_35, DEC_56): рецензія специфікації, раунд 1 — без блокувальних, W1–W8 виправлено; план фази 24
- [x] Код фази 24: `hooks/session/limits.ts`, прив'язка, шапка, тести (узгодження дизайну: розробник, «Так, продовжуй», 2026-12-24)
- [x] L17: пройдено в stream-json; термінал, панель VS Code і `/reload-plugins` не спостережено
- [x] Фаза 24 PL_SESS у `main` (04f3cfa)
- [ ] DEC_11 (межі продовження без людини) — відповідь розробника до SP_LIM

**Work list:** `concept` · walked · end items: `.dev_flow/checklists/concept.md` § End items
- [x] `report` — чек-лист фази `.dev_flow/checklists/concept.md` перегенеровано (новіші SKILL.md, phase-start.md, concept.md, work-list.md, індекси) — references/phase-start.md § The phase checklist file → named: phase report
- [x] `report` — спайк limits_effort (Entry 9, висновок 1) і пункт 212 навички виправлено: на 5-годинному ліміті хост попереджає модель сам — phases/concept.md § Pre-Concept Checklist → named: phase report
- [x] `report` — DEC_06 і DEC_07 вирішив агент (рівень `specification`) — references/decision-levels.md § Owner test → named: phase report
- [x] `open` — DEC_05: чи продовжувати самому після тижневого вікна — docs/usage_limits.concept.md § DEC_05 → A (розробник)
- [x] `open` — DEC_08: припущення H1–H5 про хост — docs/usage_limits.concept.md § 1.3 → DEC C_LIM DEC_08
- [x] `report` — DEC_09 вирішив агент (рівень `specification`), після прогону перейшло на C: субагентів повертає підказка хоста, без переліку мода — references/decision-levels.md § Owner test → named: chat

**Activity:**
- 19:39 — задачу відкрито запитом розробника `/dev-flow concept`; тему взято зі спайку limits_effort
- 19:53 — розробник доповнив DEC_01: м'яка зупинка роботи й субагентів перед вичерпанням і коректне продовження після скидання
- 22:55 — розробник уточнив: основного агента хост продовжує сам, губляться субагенти; концепт перебудовано довкола їх повернення (§3.4, DEC_09), H1 і H4 змінено; DEC_05 ще без відповіді
- 22:58 — розробник: DEC_05 — A; проб не робити, «за підставні API можна отримати бан»; після пояснення дозволив імітацію на одному комп'ютері
- 23:06 — розробник запропонував документацію замість проб; вона, журнал змін і один прогін показали, що хост 2.1.347+ сам підказує продовжити субагентів → DEC_10
- 23:11 — розробник: DEC_10 — B; додав показ поточних лімітів у представленні сесії. Власний перелік субагентів прибрано (DEC_09 — C)
- 2026-12-24 09:36 — розробник: «Ok. Продовжуй» на пропозицію рецензії, коміту концептів у `main`, якщо вона пройде, і специфікації показу лімітів; це ж підтверджує C_SESS_DEC_38
- 2026-12-24 09:42 — раунд 1 рецензії не пройшов (2 must, 17 зауважень); усі виправлено, DEC_11 запропоновано розробникові
- 2026-12-24 09:48 — раунд 2: один `must` лишався (обрив після м'якої зупинки), раунд 3 пройшов із шістьма зауваженнями; усі виправлено, концепти закомічено окремо від специфікації
- 2026-12-24 09:51 — специфікацію показу лімітів рецензовано й виправлено, фазу 24 PL_SESS сплановано; чекає узгодження дизайну
- 2026-12-24 09:58 — розробник погодив вигляд і код показу лімітів («Так, продовжуй»); код і тести фази 24 написано
- 2026-12-24 10:05 — рецензія коду: зауважень шість, без блокувальних. Проба `limit-probe/out/reset1`: у простої хост прибирає вікно, що скинулося, без події → мить виміру освіжає лише відповідь моделі; `grow1`: відповіді субагента оновлюють ліміти

## Review Rounds

| Round | Scope | Mode | Level | Baseline | Verdict | Carry-over |
|-------|-------|------|-------|----------|---------|------------|
| 1 | full (round 1) | full | standard — два концепти, без коду | `d6b35dbdf7efcef6dbdd2a9719e9ffdea0c96be8` | FAIL | (1) contradiction/missing-mechanism, must: продовження обірваного ходу проти чекання хоста, `usage_limits.concept.md` §3.5 — розділити інтерактивний і неінтерактивний процес; (2) unverified-assumption, must: H6 і тригер проб H1–H3, §1.3 і DEC_08. Зауваження 3–19 виправлено разом |
| 2 | delta | full | standard — два `must` у концепті | `84745f84b19c4149b4412952a4b924264a3dcce4` | FAIL | (1) contradiction, must, recurrence 2: §3.5 — обрив після м'якої зупинки в терміналі; запис, чию роботу обірвано в інтерактивному процесі, має позначку «лише нагадати» (точніше за приписану умову про останній хід: та знімалася б наступним вдалим ходом); правило обірваного ходу для трьох моментів, рядок «знову обірвано». Пункт 2 закрито; W1–W7 виправлено разом |
| 3 | delta | full | standard — друга поява `must` | `fa93a7d5852dbc2736f368fe887e78d4d48fe6bc` | WARNINGS | — (W1–W6 виправлено, `confirm` головним агентом) |
| spec 1 | full (round 1) | full | standard — нова специфікація без коду | `fa93a7d5852dbc2736f368fe887e78d4d48fe6bc` | WARNINGS | — (W1–W8 виправлено, `confirm` головним агентом) |
| code 1 | full (round 1) | full | standard — новий чистий модуль, прив'язка й малювання | `8393464d8209bf46222ea08b27770cee83b5f2bb` | WARNINGS | — (W1–W6 виправлено, `confirm` головним агентом: тести, `tsc`, `validate`) |

## Coordination Notes

- 19:39 [8a09d8b0] — upstream: 0 incoming · 1 unpushed (fa4f737)

## Blocking Issues

—
