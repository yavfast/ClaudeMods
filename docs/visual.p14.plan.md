# Мод графічного показу — Implementation Plan: фаза 14 — Навичка вибору малюнка

> **Code:** PL_VIS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-12-01
> **Umbrella:** [PL_VIS](./visual.plan.md)

### Phase 14 — Навичка вибору малюнка (`skills/`, `hooks/notation/tooltext.ts`) [DONE]  {#PL_VIS_P14}

**Depends on:** [Phase 13](./visual.p13.plan.md#PL_VIS_P13)
**Implements:** [SP_VIS_02_19](./visual.notation.sp.md#SP_VIS_02_19) (файл навички, розділи, межі, перевірка), [SP_VIS_02_06](./visual.notation.sp.md#SP_VIS_02_06) (перший рядок TOOL_TEXT — коли малювати й малюнок як відповідь, другий — навичка; TOOL_TEXT_MAX), [SP_VIS_01_11](./visual.sp.md#SP_VIS_01_11) (TOOL_TEXT_MAX, SKILL_NAME, SKILL_DESC_MAX, SKILL_MAX_CHARS), [SP_VIS_DEC_14](./visual.decisions.sp.md#SP_VIS_DEC_14)
**Verify:** [SP_VIS_05_01](./visual.expectations.sp.md#SP_VIS_05_01) рядки «TOOL_TEXT, межа, перший і другий рядки» і «Навичка вибору малюнка»; [SP_VIS_05_03](./visual.expectations.sp.md#SP_VIS_05_03) «Навичка вибору малюнка» наживо, з оцінкою розробника; решта рядків §05_01–05_04 лишається зеленою — малюнки не змінюються

Мета фази ([C_VIS_DEC_13](./visual.look.concept.md#C_VIS_DEC_13), [C_VIS_DEC_14](./visual.look.concept.md#C_VIS_DEC_14), запит розробника 2026-12-01): агент обирає вид, місце й дизайн малюнка за змістом і місцем запиту з навички мода, а показаний малюнок не переказує текстом. Під час живого прогону розробник переглянув [C_VIS_DEC_05](./visual.look.concept.md#C_VIS_DEC_05): малювати щоразу, коли відповідь має візуальну форму, таблиці — компонентом `Table`; фаза несе й цю зміну першого рядка TOOL_TEXT і навички.

What to do:
- `mods/visual/skills/picture-design/SKILL.md`: frontmatter (`name`, `description` дослівно за §02_19), розділи тіла в порядку §02_19 англійською, останній рядок — авторство джерела; ≤ SKILL_MAX_CHARS символів; без сигнатур і чисел бюджету. Зміст — із навички джерела (`ext_repos/diagram-design` @ `795eec4`, `skills/diagram-design/SKILL.md` §1–§4, §7, §9), перекладений на компоненти словника v1 (§01_07): переказ своїми словами, не копія.
- `mods/visual/tests/skill-check.sh`: перевірки §02_19; одноразово — на тимчасовій копії навички з `` `Gantt` `` (код 1), копія не зберігається.
- `hooks/constants.ts`: TOOL_TEXT_MAX, SKILL_NAME.
- `hooks/notation/tooltext.ts`: перший рядок TOOL_TEXT_HEAD за §02_06 (коли малювати — C_VIS_DEC_05 D; малюнок як відповідь — C_VIS_DEC_14), другий рядок — навичка, назва з SKILL_NAME (правило STRUCT-01).
- `tests/notation.test.ts`: тест TOOL_TEXT — довжина ≤ TOOL_TEXT_MAX, перший і другий рядки дослівно за §02_06 (keep: `spec`).
- Docs sync: блок команд і абзац мода `visual` у `CLAUDE.md` (тека `skills/`, `skill-check.sh`), `docs/_framework.md`, карта запусків (`.dev_flow/skills/build/run-map.md`), якщо зміниться кількість тестів.
- Живий прогін §05_03 «Навичка вибору малюнка»: свіжі сесії `claude -p` у stream-json у проєкті (змінні `CLAUDE*` зняті), три прохання §05_03; із транскрипту — виклик навички до першого `show`, компоненти, текст після малюнка, `alt`. Описи сесій прогону показати в цій сесії інструментом `show`, щоб розробник оцінив малюнки в картках.

Sketch:

    TOOL_TEXT_HEAD line 1 = <places> + " Draw whenever the answer has a visual form …; a table goes in `Table` …"   -- C_VIS_DEC_05 D
                            + <context> + " The picture is the answer: … what you did)."            -- C_VIS_DEC_14
    TOOL_TEXT_HEAD line 2 = "Before your first picture in a conversation, open the skill `visual:" + SKILL_NAME + "`: …"   -- SP_VIS_DEC_14

    skill-check.sh:                                          -- §02_19
        sk = SKILL_NAME read from hooks/constants.ts; file = argument or skills/<sk>/SKILL.md
        fail unless name = sk (and, without an argument, the folder = sk); 0 < chars(desc) <= 250; chars(file) <= 9000
        FOR token IN words in backticks matching ^[A-Z][A-Za-z]*$:
            fail unless the V1_ROWS block of hooks/notation/vocab.ts has "['" token "', "
        print summary line; exit 1 when any check failed

Risks: TOOL_TEXT змінюється — кеш промпту хоста переписується раз на версію мода; рядок навички в переліку — у кожній сесії; агент може не відкрити навичку або все ж переказати малюнок — це ловить живий прогін, а не тести; у `claude -p` перелік навичок плагіна є (пастка 39 перевірена саме так), але поведінка у VS Code може відрізнятися — сценарій §05_03 перевіряє картки в цій сесії.

## Changelog

| Date | Change |
|------|--------|
| 2026-12-01 | Створено: фаза 14 — навичка вибору малюнка й малюнок як відповідь ([C_VIS_DEC_13](./visual.look.concept.md#C_VIS_DEC_13), [C_VIS_DEC_14](./visual.look.concept.md#C_VIS_DEC_14), [SP_VIS_02_19](./visual.notation.sp.md#SP_VIS_02_19)) |
| 2026-12-01 | Рецензії й живий прогін: перегляд [C_VIS_DEC_05](./visual.look.concept.md#C_VIS_DEC_05) (малювати щоразу, коли відповідь має візуальну форму) — у першому рядку TOOL_TEXT і навичці; навичка — окремим другим рядком; порада «головна думка — в `alt`» прибрана; `skill-check.sh` — SKILL_NAME з `constants.ts` і лише `V1_ROWS` |
| 2026-12-01 | [IN PROGRESS] → [DONE] (задача `task_20261201_081015_picture-design`): навичка `visual:picture-design`, перший рядок TOOL_TEXT (коли малювати — C_VIS_DEC_05 D; малюнок як відповідь — C_VIS_DEC_14) і другий — навичка; `skill-check.sh`; рецензії раунд 1 і 2 — WARNINGS без `must`, усе виправлено; живий прогін — 8 свіжих сесій; розробник: «Так, комітити (Recommended)» |
