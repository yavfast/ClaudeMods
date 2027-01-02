# Task: Група потоку — одна смуга; перевірена порада про читабельність (H1, M1 з archify)

> **Task ID:** `task_20270102_090406_flow-group-bands`
> **Created:** 2027-01-02 09:04
> **Last updated:** 2027-01-02 11:25
> **Status:** `done`
> **Contributors:** `claude-session-4c243c26`
> **Autonomy:** `checkpoints`
> **Decision zone:** `concept` — always the developer's

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `docs/visual.draw.sp.md` §02_08, `docs/visual.expectations.sp.md` §05_02; концепт `docs/visual.core.concept.md`; план — `docs/visual.p22.plan.md` |
| **Pipeline phase** | `commit` |
| **Role style** | `deliberate` — see `references/role-styles.md` (dev-flow skill) |
| **Stage** | `working` — моди встановлені й працюють у кожній сесії цієї машини |
| **Traceable ID** | `C_VIS` / `SP_VIS` / `PL_VIS` |

## Intent

- **Goal (why):** схеми з групами читаються: рамка групи не рветься на кілька з одним підписом; порада агентові про читабельність не погіршує схему (розробник: «do H1 та інші рекомендовані» — рекомендації [archify.md](../../docs/ext_adoption/archify.md)).
- **Target state:** розкладка `Flow` дає кожній групі одну рамку без чужих вузлів (H1); мод перевіряє власну розкладку й радить агентові лише правку, перевірену пробою (M1); навичка `visual:picture-design` називає межу підпису ребра.
- **Expected result:** на записах `show` цієї машини розірваних груп 0 (було 5 з 12 потоків з групами), інваріанти §05_02 тримаються, потоки без груп малюються як раніше (байт у байт, окрім зсуву портів). M2 відкладено (немає випадку), D1 не потрібна після H1.

## Subtasks

### Subtask: H1 + M1
> Author: `claude-session-4c243c26` — Created: 09:04 — Last updated: 10:09 — Status: `done`

**Goal:** специфікація → план → код → тести → рецензія → перевірка.

**Phase start:** `▶ spec · chat українська / docs українська · style deliberate · rules SPEC-01…06, DOC-01, DOC-02, PROC-01 · skills — · tools — · stage working`

**Progress:**
- [x] Прототип смуги й замір на записах `show` цієї машини: розірваних 5 → 0, вади в 6 → 3 потоках, порушень 0
- [x] Концепт (C_VIS_DEC_25 — `proposed`), специфікація (§02_08 «Смуга групи», «Перевірена порада», SP_VIS_DEC_23, DEC_24), план (фаза 22), глосарій, індекс
- [x] Design sign-off 09:57: розробник — «Радити перевірене (Recommended)» (C_VIS_DEC_25, A) і «Так, писати код»
- [x] Код, тести, навичка, документи (кроки A–E, G; 10:09): 135 pass у 15 файлах, tsc і validate чисті; заміри — Result фази 22. Відхилення: найбільший потік з групою +48 % часу (78 → 115 мс), ціль була ≤ 20 %
- [x] Рецензія раунд 1 (10:24): WARNINGS, усі 10 зауважень виправлено; 137 pass у 15 файлах, tsc чисто
- [x] Жива перевірка (10:25): Opus 5.6 і Sonnet 5.6 — рамки груп цілі, порада спрацювала й виконана (Result фази 22)
- [x] Commit sign-off 11:25: «ок»

**Work list:** — (згорнуто)

**Activity:**

## Review Rounds

| Round | Scope | Mode | Level | Baseline | Verdict | Carry-over |
|-------|-------|------|-------|----------|---------|------------|
| 1 | full | full | `standard` — складна логіка порядку й місця, змінений контракт §02_08, новий модуль | `6f84275cd6fda85a5aacfdd9167b80dd4c5aa1bf` | WARNINGS: 0 must, 6 should, 4 prefer (criticality peripheral — жодна не блокує); усі виправлено | — |
| 2 | delta (виправлення раунду 1) | confirm | — | дерево коміту | PASS: 137 pass, 4 зіпсовані копії падають, заміри в Result | — |

**Fix records (раунд 1 → 2):**
- S1 округлення й «байт у байт»: `crossPlaces` без смуг ставить `low + (length − end)/2` (старий `crossPlaces` у `7998bbe`); DEC_23, §05_01 — «окрім зсуву портів». Звірка: 3 000 випадкових без груп, без `portsApart` — 0 різниць.
- S2 зсув порту: `min(6, крок портів / 3)` — крок портів з `portsOf` (`crossSize / (n + 1)`); третина, а не половина з припису: два сусіди, зсунуті назустріч, лишаються окремо; заміри збирачів 48 / 0. §02_08 крок 8.
- S3 ключ повторів: `message` і `hint` разом (`draw.ts` `report`); §02_08 «Однакова порада…».
- S4 тести: `layout.test.ts` (порядок і ранг; порт вузла-збирача), `advice.test.ts` (два потоки однієї інструкції); 4 зіпсовані копії падають.
- S5 рядки власника й рівня в C_VIS_DEC_25. S6 `itemCount` лічить шари смуг (`spansOf`); §02_08 «Межа роботи», §01_11.
- Prefer: перевірка емодзі без умови, пробільні символи в `hint`, недосяжна гілка `shortenHint`, «45 символів».
- Пороги `READABLE` «right under» 17 → 18, «right bend» 8 → 9: вибірка (на 1 800 потоках 183 → 184 і 106 → 105), нижчі за пороги до фази (19, 10).

## Relevant Context

| Type | Name / Path | Note (added by) |
|------|-------------|-----------------|
| Doc | `docs/ext_adoption/archify.md` | H1, M1, D1 — джерело задачі — `claude-session-4c243c26` |

## Shared Activity Log

- 11:25 [claude-session-4c243c26] — done: розробник погодив коміт («ок»); фаза 22 PL_VIS completed
- 09:04 [claude-session-4c243c26] — created task

---

*This is a shared file. Each contributor owns their own subtask block and their own tagged entries in shared sections. See `phases/status.md` (dev-flow skill) for the full protocol.*
