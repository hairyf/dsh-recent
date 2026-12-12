import type { SessionListState, SessionSummary } from '@deepseek-ai/dsh-api-session-controller/client'
import type { IWorkspaces, WorkspaceSnapshot } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { LocaleRuntime } from '@deepseek-ai/dsh-client-locale/client'
import type { ContextMenus } from '@deepseek-ai/dsh-client-ui-context-menu/client'
import type { PropsRenderFactories, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { MENU_TARGET, ROOT_SLOT } from './constants'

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
}
export type RecentRowProps = Pick<RecentGroupProps, 'locale' | 'pins' | 'menus' | 'useContextMenu' | 'useSessionAccess' | 'renderFactorySlot'> & {
  row: SessionSummary
  title: string
  selected: boolean
  pinned: boolean
  open: (id: SessionId) => void
  state: 'warning' | 'ongoing' | 'done' | 'idle'
  status: string
  time: string
}
export interface RecentState {
  list: SessionListState
  workspace: WorkspaceSnapshot
}
