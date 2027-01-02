# Представлення сесії — Implementation Plan: фаза 28 — HTTPS і підтвердження пристрою

> **Code:** PL_SESS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2027-01-02
> **Umbrella:** [PL_SESS](./session_view.plan.md)

### Phase 28 — HTTPS і підтвердження пристрою (`page/server.py`, `page/page.xhtml`, `places/page.ts`, `places/actions.ts`, `session/labels.ts`) [DONE]  {#PL_SESS_P28}

**Depends on:** [Phase 27](./session_view.p27.plan.md#PL_SESS_P27)
**Implements:** [C_SESS_DEC_04](./session_view.interaction.concept.md#C_SESS_DEC_04) варіант D; [session_view.remote.sp.md](./session_view.remote.sp.md) (01_24, 02_42, 02_43, 05_09, DEC_63–DEC_64; зміни в 01_22, 01_23, 02_39, 02_40)
**Verify:** тести набору задачі (мод і `tsc`), `claude plugin validate mods/visual`, `python3 -I mods/visual/page/smoke.py`, знімки в Chromium, живий сценарій L20 на телефоні розробника
**Task:** `task_20270102_150500_lan-access`

**Goal:** трафік сторінки в мережі зашифровано, а посилання дає лише перегляд: пристрій керує сесією після коду, який людина прочитала в чаті на своєму комп'ютері.

**Крок A — сертифікат** (`page/certs.py`, `page/server.py`, `page/smoke.py`): тека `.lan`, замок, сертифікат адреси через `mkcert`, TLS слухача, `tls`/`why` у рядку `LAN`, `GET /ca.crt`.

**Крок B — права** (`page/devices.py`, `page/server.py`, `page/smoke.py`): `POST /pair`, cookie, `devices.json`, події без підтвердження, подія `you`.

**Крок C — мод** (`places/page.ts`, `places/actions.ts`, `places/texts.ts`, `places/port.ts`, `register.tsx`): схема адреси, рядки `PAIR` і `PAIRED`, відповідь без шифрування, `lan forget`.

**Крок D — сторінка** (`page/page.xhtml`, `session/labels.ts`): смуга, `control` у `atLeast`, посилання на сертифікат.

**Крок E — документи:** статуси DEC_63–DEC_64, `README.md`, `CLAUDE.md`, `.session-view/map.json`, Result фази.

**Ризики.** (1) Телефон, що відкрив сторінку за адресою фази 27 (`http://…`), після оновлення не підключиться: мод покаже нову адресу в чаті. (2) iOS не перевірено — пристрою немає. (3) Встановлення центру `mkcert` на Android змінює налаштування телефона розробника: лише з його дозволу.

**Result** (2027-01-02): кроки A–E. Сертифікат робить `mkcert` (назвав розробник), не `openssl`. Тести мода — 293, `tsc` і `validate` чисті; один тест першої половини набору один раз упав і в трьох повторах того самого коду пройшов, назву не збережено. `page/smoke.py` — сертифікат, права, коди, cookie, без `mkcert` і після його появи. Chromium 390 і 1400 px: до коду всі дії недоступні, після — доступні, після `lan forget` — знову ні. Живий L20 (`.dev_flow/cache/live-test/sess-p28/`, Claude Code 2.1.358, Pixel 4a, Chrome 159): усі кроки; модель коду не бачить, хост зберігає рядок у транскрипті. Рецензія — 2 раунди, PASS; виправлено cookie між HTTPS і `http` (окремі імена) і застарілу причину після встановлення `mkcert`. Не перевірено: iOS, Firefox, VS Code (рядок із кодом), встановлення центру на телефон.
