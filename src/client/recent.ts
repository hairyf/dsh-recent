import type { SessionSummary } from '@deepseek-ai/dsh-api-session-controller/client'
import type { SessionStatusSnapshot } from '@deepseek-ai/dsh-client-ui-session-status/client'
import type { HostObservable } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { RecentState, RunTracker } from './types'
import { LAST_TURN_AT } from '../constants'
import { RECENT_LIMIT } from './constants'

/** Observe transitions before React batches them; a running baseline is not a new start. */
export function trackRunStarts(status: HostObservable<SessionStatusSnapshot>): RunTracker {
  let previous = status.getSnapshot()
  let starts = new Map<SessionId, number>()
  const listeners = new Set<() => void>()
  const dispose = status.subscribe(() => {
    const current = status.getSnapshot()
    let next: Map<SessionId, number> | undefined
    for (const [id, value] of current) {
      if (value.running && previous.get(id)?.running === false)
        (next ??= new Map(starts)).set(id, Date.now())
    }
    for (const id of starts.keys()) {
      if (!current.has(id))
        (next ??= new Map(starts)).delete(id)
    }
    previous = current
    if (next) {
      starts = next
      for (const listener of listeners)
        listener()
    }
  })
  return {
    dispose,
    getSnapshot: () => starts,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

export function recentSessions({ list, workspace, runStarts }: RecentState, pins: readonly SessionId[] = []): SessionSummary[] {
  const archived = new Set(workspace.archivedSessionIds)
  const rank = new Map(pins.map((id, i) => [id, i]))
  return list.ids
    .map(id => list.byId[id])
    .filter(row => row && !row.blank && !row.parentId && row.origin !== 'subagent' && row.origin !== 'side' && !archived.has(row.id))
    .map((row) => {
      const time = Math.max(
        row.projectionValues?.[LAST_TURN_AT] ?? row.updatedAt,
        list.projectionsBySession[row.id]?.values[LAST_TURN_AT] ?? row.updatedAt,
        runStarts?.get(row.id) ?? row.updatedAt,
      )
      return time > row.updatedAt ? { ...row, updatedAt: time } : row
    })
    .sort((a, b) => b.updatedAt - a.updatedAt || a.id.localeCompare(b.id))
    .slice(0, RECENT_LIMIT)
    .sort((a, b) => (rank.get(a.id) ?? pins.length) - (rank.get(b.id) ?? pins.length))
}

export function selectedSession(list: RecentState['list'], panelActive: boolean): SessionId | undefined {
  return panelActive ? undefined : Object.values(list.byId).find(row => (row.retainedBy.mainView ?? 0) > 0)?.id
}
