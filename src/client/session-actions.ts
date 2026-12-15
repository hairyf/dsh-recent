import type { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import type { ContextMenus, ContextMenuTargetMap, MenuAction, MenuActionView } from '@deepseek-ai/dsh-client-ui-context-menu/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { RecentPins } from './types'
import { MENU_TARGET, NATIVE_ARCHIVE, NATIVE_PIN, PIN_ICON, PIN_MENU_ORDER, PINNED, RECENT_PIN, SESSION_MENU_ORDER, SESSION_TARGET, UNPIN_ICON } from './constants'

export function createRecentPins(): RecentPins {
  let ids: SessionId[] = []
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(PINNED) ?? '[]')
    if (Array.isArray(stored))
      ids = stored.filter((id): id is SessionId => typeof id === 'string')
  }
  catch {
    // Storage is optional, including when embedded in a private WebView.
  }
  const listeners = new Set<() => void>()
  return {
    getSnapshot: () => ids,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    toggle(id) {
      ids = ids.includes(id) ? ids.filter(value => value !== id) : [id, ...ids]
      try {
        localStorage.setItem(PINNED, JSON.stringify(ids))
      }
      catch {
        // Keep the in-memory order even if persistence is unavailable.
      }
      for (const listener of listeners)
        listener()
    },
  }
}

/** Resolve again at activation: the popup disposes its own resolution before running a command. */
async function runSessionAction(menus: ContextMenus, value: ContextMenuTargetMap['session'], id: string): Promise<void> {
  const native = menus.resolve({ kind: SESSION_TARGET, value })
  try {
    await native.ready
    native.select(id)
  }
  finally {
    native.dispose()
  }
}

export function archiveFromRecent(menus: ContextMenus, value: ContextMenuTargetMap['session']): Promise<void> {
  return runSessionAction(menus, value, NATIVE_ARCHIVE)
}

export function recentPinAction(pins: RecentPins, sessionId: SessionId, locale: LocaleRuntime): MenuAction & { run: () => void } {
  const pinned = pins.getSnapshot().includes(sessionId)
  return {
    id: RECENT_PIN,
    label: locale.bind('workspace')(pinned ? 'menu.unpinSession' : 'menu.pinSession'),
    icon: { key: pinned ? UNPIN_ICON : PIN_ICON },
    run: () => pins.toggle(sessionId),
  }
}

export function registerRecentPin(menus: ContextMenus, locale: LocaleRuntime, pins: RecentPins): () => void {
  return menus.register({
    id: RECENT_PIN,
    target: MENU_TARGET,
    order: PIN_MENU_ORDER,
    observe: () => [pins, locale],
    resolve: value => [recentPinAction(pins, value.sessionId, locale)],
  })
}

/** Forward native actions separately so their async refresh cannot withdraw the local pin. */
export function registerRecentMenu(menus: ContextMenus, locale: LocaleRuntime): () => void {
  return menus.register({
    id: MENU_TARGET,
    target: MENU_TARGET,
    order: SESSION_MENU_ORDER,
    observe: () => [locale],
    async resolve(value, signal) {
      const native = menus.resolve({ kind: SESSION_TARGET, value })
      signal.addEventListener('abort', native.dispose, { once: true })
      try {
        await native.ready
        if (signal.aborted)
          return []
        const forward = ({ children, ...item }: MenuActionView): MenuAction[] => {
          if (item.id === NATIVE_PIN || item.icon?.key === PIN_ICON || item.icon?.key === UNPIN_ICON)
            return []
          if (children) {
            const nested = children.flatMap(forward)
            return nested.length ? [{ ...item, children: nested }] : []
          }
          return [{ ...item, run: () => runSessionAction(menus, value, item.id) }]
        }
        return native.source.getSnapshot().flatMap(forward)
      }
      finally {
        signal.removeEventListener('abort', native.dispose)
        native.dispose()
      }
    },
  })
}
