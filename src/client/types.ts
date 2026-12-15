import type { SessionListState, SessionSummary } from '@deepseek-ai/dsh-api-session-controller/client'
import type { IWorkspaces, WorkspaceSnapshot } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import type { ContextMenus } from '@deepseek-ai/dsh-client-ui-context-menu/client'
import type { StateDotState } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { SessionStatusSnapshot } from '@deepseek-ai/dsh-client-ui-session-status/client'
import type { PropsRenderFactories, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { MENU_TARGET, ROOT_SLOT, SESSION_LEADING_SLOT } from './constants'

declare module '@deepseek-ai/dsh-client-ui-context-menu/client' {
  interface ContextMenuTargetMap {
    [MENU_TARGET]: ContextMenuTargetMap['session']
  }
}

export interface RecentPins {
  getSnapshot: () => readonly SessionId[]
  subscribe: (listener: () => void) => () => void
  toggle: (id: SessionId) => void
}

export type RecentGroupProps = PropsRuntime<typeof ROOT_SLOT> & PropsRenderFactories & {
  pins: RecentPins
  menus: ContextMenus
  open: (id: SessionId) => void
  start: () => void
  resolveDefault: IWorkspaces['initializeDefault']
  locale: LocaleRuntime
  slots: SlotRegistry
}
export type RecentStandardProps = Omit<PropsRuntime<typeof SESSION_LEADING_SLOT>, 'sessionId'>
export type RecentRowProps = Pick<RecentGroupProps, 'locale' | 'pins' | 'menus' | 'slots' | 'useContextMenu' | 'useSessionAccess' | 'renderFactorySlot'> & {
  row: SessionSummary
  title: string
  workspaceName?: string
  selected: boolean
  pinned: boolean
  open: (id: SessionId) => void
  state: StateDotState
  status: string
  time: string
  hoverTime: string
  standard: RecentStandardProps
}
export interface RecentState {
  list: SessionListState
  workspace: WorkspaceSnapshot
  statuses?: SessionStatusSnapshot
}
