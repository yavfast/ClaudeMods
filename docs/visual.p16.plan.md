# Мод графічного показу — Implementation Plan: фаза 16 — Відповідь `/visual page`: «Open» і «Copy»

> **Code:** PL_VIS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-12-01
> **Umbrella:** [PL_VIS](./visual.plan.md)

### Phase 16 — Відповідь `/visual page`: «Open» і «Copy» (`places/`, `register.tsx`) [DONE]  {#PL_VIS_P16}

**Depends on:** [Phase 15](./visual.p15.plan.md#PL_VIS_P15)
**Implements:** [SP_VIS_02_17](./visual.places.sp.md#SP_VIS_02_17) (`page` без панелі, відповідь у два рядки, рядок відповіді з адресою)
**Verify:** [SP_VIS_05_01](./visual.expectations.sp.md#SP_VIS_05_01) рядки «`/visual`» і «Рядок відповіді `/visual`»

Мета фази ([C_VIS_DEC_17](./visual.places.concept.md#C_VIS_DEC_17); fix розробника 2026-12-01, задача `task_20261201_182934_visual-page-link`): адресу сторінки з відповіді `/visual page` людина відкриває й копіює одним натисканням просто в розмові; команда панелі не відкриває.

What to do:
- `hooks/places/texts.ts`: `cmdPage` — `page running` і адреса наступним рядком; UI_COPY (`Copy`, `Copied`, `Copy failed`).
- `hooks/places/actions.ts`: `openPage(…, pane)` — команда панелі не відкриває, кнопка `open-page` — як раніше.
- `hooks/places/command.tsx` (новий, чистий): адреса рядка (`addressOf`: перший збіг форми `pageAddress`), текст без префікса `visual: `, тіло рядка (`commandBody`: `Markdown`, кнопки «Open» і «Copy»), відкривач за платформою (`openerOf`, `openAddress`: `PlacesIO.platform`, `PlacesIO.run`, мітка `Open failed`) і копіювання (`copyAddress`: `PlacesIO.copy`, результат за адресою в пам'яті місць, `invalidate`, рядок налагодження відмови). `Link` хоста VS Code 2.1.333 малює простим текстом — уточнення живого прогону.
- `hooks/places/port.ts`: члени `platform()`, `run(argv)`, `copy(text, surface)` порту `PlacesIO`; `PlacesMemory.copied`, `openFailed`; `hooks/constants.ts`: OPEN_TIMEOUT_MS. Елементи рядка — власний `CommandKit` у `command.tsx` (`CardKit` без змін).
- `hooks/register.tsx`: хук `ui.render` `CommandOutput` для `visual` прив'язує `commandBody`; `PlacesIO.platform` — `$.session.info()`, `run` — `$.process.run`, `copy` — `$.ui.copy`; тимчасову пробу `[PROBE-CMDOUT]` прибрати.
- Тести (keep — контракт `spec`, §05_01): `tests/page.test.ts` — відповідь у два рядки, `io.opens = 0`; `tests/command.test.tsx` — дерево рядка з адресою (нова й стара форма), рядок хоста без адреси й для чужої команди, мітка `Copy` → `Copied` → `Copy failed`; відкривач за платформою, `Open failed`.
- Навичка `.dev_flow/skills/claude-code/plugin-hooks-ui.md`: п. 93 — VS Code 2.1.333 просить `CommandOutput` для команди мода; п. 137 — роздільник лише без дерева мода.
- Docs sync: `docs/_framework.md` (модуль `places/command`), `CLAUDE.md` (абзац мода `visual`), карта запусків — кількість тестів.
- Живий прогін у VS Code: `/reload-plugins`, `/visual page` — рядок з «Open» і «Copy»; «Open» відкриває сторінку, «Copy» кладе адресу в буфер і стає «Copied»; панель не відкривається; знімок вікна. Термінал — у [беклог](./visual.plan.md#PL_VIS_BACKLOG) (рецензія раунд 1).
- Результат (2026-12-01): VS Code 2.1.333 — розробник: «Все працює»; `Link` хоста там — простий текст, тож «Open» — кнопка з системним відкривачем (`openerOf`); `addressIn` у `page.ts` — одне місце форми адреси (рецензія, STRUCT-01). Тести: 170/170 (23 файли).
