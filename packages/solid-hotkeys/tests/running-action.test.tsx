import { render } from '@solidjs/testing-library'
import { HotkeyManager, getHotkeyManager } from '@tanstack/hotkeys'
import { action, createEffect, createSignal, flush } from 'solid-js'
// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest'
import { createFormatForAria } from '../src/createFormatForAria'
import { createHotkey } from '../src/createHotkey'
import { createHotkeyHint } from '../src/createHotkeyHint'
import { createHotkeyHints } from '../src/createHotkeyHints'
import { createHotkeyRegistrations } from '../src/createHotkeyRegistrations'
import type { CreateHotkeyOptions } from '../src/createHotkey'

/** Presses and releases a key, with a flush after each as in a browser. */
async function press(key: string) {
  for (const type of ['keydown', 'keyup']) {
    document.dispatchEvent(new KeyboardEvent(type, { key, bubbles: true }))
    await new Promise((resolve) => setTimeout(resolve))
  }
}

function createTriggerCounts() {
  const registrations = createHotkeyRegistrations()
  return () => registrations().map((view) => view.triggerCount)
}

function createHintCount() {
  const hints = createHotkeyHints({ delay: 0 })
  return () => hints().length
}

/** Renders a reader, an S hotkey whose action never ends, and an H hotkey. */
function renderHotkeys(
  createReader: () => () => unknown,
  options?: CreateHotkeyOptions,
) {
  return render(() => {
    const read = createReader()
    const save = action(function* () {
      yield new Promise(() => {})
    })
    const [help, setHelp] = createSignal(false)
    createHotkey('S', () => void save(), options)
    createHotkey('H', () => setHelp(true), options)
    return <p title={String(read())}>{help() ? 'open' : 'closed'}</p>
  }).container.firstElementChild as HTMLElement
}

afterEach(() => {
  HotkeyManager.resetInstance()
})

// https://github.com/TanStack/hotkeys/issues/394
describe('hotkeys while an action that a hotkey started runs', () => {
  it.each([
    [
      'createFormatForAria',
      () => {
        const formatForAria = createFormatForAria()
        return () => formatForAria('H')
      },
    ],
    ['createHotkeyRegistrations', createTriggerCounts],
    ['createHotkeyHint', () => createHotkeyHint('H')],
    ['createHotkeyHints', createHintCount],
  ])('should apply their writes at once with %s', async (_, createReader) => {
    const element = renderHotkeys(createReader)

    await press('s')
    await press('h')

    expect(element.textContent).toBe('open')
  })

  it('should apply their writes at once when the action key starts a sequence', async () => {
    const element = renderHotkeys(() => {
      createHotkey(['S', 'X'], () => {})
      return createHintCount()
    })

    await press('s')
    await press('h')

    expect(element.textContent).toBe('open')
  })

  it('should apply their writes at once when they run on key release', async () => {
    const element = renderHotkeys(
      () => {
        createHotkey('S', () => {}, { requireReset: true })
        createHotkey('H', () => {}, { requireReset: true })
        return createTriggerCounts()
      },
      { eventType: 'keyup', conflictBehavior: 'allow' },
    )

    await press('s')
    await press('h')

    expect(element.textContent).toBe('open')
  })

  it('should apply their writes at once when a subscriber changes a scope', async () => {
    const manager = getHotkeyManager()
    let pressed = false
    manager.registrations.subscribe((registrations) => {
      if (pressed || ![...registrations.values()][0]?.triggerCount) return
      pressed = true
      manager.activateScope('dialog')
    })
    const element = renderHotkeys(createTriggerCounts)

    await press('s')
    await press('h')

    expect(element.textContent).toBe('open')
  })

  it('should show the new trigger count', async () => {
    const element = renderHotkeys(createTriggerCounts)

    await press('s')

    expect(element.title).toBe('1,0')
  })
})

it('should update once for two hotkeys on one key', async () => {
  const seen: Array<string> = []
  render(() => {
    const [a, setA] = createSignal(0)
    const [b, setB] = createSignal(0)
    createHotkey('S', () => setA(1), { conflictBehavior: 'allow' })
    createHotkey('S', () => setB(1), { conflictBehavior: 'allow' })
    const registrations = createHotkeyRegistrations()
    createEffect(
      () => `${a()}${b()}`,
      (value) => void seen.push(value),
    )
    return <p title={String(registrations().length)} />
  })

  await press('s')

  expect(seen).toEqual(['00', '11'])
})

it('should show the new trigger count after a synchronous flush', () => {
  const { container } = render(() => {
    createHotkey('S', () => {})
    const triggerCounts = createTriggerCounts()
    return <p>{String(triggerCounts())}</p>
  })

  document.dispatchEvent(
    new KeyboardEvent('keydown', { key: 's', bubbles: true }),
  )
  flush()

  expect(container.textContent).toBe('1')
})
