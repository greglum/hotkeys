---
'@tanstack/vue-hotkeys': patch
'@tanstack/solid-hotkeys': patch
---

A hotkey read from a Vue `reactive` object or a Solid store now follows changes made in place, such as `settings.save.key = 'D'`. Before, the old keys kept firing until the whole hotkey object was replaced.
