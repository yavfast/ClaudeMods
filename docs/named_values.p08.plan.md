# Іменовані значення (мод named-values) — Implementation Plan: фаза 8 — Навичка мода

> **Code:** PL_NVAL (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-12-13
> **Umbrella:** [PL_NVAL](./named_values.plan.md)

### Phase 8 — Навичка мода (`mods/named-values/skills/using-values/`, `hooks/texts.ts`, `hooks/tool.ts`, `hooks/register.ts`) [DONE]  {#PL_NVAL_P8}

**Depends on:** Phase 7
**Implements:** [3.9 концепту](./named_values.mechanisms.concept.md#C_NVAL_03_09) з [DEC_15](./named_values.concept.md#C_NVAL_DEC_15) і [DEC_16](./named_values.concept.md#C_NVAL_DEC_16); [§01_11](./named_values.data.sp.md#SP_NVAL_01_11), [§01_08](./named_values.data.sp.md#SP_NVAL_01_08) (TOOL_DESCRIPTION, SPAWN_LINE, GUIDE_FAILED), [§01_09](./named_values.data.sp.md#SP_NVAL_01_09) (SKILL_NAME, SKILL_DESC_MAX, SKILL_MAX, GUIDE_TOPICS, GUIDE_MAX), [§02_08](./named_values.tool.sp.md#SP_NVAL_02_08) (`guide`), [§02_04](./named_values.hooks.sp.md#SP_NVAL_02_04) (`guide` у `valuesNext`), [§06_01](./named_values.sp.md#SP_NVAL_06_01) (рядок навички), [SP_NVAL_DEC_11](./named_values.sp.md#SP_NVAL_DEC_11); поділ концепту ([PL_NVAL_DEC_05](./named_values.plan.md#PL_NVAL_DEC_05))
**Verify:** [SP_NVAL_05_01](./named_values.verify.sp.md#SP_NVAL_05_01) — рядки values «посібник», «тема посібника», «документ не читається», valuesNext «посібник до перевірки дозволу», Тексти «вказівки на навичку» (unit) і «skill-check.sh» (script); [SP_NVAL_05_03](./named_values.verify.sp.md#SP_NVAL_05_03) — «Навичка в переліку й посібник» (live, stream-json, sonnet). Плюс: `claude plugin validate mods/named-values`, `claude plugin test mods/named-values`, `tsc`, `sh mods/named-values/tests/skill-check.sh`.

**Крок A — поділ концепту C_NVAL** ([PL_NVAL_DEC_05](./named_values.plan.md#PL_NVAL_DEC_05)). Після розділу 3.9 концепт має 9 830 слів, понад `soft_split` (8000). Розділ 3 (3.1–3.9, близько 2 830 слів) дослівно переходить у дочірній файл `named_values.mechanisms.concept.md` з тими самими якорями; парасолька тримає lead, Contents, розділи 1, 2, 4, DEC_01–DEC_16, Changelog і таблицю дочірніх файлів (близько 7 200 слів). Посилання на `#C_NVAL_03_*` з інших файлів (специфікація, план, глосарій, навички проєкту, задачі) отримують шлях дочірнього файлу, так само посилання між парасолькою й дочірнім файлом; мапа префіксів `docs/_index.md` веде `C_NVAL_03_*` до дочірнього файлу; рядок змін структурної події — в обох файлах. Перевірка — скрипт якорів: набір якорів до й після однаковий, жодне посилання не бите.

**Крок B — код.** `texts.ts`: SKILL_NAME, SKILL_DESC_MAX, SKILL_MAX, GUIDE_TOPICS, GUIDE_MAX, `guide` в OPS і READ_OPS, `topic` у VALUES_SCHEMA (перелік GUIDE_TOPICS), GUIDE_FAILED(topic), речення навички в SPAWN_LINE (TOOL_DESCRIPTION змінено разом зі специфікацією). `tool.ts`: операція `guide` через порт `ToolDeps.guide(topic)`. `register.ts`: порт — `$.fs.read` файлу `${$.plugin.root}/skills/${SKILL_NAME}/${topic}.md`. Тести: tool (посібник, тема, документ не читається), calls (`valuesNext` для `guide`), тексти (вказівки на навичку й схема).

```
guide(d, args):
    topic = args.topic
    IF topic NOT IN GUIDE_TOPICS: Refused(NV_BAD_OP, BAD_FIELD('topic', GUIDE_TOPICS))
    TRY text = await d.guide(topic)
    CATCH err: debug('guide ' + topic + ': ' + reason); RETURN GUIDE_FAILED(topic)   # помилка виклику, як VALUES_FAILED
    RETURN text                                       # цілком; маскування — в OnToolCall
```

**Крок C — навичка.** `skills/using-values/SKILL.md` (≤ SKILL_MAX), `scenarios.md` і `reference.md` (кожен ≤ GUIDE_MAX) англійською за §01_11, з повною назвою `mcp__named-values__values` у прикладах викликів; `tests/skill-check.sh` за §01_11. Довідник звіряється з кодом: форми, уточнення, простори, операції й коди помилок — з `texts.ts`.

**Крок D — документи й карта.** README (розділ `named-values`: навичка й операція `guide`), CLAUDE.md (Commands — скрипт навички; розділ мода — навичка й `guide`), `docs/_framework.md` (навичка в розкладці мода), `.session-view/map.json` (об'єкт навички).

**Крок E — живий прогін** рядка §05_03 «Навичка в переліку й посібник»: один-два запуски `claude` у stream-json на sonnet з `--plugin-dir mods/named-values`, вигадані значення, змінні `CLAUDE*` знято; протокол у `.dev_flow/cache/live-test/named-values-skill/` з рядком у `.dev_flow/cache/_index.yaml`; теку `~/.claude/named-values` після прогону видалити. Записати: чи навичка є в переліку навичок, чи агент відкрив навичку й викликав `guide` без діалогу, чи рядок субагента назвав навичку і чи субагент її відкрив.

**Result:** 2026-12-13 — крок A: концепт поділено (парасолька 7 149 слів, [named_values.mechanisms.concept.md](./named_values.mechanisms.concept.md) — 3 082; 37 якорів без змін, посилання глосарія, плану й специфікації на `C_NVAL_03_*` ведуть у дочірній файл, мапа префіксів `docs/_index.md`). Код: операція `guide` (`tool.ts`, порт `ToolDeps.guide`; `register.ts` читає `${$.plugin.root}/skills/using-values/<тема>.md`, шлях дає `guideFile` з `texts.ts`), `guide` у READ_OPS — відповідь `valuesNext` до перевірки дозволу; TOOL_DESCRIPTION, SPAWN_LINE і VALUES_SCHEMA вказують на навичку; 113 тестів, `validate`, `tsc`. Навичка: `SKILL.md` 3 253 / 4 000, `scenarios.md` 5 114 / 9 000, `reference.md` 7 708 / 9 000 символів; `tests/skill-check.sh` — 12 навмисних поломок файлів навички зловлено всі (тему скрипт перевіряє викликом `guide` з `"topic": "<тема>"` у `SKILL.md`, як велить рядок `SKILL.md` таблиці §01_11). Живий прогін (`.dev_flow/cache/live-test/named-values-skill/protocol.md`; stream-json, sonnet, 2 запуски): навичка в переліку навичок — pass (skill1, skill2); агент відкрив навичку першим викликом без підказки в промпті — pass (skill1); `guide` без діалогу й без перевірки дозволу — pass (skill2, за проханням промпту); рядок субагента називає навичку — pass (skill1, skill2); субагент навички не відкривав (skill1, skill2: промпт головного агента давав йому готовий виклик); термінал не запускали.

## Changelog

| Date | Change |
|------|--------|
| 2026-12-13 | Розділ перенесено дослівно з [named_values.plan.md](./named_values.plan.md): поділ плану по фазах (structural-event, [PL_NVAL_DEC_07](./named_values.plan.md#PL_NVAL_DEC_07)); змінилися лише шляхи посилань на якорі парасольки й інших фаз |
