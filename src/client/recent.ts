import type { SessionSummary } from '@deepseek-ai/dsh-api-session-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { RecentState } from './types'
import { LAST_ACTIVITY_AT, TURN_STARTED_AT } from '../constants'
import { RECENT_LIMIT } from './constants'

export function recentSessions({ list, workspace, statuses }: RecentState, pins: readonly SessionId[] = []): SessionSummary[] {
  const archived = new Set(workspace.archivedSessionIds)
  const rank = new Map(pins.map((id, i) => [id, i]))
  const active = new Set<SessionId>()
  const pinRank = (id: SessionId): number => active.has(id) ? -1 : rank.get(id) ?? pins.length
  return list.ids
    .map(id => list.byId[id])
    .filter(row => row && !row.blank && !row.parentId && row.origin !== 'subagent' && row.origin !== 'side' && !archived.has(row.id))
    .map((row) => {
      const status = statuses?.get(row.id)
      const running = status?.pendingInteraction || (status?.running ?? row.running)
      if (running)
        active.add(row.id)
      const live = list.projectionsBySession?.[row.id]?.values
      const cached = row.projectionValues
      const time = running
        ? Math.max(cached?.[TURN_STARTED_AT] ?? 0, live?.[TURN_STARTED_AT] ?? 0) || row.updatedAt
        : Math.max(row.updatedAt, cached?.[LAST_ACTIVITY_AT] ?? row.updatedAt, live?.[LAST_ACTIVITY_AT] ?? row.updatedAt)
      return time === row.updatedAt ? row : { ...row, updatedAt: time }
    })
    .sort((a, b) => Number(active.has(b.id)) - Number(active.has(a.id)) || b.updatedAt - a.updatedAt || a.id.localeCompare(b.id))
    .slice(0, RECENT_LIMIT)
    .sort((a, b) => pinRank(a.id) - pinRank(b.id))
}

export function selectedSession(list: RecentState['list'], panelActive: boolean): SessionId | undefined {
  return panelActive ? undefined : Object.values(list.byId).find(row => (row.retainedBy.mainView ?? 0) > 0)?.id
}
