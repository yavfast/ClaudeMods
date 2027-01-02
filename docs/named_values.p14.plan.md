# Іменовані значення (мод named-values) — Implementation Plan: фаза 14 — Відповідь на прохання відкрити навичку

> **Code:** PL_NVAL (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-12-29
> **Umbrella:** [PL_NVAL](./named_values.plan.md)

### Phase 14 — Відповідь на прохання відкрити навичку (`hooks/texts.ts`, `hooks/skillask.ts`, `hooks/calls.ts`, `hooks/register.ts`)  {#PL_NVAL_P14}

**Depends on:** Phase 13
**Implements:** [C_NVAL_DEC_25](./named_values.concept.md#C_NVAL_DEC_25), [3.9 концепту](./named_values.mechanisms.concept.md#C_NVAL_03_09); [SP_NVAL_02_20](./named_values.hooks.sp.md#SP_NVAL_02_20) (SkillAsk), [data §01_08](./named_values.data.sp.md#SP_NVAL_01_08) (TOOL_DESCRIPTION), [SP_VIS_DEC_22](./visual.decisions.sp.md#SP_VIS_DEC_22)
**Verify:** [SP_NVAL_02_20](./named_values.hooks.sp.md#SP_NVAL_02_20) «Перевірка»: модульні тести й живий сценарій першого виклику `values`
**Task:** `task_20261229_105706_skill-refusal-mods`; разом з [PL_VIS_P21](./visual.p21.plan.md#PL_VIS_P21) і [PL_NEXT_P10](./next_steps.plan.md#PL_NEXT_P10)

**Goal:** агент, що викликає інструмент значень без навички `named-values:using-values`, чує прохання відкрити її й правило відповіді в описі інструмента і в результаті першого такого виклику сесії.

**Крок A — тексти** (`hooks/texts.ts`): речення SKILL_ANSWER, останнє речення TOOL_DESCRIPTION з ним, SKILL_ASK. Тест: опис у межі DESCRIPTION_MAX.

**Крок B — новий модуль `hooks/skillask.ts`** (чистий; імпортує лише `texts.ts`): SkillOpened над рядками розмови і SkillAskOf — умови [§02_20](./named_values.hooks.sp.md#SP_NVAL_02_20) «Коли», позначка сесії в `asked` до першого очікування (CONC-03), рядок останнім у `context`; збій читання рядків — запис налагодження й відповідь як є (ERR-01). Тест `tests/skillask.test.ts`.

**Крок C — OnToolCall і зв'язування** (`hooks/calls.ts`, `hooks/register.ts`): гілка власного інструмента після Mask кличе SkillAskOf; CallDeps дістає `asked` (пам'ять модуля) і `rows()` (`$.session.messages()`). Наявні тести OnToolCall дістають нові поля залежностей.

**Крок D — документи.** Таблиця шарів `docs/_framework.md`, карта проєкту, `CLAUDE.md` — абзац мода named-values.

**Крок E — перевірка.** `claude plugin validate mods/named-values`; тести задачі в тимчасовій теці (`skillask`, `calls`, `tool`); `tsc` з тимчасовим tsconfig; `sh mods/named-values/tests/skill-check.sh`. Живі прогони — один драйвер на три моди (`.dev_flow/cache/live-test/skill-ask/`, stream-json, як його пускає VS Code; Opus 5.6 і Sonnet 5.6; встановлені моди читаються з робочого дерева, тож `--plugin-dir` не потрібен). Сценарій мода: запит, що веде до першого виклику інструмента; очікування — або агент сам відкрив навичку до виклику (рядка немає), або відповідь першого виклику несе рядок SKILL_ASK, і тоді агент у тому ж ході відкриває навичку чи каже людині причину й умову; другий виклик тієї ж сесії рядка не несе. Результат — таблиця за моделлю й сценарієм (DOC-02).

**Result** (2026-12-29): кроки A–E. Модульні тести задачі — 77 pass у 7 файлах (`skillask`, `calls`, `tool`, `agents`, `start`, `templatehooks`, `constants`); `tsc`, `claude plugin validate`, `skill-check.sh` — чисто; опис `values` — 3 878 символів (межа 4 096). Наживо (драйвер `.dev_flow/cache/live-test/skill-ask/live.py`, два запити в одній сесії; хост CLI 2.1.358, stream-json (`claude -p`, як його пускає VS Code), встановлені моди з робочого дерева. У терміналі, після `--resume` і з субагентом прогонів не було (unobserved): там рядок і його межі тримаються на модульних тестах і типах хоста):

| Сценарій | Sonnet 5.6 | Opus 5.6 |
|----------|------------|----------|
| direct, перший текст рядка («before you name, capture or hand over a value») | 1 з 2: рядок прийшов в обох; один прогін відкрив навичку одразу, другий викликав `list` без навички й умови не назвав | 0 з 1: рядок прийшов; агент сказав причину й умову, не прочитавши навички, і викликав `list` без неї |
| direct, текст рядка в коді («before your next call that names, reads or uses a value») | pass ×2: рядок у відповіді першого виклику; перед наступним викликом `values` агент відкрив навичку; другий виклик без рядка | pass ×1: те саме, агент сказав людині, що спершу відкриє навичку |
| natural — запит не називає ні інструмента, ні навички | pass ×1: навичку відкрито до першого виклику, рядка немає | pass ×1: те саме |

Текст рядка змінено після перших трьох прогонів; ширший обсяг рядка проти опису інструмента розробник підтвердив у діалозі 2026-12-29 ([C_NVAL_DEC_25](./named_values.concept.md#C_NVAL_DEC_25), Rationale).
