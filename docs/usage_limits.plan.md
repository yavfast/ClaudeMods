# Implementation Plan: Ліміти плану (мод usage-limits)  {#PL_LIM}

> **Code:** PL_LIM
> **Status:** active
> **Created:** 2026-12-24
> **Updated:** 2026-12-24
>
> **Concept:** [C_LIM](./usage_limits.concept.md)
> **Specification:** [SP_LIM](./usage_limits.sp.md)
> **Depends on:** —
> **Used by:** —
>
> Реалізація мода `mods/usage-limits` п'ятьма фазами: проби хоста, вікна й стадії, запис зупинки й продовження, хуки з інструментом і навичкою, живі сценарії з установленням. Кожна фаза коду закінчується тестами зміненого, рецензією чистим контекстом і комітом за словом розробника. Читати тому, хто реалізує чи рецензує фазу.

## Goal

Ліміт підписки обриває роботу посеред дії, а субагенти гублять зроблене. Розробник: «перед вичерпанням ліміту потрібно м'яко зупинити свою роботу та субагентів над завданнями та коректно продовжити після скидання»; «Якщо завдання не закінчено, то мод повинен агенту нагадати про продовження роботи». Коли план виконано:

- агент дізнається заздалегідь, що вікна до скидання не вистачить, і перед вичерпанням згортає роботу разом із субагентами;
- незакінчене завдання після скидання продовжується: у відкритій сесії ходом мода, інакше нагадуванням із промптом людини;
- доки вікна вистачає, мод у розмову нічого не додає, крім короткого правила в дорученнях субагентів.

Очікуваний результат: сценарії L1–L6 ([SP_LIM_05_03](./usage_limits.verify.sp.md#SP_LIM_05_03)) пройдено; мод установлено в user scope за словом розробника.

## Technology Decisions

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Мова й місце | TypeScript, `mods/usage-limits/`: `.claude-plugin/plugin.json` з `userConfig.autoContinue`, `hooks/hooks.json`, `hooks/*.ts`, `tests/*.test.ts`, `tests/skill-check.sh`, `skills/soft-stop/SKILL.md`, `tsconfig.json` | модулі хуків хоста й шаблон портів (CLAUDE.md, «Ports pattern») |
| Розклад модулів | `texts.ts` — тексти, константи, схема інструмента; `windows.ts` — розбір вікон, виміри, Forecast; `stages.ts` — StageMove, StopRequest, доставка; `record.ts` — StopRecord, TurnEnd; `resume.ts` — Arm, Continue, нагадування; `state.ts` — файли сесії й `shared.json`, прибирання; `tool.ts` — інструмент, `/limits`, рядки людині; `register.ts` лише зв'язує | STRUCT-01, STRUCT-02; кожен модуль, крім `register.ts`, чистий або за вузьким портом |
| Очікування в `op: wait` | сон дочірнім процесом (`sleep 3`) у циклі, а не таймером мода | хук, що спить через `$.clock.sleep`, хост обриває після 40 с власного часу; час процесу в цей бюджет не входить (проба P6) |
| Дозвіл інструмента | хук `tool.check` піднімає голе питання хоста до `allow`, як `bare` у `next-steps` | без людини виклик інакше не проходить (прогони `a1`, `t1`) |
| Розбір вікон | власна функція, подібна до `parseLimits` мода `visual` | модуль плагіна не імпортує модуля іншого плагіна; спільного пакета немає |
| Час | порт годинника; таймер — `$.clock.after` від `session.start`, `turn.complete`, `session.state` або попереднього таймера | тести підставляють час; таймер із хука `tool.call` хост обмежує; від `session.state` хід починається (прогін `s1`) |
| Тести й типи | `claude plugin test` над тимчасовою текою з `hooks/` і тестами фази; `tsc` з тимчасовим tsconfig; `claude plugin validate mods/usage-limits` | CLAUDE.md, «Commands»; лише зачеплені тести |
| Живі прогони | `limit-probe`: `drive.py` і `term.py` на локальній імітації без доступу до мережі; `real.py` на `claude-sonnet-5-5` | слова розробника про імітацію на одному комп'ютері; живі прогони на sonnet |

## Required Knowledge

| Kind | Ref | Applies to | Note |
|------|-----|-----------|------|
| rule | STRUCT-01, STRUCT-02 | фази 2–4 | тексти й константи — лише в `texts.ts`; рішення — у модулях з тестами |
| rule | STRUCT-03 | фаза 2 | мод теки проєкту не бере: стан лежить у домашній |
| rule | STRUCT-05, STRUCT-06, STRUCT-08 | фаза 4 | `wait`, `stop`, `clear` від субагента — відмова; межі в схемі; повне ім'я інструмента в текстах |
| rule | STRUCT-09 | фази 2–3 | `agents`, `signalled`, `ended` — `Map` і `Set` |
| rule | CONC-01–CONC-03 | фази 2–4 | сесія й шлях беруться раз на операцію; зміни файла — одним ланцюгом; RESUME надсилається поза ним |
| rule | ERR-01 | фаза 4 | кожен проковтнутий збій — рядок налагодження |
| rule | DOC-01, DOC-02 | фази 1, 5 | факти проб — у всіх твердженнях; вердикти за хостом і серією |
| skill (apply) | `claude-code/plugin-hooks.md`, пункти 8, 25, 71, 99, 100, 127, 139, 146, 159, 164, 174, 180, 195, 212 | фази 2–5 | події ходу й промпту, стан сесії, команди, перезавантаження, ліміти |
| skill (update) | `claude-code/plugin-hooks-steps.md` | фаза 1 | пункт 212 — продовження термінала; пункт 100 (`plugin-hooks-api.md`) — бюджет очікування в `tool.run` |

## Progress

- [ ] [Phase 1 — Проби хоста](#PL_LIM_P1) — лишилась P1, кінець 2026-12-24 15:55
- [x] Design sign-off — розробник, «Ок. Продовжуй», 2026-12-24 13:29
- [ ] [Phase 2 — Вікна, прогноз, стадії й файли](#PL_LIM_P2)
- [ ] [Phase 3 — Запис зупинки, продовження, нагадування](#PL_LIM_P3)
- [ ] [Phase 4 — Хуки, інструмент, команда, навичка](#PL_LIM_P4)
- [ ] [Phase 5 — Живі сценарії й установлення](#PL_LIM_P5)

## Phases

### Phase 1 — Проби хоста (`.dev_flow/cache/live-test/limit-probe/`) [IN PROGRESS]  {#PL_LIM_P1}

**Depends on:** none
**Implements:** [SP_LIM_05_05](./usage_limits.verify.sp.md#SP_LIM_05_05)
**Verify:** кожна проба P1–P7 має відповідь за хостом (DOC-02) або `unobserved` з причиною; контракти, які відповідь міняє, виправлено тією самою правкою.
**Result:** P2–P7 відповіли ([§05_05](./usage_limits.verify.sp.md#SP_LIM_05_05)): P2 — stream-json, виконуваний файл розширення 2.1.357; P3, P4 — sonnet, CLI 2.1.355, stream-json; P5 — термінал; P6, P7 — stream-json. Змінено: мод сам дозволяє власний інструмент (§02_06), очікування в `op: wait` іде дочірнім процесом (§02_06), продовження хоста впізнається за походженням промпту (§02_08). P1 іде.

### Phase 2 — Вікна, прогноз, стадії й файли [TODO]  {#PL_LIM_P2}

**Depends on:** 1 (P2–P7), слово розробника
**Implements:** [§01](./usage_limits.data.sp.md#SP_LIM_01), [§02_02–02_04](./usage_limits.sp.md#SP_LIM_02_02), [§03_01–03_02](./usage_limits.sp.md#SP_LIM_03_01), [§04_01](./usage_limits.sp.md#SP_LIM_04_01)
**Verify:** рядки `keep` для Forecast, StageMove і Доставки ([§05_01](./usage_limits.verify.sp.md#SP_LIM_05_01)); інваріант «CAREFUL і STOP — не більше одного разу» ([§05_02](./usage_limits.verify.sp.md#SP_LIM_05_02)); пошкоджений файл та інший обліковий запис ([§05_04](./usage_limits.verify.sp.md#SP_LIM_05_04)).

- `texts.ts`, `windows.ts`, `stages.ts`, `state.ts`; скелет плагіна, `validate`, `tsc`.
- Стан сесії — одне значення; кожен крок — чиста функція `(стан, вимір, час) → стан і що сказати`.

### Phase 3 — Запис зупинки, продовження, нагадування [TODO]  {#PL_LIM_P3}

**Depends on:** 2, проба P1
**Implements:** [§02_07–02_09](./usage_limits.sp.md#SP_LIM_02_07), [§04_02](./usage_limits.sp.md#SP_LIM_04_02)
**Verify:** рядки `keep` для TurnEnd, Continue і «Кінець запису», рядок «Нагадування»; інваріанти «один запис — не більше одного ходу» і «`remindOnly` ходу не починає»; докуплене використання, перерваний хід і людина, що пише до скидання ([§05_04](./usage_limits.verify.sp.md#SP_LIM_05_04)).

- `record.ts`, `resume.ts` з портом таймера, стану сесії й надсилання; тести з підставним годинником, зокрема сон до й після скидання.

### Phase 4 — Хуки, інструмент, команда, навичка [TODO]  {#PL_LIM_P4}

**Depends on:** 3
**Implements:** [§02_01](./usage_limits.sp.md#SP_LIM_02_01), [§02_05–02_06](./usage_limits.sp.md#SP_LIM_02_05), [§02_10–02_11](./usage_limits.sp.md#SP_LIM_02_10), [§03_03](./usage_limits.sp.md#SP_LIM_03_03), [§06](./usage_limits.sp.md#SP_LIM_06)
**Verify:** рядки `keep` «Дозвіл» і «Сигнал»; решта перевірок `limits` і правила в дорученні; решта інваріантів [§05_02](./usage_limits.verify.sp.md#SP_LIM_05_02); `skill-check.sh`: межі опису й файла, повне ім'я інструмента; короткий прогін L1 на імітації, інструмент наперед не дозволено.

- `tool.ts`, `register.ts`, навичка `usage-limits:soft-stop`, рядок у `.claude-plugin/marketplace.json`, розділ мода в CLAUDE.md, `docs/_framework.md`, карта `.session-view/map.json`.

### Phase 5 — Живі сценарії й установлення [TODO]  {#PL_LIM_P5}

**Depends on:** 4
**Implements:** [§05_03](./usage_limits.verify.sp.md#SP_LIM_05_03)
**Verify:** L1–L6 з вердиктами за хостом; L7 — за нагоди, на справжньому ліміті.

- L1–L4 і L6 на імітації в stream-json, L1–L3 ще й у терміналі, усюди без наперед дозволених `limits`, `TaskStop` і `SendMessage`; L5 — три сесії sonnet.
- Установлення в user scope — за словом розробника; тоді зіставити порядок `enabledPlugins` з `next-steps` і `named-values`.

## Design Decisions  {#PL_LIM_DEC}

Розвилок рівня плану немає: вибір технологій випливає з наявних модів і проб (таблиця вище). Дозвіл інструмента — [SP_LIM_DEC_06](./usage_limits.verify.sp.md#SP_LIM_DEC_06).

## Backlog

| Item | Trigger |
|------|---------|
| Виміряти, скільки відсотків і хвилин забирає справжня зупинка ([SP_LIM_DEC_02](./usage_limits.verify.sp.md#SP_LIM_DEC_02)) | три справжні зупинки |
| L7 — панель VS Code на справжньому ліміті | перший справжній ліміт після встановлення |
| Поза межами мода — таблиця [C_LIM_01_02](./usage_limits.concept.md#C_LIM_01_02) з власними тригерами | названі там |

## Changelog

| Date | Change |
|------|--------|
| 2026-12-24 | Initial version |
