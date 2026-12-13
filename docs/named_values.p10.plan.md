# Іменовані значення (мод named-values) — Implementation Plan: фаза 10 — Константи й перелік на початку сесії

> **Code:** PL_NVAL (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-12-13
> **Umbrella:** [PL_NVAL](./named_values.plan.md)

### Phase 10 — Константи й перелік на початку сесії (`hooks/texts.ts`, `hooks/start.ts`, `hooks/tool.ts`, `hooks/register.ts`, `skills/using-values/`) [DONE]  {#PL_NVAL_P10}

**Depends on:** Phase 9
**Implements:** [3.10 концепту](./named_values.mechanisms.concept.md#C_NVAL_03_10) з [DEC_18](./named_values.concept.md#C_NVAL_DEC_18) і [DEC_19](./named_values.concept.md#C_NVAL_DEC_19) ([DEC_10](./named_values.concept.md#C_NVAL_DEC_10) переглянуто), рядки 3.4, 3.6, 3.8, 3.9 за ними; [§01_08](./named_values.data.sp.md#SP_NVAL_01_08) (TOOL_DESCRIPTION, SPAWN_LINE, START_LIST, START_TAIL), [§01_09](./named_values.data.sp.md#SP_NVAL_01_09) (START_LIST_MAX), [§01_11](./named_values.data.sp.md#SP_NVAL_01_11), [hooks §02_12](./named_values.hooks.sp.md#SP_NVAL_02_12) StartList, [SP_NVAL_DEC_13](./named_values.sp.md#SP_NVAL_DEC_13), рядок відкату [§06_01](./named_values.sp.md#SP_NVAL_06_01); поділ плану ([PL_NVAL_DEC_07](./named_values.plan.md#PL_NVAL_DEC_07)).
**Verify:** [SP_NVAL_05_01](./named_values.verify.sp.md#SP_NVAL_05_01) — рядки StartList і «Тексти — константи» (unit), `skill-check.sh`; [SP_NVAL_05_03](./named_values.verify.sp.md#SP_NVAL_05_03) «Константи й перелік на початку сесії» — live на sonnet у stream-json.

**Крок A — поділ плану** ([PL_NVAL_DEC_07](./named_values.plan.md#PL_NVAL_DEC_07)): фази 1–9 дослівно у файли `named_values.p<NN>.plan.md`, як у PL_CTX; парасолька тримає Goal, Technology Decisions, Required Knowledge, Progress, таблицю фаз, Backlog, DEC і Changelog; якорі без змін. Зроблено разом із дизайном фази 10, до нового матеріалу.

**Крок B — тексти** (`texts.ts`): у TOOL_DESCRIPTION — речення констант після речення про права (текст = §01_08); у SPAWN_LINE — вказівка про константи перед реченням навички; START_LIST(tool), START_TAIL(tool, n), START_LIST_MAX. У tool [§02_08](./named_values.tool.sp.md#SP_NVAL_02_08) Purpose — нова довжина TOOL_DESCRIPTION.

**Крок C — StartList.** `start.ts` (чистий): StartList(deps, e, sid, listed) → текст | null за псевдокодом hooks §02_12; рядки — функцією рядка `list` з `tool.ts` (експорт без зміни форми рядка). `register.ts`: множина `listed` у пам'яті модуля; наявний хук `prompt.submit` спершу кличе StartList (збій — рядок налагодження, без контексту), додає текст до `e.context` і передає подію OnSubmit; `.catch` хука лишається як є. StartList і OnSubmit не перетинаються: перший — промпт без `turnId` і не `peer`, другий — промпт `peer` з `turnId`. Тести `tests/start.test.ts` (рядки StartList §05_01), рядок «Тексти — константи» в наявних тестах текстів.

```
on prompt.submit (e):
    sid = session id
    text = TRY StartList(startDeps, e, sid, listed) CATCH err: debug('start list failed: ' + reason); null
    e1 = text ? { ...e, context: [...(e.context ?? []), text] } : e
    RETURN onSubmit(agentDeps, e1, next)
```

**Крок D — навичка.** `SKILL.md` — розділ констант (коли, як, де вживати, приховане — не в документацію, хибна константа) і речення про перелік на початку сесії, у межах SKILL_MAX; `scenarios.md` — сценарій «константа для шляху й команди» і «скрипт чи документ із посиланнями»; `reference.md` — константа в правах, посилання у файлах, перелік на початку сесії. `skill-check.sh` проходить без змін.

**Крок E — документи й карта.** README (розділ `named-values`: константи, перелік на початку сесії), CLAUDE.md (розділ мода: константи, StartList у `prompt.submit`, модуль `start.ts`), `docs/_framework.md` (модуль `start`), `.session-view/map.json` (модуль `start.ts` в об'єкті хуків).

**Крок F — живий прогін** рядка §05_03 «Константи й перелік на початку сесії»: stream-json, `claude-sonnet-5-5`, установлений мод (робоче дерево), тимчасовий проєкт із файлом `PROJECT` (константа `repo_dir` з приміткою, приховане `tok` на фальшивому вмісті); три задачі окремими запусками; за кожним — чи агент вжив `※repo_dir` без `list`, скільки констант записав і скільки разів писав посилання замість тексту, що потрапило в скрипт і README; ціна — довжина TOOL_DESCRIPTION і кешовані токени запиту (`usage.py`). Протокол — `.dev_flow/cache/live-test/named-values-constants/`; після прогону — файл простору тимчасового проєкту видалено, інших файлів `~/.claude/named-values` прогін не чіпає.

**Result:** 2026-12-13 — кроки B–E: тексти (TOOL_DESCRIPTION 2 105 символів), `start.ts` (StartList), `listLines` у `tool.ts`, хук `prompt.submit` зі StartList перед OnSubmit, `tests/start.test.ts` (рядки StartList §05_01) і рядок «Тексти — константи» (126 тестів мода зелені; 11 мутантів StartList убито), навичка (`SKILL.md` 3 962 / 4 000, `scenarios.md` 7 093, `reference.md` 8 760 символів; `skill-check.sh` проходить), README, CLAUDE.md, `_framework.md`, карта. Крок F — живий прогін, **stream-json**, claude CLI 2.1.346, `claude-sonnet-5-5`, установлений мод, одна серія з чотирьох прогонів (t1, t2, t3 двічі; протокол `.dev_flow/cache/live-test/named-values-constants/protocol.md`): перелік на початку сесії — pass 4/4 (вкладення `hook_additional_context` першого промпту, без вмісту прихованого); константа з переліку без `list` — pass у t1 і t2 (посилання в першому ж виклику); посилання замість шляху в скриптах і документах — частково: t3a — шлях буквально 5 разів, обидва файли з буквальним шляхом; t3b — посилання лише у вмісті скрипта (файл отримав значення), шлях буквально 4 рази, README з буквальним шляхом; нова константа для шляху, що повторюється (пункт 2 рядка §05_03) — unobserved: жодна задача не повторила шлях чи команду в кількох викликах (t2 злила три запуски в один цикл оболонки), нових констант — 0 у 4 прогонах; пункт 3: README без `tok` — pass, скрипт тримає значення константи — у t3a буквально, у t3b через посилання; `tok` — ні у файлах, ні в транскриптах, pass 4/4. Термінал — не запускали (крок F — лише stream-json). Після раунду 1 рецензії: кожен рядок переліку маскується цілком, примітка теж (F1), відкинутий промпт повертає сесію з `listed` (F2), картка не дає порожнього рядка на кінцевому символі нового рядка (P2); тести мода зелені. Нагадування мода про буквальне значення ([C_NVAL_DEC_18](./named_values.concept.md#C_NVAL_DEC_18) B2) — у беклозі до рішення розробника.

## Changelog

| Date | Change |
|------|--------|
| 2026-12-13 | Фазу 10 додано: константи (значення з правом RO), інструкції в описі інструмента, навичці й рядку субагента, перелік значень проєкту й глобального на початку сесії ([C_NVAL_DEC_18](./named_values.concept.md#C_NVAL_DEC_18), [C_NVAL_DEC_19](./named_values.concept.md#C_NVAL_DEC_19), розробник) |
| 2026-12-13 | Фазу 10 виконано: кроки B–F, Result за хостом і серією (DOC-02) |
| 2026-12-13 | Рецензія фаз 9–10, раунд 1: Result — пункти 2 і 3 рядка §05_03 за очікуваннями (DOC-02, P1), правки F1, F2, P2 |
