# Представлення сесії — Implementation Plan: фаза 10 — Діалог вибору на сторінці

> **Code:** PL_SESS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-11-30
> **Umbrella:** [PL_SESS](./session_view.plan.md)

### Phase 10 — Діалог вибору на сторінці (`hooks/session/dialog.ts`) [DONE]  {#PL_SESS_P10}

**Depends on:** [Phase 9](./session_view.p09.plan.md#PL_SESS_P9)
**Implements:**
- [SP_SESS_01_17](./session_view.interaction.sp.md#SP_SESS_01_17) (`Dialog`).
- [02_22](./session_view.interaction.sp.md#SP_SESS_02_22).
- [02_19](./session_view.interaction.sp.md#SP_SESS_02_19): гілка `dialog` — `ANSWERED_IN_CHAT`, `STALE` «not answerable».
- [04_05](./session_view.interaction.sp.md#SP_SESS_04_05) (діалог).
- [02_03](./session_view.measure.sp.md#SP_SESS_02_03): активність `person` за відкритого діалогу; `tool.call` `AskUserQuestion`.
- [02_06](./session_view.core.sp.md#SP_SESS_02_06): діалоги `open` → `closed` на завантаженні.
- Факти хоста [01_04](./session_view.sp.md#SP_SESS_01_04): гонка з діалогом вибору.

**Verify:**
- [SP_SESS_05_06](./session_view.interaction.sp.md#SP_SESS_05_06):
  - «02_19 діалог без гонки»;
  - «02_19 відповідь діалогу після чату»;
  - «02_22» — діалог зі сторінки; чат перший; без гонки.
- [SP_SESS_05_01](./session_view.core_checks.sp.md#SP_SESS_05_01): «02_06 відновлення після перезавантаження модуля» — повний рядок: `gap`, вузол `waiting`, діалог `closed`, `batch = null`.
- Поза специфікацією: діалог субагента (з `agentId`) іде повз частину без змін.

Мета фази: на питання діалогу вибору агента людина може відповісти на сторінці, а не лише в чаті. Модель бачить, що відповідь прийшла зі сторінки.

What to do:
- `hooks/session/dialog.ts`:
  - `Dialog` з `answerable`: рівень ≥ `choice` і сервер `running` на мить виклику;
  - гонка `next(e)` хоста й промісу сторінки в пам'яті модуля; гонка позначає себе розв'язаною в мить першого боку;
  - відповідь сторінки → результат з `answers` (підписи через `, ` або власний текст на рівні `full`) і `annotations.notes` = `PAGE_NOTE`; `Dialog.status = page`, запит — `dialog`;
  - відповідь хоста першою → `chat`; виклик з помилкою → `closed`;
  - без гонки — `next(e)` без змін.
- `hooks/session/requests.ts`: гілка `dialog` в `accept()` передає запит у гонку або відмовляє `ANSWERED_IN_CHAT` чи `STALE` «not answerable».
- `hooks/session/measure.ts`: активність `person`, поки діалог відкрито.
- `hooks/register.tsx`: `tool.call` `{ tool: 'AskUserQuestion' }` лише без `agentId`; `.catch` пропускає подію через `next(e)`.
- `page/page.xhtml`: діалог в `Offers`:
  - питання з варіантами й `multiSelect`;
  - власний текст на рівні `full`;
  - без гонки — питання для перегляду з приміткою «відповісти в чаті».
- Тести — `tests/session.dialog.test.ts`: рядки Verify з підробленим `next(e)`, що розв'язується раніше чи пізніше за сторінку.

Sketch:

    ON tool.call AskUserQuestion (main):                       -- §02_22
        d = Dialog(open, e.questions, answerable: level ≥ choice AND server running)
        host = next(e)
        IF NOT d.answerable: res = await host; d.status = res ok ? chat : closed; RETURN res
        winner = await race(host, pagePromise(d.id))           -- settled flag set by the first side
        IF winner = page(r): d.status = page; r.state = dialog
            RETURN { result: { questions, answers: of(r), annotations: notes(PAGE_NOTE(r.level)) } }
        d.status = winner ok ? chat : closed; RETURN winner

Risks:
- Бюджет хука `tool.call` — 10 с власного часу ([пункт 100](../.dev_flow/skills/claude-code/plugin-hooks-api.md#p100)). Очікування `next(e)` і сторінки — не власний час хука, але це підтверджує живий сценарій L5 у фазі 11.
- Відповідь сторінки першою закриває діалог хоста (спайк, Entry 4). Інший хост чи версія можуть поводитися інакше — L5 обов'язково у VS Code.

## Changelog

| Date | Change |
|------|--------|
| 2026-11-30 | Створено: фаза 10 плану PL_SESS |
| 2026-11-30 | Виконано: `session/dialog.ts` (гонка в пам'яті модуля, застовпка сторінки, підтвердження після запису, зняття), гілка `dialog` у `requests.ts`, діалоги в `OfferView`, закриття відкритих діалогів на завантаженні (`state.ts`), хук `tool.call` `AskUserQuestion` у `register.tsx`, діалог на сторінці; тести `tests/session.dialog.test.ts`. Відхилення від ескізу: перемогу сторінки пише перевірка запиту однією зміною з запитом (не хук), гонка лишає пам'ять з кроком кінця діалогу — SP_SESS_02_22 «Уточнення реалізації (фаза 10)» |
| 2026-11-30 | Рецензія: бюджет хука для кроку відкриття (`DIALOG_OPEN_MARGIN_MS`), гілка субагента й результат у `askDialog`, перевірка полів пропозицій і діалогів, примітка скрипта, помилка хоста → `STALE` «closed», поле власної відповіді лише за `freeText` |
