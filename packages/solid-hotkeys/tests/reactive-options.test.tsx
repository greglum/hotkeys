import { cleanup, render } from '@solidjs/testing-library'
import { HotkeyManager } from '@tanstack/hotkeys'
import { Loading, createMemo, createSignal, createStore, flush } from 'solid-js'
import { afterEach, expect, it, vi } from 'vitest'
import { HotkeysProvider } from '../src/HotkeysProvider'
import { createHotkey } from '../src/createHotkey'
import { createHotkeyRecorder } from '../src/createHotkeyRecorder'
import { createHotkeys } from '../src/createHotkeys'

const press = () =>
  document.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'a', bubbles: true }),
  )
afterEach(() => {
  cleanup()
  HotkeyManager.resetInstance()
})
it('updates a direct enabled property getter without user setOptions', () => {
  const [enabled, setEnabled] = createSignal(true)
  const callback = vi.fn()
  function Child() {
    createHotkey('A', callback, {
      get enabled() {
        return enabled()
      },
    })
    return null
  }
  render(() => <Child />)
  press()
  expect(callback).toHaveBeenCalledTimes(1)
  setEnabled(false)
  flush()
  press()
  expect(callback).toHaveBeenCalledTimes(1)
})
it('updates provider defaults when its options object is replaced', () => {
  const [enabled, setEnabled] = createSignal(true)
  const callback = vi.fn()
  function Child() {
    createHotkey('A', callback)
    return null
  }
  render(() => (
    <HotkeysProvider defaultOptions={{ hotkey: { enabled: enabled() } }}>
      <Child />
    </HotkeysProvider>
  ))
  press()
  expect(callback).toHaveBeenCalledTimes(1)
  setEnabled(false)
  flush()
  press()
  expect(callback).toHaveBeenCalledTimes(1)
})
it('updates an active recorder callback property getter', () => {
  const first = vi.fn(),
    second = vi.fn()
  const [current, setCurrent] = createSignal(false)
  let recorder!: ReturnType<typeof createHotkeyRecorder>
  function Child() {
    recorder = createHotkeyRecorder({
      onRecord() {},
      get onCancel() {
        return current() ? second : first
      },
    })
    return null
  }
  render(() => <Child />)
  recorder.startRecording()
  setCurrent(true)
  flush()
  recorder.cancelRecording()
  expect(second).toHaveBeenCalledOnce()
  expect(first).not.toHaveBeenCalled()
})

it('refreshes all provider option groups without replacing registrations or active recorders', () => {
  const [enabled, setEnabled] = createSignal(true)

  const first = vi.fn(),
    second = vi.fn(),
    run = vi.fn(),
    override = vi.fn()
  let single!: ReturnType<typeof createHotkeyRecorder>
  let sequence!: ReturnType<typeof createHotkeyRecorder>
  function setupHooks() {
    createHotkey('A', run)
    createHotkeys([{ hotkey: 'B', callback: run }])
    createHotkey(['C', 'D'], run)
    createHotkeys([{ hotkey: ['E', 'F'], callback: run }])
    createHotkey('Z', override, { enabled: true })
    single = createHotkeyRecorder({ onRecord() {} })
    sequence = createHotkeyRecorder({ maxSteps: Infinity, onRecord() {} })
  }
  const invoke = () => {
    for (const key of ['a', 'b', 'c', 'd', 'e', 'f', 'z'])
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true }),
      )
  }

  function Child() {
    setupHooks()
    return null
  }
  const defaults = () => ({
    hotkey: { enabled: enabled() },
    hotkeyRecorder: { onCancel: enabled() ? first : second },
  })
  const view = render(() => (
    <HotkeysProvider defaultOptions={defaults()}>
      <Child />
    </HotkeysProvider>
  ))
  const ids = [...HotkeyManager.getInstance().registrations.state.keys()]
  invoke()
  expect(run).toHaveBeenCalledTimes(4)
  expect(override).toHaveBeenCalledOnce()
  single.startRecording()
  setEnabled(false)
  flush()
  single.cancelRecording()
  sequence.startRecording()
  setEnabled(true)
  flush()
  sequence.cancelRecording()
  expect(first).toHaveBeenCalledOnce()
  expect(second).toHaveBeenCalledOnce()
  setEnabled(false)
  flush()
  invoke()
  expect(run).toHaveBeenCalledTimes(4)
  expect(override).toHaveBeenCalledTimes(2)
  expect([...HotkeyManager.getInstance().registrations.state.keys()]).toEqual(
    ids,
  )
  view.unmount()
  expect(HotkeyManager.getInstance().registrations.state.size).toBe(0)
})

it('waits for async recorder options instead of throwing', async () => {
  let resolve!: (callback: () => void) => void
  const onCancel = vi.fn()
  let recorder!: ReturnType<typeof createHotkeyRecorder>
  function Child() {
    const cancel = createMemo(
      () => new Promise<() => void>((r) => (resolve = r)),
    )
    recorder = createHotkeyRecorder(() => ({
      onRecord() {},
      onCancel: cancel(),
    }))
    return null
  }
  render(() => (
    <Loading>
      <Child />
    </Loading>
  ))
  resolve(onCancel)
  await new Promise((r) => setTimeout(r, 0))
  flush()
  recorder.startRecording()
  recorder.cancelRecording()
  expect(onCancel).toHaveBeenCalledOnce()
})

it('follows a hotkey changed in place in a store', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  const save = vi.fn()
  const [settings, setSettings] = createStore<{
    save: { key: 'S' | 'D'; mod: boolean }
    theme: string
  }>({
    save: { key: 'S', mod: true },
    theme: 'light',
  })
  function Child() {
    createHotkey(() => settings.save, save, { platform: 'windows' })
    return null
  }
  render(() => <Child />)
  const chord = (key: string) =>
    document.dispatchEvent(
      new KeyboardEvent('keydown', {
        key,
        code: `Key${key.toUpperCase()}`,
        ctrlKey: true,
        bubbles: true,
      }),
    )
  setSettings((draft) => {
    draft.save.key = 'D'
  })
  flush()
  chord('s')
  expect(save).not.toHaveBeenCalled()
  chord('d')
  expect(save).toHaveBeenCalledOnce()

  // A change to other state leaves the registration alone.
  const ids = [...HotkeyManager.getInstance().registrations.state.keys()]
  setSettings((draft) => {
    draft.theme = 'dark'
  })
  flush()
  expect([...HotkeyManager.getInstance().registrations.state.keys()]).toEqual(
    ids,
  )
  const strictReads = warn.mock.calls.filter(([message]) =>
    String(message).includes('STRICT_READ_UNTRACKED'),
  )
  warn.mockRestore()
  expect(strictReads).toEqual([])
})

it("follows only the current platform's entry of a hotkey object", () => {
  const go = vi.fn()
  const [settings, setSettings] = createStore<{
    nav: { default: Array<'G' | 'H' | 'J'>; mac: 'M' | 'N' }
  }>({ nav: { default: ['G', 'H'], mac: 'M' } })
  render(() => {
    createHotkey(() => settings.nav, go, { platform: 'windows' })
    return null
  })
  const type = (key: string) =>
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
  // Another platform's entry changes mid-sequence: the sequence goes on.
  type('g')
  setSettings((draft) => {
    draft.nav.mac = 'N'
  })
  flush()
  type('h')
  expect(go).toHaveBeenCalledOnce()

  // The current platform's entry changes in place: it registers again.
  setSettings((draft) => {
    draft.nav.default[1] = 'J'
  })
  flush()
  type('g')
  type('h')
  expect(go).toHaveBeenCalledOnce()
  type('g')
  type('j')
  expect(go).toHaveBeenCalledTimes(2)
})
