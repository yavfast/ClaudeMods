# Представлення сесії — Implementation Plan: фаза 27 — Сторінка на телефоні й у локальній мережі

> **Code:** PL_SESS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2027-01-02
> **Umbrella:** [PL_SESS](./session_view.plan.md)

### Phase 27 — Сторінка на телефоні й у локальній мережі (`page/server.py`, `page/page.xhtml`, `places/page.ts`, `places/actions.ts`, `session/snapshot.ts`) [DONE]  {#PL_SESS_P27}

**Depends on:** [Phase 8](./session_view.p08.plan.md#PL_SESS_P8), [Phase 13](./session_view.p13.plan.md#PL_SESS_P13), [Phase 16](./session_view.p16.plan.md#PL_SESS_P16)
**Implements:** [C_SESS_DEC_04](./session_view.interaction.concept.md#C_SESS_DEC_04), [C_SESS_DEC_41](./session_view.page.concept.md#C_SESS_DEC_41); [session_view.remote.sp.md](./session_view.remote.sp.md) (01_22–01_23, 02_39–02_41, 05_08, DEC_61–DEC_62)
**Verify:** тести набору задачі (мод і `tsc`), `claude plugin validate mods/visual`, `python3 -I mods/visual/page/smoke.py`, знімки в Chromium, живий сценарій L19 на телефоні розробника
**Task:** `task_20270102_141300_phone-lan-page`

**Goal:** людина пише `/visual lan`, відкриває на телефоні посилання з чату й бачить ту саму сторінку сесії, зручну для телефона; сторінка на комп'ютері від цього не змінюється.

**Крок A — сервер** (`page/server.py`, `page/smoke.py`): поле `lan` знімка, другий слухач, рядок `LAN`, зміна адреси, закриття з'єднань, `TCP_USER_TIMEOUT`. Слухач не робить зворотного запиту DNS на старті (`HTTPServer.server_bind` робить, і в мережі без DNS це секунди).

**Крок B — мод** (`places/page.ts`, `places/actions.ts`, `places/texts.ts`, `register.tsx`): `PageRecord.lan`, `PageSnapshot.lan`, рядок `LAN`, команда `lan` і `lan off`, форма мережевої адреси.

**Крок C — телефон** (`page/page.xhtml`, `session/constants.ts`, `session/snapshot.ts`): стилі й скрипт за 02_41, телефонний щабель драбини. Прототип зроблено у фазі проєктування: на 390 px текст малюнків 12–14 px, кнопок, нижчих за 32 px, немає (було 8 з 12).

**Крок D — документи:** статуси рішень, `CLAUDE.md` (мод visual), мапа `.session-view/map.json`, Result фази.

**Ризик.** Брандмауер машини чи ізоляція клієнтів Wi-Fi не пускає телефон: сервер цього не бачить, тож відповідь команди каже «open», а сторінка не відкривається. Перевірено 2027-01-02 до коду: Pixel 4a розробника відкрив прототип сторінки з адреси ноутбука, потік подій працює, без токена — 403.

**Result** (2027-01-02): кроки A–D. Тести мода — 291, `tsc` і `validate` чисті; `page/smoke.py` з перевірками мережевого слухача. Знімки в Chromium з готового коду: на 390 і 360 px текст малюнків 11,4–19 px, документ не ширший за вікно, кнопки й поля ≥ 40 px; на 1400 px сторінка та сама, що до фази. Живий L19 (`.dev_flow/cache/live-test/sess-p27/`, Pixel 4a, Sonnet 5.6): посилання відкрилося, відповідь на діалог і повідомлення дійшли агентові, після 45 с сну сторінка перепідключилась і показала нову нотатку, `/visual lan off` і `/visual stop` закрили доступ; сітка вкладки комп'ютера (1120) від телефона (312) не змінилась. Рецензія знайшла ваду, якої живий прогін не показав: збережене браузером з'єднання переживало закриття, і після повторного відкриття телефон діставав відмову; виправлено, і на телефоні `lan off` з наступним `lan` повторено: сторінка підключилась сама. Поворот телефона перевірено в Chromium (`sess.width` не надсилається), на телефоні — лише ознаки, за якими код його впізнає. Знімок сторінки більший приблизно на 18 % через телефонний щабель. Не перевірено: iOS.
