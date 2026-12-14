import type { SessionSummary } from '@deepseek-ai/dsh-api-session-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { RecentState } from './types'
import { LAST_TURN_AT } from '../constants'
import { RECENT_LIMIT } from './constants'

/** The catalog's durable activity time also seeds history after a client reload. */
export function recentSessions({ list, workspace }: RecentState, pins: readonly SessionId[] = []): SessionSummary[] {
  const archived = new Set(workspace.archivedSessionIds)
  const rank = new Map(pins.map((id, i) => [id, i]))
  return list.ids
    .map(id => list.byId[id])
    .filter(row => row && !row.blank && !row.parentId && row.origin !== 'subagent' && row.origin !== 'side' && !archived.has(row.id))
    .map((row) => {
      const time = row.projectionValues?.[LAST_TURN_AT]
      return time !== undefined && time > row.updatedAt ? { ...row, updatedAt: time } : row
    })
    .sort((a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id))
    .slice(0, RECENT_LIMIT)
    .sort((a, b) => (rank.get(a.id) ?? pins.length) - (rank.get(b.id) ?? pins.length))
}

export function selectedSession(list: RecentState['list'], panelActive: boolean): SessionId | undefined {
  return panelActive ? undefined : Object.values(list.byId).find(row => (row.retainedBy.mainView ?? 0) > 0)?.id
}
