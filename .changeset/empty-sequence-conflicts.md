---
'@tanstack/hotkeys': patch
---

`AppHotkeysStore.findConflicts` now returns an empty array when given an empty hotkey sequence (`[]`) instead of reporting every other app hotkey in overlapping scopes as a conflict.
