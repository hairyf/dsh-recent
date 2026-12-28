// @vitest-environment jsdom
import type { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import type { ContextMenus, ContextMenuTarget, MenuAction, MenuActionView, MenuResolution } from '@deepseek-ai/dsh-client-ui-context-menu/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { RecentPins } from '../src/client/types'
import { SessionId as toSessionId } from '@deepseek-ai/dsh-session/types'
import { expect, it, vi } from 'vitest'
import { MENU_TARGET, NATIVE_ARCHIVE, NATIVE_PIN, PIN_ICON, PIN_MENU_ORDER, RECENT_PIN, SESSION_MENU_ORDER, SESSION_TARGET, UNPIN_ICON } from '../src/client/constants'
import { archiveFromRecent, registerRecentMenu, registerRecentPin } from '../src/client/session-actions'

const locale = {
  bind: (namespace: string) => (key: string) => `${namespace}:${key}`,
} as unknown as LocaleRuntime

const sessionValue = { sessionId: toSessionId('menu-session') as SessionId, displayTitle: 'Menu session' }
const signal = (): AbortSignal => new AbortController().signal

function fakePins(initial: SessionId[] = []): RecentPins {
  let ids = initial
  return {
    getSnapshot: () => ids,
    subscribe: () => () => {},
    toggle(id) {
      ids = ids.includes(id) ? ids.filter(value => value !== id) : [id, ...ids]
    },
  }
}

it('registers the local pin contribution and reacts to pins and locale', () => {
  const register = vi.fn((_input: unknown) => () => {})
  const menus = { register } as unknown as ContextMenus
  const pins = fakePins()
  const dispose = registerRecentPin(menus, locale, pins)
  const contribution = register.mock.calls[0]?.[0] as {
    id: string
    target: string
    order: number
    observe: () => unknown[]
    resolve: (value: typeof sessionValue, signal: AbortSignal) => MenuAction[]
  }
  expect(contribution).toMatchObject({ id: RECENT_PIN, target: MENU_TARGET, order: PIN_MENU_ORDER })
  expect(contribution.observe()).toEqual([pins, locale])

  const pin = contribution.resolve(sessionValue, signal())
  expect(pin).toHaveLength(1)
  expect(pin[0]).toMatchObject({ id: RECENT_PIN, label: 'workspace:menu.pinSession', icon: { key: PIN_ICON } })
  pin[0]?.run?.()
  expect(pins.getSnapshot()).toEqual([sessionValue.sessionId])

  const unpin = contribution.resolve(sessionValue, signal())
  expect(unpin[0]).toMatchObject({ id: RECENT_PIN, label: 'workspace:menu.unpinSession', icon: { key: UNPIN_ICON } })
  unpin[0]?.run?.()
  expect(pins.getSnapshot()).toEqual([])
  dispose()
})

function nativeOccurrence(views: readonly MenuActionView[], ready: Promise<void> = Promise.resolve()) {
  const select = vi.fn()
  const dispose = vi.fn()
  const occurrence: MenuResolution = {
    source: { getSnapshot: () => views, subscribe: () => () => {} },
    ready,
    select,
    dispose,
  }
  return { occurrence, select, dispose }
}

it('forwards native session actions while excluding native pin and unpin entries', async () => {
  const nativeViews: MenuActionView[] = [
    { id: NATIVE_PIN, label: 'Pin session', icon: { key: PIN_ICON } },
    { id: 'session.pin/unpin', label: 'Unpin session', icon: { key: UNPIN_ICON } },
    { id: NATIVE_ARCHIVE, label: 'Archive session', icon: { key: 'workspace.archive' }, separatorBefore: true },
    {
      id: 'session.group/group',
      label: 'More',
      children: [
        { id: 'session.pin/nested', label: 'Nested pin', icon: { key: PIN_ICON } },
        { id: 'session.rename/rename', label: 'Rename', icon: { key: 'workspace.rename' } },
      ],
    },
  ]
  const occurrences: ReturnType<typeof nativeOccurrence>[] = []
  const resolve = vi.fn((_target: ContextMenuTarget) => {
    const created = nativeOccurrence(nativeViews)
    occurrences.push(created)
    return created.occurrence
  })
  const register = vi.fn((_input: unknown) => () => {})
  const menus = { register, resolve } as unknown as ContextMenus
  registerRecentMenu(menus, locale)
  const contribution = register.mock.calls[0]?.[0] as {
    id: string
    target: string
    order: number
    observe: () => unknown[]
    resolve: (value: typeof sessionValue, signal: AbortSignal) => Promise<MenuAction[]>
  }
  expect(contribution).toMatchObject({ id: MENU_TARGET, target: MENU_TARGET, order: SESSION_MENU_ORDER })
  expect(contribution.observe()).toEqual([locale])

  const controller = new AbortController()
  const actions = await contribution.resolve(sessionValue, controller.signal)
  expect(resolve).toHaveBeenCalledWith({ kind: SESSION_TARGET, value: sessionValue })
  expect(occurrences[0]?.dispose).toHaveBeenCalledOnce()
  expect(actions.map(action => action.id)).toEqual([NATIVE_ARCHIVE, 'session.group/group'])
  expect(actions[1]?.children?.map(action => action.id)).toEqual(['session.rename/rename'])
  expect(actions[0]).toMatchObject({ label: 'Archive session', icon: { key: 'workspace.archive' }, separatorBefore: true })
  expect(actions[0]?.run).toBeTypeOf('function')

  await actions[0]?.run?.()
  expect(resolve).toHaveBeenCalledTimes(2)
  expect(occurrences[1]?.select).toHaveBeenCalledWith(NATIVE_ARCHIVE)
  expect(occurrences[1]?.dispose).toHaveBeenCalledOnce()
  await actions[1]?.children?.[0]?.run?.()
  expect(occurrences[2]?.select).toHaveBeenCalledWith('session.rename/rename')
  expect(occurrences[2]?.dispose).toHaveBeenCalledOnce()
})

it('disposes native resolution when the menu query is aborted', async () => {
  let settleReady!: () => void
  const ready = new Promise<void>((resolve) => {
    settleReady = resolve
  })
  const native = nativeOccurrence([{ id: NATIVE_ARCHIVE, label: 'Archive session' }], ready)
  const register = vi.fn((_input: unknown) => () => {})
  const menus = { register, resolve: vi.fn(() => native.occurrence) } as unknown as ContextMenus
  registerRecentMenu(menus, locale)
  const contribution = register.mock.calls[0]?.[0] as {
    resolve: (value: typeof sessionValue, signal: AbortSignal) => Promise<MenuAction[]>
  }
  const controller = new AbortController()
  const pending = contribution.resolve(sessionValue, controller.signal)
  controller.abort()
  settleReady()
  await expect(pending).resolves.toEqual([])
  expect(native.select).not.toHaveBeenCalled()
  expect(native.dispose).toHaveBeenCalled()
})

it('always disposes native action occurrences even when selecting throws', async () => {
  const native = nativeOccurrence([{ id: NATIVE_ARCHIVE, label: 'Archive session' }])
  native.select.mockImplementation(() => {
    throw new Error('native failure')
  })
  const menus = { resolve: vi.fn(() => native.occurrence) } as unknown as ContextMenus
  await expect(archiveFromRecent(menus, sessionValue)).rejects.toThrow('native failure')
  expect(menus.resolve).toHaveBeenCalledWith({ kind: SESSION_TARGET, value: sessionValue })
  expect(native.select).toHaveBeenCalledWith(NATIVE_ARCHIVE)
  expect(native.dispose).toHaveBeenCalledOnce()
})
