# Іменовані значення (мод named-values) — Implementation Plan: фаза 6 — Зв'язування з хостом і пакування

> **Code:** PL_NVAL (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-12-13
> **Umbrella:** [PL_NVAL](./named_values.plan.md)

### Phase 6 — Зв'язування з хостом і пакування (`hooks/register.ts`, `hooks/hooks.json`, `.claude-plugin/marketplace.json`, `.session-view/map.json`, `CLAUDE.md`, `docs/_framework.md`, `README.md`) [DONE]  {#PL_NVAL_P6}

**Depends on:** Phases 1, 5
**Implements:** зв'язування десяти можливостей (одинадцята, подання промпту, — з фази 7) з [4.1 концепту](./named_values.concept.md#C_NVAL_04_01); SweepSessions на `session.start` ([§02_10](./named_values.storage.sp.md#SP_NVAL_02_10)); тека сховища ([§01_01](./named_values.sp.md#SP_NVAL_01_01)); пам'ять процесу ([§01_10](./named_values.data.sp.md#SP_NVAL_01_10))
**Verify:** `claude plugin validate mods/named-values`, `claude plugin test mods/named-values` (увесь набір), `tsc`. Плюс: димовий запуск в окремому процесі (`--plugin-dir mods/named-values`, stream-json, sonnet) — одне посилання розгорнуто, одне захоплення, `values op=list`; інструмент `values` стоїть у переліку інструментів моделі (`isDeferred: false`); повна назва `values` з `$.tool.list()` збігається з `<tool>` у текстах; перевірка карти проєкту (`session_view` op `map`) — ok.

What to implement:
- `register.ts`: хуки `tool.call` і `tool.check` без матчера, `agent.spawn`, `agent.report`, `session.receive`, `session.append` (двері `prompt`), `session.start`; `$.tool.register` інструмента `values` з `isDeferred: false`; порти `SpaceIO`, `LockIO`, `SourceIO` над `$.fs` і `$.process.run`; пам'ять модуля; `.catch` у хуках, які можуть відмовити (`tool.call`, `tool.check`), за §02_04 і §02_06.
- Рядок `named-values` у маркетплейсі `claudemods`; відкат — за [§06_01](./named_values.sp.md#SP_NVAL_06_01): плагін вимикають чи прибирають із маркетплейсу, тека `$HOME/.claude/named-values/` лишається.
- Карта проєкту: об'єкт мода й його модулів, зв'язок із `docs.nval`; CLAUDE.md — третій мод у «What this repo is», «Commands» і «Architecture»; `docs/_framework.md` — розділ мода (шари модулів, де живе стан); `README.md` — розділ `named-values` поруч із розділами context-editor і visual: що робить мод, форми посилань, межі маскування з [3.2 концепту](./named_values.mechanisms.concept.md#C_NVAL_03_02) і межі діалогу й режиму плану з [3.8](./named_values.mechanisms.concept.md#C_NVAL_03_08) — це «документація мода», яку називають 3.2 і 3.8 концепту.

**Result:** 2026-12-13 — на старті парасольку SP_NVAL поділено (§05 → `named_values.verify.sp.md`, 7 137 слів; пункт беклогу знято) і внесено N1–N4 раунду 20 (TD_20261213_000823; P1, P5 лишаються за тригером). `register.ts` зв'язує `session.start` (реєстрація `values` з `isDeferred: false`, SweepSessions у фоні), `tool.call` і `tool.check` без матчера, `agent.spawn`, `agent.report`, `session.receive`, `session.append` (двері `prompt`) і порти `SpaceIO`, `LockIO`, `SourceIO`; на `list` і `read` відповідає `valuesNext` (`calls.ts`) до перевірки дозволу, на `write`, `delete` і `share` — хук `tool.run` після перевірки, де мод дає allow (раунд 21, F3); залежності агентської події, що не прочиталися, ведуть у гілки збою хуків, і кожен хук має `.catch` з відповіддю своєї гілки збою. Маркетплейс, карта, CLAUDE.md, `docs/_framework.md`, README — розділи мода. Тести — 106; `tsc`, `validate` — ok. Димовий запуск на sonnet (`.dev_flow/cache/live-test/named-values-smoke/`): `values` у переліку з першого запиту, повна назва `mcp__named-values__values` = OWN_TOOL, посилання, захоплення, маскування, `values op=list`, відмова невідомого імені — pass; захопленого токена немає в транскрипті, потоці й журналі; теки 700, файли 600. Друга серія після раунду 21: `values write` — через `tool.check` (`ask` → `allow` мода) і `tool.run`; у режимі плану модель сама не викликала `write` (рядок режиму плану — фаза 7).

## Changelog

| Date | Change |
|------|--------|
| 2026-12-13 | Розділ перенесено дослівно з [named_values.plan.md](./named_values.plan.md): поділ плану по фазах (structural-event, [PL_NVAL_DEC_07](./named_values.plan.md#PL_NVAL_DEC_07)); змінилися лише шляхи посилань на якорі парасольки й інших фаз |
