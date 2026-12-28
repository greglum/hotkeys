---
'@tanstack/hotkeys': patch
'@tanstack/solid-hotkeys': patch
---

Separate registration updates from keyboard callbacks in Solid, so later hotkeys can update during a pending action when `createFormatForAria`, `createHotkeyHint`, `createHotkeyHints`, or `createHotkeyRegistrations` is mounted.
