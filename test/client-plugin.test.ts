// @vitest-environment jsdom
import type { Context } from '@deepseek-ai/cordis'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { RecentGroupProps } from '../src/client/types'
import { SessionId as toSessionId } from '@deepseek-ai/dsh-session/types'
import { expect, it, vi } from 'vitest'
import { MENU_TARGET, PLUGIN_ID, RECENT_PIN, ROOT_ENTRY, ROOT_SLOT, ROW_SLOT, SLOT_ORDER } from '../src/client/constants'
import { apply, inject } from '../src/client/index'

vi.mock('@deepseek-ai/dsh-client-ui-primitives/client', () => ({
  AnimatedRows: () => null,
  HoverCard: () => null,
  HoverCardGroup: () => null,
  IconArchiveOutlineRegular: () => null,
  IconEllipsisOutlineRegular: () => null,
  IconNewChatOutlineRegular: () => null,
  IconPinFillRegular: () => null,
  IconPinOutlineRegular: () => null,
  IconTriangleRightFillRegular: () => null,
  Menu: () => null,
  StateDot: () => null,
  Tooltip: () => null,
  relativeTime: () => ({ unit: 'now', n: 0 }),
}))

it('injects the Cordis 4.3 associated session-status service key', () => {
  expect(inject).toEqual(['slots', 'locale', 'workspaces', 'uiWorkspace', 'uiSession:sessionStatus', 'contextMenus'])
  expect(inject).not.toContain('uiSession.sessionStatus')
})

it('registers effects, menus, slots, and the Recent root entry', () => {
  const disposers: (() => void)[] = []
  const menuDisposers: ReturnType<typeof vi.fn>[] = []
  const menuRegistrations: { id: string, target: string }[] = []
  const slotInjections: string[] = []
  const slotRegistrations: { name: string, id: string, order: number, registrant: string, inject: () => Record<string, unknown>, component: unknown }[] = []
  const registerMenu = vi.fn((input: { id: string, target: string }) => {
    menuRegistrations.push(input)
    const dispose = vi.fn()
    menuDisposers.push(dispose)
    return dispose
  })
  const menus = { register: registerMenu }
  const locale = { bind: () => () => '', subscribe: () => () => {}, getSnapshot: () => ({ active: 'en' }) }
  const initializeDefault = vi.fn().mockResolvedValue(undefined)
  const workspaces = { initializeDefault }
  const openSession = vi.fn()
  const startSession = vi.fn()
  const uiWorkspace = { openSession, startSession }
  const slots = {
    inject: vi.fn((name: string, callback: () => unknown) => {
      slotInjections.push(name)
      return callback()
    }),
    register: vi.fn((options: typeof slotRegistrations[number], component: unknown) => {
      slotRegistrations.push({ ...options, component })
      return () => {}
    }),
  }
  const ctx = {
    contextMenus: menus,
    locale,
    workspaces,
    uiWorkspace,
    slots,
    effect: vi.fn((callback: () => (() => void) | void) => {
      const dispose = callback()
      if (typeof dispose === 'function')
        disposers.push(dispose)
      return dispose
    }),
  }
  try {
    apply(ctx as unknown as Context)
    expect(menuRegistrations).toMatchObject([
      { id: RECENT_PIN, target: MENU_TARGET },
      { id: MENU_TARGET, target: MENU_TARGET },
    ])
    expect(slotInjections).toEqual([ROW_SLOT, ROOT_SLOT])
    expect(slotRegistrations).toHaveLength(1)
    const [registration] = slotRegistrations
    expect(registration).toMatchObject({ name: ROOT_SLOT, id: ROOT_ENTRY, order: SLOT_ORDER, registrant: PLUGIN_ID })
    expect(registration?.component).toBeTypeOf('function')
    const props = registration!.inject() as Pick<RecentGroupProps, 'pins' | 'menus' | 'locale' | 'slots' | 'open' | 'start' | 'resolveDefault'>
    expect(props.menus).toBe(menus)
    expect(props.locale).toBe(locale)
    expect(props.slots).toBe(slots)
    expect(props.pins.getSnapshot()).toEqual([])
    const id = toSessionId('opened') as SessionId
    props.open(id)
    props.start()
    void props.resolveDefault(new AbortController().signal)
    expect(openSession).toHaveBeenCalledWith(id)
    expect(startSession).toHaveBeenCalledOnce()
    expect(initializeDefault).toHaveBeenCalledOnce()
    expect(document.querySelectorAll('style[data-plugin="dsh-recent"]')).toHaveLength(1)
  }
  finally {
    for (const dispose of disposers)
      dispose()
  }
  expect(menuDisposers.every(dispose => dispose.mock.calls.length === 1)).toBe(true)
  expect(document.querySelectorAll('style[data-plugin="dsh-recent"]')).toHaveLength(0)
})
