// @vitest-environment jsdom
import type { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import { SessionId } from '@deepseek-ai/dsh-session/types'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { PINNED } from '../src/client/constants'
import { createRecentPins, recentPinAction } from '../src/client/session-actions'

const preferences = new Map<string, string>()
let storageFails = false

beforeEach(() => {
  preferences.clear()
  storageFails = false
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => preferences.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (storageFails)
        throw new Error('Storage unavailable')
      preferences.set(key, value)
    },
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

it('toggles pins immediately, persists their order, and restores them after reload', () => {
  const first = SessionId('first')
  const second = SessionId('second')
  const third = SessionId('third')
  const pins = createRecentPins()
  const notify = vi.fn()
  const unsubscribe = pins.subscribe(notify)
  const initial = pins.getSnapshot()
  expect(initial).toEqual([])
  expect(pins.getSnapshot()).toBe(initial)

  pins.toggle(first)
  expect(pins.getSnapshot()).toEqual([first])
  expect(pins.getSnapshot()).not.toBe(initial)
  expect(JSON.parse(preferences.get(PINNED)!)).toEqual([first])
  expect(notify).toHaveBeenCalledTimes(1)

  pins.toggle(second)
  expect(pins.getSnapshot()).toEqual([second, first])
  expect(notify).toHaveBeenCalledTimes(2)
  expect(createRecentPins().getSnapshot()).toEqual([second, first])

  pins.toggle(second)
  expect(pins.getSnapshot()).toEqual([first])
  expect(createRecentPins().getSnapshot()).toEqual([first])

  unsubscribe()
  pins.toggle(third)
  expect(notify).toHaveBeenCalledTimes(3)
  expect(createRecentPins().getSnapshot()).toEqual([third, first])
})

it('ignores malformed persisted pins and keeps in-memory toggles when storage fails', () => {
  const id = SessionId('kept')
  preferences.set(PINNED, '{not-json')
  expect(createRecentPins().getSnapshot()).toEqual([])
  preferences.set(PINNED, JSON.stringify([id, 42, null, {}]))
  const pins = createRecentPins()
  expect(pins.getSnapshot()).toEqual([id])
  storageFails = true
  pins.toggle(SessionId('in-memory'))
  expect(pins.getSnapshot()).toEqual([SessionId('in-memory'), id])
})

it('uses the same immediate toggle for the session menu action and updates its label', () => {
  const id = SessionId('menu-pin')
  const pins = createRecentPins()
  const locale = { bind: () => (key: string) => key } as unknown as LocaleRuntime
  const pin = recentPinAction(pins, id, locale)
  expect(pin.label).toBe('menu.pinSession')
  pin.run()
  expect(pins.getSnapshot()).toEqual([id])
  expect(recentPinAction(pins, id, locale).label).toBe('menu.unpinSession')
})
