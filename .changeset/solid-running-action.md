---
'@tanstack/hotkeys': patch
'@tanstack/solid-hotkeys': patch
---

A Solid hotkey that starts an `action` no longer delays later hotkeys until the action ends while `createFormatForAria`, `createHotkeyHint`, `createHotkeyHints`, or `createHotkeyRegistrations` is mounted.
