---
'@tanstack/hotkeys': patch
---

App hotkey ids that match `Object.prototype` property names (such as `toString`, `constructor`, or `hasOwnProperty`) now keep their declared default hotkeys instead of picking up inherited prototype functions when no custom override is saved.
