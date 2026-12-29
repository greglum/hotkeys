---
'@tanstack/lit-hotkeys': patch
---

Re-render hosts when elements using `AppHotkeysController`, `KeyHoldController`, or `KeyLockStateController` reconnect after detaching, preventing stale DOM when state changed or cleared while disconnected.
