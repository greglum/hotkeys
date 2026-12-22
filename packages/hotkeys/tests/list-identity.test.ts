import { keydown, keyup } from '@tanstack/hotkeys-test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createHotkeyBindings } from '../src/adapter'
import { HotkeyManager } from '../src/hotkey-manager'
import type { HotkeyDefinition } from '../src/adapter'

const target = document

afterEach(() => {
  HotkeyManager.resetInstance()
})

function place(
  where: 'first' | 'last',
  show: boolean,
  entries: Array<HotkeyDefinition>,
): Array<HotkeyDefinition> {
  const extra = show ? [{ hotkey: 'Escape' as const, callback: () => {} }] : []
  return where === 'first' ? [...extra, ...entries] : [...entries, ...extra]
}

describe('a hotkey list that gains an entry at the start', () => {
  it('keeps the keyup hotkey of a held key (push-to-talk)', () => {
    const bindings = createHotkeyBindings()
    let talking = false
    const render = () =>
      bindings.update([
        ...(talking ? [{ hotkey: 'Escape' as const, callback: () => {} }] : []),
        {
          hotkey: 'T',
          callback: () => {
            if (!talking) {
              talking = true
              render()
            }
          },
        },
        {
          hotkey: 'T',
          callback: () => {
            talking = false
            render()
          },
          options: { eventType: 'keyup' },
        },
      ])
    render()

    keydown({ key: 't', target })
    expect(talking).toBe(true)
    keyup({ key: 't', target })
    expect(talking).toBe(false)
  })

  it('does not fire a held requireReset hotkey again', () => {
    expect(holdModK('first')).toBe(1)
  })

  it('keeps a pending sequence', () => {
    expect(addEntryDuringSequence('first')).toBe(1)
  })
})

describe('control: a hotkey list that gains the same entry at the end', () => {
  it('keeps the keyup hotkey of a held key (push-to-talk)', () => {
    const bindings = createHotkeyBindings()
    let talking = false
    const render = () =>
      bindings.update([
        {
          hotkey: 'T',
          callback: () => {
            if (!talking) {
              talking = true
              render()
            }
          },
        },
        {
          hotkey: 'T',
          callback: () => {
            talking = false
            render()
          },
          options: { eventType: 'keyup' },
        },
        ...(talking ? [{ hotkey: 'Escape' as const, callback: () => {} }] : []),
      ])
    render()

    keydown({ key: 't', target })
    expect(talking).toBe(true)
    keyup({ key: 't', target })
    expect(talking).toBe(false)
  })

  it('does not fire a held requireReset hotkey again', () => {
    expect(holdModK('last')).toBe(1)
  })

  it('keeps a pending sequence', () => {
    expect(addEntryDuringSequence('last')).toBe(1)
  })
})

describe('a hotkey object replaced while its key is held', () => {
  it('does not fire again for an equal hotkey written differently', () => {
    expect(replaceWhileHeld({ key: 'S', ctrl: false })).toBe(1)
  })

  it('control: does not fire again for the same fields', () => {
    expect(replaceWhileHeld({ key: 'S' })).toBe(1)
  })
})

/** Holds Mod+K, which toggles a panel that adds an entry. Returns the calls. */
function holdModK(where: 'first' | 'last') {
  const bindings = createHotkeyBindings()
  let open = false
  const toggle = vi.fn(() => {
    open = !open
    render()
  })
  const render = () =>
    bindings.update(
      place(where, open, [
        {
          hotkey: 'Mod+K',
          callback: toggle,
          options: { requireReset: true, platform: 'mac' },
        },
      ]),
    )
  render()

  keydown({ key: 'Meta', metaKey: true, target })
  keydown({ key: 'k', metaKey: true, target })
  expect(toggle).toHaveBeenCalledTimes(1)
  keydown({ key: 'k', metaKey: true, repeat: true, target })
  return toggle.mock.calls.length
}

/** Presses G, adds an entry, then presses I. Returns the calls. */
function addEntryDuringSequence(where: 'first' | 'last') {
  const bindings = createHotkeyBindings()
  const goToInbox = vi.fn()
  const render = (show: boolean) =>
    bindings.update(
      place(where, show, [{ hotkey: ['G', 'I'], callback: goToInbox }]),
    )
  render(false)

  keydown({ key: 'g', target })
  keyup({ key: 'g', target })
  render(true)
  keydown({ key: 'i', target })
  return goToInbox.mock.calls.length
}

/** Holds S, replaces its hotkey object, then repeats S. Returns the calls. */
function replaceWhileHeld(next: { key: 'S'; ctrl?: boolean }) {
  const bindings = createHotkeyBindings()
  const save = vi.fn()
  const render = (hotkey: { key: 'S'; ctrl?: boolean }) =>
    bindings.update([
      { hotkey, callback: save, options: { requireReset: true } },
    ])
  render({ key: 'S' })

  keydown({ key: 's', target })
  expect(save).toHaveBeenCalledTimes(1)
  render(next)
  keydown({ key: 's', repeat: true, target })
  return save.mock.calls.length
}
