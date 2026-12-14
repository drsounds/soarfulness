---
title: Main view shortcuts (GENVÄGAR)
description: Long-press any setting to put a live shortcut to it on the main view; shortcuts follow their mode, and the pencil edits, reorders and hides the main view's controls.
---

# Main view shortcuts (GENVÄGAR)

## What it does

- **Long-press** (touch) or **right-click** (mouse, or the keyboard menu key)
  any settings row and pick **Add shortcut to main view**. The shortcut is a
  live control: an on/off chip, a value chip that opens a slider, a slider
  shown all the time, or a chip that steps through a list.
- A shortcut is **adaptive**: it shows only while the mode or feature its
  setting belongs to is active. A REGN dial shows while it rains, a GUNGA dial
  while swinging, a hood dial while the hood is on.
- The **pencil** in the top-right corner opens edit mode. There you move
  shortcuts, rename them, switch them between button and slider, make them
  always visible, or remove them; move or hide the HUD buttons (camera modes,
  WHIRLPOOL, RIDE, BADRINGAR, VIND); put the shortcut row at the top, left or
  bottom; and put the button column on the right or the left.
- Long-pressing a HUD button offers **Hide from main view**.
- The layout is saved on the device and can be **exported** and **imported**
  as a JSON file (edit mode bar, or Settings → Main view).

## Settings

None in the persisted settings snapshot. The layout is its own per-device
store (localStorage `aquafulness:shortcuts:v1`), like the settings layout, so
it doesn't travel inside presets or bath links. Export file:

```json
{ "app": "aquafulness-shortcuts", "version": 1, "exportedAt": "…",
  "config": { "shortcuts": [{ "id": "…", "key": "rainAmount", "style": "slider" }],
              "trayPosition": "top", "hudOrder": [], "hudHidden": [], "hudSide": "right" } }
```

## Files

`src/apps/shortcuts/`: `config.ts` (layout, edits, file format), `store.ts`
(module store: layout, edit mode, menu, toast), `targets.ts` (row label → key,
ranges, formatting), `visibility.ts` (when a shortcut shows), `useLongPress.ts`,
`press.ts` (the long-press menus), `ShortcutTray.tsx`, `HudItems.tsx`,
`ShortcutsHost.tsx` (menu, toast, edit bar, pencil), `ShortcutsPanel.tsx`,
`io.ts` (export/import through `lib/presets.ts` / `lib/deviceFiles.ts`).

## How it works

- `SettingRow` spreads `useSettingRowShortcut(label, group)` on its button.
  The host (`routes/index.tsx`) sets `shortcutsStore.resolver`, built from the
  voice setting targets (kind, label, range, options for every persisted
  setting) and the generated row catalog (`apps/voice/settingCatalog.generated.ts`),
  which maps a row's on-screen label back to its settings key. Rows sharing a
  label are told apart by the settings group of the key's app.
- The tray reads `buildPersistedSnapshot()` and writes through
  `applySettingsPatch`, the same path voice uses.
- Visibility (`visibility.ts`): a key of a camera-mode app (or with a
  `swing`/`noclip`/`bodyflight`/`watercraft` prefix) needs that mode; a key of
  a switched-off app is hidden; and every `<prefix>On` switch whose prefix is a
  camelCase prefix of the key must be on (`rainAmount` needs `rainOn`,
  `hoodLowerSize` needs `hoodOn` and `hoodLowerOn`). A switch itself only
  needs the switches above it, so it stays on screen to turn its feature on.
- HUD buttons have ids (`mode:<mode>`, `divider`, `tornado`, `ride`,
  `torus-rings`, `wind`); `HudItems` orders them by `hudOrder` and leaves out
  `hudHidden`. Buttons the layout doesn't know yet are added at the end.

## Gotchas

- A row the catalog generator can't read has no key, so its menu says it
  can't be a shortcut. Fix the row's shape (see `scripts/gen-voice-catalog.mjs`)
  rather than adding special cases.
- The app's own edit mode is not the TV-screen edit mode (`editMode` in
  `routes/index.tsx`, the phone's Skärmar app), which pauses physics.
