import {
  createHotkeyBindings,
  prepareHotkeyDefinitions,
  resolveMaybeGetter,
} from '@tanstack/hotkeys/adapter'
import { createEffect, onCleanup } from 'solid-js'
import {
  useAppHotkeysStoreSource,
  useDefaultHotkeysOptionsSource,
} from './defaultOptions'
import type { MaybeGetter } from '@tanstack/hotkeys'
import type {
  AdapterHotkeyDefinition,
  AdapterHotkeyDefinitionInput,
  AdapterHotkeyInput,
} from '@tanstack/hotkeys/adapter'
import type {
  CreateHotkeyCommonOptions,
  CreateHotkeyTarget,
} from './createHotkey'

/**
 * One hotkey for `createHotkeys`. Chords accept `requireReset`; sequences
 * accept `timeout`; hotkeys of unknown kind accept only shared options.
 */
export type CreateHotkeyDefinition = AdapterHotkeyDefinition<CreateHotkeyTarget>

/**
 * Checks one hotkey for `createHotkeys` as `createHotkey` checks its arguments, and
 * returns it unchanged. In an array, a hotkey object is checked only when it
 * is written inline, and it takes the options of both kinds. Here the hotkey
 * can be a variable, a key no hotkey object has is a type error, and the
 * callback context and the options follow the kind of the hotkey. The hotkey
 * and the options are values, as in the array, not getters.
 *
 * @example
 * ```tsx
 * const play = defineHotkey({
 *   hotkey: { default: 'Space', alternates: ['K'] },
 *   callback: () => togglePlay(),
 *   options: { requireReset: true },
 * })
 *
 * createHotkeys([play])
 * ```
 */
export function defineHotkey<const T extends AdapterHotkeyInput>(
  definition: AdapterHotkeyDefinitionInput<T, CreateHotkeyTarget>,
): Readonly<CreateHotkeyDefinition> {
  return definition as never
}

// The fields core reads from a chord object or a hotkey object.
const HOTKEY_FIELDS = [
  'key',
  'code',
  'mod',
  'ctrl',
  'shift',
  'alt',
  'meta',
  'default',
  'mac',
  'windows',
  'linux',
  'alternates',
] as const

/**
 * Copies a hotkey through the fields core reads. Reading each field tracks
 * it, and the copy keeps registration from reading reactive state. Other
 * fields are left out, so changing them registers nothing again.
 */
function copyHotkey(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(copyHotkey)
  if (!value || typeof value !== 'object') return value
  const copy: Record<string, unknown> = {}
  for (const field of HOTKEY_FIELDS) {
    const fieldValue = (value as Record<string, unknown>)[field]
    if (fieldValue !== undefined || field in value)
      copy[field] = copyHotkey(fieldValue)
  }
  return copy
}

/**
 * Solid primitive for registering several hotkeys at once: chords, sequences,
 * and app hotkeys. Pass an accessor for a reactive list.
 *
 * Options merge in this order: provider defaults, app hotkey declaration,
 * commonOptions, per-hotkey options. Each option applies only to the kinds
 * that support it. Unbound app hotkeys, empty sequences, and `undefined`,
 * `null`, or `''` hotkeys register nothing.
 * A `null` or `undefined` target skips registration until it is set.
 *
 * @example
 * ```tsx
 * createHotkeys([
 *   { hotkey: 'Mod+S', callback: () => save() },
 *   { hotkey: ['G', 'G'], callback: () => scrollToTop(), options: { timeout: 500 } },
 * ])
 * ```
 */
export function createHotkeys(
  hotkeys: MaybeGetter<ReadonlyArray<CreateHotkeyDefinition>>,
  commonOptions: MaybeGetter<CreateHotkeyCommonOptions> = {},
): void {
  const defaultOptions = useDefaultHotkeysOptionsSource()
  const appHotkeys = useAppHotkeysStoreSource()
  const bindings = createHotkeyBindings({ afterDelegatedHandlers: true })

  // Clean up only when this owner disposes, not before every effect re-run.
  onCleanup(() => bindings.destroy())

  createEffect(
    () => {
      // Track app hotkeys so registrations move with custom hotkeys.
      appHotkeys.state()
      const prepared = prepareHotkeyDefinitions(resolveMaybeGetter(hotkeys), {
        appHotkeysStore: appHotkeys.store,
        defaults: defaultOptions().hotkey,
        commonOptions: resolveMaybeGetter(commonOptions),
        // An unset target skips registration until the element exists.
        resolveTarget: (target) => target,
      })
      // Copying reads every field here, so a hotkey changed in place
      // registers again.
      for (const definition of prepared)
        definition.hotkey = copyHotkey(
          definition.hotkey,
        ) as typeof definition.hotkey
      return prepared
    },
    // The effect half is untracked, so registration writes do not re-run it.
    (definitions) => bindings.update(definitions),
  )
}
