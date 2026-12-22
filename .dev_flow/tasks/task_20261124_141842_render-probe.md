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

## Outcome

Спайк `render_surfaces` concluded (Entries 1–5): поверхні VS Code 2.1.331 і термінала, інтерактивні панелі, сторінка мода в Simple Browser; пастки хоста 93–99.

**Commits:** 36108e1 (2026-11-25)

## Relevant Context

| Type | Name / Path | Note (added by) |
|------|-------------|-----------------|
| Plan backlog | `docs/context_editor.plan.md` рядок 169 | VS Code 2.1.296 не малює `$.ui.log`/`toast`/`status`/`notice`, `$.ui.notify` — `no-surface` — `claude-session-a8d9cb89` |
| Code | `mods/ui-probe/hooks/probe.ts` | попередня проба каналів `$.ui.*` (коміт d9c5d13) — `claude-session-a8d9cb89` |

---

Full history: ../session_history/session_2026-12-22.md (лише на машині розробника: git цієї теки не відстежує); повний файл до стиснення — `git show 76c87c2:.dev_flow/tasks/task_20261124_141842_render-probe.md`.
