---
title: Main view layout (GENVÄGAR)
description: Long-press any setting to put its real control on the main view; controls follow their mode, and the pencil lets you drag, hide and export every element of the main view.
---

# Main view layout (GENVÄGAR)

## What it does

- **Long-press** (touch) or **right-click** (mouse, or the keyboard menu key)
  any settings row and pick **Add to main view**. The main view then shows the
  same control as the settings row: a slider with a box for typing a value, a
  checkbox, a dropdown, or − / + buttons for stepped rows. It changes the
  setting directly.
- A control is **adaptive**: it shows only while the mode or feature its
  setting belongs to is active. A REGN dial shows while it rains, a GUNGA dial
  while swinging. Its settings (the pencil on its frame) can make it always
  visible or rename it.
- The **pencil** in the top-right corner opens edit mode. Every element of the
  main view gets a dashed frame: drag it anywhere (or nudge it with the arrow
  keys), hide it with the eye, put it back with the arrow. That covers the top
  bar buttons, the camera mode column and its toggles, the NAV wheel, the
  lever console, the water level dial, the clock, the time line, the camera
  drawer, the ride dials, the logo, and the added controls. The pencil itself
  can't be hidden.
- Outside edit mode, long-pressing an element offers **Hide from main view**.
  Hidden elements come back from edit mode, **Reset layout**, or
  Settings → Main view.
- The layout is saved on the device and can be **exported** and **imported**
  as a JSON file (edit mode bar, or Settings → Main view).

## Settings

None in the persisted settings snapshot. The layout is its own per-device
store (localStorage `aquafulness:shortcuts:v1`), so it doesn't travel inside
presets or bath links. Export file (version 2; version 1 files still import):

```json
{
  "app": "aquafulness-shortcuts",
  "version": 2,
  "exportedAt": "…",
  "config": {
    "shortcuts": [
      {
        "id": "…",
        "row": { "group": "weather", "label": "WIND VOLUME", "labelKey": "dial.wind.volume" },
        "key": "windVolume"
      }
    ],
    "elements": { "hud:wind": { "x": -0.25, "y": 0.3 }, "topbar:share": { "hidden": true } }
  }
}
```

`x` / `y` are offsets from the element's own place, as fractions of the
screen width and height, so a layout carries over between screen sizes.

## Files

`src/apps/shortcuts/`: `config.ts` (layout, edits, file format), `store.ts`
(module store: layout, edit mode, menu, toast), `rows.ts` (live row
registry), `Movable.tsx` (drag / hide frame for any element), `targets.ts`,
`visibility.ts`, `useLongPress.ts`, `press.ts` (the settings row menu),
`ShortcutTray.tsx` (the controls), `ShortcutsHost.tsx` (menu, toast, edit
bar, pencil), `ShortcutsPanel.tsx`, `io.ts`.

## How it works

- **Controls come from the settings rows themselves.** For every group a
  control points at, `routes/index.tsx` renders the settings panel a second
  time inside a hidden `SettingsHostScopes`. In that host scope each
  `SettingRow` renders nothing and instead registers its live props (value,
  range, options, `onSet`) in `rows.ts` under `group::label`. The control
  reads them, so any row can be added, whatever state it is wired to.
- A row with exactly one key in the generated row catalog also stores that
  key. Then the control still works (through `applySettingsPatch`) when its
  group isn't rendered, and `visibility.ts` decides when it shows: a key of a
  camera-mode app needs that mode, a key of a switched-off app is hidden, and
  every `<prefix>On` switch above the key must be on.
- **Elements**: wrap one in `<Movable id label>`, passing the element's own
  `absolute` className and style if it is positioned. Ids: `topbar:<name>`,
  `hud:mode:<mode>`, `hud:<name>`, `clock`, `clock:timeline`, `brand`,
  `control:<shortcut id>`. The offset is applied as a CSS `transform`, which
  composes with Tailwind's `translate-*` utilities.
- The server render and hydration use an empty layout
  (`getServerSnapshot`); the saved one applies right after.

## Gotchas

- A new main view element needs a `Movable` with a stable id, or it can't be
  moved or hidden.
- The app's own edit mode is not the TV-screen edit mode (`editMode` in
  `routes/index.tsx`, the phone's Skärmar app), which pauses physics.
