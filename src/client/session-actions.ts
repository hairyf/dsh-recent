import type { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import type { ContextMenus, ContextMenuTargetMap, MenuAction, MenuActionView } from '@deepseek-ai/dsh-client-ui-context-menu/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { RecentPins } from './types'
import { MENU_TARGET, NATIVE_ARCHIVE, NATIVE_PIN, PIN_ICON, PINNED, SESSION_TARGET, UNPIN_ICON } from './constants'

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

/** A separate target keeps both the native popup and its session actions, except for global pinning. */
export function registerRecentMenu(menus: ContextMenus, locale: LocaleRuntime, pins: RecentPins): () => void {
  return menus.register({
    id: MENU_TARGET,
    target: MENU_TARGET,
    order: 100,
    observe: () => [pins, locale],
    async resolve(value, signal) {
      const native = menus.resolve({ kind: SESSION_TARGET, value })
      signal.addEventListener('abort', native.dispose, { once: true })
      try {
        await native.ready
        if (signal.aborted)
          return []
        const t = locale.bind('workspace')
        const pinned = pins.getSnapshot().includes(value.sessionId)
        const pin: MenuAction = {
          id: NATIVE_PIN,
          label: t(pinned ? 'menu.unpinSession' : 'menu.pinSession'),
          icon: { key: pinned ? UNPIN_ICON : PIN_ICON },
          run: () => pins.toggle(value.sessionId),
        }
        const forward = ({ children, ...item }: MenuActionView): MenuAction => children
          ? { ...item, children: children.map(forward) }
          : { ...item, run: () => runSessionAction(menus, value, item.id) }
        return [pin, ...native.source.getSnapshot().filter(item => item.id !== NATIVE_PIN).map(forward)]
      }
      finally {
        signal.removeEventListener('abort', native.dispose)
        native.dispose()
      }
    },
  })
}
