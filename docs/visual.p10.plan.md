# Мод графічного показу — Implementation Plan: фаза 10 — Темна палітра й стабілізація

> **Code:** PL_VIS (дочірній файл набору)
> **Status:** completed
> **Updated:** 2026-11-30
> **Umbrella:** [PL_VIS](./visual.plan.md)

### Phase 10 — Темна палітра й стабілізація (`hooks/draw/`, `hooks/places/`, `hooks/`) [DONE]  {#PL_VIS_P10}

**Depends on:** Phases 1–9
**Implements:** [SP_VIS_01_08](./visual.draw.sp.md#SP_VIS_01_08) (темна палітра), [SP_VIS_DEC_03](./visual.decisions.sp.md#SP_VIS_DEC_03) (переглянуто), [SP_VIS_01_04](./visual.sp.md#SP_VIS_01_04), [SP_VIS_01_11](./visual.sp.md#SP_VIS_01_11), [SP_VIS_02_01](./visual.sp.md#SP_VIS_02_01) (порядок галереї), [SP_VIS_02_02](./visual.sp.md#SP_VIS_02_02) (`empty-picture`), [SP_VIS_02_09](./visual.draw.sp.md#SP_VIS_02_09), [SP_VIS_02_11](./visual.draw.sp.md#SP_VIS_02_11), [SP_VIS_02_12](./visual.places.sp.md#SP_VIS_02_12)–[SP_VIS_02_16](./visual.places.sp.md#SP_VIS_02_16), [SP_VIS_04_02](./visual.sp.md#SP_VIS_04_02), [SP_VIS_04_03](./visual.sp.md#SP_VIS_04_03)
**Verify:** `claude plugin test mods/visual`, `tsc`, `claude plugin validate mods/visual`; наживо у VS Code — малюнок у темній і світлій темі редактора (перемикання теми перемальовує картку й панель), експорт байт у байт дорівнює малюнку картки з `<style>`, перше натискання форми — UI_SENDING, `Select` форми без значення — UI_NOT_CHOSEN; у терміналі — форма й галерея без `Input` і `Select`

What to do:
- Темна палітра (розробник, 2026-11-29, погодження фази 10: «У фазу 10, перед малюнками»): пари світлих і темних кольорів і відтінків у `draw/theme.ts`, `<style>` у документі SVG (`draw/svg.ts`, `draw/draw.ts`); тест пар і детермінізму; пункт навички `plugin-hooks-ui` 122 (вебв'ю переписує `prefers-color-scheme` малюнка за темою редактора).
- Пункти беклогу (розробник, 2026-11-29: «Усі пункти»): «Надійність теки сесії й перетворювачів» (P5–P7), «Порядок галереї за паралельних `show`» (F5), «Експорт опису без малюнка», «Рецензія фази 8: відкладені знахідки» (F1, F2, F4, F8–F11, Q2), «Рецензія фази 9: відкладені знахідки» (F10, P1, тест другої сесії), «Відгук першого натискання форми», «Керування форм і галереї в терміналі».

**Результат (2026-11-29).** Темна палітра — `<style>` з `@media (prefers-color-scheme: dark)` і парами кольорів (§01_08), IMAGE_BACKING під вкладеними зображеннями; усі пункти беклогу, взяті у фазу. Рецензія: раунд 1 WARNINGS без `must` (виправлено F1–F5, F7, F9, F11, F12; F6, F8, F10, F13 — беклог «Рецензія фази 10: відкладені знахідки»), confirm — PASS. Перевірка: 121 тест, `tsc`, `validate`; темна палітра на малюнках проби — headless Chromium з умовою, переписаною як у вебв'ю (пастка 122); термінал наживо (2.1.332, сесія `0f7a583e`): картка без рядка заголовка й короткі мітки, форма з рядком значення й кнопками варіантів, `Sending…` (~0,2 с) → `Sent`, запит точно за §01_10, рядок галереї `n of m` з `Previous`/`Next` — pass.

**Відхилення Verify (розробник, 2026-11-29: «Перевірку VS Code — у фазі 12»).** Перевірка фази у VS Code (палітра в темній і світлій темі редактора й перемальовування при перемиканні, UI_NOT_CHOSEN у `Select` форми, `Sending…` у VS Code) іде у фазу 12.

## Changelog

| Date | Change |
|------|--------|
| 2026-11-30 | structural-event: фазу перенесено дослівно з [visual.plan.md](./visual.plan.md) — поділ плану по фазах; ID не змінено |
