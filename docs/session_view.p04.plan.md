# Представлення сесії — Implementation Plan: фаза 4 — Оповідач

> **Code:** PL_SESS (дочірній файл набору)
> **Status:** draft
> **Updated:** 2026-11-30
> **Umbrella:** [PL_SESS](./session_view.plan.md)

### Phase 4 — Оповідач (`hooks/session/narrator.ts`) [TODO]  {#PL_SESS_P4}

**Depends on:** [Phase 2](./session_view.p02.plan.md#PL_SESS_P2), [Phase 3](./session_view.p03.plan.md#PL_SESS_P3) (групи тек «з подій» для назв)
**Implements:**
- [SP_SESS_02_04](./session_view.core.sp.md#SP_SESS_02_04): умови й відкладена перевірка, вхід, інструкція, вихід, дія, збої, робота без відповіді, події оповідача.
- [01_06](./session_view.core.sp.md#SP_SESS_01_06): `narration`, `planDraft`, план `events` / `planmode`.
- [01_08](./session_view.core.sp.md#SP_SESS_01_08): `narrator`.
- [02_02](./session_view.core.sp.md#SP_SESS_02_02): план ведучого замінює план оповідача, метрики етапів плану оповідача — у кошик `""`.
- [02_06](./session_view.core.sp.md#SP_SESS_02_06): відкладена перевірка після відновлення.
- [02_03](./session_view.core.sp.md#SP_SESS_02_03): `narration.firstPrompt` з першого ходу.

**Verify:**
- [SP_SESS_05_01](./session_view.core.sp.md#SP_SESS_05_01), рядки «02_04»:
  - оповідач без сторінки;
  - план з подій (і заміна планом ведучого без `PLAN_DROPS_RUNNING`);
  - відкладена перевірка;
  - нотатки й групи оповідача;
  - збої й робота без відповіді;
  - збій оповідача.
- [SP_SESS_05_02](./session_view.sp.md#SP_SESS_05_02): «Збій оповідача … не змінює ведення й виміру».
- Поза специфікацією: інструкція оповідача в коді дослівно відповідає 02_04.
- Поза специфікацією: вихід не за схемою → збій, стан без змін.

Мета фази: людина поза задачею читає переказ простою мовою. Коли ведучий плану не оголосив, план складає оповідач із запиту, подій або схваленого плану режиму планування.

What to do:
- `hooks/session/narrator.ts`:
  - умови виклику: `clients ≥ 1`, немає виклику в польоті, `NARRATOR_MIN_MS` від попереднього, є робота;
  - одна відкладена перевірка (`narrator.timer`) на мить наступного дозволеного виклику, `lastCallAt + delay(failures)`: коли робота є, а строк не настав; і на обох кінцях виклику — після успіху й після збою. Перевірка під час виклику таймера не ставить: нотатку, додану в польоті, бере перевірка з кінця виклику;
  - вхід JSON 02_04 і інструкція англійською дослівно;
  - розбір і перевірка виходу;
  - дія: `retold`, план `events` / `planmode` з етапами `e1…` і спробами за `current`, `notes` лише за `keeperSilent`, `groups`;
  - затримка `delay(f)`: `NARRATOR_MIN_MS`, коли збоїв немає; після збоїв — `NARRATOR_MIN_MS · 2^(f − 1)`, не більше `10 · NARRATOR_MIN_MS`;
  - `unanswered`: робота без відповіді не рахується до нової події.
- `hooks/session/measure.ts` і `keeper.ts`: рядки `narration.events` (межа етапу, запуск і звіт агента з описом, файли за теками верхнього рівня на `turn.complete` головного) і `narration.firstPrompt` з першого ходу.
- `hooks/session/keeper.ts`: перший план ведучого замінює план оповідача цілком. Його спроба `running` закривається як `done`, метрики етапів переходять у кошик `""`.
- `hooks/session/port.ts`:
  - `complete(prompt, signal)` — `$.model.complete` з моделлю `sonnet`;
  - `after(ms, fn)` — таймер.

  Обидва йдуть через `$` хука `session.start`, а не через `$` хука, що запланував перевірку ([пункт 121](../.dev_flow/skills/claude-code/plugin-hooks-ui.md#p121)).
- `hooks/register.tsx`: точки перевірки — після `plan`, `stage`, `note`, на `turn.complete` головного агента, коли `clients()` стає ≥ 1 (лічильник фази 2; живить його фаза 8), і з відкладеної перевірки.
- Тести — `tests/session.narrator.test.ts`: підроблений `complete`, годинник і таймер порту; рядки Verify.

Sketch:

    FUNCTION delay(f):                                        -- §02_04 «Збій»
        RETURN f = 0 ? NARRATOR_MIN_MS : min(NARRATOR_MIN_MS · 2^(f−1), 10 · NARRATOR_MIN_MS)

    FUNCTION CheckNarrator(now):                              -- §02_04
        IF clients() < 1 OR narrator.inFlight: RETURN         -- the end of the call arms the timer
        IF NOT hasWork(state): RETURN                         -- unanswered work counts only after a new event
        due = narrator.lastCallAt + delay(narrator.failures)
        IF now < due: arm narrator.timer at due; RETURN       -- one timer, re-armed in place
        narrator.inFlight = true; narrator.lastCallAt = now
        out = await complete(input(state), timeout NARRATOR_TIMEOUT_MS)
        narrator.inFlight = false
        IF out invalid:                                       -- state unchanged, events kept
            failures += 1; debug line
        ELSE:
            chain(state => apply(out); failures = 0; events = []; unanswered = asked − answered)
        arm narrator.timer at narrator.lastCallAt + delay(failures)   -- no work then → no call, no re-arm

Risks:
- Ціна оповідача: виклик іде лише за відкритої сторінки й межі зверху. Заміри спайку — навичка `session-view/progress-view-evidence`.
- Якість переказу перевіряє живий сценарій L9 у фазі 11, а не тести.

## Changelog

| Date | Change |
|------|--------|
| 2026-11-30 | Створено: фаза 4 плану PL_SESS |
