import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-session-status/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { RecentGroupProps } from './types'
import { PLUGIN_ID, ROOT_ENTRY, ROOT_SLOT, ROW_SLOT, SLOT_ORDER } from './constants'
import { trackRunStarts } from './recent'
import { RecentGroup } from './recent-group'
import { createRecentPins, registerRecentMenu } from './session-actions'
import { mountRecentStyles } from './styles'

export const inject = ['slots', 'locale', 'workspaces', 'uiWorkspace', 'uiSession.sessionStatus', 'contextMenus']

export function apply(ctx: Context): void {
  const pins = createRecentPins()
  const resolveDefault: RecentGroupProps['resolveDefault'] = signal => ctx.workspaces.initializeDefault(signal)
  ctx.effect(() => registerRecentMenu(ctx.contextMenus, ctx.locale, pins))
  ctx.effect(mountRecentStyles)
  ctx.effect(function* () {
    const runStarts = trackRunStarts(ctx.uiSession.sessionStatus)
    yield runStarts.dispose
    // Depend on the workspace browser's lifetime without adding anything to native rows.
    yield ctx.slots.inject(ROW_SLOT, () => ctx.slots.inject(ROOT_SLOT, () => ctx.slots.register({
      name: ROOT_SLOT,
      id: ROOT_ENTRY,
      order: SLOT_ORDER,
      registrant: PLUGIN_ID,
      inject: () => ({
        hooks: { runStarts },
        pins,
        menus: ctx.contextMenus,
        locale: ctx.locale,
        slots: ctx.slots,
        open: (id: SessionId) => ctx.uiWorkspace.openSession(id),
        start: () => ctx.uiWorkspace.startSession(),
        resolveDefault,
      }),
    }, RecentGroup)))
  })
}
