import { HotkeyManager } from '@tanstack/hotkeys'
import { mount } from '@vue/test-utils'
import { afterEach, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, reactive, ref } from 'vue'
import { HotkeysProvider } from '../src/HotkeysProvider'
import { useHotkey } from '../src/useHotkey'
import { useHotkeyRecorder } from '../src/useHotkeyRecorder'
import { useHotkeys } from '../src/useHotkeys'
const press = () =>
  document.dispatchEvent(
    new KeyboardEvent('keydown', { key: 'a', bubbles: true }),
  )
afterEach(() => {
  HotkeyManager.resetInstance()
})
it.each(['local', 'provider'])('updates %s enabled options', async (kind) => {
  const enabled = ref(true),
    callback = vi.fn()
  const Child = defineComponent({
    setup() {
      useHotkey(
        'A',
        callback,
        kind === 'local'
          ? {
              get enabled() {
                return enabled.value
              },
            }
          : {},
      )
      return () => h('div')
    },
  })
  const wrapper = mount(
    defineComponent({
      setup() {
        return () =>
          h(
            HotkeysProvider,
            { defaultOptions: { hotkey: { enabled: enabled.value } } },
            { default: () => h(Child) },
          )
      },
    }),
  )
  try {
    press()
    expect(callback).toHaveBeenCalledTimes(1)
    enabled.value = false
    await nextTick()
    press()
    expect(callback).toHaveBeenCalledTimes(1)
  } finally {
    wrapper.unmount()
  }
})

it('refreshes all provider option groups without replacing registrations or active recorders', async () => {
  const enabled = ref(true)

  const first = vi.fn(),
    second = vi.fn(),
    run = vi.fn(),
    override = vi.fn()
  let single!: ReturnType<typeof useHotkeyRecorder>
  let sequence!: ReturnType<typeof useHotkeyRecorder>
  function setupHooks() {
    useHotkey('A', run)
    useHotkeys([{ hotkey: 'B', callback: run }])
    useHotkey(['C', 'D'], run)
    useHotkeys([{ hotkey: ['E', 'F'], callback: run }])
    useHotkey('Z', override, { enabled: true })
    single = useHotkeyRecorder({ onRecord() {} })
    sequence = useHotkeyRecorder({ maxSteps: Infinity, onRecord() {} })
  }
  const invoke = () => {
    for (const key of ['a', 'b', 'c', 'd', 'e', 'f', 'z'])
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true }),
      )
  }

  const Child = defineComponent({
    setup() {
      setupHooks()
      return () => h('div')
    },
  })
  const view = mount(
    defineComponent({
      setup() {
        return () =>
          h(
            HotkeysProvider,
            {
              defaultOptions: {
                hotkey: { enabled: enabled.value },
                hotkeyRecorder: { onCancel: enabled.value ? first : second },
              },
            },
            { default: () => h(Child) },
          )
      },
    }),
  )
  try {
    const ids = [...HotkeyManager.getInstance().registrations.state.keys()]
    invoke()
    expect(run).toHaveBeenCalledTimes(4)
    expect(override).toHaveBeenCalledOnce()
    single.startRecording()
    enabled.value = false
    await nextTick()
    single.cancelRecording()
    sequence.startRecording()
    enabled.value = true
    await nextTick()
    sequence.cancelRecording()
    expect(first).toHaveBeenCalledOnce()
    expect(second).toHaveBeenCalledOnce()
    enabled.value = false
    await nextTick()
    invoke()
    expect(run).toHaveBeenCalledTimes(4)
    expect(override).toHaveBeenCalledTimes(2)
    expect([...HotkeyManager.getInstance().registrations.state.keys()]).toEqual(
      ids,
    )
  } finally {
    view.unmount()
  }
  expect(HotkeyManager.getInstance().registrations.state.size).toBe(0)
})

it('stops applying a recorder option the caller no longer passes', async () => {
  const strict = ref(true)
  const onRecord = vi.fn()
  let recorder!: ReturnType<typeof useHotkeyRecorder>
  mount(
    defineComponent({
      setup() {
        recorder = useHotkeyRecorder(() =>
          strict.value
            ? { onRecord, validate: () => 'reserved' as const }
            : { onRecord },
        )
        return () => h('div')
      },
    }),
  )
  strict.value = false
  await nextTick()
  recorder.startRecording()
  document.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: 'k',
      code: 'KeyK',
      ctrlKey: true,
      bubbles: true,
    }),
  )
  expect(onRecord).toHaveBeenCalledOnce()
})

it('follows a hotkey changed in place in reactive state', async () => {
  const save = vi.fn(),
    go = vi.fn()
  const settings = reactive<{
    save: { key: 'S' | 'D'; mod: boolean }
    go: Array<'G' | 'H' | 'I'>
    theme: string
  }>({
    save: { key: 'S', mod: true },
    go: ['G', 'I'],
    theme: 'light',
  })
  const view = mount(
    defineComponent({
      setup() {
        useHotkey(() => settings.save, save, { platform: 'windows' })
        useHotkeys(() => [{ hotkey: settings.go, callback: go }])
        return () => h('div')
      },
    }),
  )
  const chord = (key: string) =>
    document.dispatchEvent(
      new KeyboardEvent('keydown', {
        key,
        code: `Key${key.toUpperCase()}`,
        ctrlKey: true,
        bubbles: true,
      }),
    )
  const type = (...keys: Array<string>) => {
    for (const key of keys)
      document.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true }),
      )
  }
  try {
    settings.save.key = 'D'
    settings.go[1] = 'H'
    await nextTick()
    chord('s')
    type('g', 'i')
    expect(save).not.toHaveBeenCalled()
    expect(go).not.toHaveBeenCalled()
    chord('d')
    type('g', 'h')
    expect(save).toHaveBeenCalledOnce()
    expect(go).toHaveBeenCalledOnce()

    // A change to other state leaves the registrations alone.
    const ids = [...HotkeyManager.getInstance().registrations.state.keys()]
    settings.theme = 'dark'
    await nextTick()
    expect([...HotkeyManager.getInstance().registrations.state.keys()]).toEqual(
      ids,
    )
  } finally {
    view.unmount()
  }
})

it("follows only the current platform's entry of a hotkey object", async () => {
  const go = vi.fn()
  const settings = reactive<{
    nav: { default: Array<'G' | 'H' | 'J'>; mac: 'M' | 'N' }
  }>({ nav: { default: ['G', 'H'], mac: 'M' } })
  const view = mount(
    defineComponent({
      setup() {
        useHotkey(() => settings.nav, go, { platform: 'windows' })
        return () => h('div')
      },
    }),
  )
  const type = (key: string) =>
    document.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
  try {
    // Another platform's entry changes mid-sequence: the sequence goes on.
    type('g')
    settings.nav.mac = 'N'
    await nextTick()
    type('h')
    expect(go).toHaveBeenCalledOnce()

    // The current platform's entry changes in place: it registers again.
    settings.nav.default[1] = 'J'
    await nextTick()
    type('g')
    type('h')
    expect(go).toHaveBeenCalledOnce()
    type('g')
    type('j')
    expect(go).toHaveBeenCalledTimes(2)
  } finally {
    view.unmount()
  }
})
