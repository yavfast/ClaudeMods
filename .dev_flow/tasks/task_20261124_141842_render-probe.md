# Task: Що моди можуть малювати в чаті VS Code і терміналу (research)

> **Task ID:** `task_20261124_141842_render-probe`
> **Created:** 2026-11-24 14:18
> **Last updated:** 2026-11-25 15:01
> **Status:** `done`
> **Contributors:** `claude-session-a8d9cb89`
> **Autonomy:** `checkpoints`

## Current Work Item

| Field | Value |
|-------|-------|
| **Document** | `spike` — поверхні малювання для модів у VS Code і терміналі, `docs/render_surfaces.spike.md` |
| **Pipeline phase** | `research` |
| **Role style** | `exploratory` |
| **Stage** | `working` — мод context-editor щодня працює як керований плагін на машині розробника; зовнішніх користувачів немає |
| **Traceable ID** | `n/a` (спайк; концепт — [C_VIS](../../docs/visual.concept.md)) |

## Intent

- **Goal (why):** розробник спитав (`/dev-flow ask`), чи можна модом або стандартними засобами виводити в чаті динамічний вміст: схеми, діаграми, таблиці, SVG. Типи хоста 2.1.331 обіцяють `Svg` у VS Code і `Image`/`Raster` у терміналі, але проба `mods/ui-probe` на 2.1.296 показала, що VS Code тоді не мав поверхні для модів (`no-surface`).
- **Target state:** спайк `docs/render_surfaces.spike.md` зі статусом `concluded` чи `inconclusive`: чи підключає VS Code 2.1.331 поверхню `vscode`, які компоненти (`ToolUse`, `AssistantMessage`, `CommandOutput`, `Pane`, `AbovePrompt`) і елементи (`Svg`, `Markdown`) вона показує, що з цього малює термінал (Konsole: `Markdown`, `Raster`); тривкі висновки — у `.dev_flow/skills/claude-code/`.
- **Expected result:** знання для майбутнього концепту мода показу вмісту; без коду мода й рішень дизайну.

## Subtasks

### Subtask: research — поверхні малювання
> Author: `claude-session-a8d9cb89` — Created: 14:18 — Last updated: 2026-11-25 15:01 — Status: `done`

**Phase start:** ▶ research · chat uk / docs uk · style exploratory · rules — (проба поза `mods/`) · skills claude-code/plugin-hooks* (stale), plugin-authoring 2.1.331 · tools — · stage —

**Goal:** провести спайк за трьома питаннями й передати висновки розробникові.

**Progress:**
- [x] Ворота вартості: варіант A — «A) Запускати (Recommended)»; термінал розробника — Konsole.
- [x] Спайк створено: `docs/render_surfaces.spike.md`; рядок у `docs/_index.md`.
- [x] Мод-проба `render-probe` у теці dev-mods сесії (`~/.claude/dev-mods/a8d9cb89-…/render-probe/`): `claude plugin validate` — passed (попередження лише про README, LICENSE, author).
- [x] Прогін у VS Code (ця сесія): поверхня `vscode` є; видно панель (SVG, анімацію, таблицю; блок mermaid — код, виправлено 2026-11-24 16:36 за кодом вебв'ю), смугу, картку під рядком інструмента одразу, блок відповіді лише як повну заміну рядка хоста; `CommandOutput` не запитується (Entry 1).
- [x] Прогін у терміналі під GNU screen: картки `ToolUse`, `AssistantMessage`, `CommandOutput` і смуга видно; `Svg` порожній; панель від 144 колонок (Entry 2).
- [x] Alternatives Considered (8) і Conclusion; спайк `concluded`, рядок у `docs/_index.md` оновлено.
- [x] Знання збережено: пастки хоста 93–96 у `.dev_flow/skills/claude-code/plugin-hooks-api.md` (покажчик у `plugin-hooks.md`, `_index.yaml`); зонд — `.dev_flow/cache/live-test/render-probe/` із записом у `.dev_flow/cache/_index.yaml`.
- [x] Звіт розробникові; на прохання розробника — інтерактивні панелі проби (`render-probe-ui`, `render-probe-stream`) і розділ 15 «Інтерактивність SVG»: Entry 3, альтернативи 9–11, пастки хоста 97–98.
- [x] Мод-пробу видалено з теки dev-mods сесії на прохання розробника (16:24); копія джерел із `tsconfig.json` — `.dev_flow/cache/live-test/render-probe/probe/`.
- [x] Рецензія чистого контексту (спільна, раунди в task_20261125_093011_session-view) і погодження коміту — розробник: «Один коміт».

**Next:** — (задачу завершено; висновки спайка перейшли в C_VIS, далі — task_20261124_163414_visual-concept)

**Activity:**
- 14:22 Дослідження йде в головному контексті, без субагента-дослідника: пробу видно лише в цій сесії VS Code, і оцінити її може тільки розробник.
- 15:22 Тест блоку відповіді на проміжних текстових блоках не дав спрацювань: VS Code запитує `AssistantMessage` лише для завершальних відповідей; варіант заміни перевірено на завершальній.
- 16:18 Інтерактивність SVG у VS Code: подій усередині SVG немає (`isInteractive` ігнорується), `Svg` у `Button` — помилка рендера, `position: absolute` не накладає, `hover` з `display` не діє; працює лише керування поряд зі схемою з перемальовуванням (Entry 3).
- 16:19 Пошук аналогів в інтернеті (Entry 4): документація модів підтверджує ігноровані у VS Code властивості; #106767 — той самий запит для Desktop без відповіді; MCP Apps Claude Code не малює (#95149). Розробник уточнив: `hover` рамки (пункт б) не працював — розбіжності з документацією немає.
- 16:24 Мод-пробу `render-probe` видалено з `~/.claude/dev-mods/a8d9cb89-…/` (вибір розробника «3»); перед видаленням `register.tsx`, `plugin.json`, `hooks.json` звірено з копією в кеші (однакові), `tsconfig.json` докопійовано; типи хоста не зберігались (генеруються).
- 2026-11-25 14:46 Спільна рецензія з task_20261125_093011_session-view: раунд 1 standard FAIL (should), виправлено; раунд 2 confirm PASS.

## Coordination Notes

## Blocking Issues

{No blockers yet.}

## Relevant Context

| Type | Name / Path | Note (added by) |
|------|-------------|-----------------|
| Plan backlog | `docs/context_editor.plan.md` рядок 169 | VS Code 2.1.296 не малює `$.ui.log`/`toast`/`status`/`notice`, `$.ui.notify` — `no-surface` — `claude-session-a8d9cb89` |
| Code | `mods/ui-probe/hooks/probe.ts` | попередня проба каналів `$.ui.*` (коміт d9c5d13) — `claude-session-a8d9cb89` |

## Shared Activity Log
