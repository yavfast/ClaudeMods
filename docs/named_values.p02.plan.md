# Іменовані значення (мод named-values) — Implementation Plan: фаза 2 — Скелет мода й ядро посилань

> **Code:** PL_NVAL (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-12-13
> **Umbrella:** [PL_NVAL](./named_values.plan.md)

### Phase 2 — Скелет мода й ядро посилань (`mods/named-values/`, `hooks/texts.ts`, `hooks/refs.ts`) [DONE]  {#PL_NVAL_P2}

**Depends on:** Phase 1 (форми й тексти, підтверджені наживо)
**Implements:** [§01_05](./named_values.refs.sp.md#SP_NVAL_01_05), [§01_07](./named_values.sp.md#SP_NVAL_01_07), [§01_08](./named_values.data.sp.md#SP_NVAL_01_08), [§01_09](./named_values.data.sp.md#SP_NVAL_01_09), [§01_10](./named_values.data.sp.md#SP_NVAL_01_10) (Item, Error), [§02_01](./named_values.refs.sp.md#SP_NVAL_02_01), [§02_03](./named_values.refs.sp.md#SP_NVAL_02_03), [§03_02](./named_values.sp.md#SP_NVAL_03_02) (I1, I7), [SP_NVAL_DEC_04](./named_values.sp.md#SP_NVAL_DEC_04), [SP_NVAL_DEC_07](./named_values.sp.md#SP_NVAL_DEC_07), [SP_NVAL_DEC_10](./named_values.sp.md#SP_NVAL_DEC_10)
**Verify:** [SP_NVAL_05_01](./named_values.verify.sp.md#SP_NVAL_05_01) — рядки ParseItems (5) і Expand (7, з межею роботи); [SP_NVAL_05_02](./named_values.verify.sp.md#SP_NVAL_05_02) — I1, I7 (з підробним Resolve); [SP_NVAL_05_04](./named_values.verify.sp.md#SP_NVAL_05_04) — «Ключ словника AI_DSL у файлі, який пише агент», «`※` перед кирилицею чи цифрою», «Два захоплення в одному виклику», «Уточнення після запасного вмісту». Плюс: `claude plugin validate` і `tsc` проходять на скелеті.
**Result:** скелет `mods/named-values/` (маніфест, `hooks.json`, `tsconfig.json`, `register.ts` без хуків), `hooks/texts.ts` (тексти §01_08, TOOL_DESCRIPTION дослівно зі специфікації, константи §01_09, коди помилок, закритий перелік полів), `hooks/refs.ts` (ParseItems, Expand з межею роботи [SP_NVAL_DEC_10](./named_values.sp.md#SP_NVAL_DEC_10) — прогалину знайшов код, рішення розробника «Посилання + символи», ShellQuote, RefText), `tests/refs.test.ts` — 21 тест; `claude plugin validate` і `tsc` strict проходять; рецензія — раунди 13 (full) і 14 (confirm), без блокувальних; рекомендаційні знахідки раунду 14 — у беклозі задачі.

What to create:
| Entity | Module | Purpose |
|--------|--------|---------|
| маніфест і хуки | `.claude-plugin/plugin.json`, `hooks/hooks.json`, `tsconfig.json` | плагін `named-values`; `register.ts` спершу без хуків, щоб `validate` проходив |
| тексти й константи | `hooks/texts.ts` | §01_08 і §01_09; коди помилок; список виключених полів (власний вхід мода, `prompt` і `description` Agent, `description` Bash) |
| ядро посилань | `hooks/refs.ts` | ParseItems, Expand над портом `resolve(name, space)`, ShellQuote, RefText |
| тести | `tests/refs.test.ts` | рядки з позначкою `keep` у §05_01 — тести, що лишаються в наборі |

Notes:
- Expand ходить по кожному рядковому полю входу вглиб і пропускає виключені поля за назвою інструмента; вкладені посилання розгортає з лічбою глибини й перевіркою циклу; вміст захопленого значення лишається непрозорим.
- Помилки збираються всі, а не до першої: REFUSAL називає кожну причину.

Pseudocode sketch:
    ON parseItems(s):
        i = 0; items = []
        WHILE (j = s.indexOf(MARK, i)) >= 0:
            push text s[i..j]
            IF s[j+1] == MARK: push text MARK; i = j + 2; CONTINUE
            IF s[j+1] == '→': capture = readName(j+2) + modifiers(@show|@overwrite)
            ELSE IF startsName(s[j+1]): ref = [SPACE '::'] name, modifiers(@sh), [«fallback до першого », modifiers(@sh)]
            ELSE: push text MARK; i = j + 1; CONTINUE
            push capture or ref; i = end of it
        push text s[i..]; RETURN merged items

## Changelog

| Date | Change |
|------|--------|
| 2026-12-13 | Розділ перенесено дослівно з [named_values.plan.md](./named_values.plan.md): поділ плану по фазах (structural-event, [PL_NVAL_DEC_07](./named_values.plan.md#PL_NVAL_DEC_07)); змінилися лише шляхи посилань на якорі парасольки й інших фаз |
