---
'@tanstack/hotkeys': patch
'@tanstack/solid-hotkeys': patch
---

When a key press starts an `action` in Solid, `createFormatForAria`, `createHotkeyHint`, `createHotkeyHints`, and `createHotkeyRegistrations` no longer hold back the updates of later hotkeys until the action ends.
