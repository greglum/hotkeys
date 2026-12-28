import {
  createMemo,
  createSignal,
  onCleanup,
  onFlush,
  onSettled,
  runWithOwner,
} from 'solid-js'
import type { HotkeyManager } from '@tanstack/hotkeys'
import type { Store } from '@tanstack/hotkeys/adapter'
import type { Accessor } from 'solid-js'

/**
 * Subscribes to a store until the owner is cleaned up and returns an accessor
 * for the selected value, which updates when it changes (by `===`).
 *
 * Works like `useSelector` from `@tanstack/solid-store`: the store state is
 * held in a signal and the selection is derived from it, so each run tracks
 * the signals the selector reads for the current state.
 *
 * Pass the manager for a store that changes when a hotkey runs.
 */
export function useSelector<TState, TSelected>(
  store: Pick<Store<TState>, 'get' | 'subscribe'>,
  selector: (state: TState) => TSelected,
  manager?: HotkeyManager,
): Accessor<TSelected> {
  // Boxed, so every store change is a new value even when the state object is
  // reused. Store updates arrive from outside the owner, so the signal allows
  // owned writes.
  const [snapshot, setSnapshot] = createSignal(
    { value: store.get() },
    { ownedWrite: true },
  )
  const selection = createMemo(() => ({ value: selector(snapshot().value) }), {
    equals: (a, b) => a.value === b.value,
    sync: true,
  })
  const update = () => {
    const value = store.get()
    setSnapshot((prev) => (prev.value === value ? prev : { value }))
  }
  const { unsubscribe } = store.subscribe((value) => {
    if (!manager?.pressing) {
      setSnapshot({ value })
      return
    }
    // Solid holds writes made together until an action among them ends, and a
    // press's callback may start one, so write after the callback's flush.
    // `onSettled` lets a synchronous `flush()` show the press, but waits for
    // an action. `onFlush` doesn't wait. Neither may join the owner of a
    // component that calls `trigger()`.
    runWithOwner(null, () => {
      onSettled(update)
      onFlush(update)
    })
  })
  onCleanup(unsubscribe)
  return () => selection().value
}
