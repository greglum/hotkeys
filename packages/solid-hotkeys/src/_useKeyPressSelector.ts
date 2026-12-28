import { isNotifyingKeyPress } from '@tanstack/hotkeys'
import { onFlush, onSettled, runWithOwner } from 'solid-js'
import { useSelector } from './_useSelector'
import type { Accessor } from 'solid-js'
import type { SelectableStore } from './_useSelector'

/** Updates that wait to run together, so every reader shows a press at once. */
const pending = new Set<() => void>()

function runPending(): void {
  for (const update of pending) {
    pending.delete(update)
    update()
  }
}

function schedule(update: () => void): void {
  if (!pending.size) {
    // `onSettled` runs in a synchronous `flush()` but waits for an action.
    // `onFlush` doesn't wait. No owner, since a component can dispatch a key.
    runWithOwner(null, () => {
      onSettled(runPending)
      onFlush(runPending)
    })
  }
  pending.add(update)
}

/**
 * `useSelector` for a store that changes when a key press runs a hotkey. Solid
 * holds writes made together until an action among them ends, and the hotkey's
 * callback may start one, so a press updates the selection apart from the
 * callback's writes.
 */
export function useKeyPressSelector<TState, TSelected>(
  store: SelectableStore<TState>,
  selector: (state: TState) => TSelected,
): Accessor<TSelected> {
  return useSelector<TState, TSelected>(
    {
      get: store.get,
      subscribe(listener) {
        let latest: TState
        const update = () => listener(latest)
        return store.subscribe((state) => {
          latest = state
          if (isNotifyingKeyPress()) {
            schedule(update)
          } else {
            // This writes the newest state, so a queued update has nothing to add.
            pending.delete(update)
            update()
          }
        })
      },
    },
    selector,
  )
}
