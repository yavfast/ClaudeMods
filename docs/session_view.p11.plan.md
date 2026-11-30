# Представлення сесії — Implementation Plan: фаза 11 — Живий прогін і стартові числа

> **Code:** PL_SESS (дочірній файл набору)
> **Status:** in-progress
> **Updated:** 2026-11-30
> **Umbrella:** [PL_SESS](./session_view.plan.md)

### Phase 11 — Живий прогін і стартові числа [IN PROGRESS]  {#PL_SESS_P11}

**Depends on:** [Phases 1–10](./session_view.plan.md#PL_SESS)
**Implements:**
- [SP_SESS_05_03](./session_view.sp.md#SP_SESS_05_03): L1–L10.
- [01_05](./session_view.sp.md#SP_SESS_01_05): стартові пороги часу й `REQUEST_STALE_TURNS` — підтвердити чи змінити.
- [06_01](./session_view.sp.md#SP_SESS_06_01): відкат — вимкнути частину.
- [01_04](./session_view.sp.md#SP_SESS_01_04): повторення L3–L4 у VS Code.

**Verify:**
- [SP_SESS_05_03](./session_view.sp.md#SP_SESS_05_03): L1–L10. L3, L4 і L5 — у VS Code обов'язково; решта — у VS Code й у терміналі, сторінка відкрита.
- Перенесено з фази 8: сторінка в Simple Browser VS Code (вид «Сесія», перемикачі, картка об'єкта) і смужка `AbovePrompt` у VS Code (етап, прогрес, агенти, стан сторінки).
- З живого прогону фази 10: смужка показала `page ○` (0 підключень), поки безвіконний Chromium тримав сторінку відкритою. У справжньому браузері стан підключення має лишатися `●`, поки сторінку відкрито кілька хвилин; інакше — виправлення лічильника `CLIENTS` (фаза 8).
- Розробник оцінює:
  - L9 — читабельність і мову режиму презентації, переказ оповідача;
  - стартові пороги 01_05 (`KEEPER_STALE_MS`, `REMIND_EVERY_MS`, `NARRATOR_MIN_MS`, `FOCUS_HOT_MS`, `REQUEST_START_MS`, `REQUEST_STALE_TURNS`).
- [SP_SESS_05_06](./session_view.interaction.sp.md#SP_SESS_05_06): «людина в чаті, поки запит чекав» (live L3).
- [SP_SESS_06_01](./session_view.sp.md#SP_SESS_06_01): `sessionView = false`, перезавантаження плагінів → інструмента `session_view` немає, візуалізації C_VIS працюють.
- Тести, `tsc`, `claude plugin validate`, `smoke.py` — зелені на кінцевому дереві.

Мета фази: представлення сесії працює на справжній задачі у VS Code і в терміналі. Розробник оцінює режим презентації й підтверджує пороги.

What to do:
- Драйвер живого прогону в `.dev_flow/cache/live-test/sess-live/` (запис у `.dev_flow/cache/_index.yaml`). Сценарії L1–L10 з реальною задачею. Знімки вікна VS Code й браузера агент робить сам.
- Розбіжності з очікуваним — виправлення за фазою, якої вони стосуються. Помилка контракту — спершу специфікація.
- Зміна порогів — правка SP_SESS_01_05 і `hooks/session/constants.ts` одним комітом.
- Навичка `claude-code` (`plugin-hooks-api`, `plugin-hooks-ui`, `plugin-hooks-messaging`): нові пастки й уточнення пунктів 125–128 за прогоном.
- Docs sync задачі:
  - [`_framework.md`](./_framework.md#мод-visual) — шар `session/`, порт `SessionIO`, модуль ядра `snapshotfile`, члени `PlacesIO` `session?` і `onClients`, стан `sess/`;
  - `CLAUDE.md` — розділ мода `visual`: частина «представлення сесії»;
  - SP_SESS — статус `active`, якщо прогін не змінив контрактів;
  - C_SESS — статус;
  - `docs/_index.md`.

  Правка парасольки `visual.sp.md` — спершу її поділ (беклог PL_VIS «Поділ парасольки SP_VIS»).

Risks:
- Живий прогін коштує запитів моделі (головний агент, ведучий, оповідач). Сценарії йдуть на одній задачі, де можна.
- VS Code може зливати запити плагіна інакше, ніж проба Q3 у терміналі. Розбіжність — уточнення [SP_SESS_02_20](./session_view.interaction.sp.md#SP_SESS_02_20) і повтор L3–L4.

## Changelog

| Date | Change |
|------|--------|
| 2026-11-30 | Створено: фаза 11 плану PL_SESS |
| 2026-11-30 | Verify: перевірка стану підключення сторінки в справжньому браузері (спостереження живого прогону фази 10) |
| 2026-11-30 | Термінальна частина: L1–L10 у терміналі (прогони A–D, драйвери `.dev_flow/cache/live-test/sess-live/`); виправлено підпис відхиленого запиту й час вузла, що працює; лишились VS Code, оцінка L9 і порогів, причина повернення в презентації |
