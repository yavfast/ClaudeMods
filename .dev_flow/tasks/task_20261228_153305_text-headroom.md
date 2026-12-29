# Task: запас у текстах модів — описи інструментів і навичка context-stages

> **Task ID:** `task_20261228_153305_text-headroom`
> **Created:** 2026-12-28 15:33
> **Last updated:** 2026-12-29 09:01
> **Status:** `done`
> **Contributors:** `ea5841c8`
> **Autonomy:** `checkpoints`
> **Decision zone:** `concept` — always the developer's

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `spec` — SP_NVAL (опис `values`), SP_VIS (опис `show`), SP_SESS (опис `session_view`), SP_CTX_02_27 (навичка `context-stages`) |
| **Pipeline phase** | `done` |
| **Role style** | `investigative` — default |
| **Stage** | `working` — моди встановлені, працюють у кожній сесії |
| **Traceable ID** | SP_NVAL / SP_VIS / SP_SESS / SP_CTX |

## Intent

- **Goal (why):** три описи інструментів стоять упритул до межі хоста 4096 символів (`values` 4092, `show` 4013, `session_view` 3933), навичка `context-stages` — до межі проєкту 9000 (8999). Наступна зміна текстів (правило відмови від навички, `TD_20261227_124400_skill-refusal-other-mods`) не має куди лягти. Розробник: «Трохи стисни розміри описів навичок, щоб вони поміщалися в ліміт хоста. Другорядне можна винести в окремі документи».
- **Target state:** описи `values`, `show`, `session_view` — до приблизно 3600 символів, `context-stages/SKILL.md` — до приблизно 8500; другорядне — в документах навичок, які агент дістає за потреби. Цілі показано розробникові, відповідь: «Ок. Продовжуй».
- **Expected result:** агент має ті самі можливості; жодна форма, яку опис прибрав, не лишилася без місця, де її прочитати.
- **Outcome check:** — (наступна задача, оптимізація завантаження навичок, покаже, чи запасу досить).

## Subtasks

### Subtask: Стиснення текстів
> Author: `ea5841c8` — Created: 15:33 — Last updated: 2026-12-29 09:01 — Status: `done`

**Phase start:** ▶ fix:analysis · chat українська / docs українська · style investigative · rules STRUCT-06, STRUCT-08, DOC-01 · skills plugin-hooks 14 · tools — · stage working

**Progress:**
- [x] Вимір усіх описів інструментів і навичок (15:20): нічого не перевищує межу; упритул — три описи й одна навичка
- [x] План правок (до 15:40): в описах лишаються форми виклику й правила розробника (протокол аліасів, «малюнок — відповідь», межа етапу тим самим кроком); іде те, що вже тримають документи навичок
- [x] Тексти, документи, специфікації (15:40): `values` 4092 → 3774, `show` 4013 → 3612, `session_view` 3933 → 3649, `context-stages` 8999 → 8514; `scenarios.md` §3 — речення про довший текст для субагента; SP_NVAL (data §01_08, tool Purpose), SP_VIS §02_06, SP_SESS §02_01, SP_CTX_02_27
- [x] Тести: named-values `tool.test.ts` 25 pass; visual `notation`, `tools`, `session.agentplan` 73 pass; три `skill-check`/`skill-limits` — чисто; `plugin validate` visual і named-values — passed. `tsc` не запускався: змінено лише рядкові літерали (unobserved)
- [x] Рецензія: раунд 2 — pass (дві поради щодо формулювань у SP_CTX виправлено; «tell it op read» лишено); раунд 1 — changes needed (4 blocking: твердження в SP_SESS §827, SP_CTX curation/reload, C_NVAL 3.2 стали хибними; `review: agent` без пояснення), виправлено: чотири межі маскування лишилися в описі `values`, решту вирівняно
- [x] Commit sign-off 2026-12-29 09:01 — розробник: «ok»

**Next:** — (наступна розмова розробника: оптимізація завантаження й використання навичок агентами; документи навички named-values стоять упритул до меж проєкту)

## Activity

- 2026-12-28 15:33 [ea5841c8] — створено; обсяг і цілі погоджено з розробником
- 2026-12-29 09:01 [ea5841c8] — done: `values` 3774, `show` 3612, `session_view` 3649, `context-stages` 8514; наживо не перевірено (unobserved)
