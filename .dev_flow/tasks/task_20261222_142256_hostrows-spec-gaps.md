# Task: context-editor — три розбіжності коду зі специфікацією про рядки хоста (CF2-18, CF2-24, CF2-26)

> **Task ID:** `task_20261222_142256_hostrows-spec-gaps`
> **Created:** 2026-12-22 14:22
> **Last updated:** 2026-12-22 15:05
> **Status:** `done`
> **Contributors:** `claude-session-02ede1f2`
> **Autonomy:** `checkpoints`
> **Decision zone:** `concept` — always the developer's

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `fix` — мод `mods/context-editor`; [план аудиту](../audit/context-editor_20261017_101904.plan.md), фази 5–6 |
| **Pipeline phase** | `fix:verify` |
| **Role style** | `deliberate` — default |
| **Stage** | `working` — моди встановлені й працюють у кожній сесії цієї машини, зовнішніх користувачів немає |
| **Traceable ID** | `SP_CTX_02_60`, `SP_CTX_02_61`, `SP_CTX_02_55`, `SP_CTX_02_18`, `SP_CTX_01_07` |

## Intent

- **Goal (why):** рішення розробника — знахідки закритого плану аудиту брати разом із правками тих самих файлів; ці три пропустила задача [task_20261222_120853_lost-person-words](task_20261222_120853_lost-person-words.md).
- **Target state:** код рядків хоста робить те, що вже каже специфікація.
- **Expected result:** три знахідки закрито; наявні тести доповнено; специфікація 02_55 називає записи рядків хоста.

## Description

Робота 1а черги [task_20261222_115931_audit-decisions](task_20261222_115931_audit-decisions.md). — claude-session-02ede1f2

## Subtasks

### Subtask: три правки
> Author: `claude-session-02ede1f2` — Created: 14:22 — Last updated: 15:05 — Status: `done`

**Goal:** закрити CF2-18, CF2-24, CF2-26 найменшою зміною.

**Progress:**
- [x] Причини за кодом і специфікацією
- [x] Погодження плану — розробник: «Ок»
- [x] Код, тести, специфікація 02_55, беклог
- [x] Рецензія, раунд 1 — FAIL (три `should` про документи); раунд 2 `confirm` — PASS
- [x] Відповідь розробника: «Звузити правило» — знахідку беруть, коли правка змінює ту саму функцію; CF2-19, CF2-20 лишаються в беклозі
- [x] Коміт за згодою розробника («Так, закомітити»)
- [x] Work list `fix` walked — work list: absent

**Analysis:**
- **CF2-18.** Коли хост не дає моду своєї компактизації (`compact = passed`), голий `/compact` людини виконує хост, а мод після нього запускає `observePassedCompact` (`hooks/capabilities.ts`). Він чистить теги, чергу й відповіді про вкладення, а записів рядків хоста — ні: `PassedCompactIO` такого члена не має. 02_60 каже «observer of another compaction: every record goes»; псевдокод 02_55 цього кроку теж не називає. Наслідок: `context_list` показує навички й звіти, яких у розмові вже немає, і застосування, що прибрало б їх, за обходу не прийде. На цій машині мод керований, обходу немає. Друга половина знахідки: правило реєстру після такої компактизації написане двічі (`compaction.ts` § observeCompaction і `briefedTags` у `capabilities.ts`).
- **CF2-24.** Після чужої компактизації прив'язка в `register.ts` пише порожній перелік поверх нечитабельного `hostrows.json`. 01_07 відносить рядки хоста до портів Renew: нечитабельний файл переноситься вбік (`.bad-<ms>`), а якщо перенести не вдалося — не перезаписується. Той самий візерунок деінде, обидва місця правки не потребують: `clearLedger` ремонту теж бере `'change'`, але ремонт спершу читає журнал і на нечитабельному відмовляється (SKIP_LEDGER); `failureRecord` (`compaction.ts`) пише нову чергу поверх нечитабельної за приписом 02_07, і це тримає тест.
- **CF2-26.** (а) `openWindow` у хуку `session.compact` стоїть після `await isProbe($)`; 02_60 — «synchronously, before any await». `isProbe` тримає готову відповідь, тож проміжок — один крок черги; чи мав він наслідок, у журналах не шукав. (б) `hostSection` ріже голову тексту до MAX_HEAD і додає «…»: 81 символ замість 80; інші два виклики `line` цей символ рахують.

**Fix plan:** (рішення — рівня коду й специфікації, поза зоною `concept`; власник — агент)

| # | Файли | Зміна | Тест |
|---|-------|-------|------|
| 1 | `hooks/capabilities.ts`, `hooks/register.ts` | `PassedCompactIO.clearHostRows` (обов'язковий), виклик після вкладень, прив'язка в `observeBrief` | доповнити «ObservePassedCompact — оригінали + копії» і «інший порядок і без змін» |
| 2 | `hooks/tags.ts`, `hooks/compaction.ts`, `hooks/capabilities.ts`, `hooks/register.ts` | `briefedTags` → `standingTags` у `tags.ts`, поруч із `pruneDeadTags`; її беруть обидва спостерігачі | наявні тести обох |
| 3 | `hooks/hostrows.ts`, `hooks/register.ts` | чиста `clearedHostRows` за портом Renew, в обох спостерігачах | доповнити «RecordHostRows — запис» |
| 4 | `hooks/register.ts` | маршрут і `openWindow` — перед `isProbe` | прив'язка: порт не досяжний тестом, перевіряє читання диф |
| 5 | `hooks/hostrows.ts` | `hostSection`: `MAX_HEAD - 1` | доповнити «HostList — список» |
| — | `docs/context_editor.bypass.sp.md` 02_55 (рядок про записи), `docs/context_editor.expectations.host.sp.md`, `docs/context_editor.curation.verification.sp.md`, PL_CTX (беклог), `.dev_flow/audit/…plan.md` | узгодити | — |

Нових постійних тестів немає — лише доповнення наявних.

**Test set:** `capabilities hostrows compaction tags handoff hints stages boundary` — 518 проходять; доповнений «HostList — список» падає зі старою довжиною; типи й `validate` чисті.

**Docs sync:** `docs/context_editor.bypass.sp.md` 02_55, `docs/context_editor.curation.hostrows.sp.md` 02_60, рядки перевірок (`curation.verification`, `expectations.host`), PL_CTX (беклог), `CLAUDE.md` (два модулі), план аудиту; `_framework` (таблиця абстракцій), `structures` 01_07; концепт, `_index`, `_glossary`, карта проєкту — без змін.

**Activity:**
- 15:05 — розробник звузив тригер беклогу й погодив коміт; задачу закрито
- 14:35 — рецензія, раунд 1: у коді вад немає; F1, F3 — документ, що описує ту саму зміну, не знайдено, бо шукано за назвою функції, а не за номером знахідки (`_framework` знайшов пошук за `CF2-18`); F2 — рішення розробника
- 14:35 — тертя рецензента: сім результатів Bash обрізано модом; у брифі бракувало таблиці `_framework` і того, що `capabilities.ts` поза 13 файлами попередньої задачі
- 14:28 — код, тести й документи готові; `fix:verify`
- 14:22 — старт і аналіз

## Review Rounds

| Round | Mode | Scope | Level | Snapshot | Result | Carry-over |
|-------|------|-------|-------|----------|--------|------------|
| 1 | full (round 1) | full | standard — контракт порту, виклики в трьох модулях | `deb7d224209ab8aa02970f0310a019ec13ecd4c5` (база e547101) | FAIL — 3 `should` (документи), 5 `prefer`; у коді вад немає | F1 `should`, recurrence 1 — `docs/_framework.md:73` досі «заплановано» для `standingTags`; приписано: стан «зроблено». F2 `should`, recurrence 1 — `capabilities.ts` зачеплено вперше, тож тригер беклогу настав і для CF2-19, CF2-20; приписано: спитати розробника й записати відповідь. F3 `should`, recurrence 1 — виняток про `next` лише в одному з місць; приписано: додати в інші. W1–W5 `prefer`. Виправлено F1, F3, W1–W5; F2 — запитання розробникові |
| 2 | confirm (правки приписані, не `must`, лише в названих місцях) | delta ∪ carry-over | standard — той самий | `3488c38d545f7dae1edacc9d495615b24b66c107` (база — знімок раунду 1) | PASS за F1, F3, W1–W5; F2 закрито відповіддю розробника «Звузити правило» | F1 — стан і назва функції; F3 — три місця (текст 02_60, таблиця станів, коментар коду); без зміни коду, крім коментаря; тести `hostrows`, `capabilities`, `compaction` проходять |

## Coordination Notes

## Blocking Issues

## Proportionality

Потрібно зараз: три розбіжності. Не робимо: вікно копій у маршруті обходу (хука `session.compact` там немає; старі записи прибирає спостерігач, а рядок, що прийшов між підсумком і спостерігачем, лишається без запису — 02_60, «Поза записами лишаються», (3)), спільну `oneLine` замість `line` (дублювання — окрема знахідка беклогу).

## Shared Activity Log

- 14:22 [claude-session-02ede1f2] — created task
- 15:05 [claude-session-02ede1f2] — done: CF2-18, CF2-24, CF2-26 закрито

---

*This is a shared file. Each contributor owns their own subtask block and their own tagged entries in shared sections. See `phases/status.md` (dev-flow skill) for the full protocol.*
