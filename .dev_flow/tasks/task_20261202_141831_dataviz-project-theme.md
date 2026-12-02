# Task: Методи dataviz у моді visual: навичка, палітра, тема й рецепти проєкту

> **Task ID:** `task_20261202_141831_dataviz-project-theme`
> **Created:** 2026-12-02 14:18
> **Last updated:** 2026-12-02 19:59
> **Status:** `done`
> **Contributors:** `claude-session-5f52d0ac`
> **Autonomy:** `checkpoints`

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `plan` — [visual.p18.plan.md](../../docs/visual.p18.plan.md) (фаза 18 PL_VIS) |
| **Pipeline phase** | `done` |
| **Role style** | `deliberate` — default |
| **Stage** | `working` — мод працює щодня на машині розробника, зовнішніх користувачів немає |
| **Traceable ID** | `C_VIS` / `SP_VIS` / `PL_VIS` |

## Intent

- **Goal (why):** перенести в мод visual знання вбудованої навички хоста `dataviz` (вибір форми, правила кольору, перевірена палітра) і дати проєкту власний вигляд малюнків, бо зараз вигляд жорстко задає мод.
- **Target state:** розробник: «адаптувати dataviz: навичка picture-design + палітра theme.ts. Палітру та шаблони ai-агент повинен мати змогу змінювати під проєкт». Рішення в діалозі (2026-12-02): шаблони — «Рецепти проєкту»; палітра, що не пройшла перевірки, — «Попередити й малювати»; тека — «.session-view/».
- **Expected result:** навичка `visual:picture-design` несе правила `dataviz`, які залежать від агента; палітра мода за замовчуванням проходить перевірки `dataviz` в обох темах; агент пише `.session-view/theme.json` (палітра проєкту), мод малює нею всі малюнки й каже в результаті `show`/`export`, що прийняв і що не пройшло перевірки; агент веде рецепти проєкту в `.session-view/`, і навичка каже їх читати й доповнювати.

## Description

Продовження `/dev-flow ask` (2026-12-02): концепції `dataviz` діляться на три шари — навичка (вибір форми, без двох осей, стеля серій), код малювання (палітра, позначки) і нотація (акцент серії, полярність `delta`, нові компоненти). Ця задача бере навичку й палітру; нотація — беклог PL_VIS. Концепт C_VIS (1.2, «Межі») виключав «палітри, шрифти й шаблони малюнка від агента» — запит розробника змінює межу: архітектурна зміна, маршрут concept → spec → plan → design sign-off → implement. Факти: палітра `dataviz` (light `#257de0,#f47230,#00b894,#f2a600,#ee7fac,#008a17,#6a4ce2,#ec4647`, dark `#338ced,#e76624,#00a888,#d28e05,#e24d8b,#0aac23,#9887ef,#eb6263`) проходить `validate_palette.js` на тлі мода `#ffffff` і `#1e1e1e`/`#26282c`; на світлому 4 слоти нижче 3:1 — полегшення дає вид «Дані»; поточна палітра мода — FAIL (темна поза смугою L, сірий нижче хроми, CVD 1.9–4.1). Пороги валідатора: L light 0.43–0.78, dark 0.48–0.70; C ≥ 0.10; CVD (Machado 2009, протан/дейтан) ціль 8, підлога 6; звичайний зір ≥ 15; контраст ≥ 3:1. — claude-session-5f52d0ac

## Subtasks

### Subtask: концепт, специфікація, план і код теми проєкту
> Author: `claude-session-5f52d0ac` — Created: 14:18 — Last updated: 19:59 — Status: `done`

**Goal:** межа C_VIS переглянута, тема й рецепти проєкту описані в специфікації й плані, код і навичка змінені.

**Phase start:** `▶ implement · chat українська / docs українська · style deliberate · rules CONC-01/02, STRUCT-01..05, ERR-01, PERF-01..03 · skills claude-code (plugin-hooks), session-view, build (run-map) · tools phase-start failing — пункти вручну · stage working`

**Progress:**
- [x] Інтейк: діалог розробника — рецепти проєкту, попередити й малювати, `.session-view/`
- [x] Концепт C_VIS: межі 1.2 (тема проєкту й рецепти — входять; шрифти, позначки, тони, шаблони нотації — ні), відкат, походження `dataviz`, відкладене з `dataviz` з тригерами; 2.1 сутності «Тема проєкту», «Рецепти малюнків проєкту»; 3.1 «Тема» й «Навичка»; 3.2; 4.1; 4.2; DEC_18 (B: тема + рецепти, `.session-view/`), DEC_19 (A: попередити й малювати), DEC_20 (agent: еталонна палітра `dataviz`); глосарій — 2 терміни. Ворота пройдено
- [x] Специфікація SP_VIS: `visual.draw.sp.md` §01_08 (палітра мода — `dataviz`), нові §01_14 (ThemeFile, ProjectTheme, ThemeMemory) і §02_21 (читання за `stamp`, форма п. 1–8, перевірки `dataviz` з формулами й матрицями, де діє, звіт раз на сесію й на зміну); парасолька — §01_02 джерело `theme`, §01_11 THEME_*, §02_01–02_02 блок `theme`, §03_03, §06_01, DEC_17 (форма, пороги: CVD — ціль 8), DEC_18 (`stamp`, пам'ять, звіт); §02_19 навички — опис, `Charts`, `Project`, рядок `dataviz`; places §02_12; expectations §05_01–05_04; SP_SESS_01_02 (рядки `theme.json`, `recipes.md`), кольори агентів; `_index.md`; концепт — звіт і в першому малюнку сесії. Ворота пройдено
- [x] План: фаза 18 PL_VIS ([visual.p18.plan.md](../../docs/visual.p18.plan.md)) — палітра мода, `draw/palette.ts` (перевірки `dataviz`), `projectfile.ts` (читач `.session-view/` у ядрі, DEC_05 агента), `projecttheme.ts` (ThemeMemory, читання за `stamp`, форма, звіт), місця дії, навичка, тести, живий прогін, поділ C_VIS і SP_VIS (тригери беклогу спрацювали; обидва нижче hard_split) — крок документів; беклог — 4 пункти «Відкладене з `dataviz`»; ворота Plan → Code — пункти плану пройдено, чекає design sign-off
- [x] Design sign-off — розробник 2026-12-02: «До коду, без поділу документів» (поділ C_VIS і SP_VIS лишається в беклозі з тригером hard_split 12 000); рішення інтейку — «Рецепти проєкту», «Попередити й малювати», «.session-view/»; схвалено фазу 18 PL_VIS ([visual.p18.plan.md](../../docs/visual.p18.plan.md)) без кроку поділу
- [x] Код фази 18: `constants.ts` (THEME_*, PROJECT_RUN_MS), `errors.ts` (джерело `theme`), `draw/theme.ts` (палітра `dataviz`, `projectTheme`, конфлікти з роллю й слотом), нові `draw/palette.ts`, `projectfile.ts` (читач перенесено з `session/project.ts`, той реекспортує), `projecttheme.ts`; `HostIO.stat` (`orMissing` — спільне правило `readOrMissing`); `show.ts`/`export.ts`/`result.ts` (тема перед Draw, блок `theme`); `streams.ts`/`places/cards.ts`/`places/port.ts` (CardPicture.look, CardMemory перемальовує за ключем); `session/render.ts`/`expand.ts`/`viewdata.ts`/`port.ts` (тема знімка, кольори агентів); навичка (`Charts`, `Project`, опис, рядок `dataviz`)
- [x] Тести: новий `tests/theme.test.ts` (4 тести, keep: контракт §05_01–05_02) — пройшли; `tsc` чистий; `skill-check.sh` — 231/250, 8515/9000; `claude plugin validate` — passed with warnings; повний набір 181/181 на знімку раунду 2 (load 1,7); після порад W1/W2 — тести теми 4/4, `tsc` 0
- [x] Синхронізація документів: специфікація (ключ `rejected` зі шляхом, тема синхронних місць — корінь, прочитаний останнім, `1 colour`, PROJECT_RUN_MS), план (статус, тест картки, PROJECT_RUN_MS), `_framework.md`, `CLAUDE.md`; карта проєкту — без змін (нові модулі в наявних прив'язках)
- [x] Рецензія: раунд 1 FAIL (1 must — знімок сторінки без теми), раунд 2 PASS (6/6 закрито, поради W1/W2 застосовано)
- [x] Живий прогін §05_03 у VS Code після `/reload-plugins` і `/visual page` розробника: перший `show` сесії — блок `theme` (3 кольори, 4 попередження: хрома, три темні поза смугою); картка в темній темі — темні пари файлу; `export` — кольори проєкту й правила темних пар, без блоку (сесії вже сказано); знімки сторінки `page/state.json` і `page/session.json` — лише кольори проєкту; після видалення файлу — `no file, the mod's palette is drawn`, знімок сторінки — палітра мода. Тимчасові `.session-view/theme.json` і `tmp-theme-check.svg` видалено
- [x] Коміт — розробник 2026-12-02 на commit sign-off: «Комітити»; фаза 18 і план PL_VIS — completed

**Review Rounds:**

| Round | Level | Scope | Mode | Baseline (snapshot tree) | Result | Carry-over |
|-------|-------|-------|------|--------------------------|--------|------------|
| 1 | standard — архітектурна зміна в `draw/`, ядрі, `places/`, `session/` (40 файлів), criticality peripheral | full | full | `0c48b2f7ce31b244e106c2ecca846f45767bc3c0` (HEAD 746bafd) | FAIL: 1 blocking (must, spec_compliance: знімок сторінки «Візуалізації» не читав тему, `places/page.ts` writeSnapshot) + 5 warnings (_index.md DEC_17→20; дублікати `trimSlash`, `isObject`, `statOrMissing`; план про alt/дані; `UNREADABLE` під `stamp`; сирі імена полів у `theme-ignored`) | 1 — must, recurrence 1, fix: `await contextTheme(ctx)` перед `paneState` у `writeSnapshot`; усі 5 попереджень виправлено разом |
| 2 | standard — повторний раунд після виправлення `must` | delta `0c48b2f7…` → `5a8809836708520b47c5dd623b070c357eab6a93` | full | `5a8809836708520b47c5dd623b070c357eab6a93` | PASS: 6/6 закрито; поради W1 (`stamp` null і за збою питання — специфікація), W2 (U+0085/U+2028/U+2029 в іменах полів і значеннях умови 6) — застосовано й підтверджено (`confirm`: тести теми 4/4, `tsc` 0); W3 (BSD без `realpath -m`) — інформаційно, без змін | — |

**Activity:**
- 2026-12-02 — закрито: фаза 18 PL_VIS (тема проєкту, палітра `dataviz`, навичка) — рецензія PASS у раунді 2, живий прогін §05_03 пройдено; план PL_VIS — completed. — claude-session-5f52d0ac
- 2026-12-02 — специфікація поправлена з коду: відбиток відкинутого файлу несе шлях (`rejected:<code>:<path>:<message>`: інакше той самий текст помилки в іншому слоті не дав би нового звіту); синхронні місця беруть тему кореня, прочитаного останнім (рендер картки кореня не знає). — claude-session-5f52d0ac
- 2026-12-02 — harvest: нового правила чи навички немає; дешева жива перевірка теми на сторінці — підрахунок кольорів у знімках `page/state.json` і `page/session.json` теки сесії мода (кольори проєкту є, кольорів мода немає, і навпаки після видалення файлу). — claude-session-5f52d0ac
- 2026-12-02 — Friction (рецензент раунду 2): доручення не несло стадії задачі (`working`), рецензент її не знайшов рядком `Stage` — у доручення повторного раунду додавати стадію. — claude-session-5f52d0ac
- 2026-12-02 — structural: друга сесія закомітила фазу 15 PL_SESS (746bafd); моя зміна лягла поверх без конфлікту, домовленість — надіслати їй хеш коміту фази 18. — claude-session-5f52d0ac
- 2026-12-02 — межі часу тестів падають і на HEAD за навантаження машини (load до 15 під час прогону); функціональні тести проходять. — claude-session-5f52d0ac
