import type { Context } from '@deepseek-ai/cordis'
import type { SessionListState, SessionSummary } from '@deepseek-ai/dsh-api-session-controller/client'
import type { WorkspaceSnapshot } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { SessionStatus, SessionStatusSnapshot } from '@deepseek-ai/dsh-client-ui-session-status/client'
import type { ProjectionDefinition } from '@deepseek-ai/dsh-session-projection'
import { SessionId, SessionSeq } from '@deepseek-ai/dsh-session/types'
import { expect, it, vi } from 'vitest'
import { RECENT_LIMIT } from '../src/client/constants'
import { recentSessions, selectedSession, trackRunStarts } from '../src/client/recent'
import { LAST_TURN_AT } from '../src/constants'
import { apply } from '../src/index'

it('counts a turn without a human prompt but not later status events', async () => {
  let projection!: ProjectionDefinition<typeof LAST_TURN_AT, number>
  await apply({ sessionProjections: { register: (value: typeof projection) => {
    projection = value
  } } } as unknown as Context)
  expect(projection.key).toBe(LAST_TURN_AT)
  const time = projection.apply(10, { type: 'turn/start', time: 200, seq: SessionSeq(1), data: { turn: 2 } })
  expect(projection.wire?.view(time)).toBe(200)
  expect(projection.apply(time, { type: 'turn/end', time: 220, seq: SessionSeq(2), data: { turn: 2, reason: { kind: 'completed' } } })).toBe(200)
})

it('projects durable recent activity without retaining or mutating the catalog', () => {
  const row = (id: string, updatedAt: number, extra: Partial<SessionSummary> = {}): SessionSummary => ({
    id: SessionId(id),
    displayTitle: 'Same title',
    updatedAt,
    running: false,
    blank: false,
    retainedBy: {},
    ...extra,
  })
  const rows = [
    row('old', 1),
    row('b', 100),
    row('a', 100),
    row('blank', 500, { blank: true }),
    row('archived', 500),
    row('child', 500, { parentId: SessionId('a') }),
    row('agent', 500, { origin: 'subagent' }),
    row('side', 500, { origin: 'side' }),
    ...Array.from({ length: 12 }, (_, i) => row(`older-${i}`, -i)),
  ]
  const list: SessionListState = {
    ids: rows.map(row => row.id),
    byId: Object.fromEntries([...rows, row('retained-only', 1000, { retainedBy: { mainView: 1 } })].map(row => [row.id, row])),
    phase: 'ready',
    projectionsBySession: {},
  }
  const workspace: WorkspaceSnapshot = {
    items: [],
    archivedSessionIds: [SessionId('archived')],
    pinnedSessionIds: [],
    phase: 'ready',
    state: 'idle',
    error: null,
  }
  const original = structuredClone(list)
  const pinned = recentSessions({ list, workspace }, [SessionId('older-11'), SessionId('archived'), SessionId('old')])
  expect(pinned[0]?.id).toBe('old')
  expect(pinned.some(row => row.id === 'older-11')).toBe(false)
  expect(pinned).toHaveLength(RECENT_LIMIT)
  expect(recentSessions({ list, workspace }).map(row => row.id)).toEqual([
    'a',
    'b',
    'old',
    ...Array.from({ length: RECENT_LIMIT - 3 }, (_, i) => `older-${i}`),
  ])
  expect(list).toEqual(original)
  expect(selectedSession(list, false)).toBe('retained-only')
  expect(selectedSession(list, true)).toBeUndefined()
  expect(recentSessions({ list: { ...list, ids: [] }, workspace })).toEqual([])
  const notified = list.byId[SessionId('older-11')]!
  const updated = { ...notified, projectionValues: { [LAST_TURN_AT]: 200 } }
  const refreshed = { ...list, byId: { ...list.byId, [notified.id]: updated } }
  expect(recentSessions({ list: refreshed, workspace })[0]).toMatchObject({ id: notified.id, updatedAt: 200 })
  expect(updated.updatedAt).toBe(-11)
  const live = { ...list, projectionsBySession: { [notified.id]: { values: { [LAST_TURN_AT]: 300 }, state: 'ready' as const, error: null } } }
  expect(recentSessions({ list: live, workspace })[0]).toMatchObject({ id: notified.id, updatedAt: 300 })
  const runStarts = new Map([[notified.id, 400]])
  expect(recentSessions({ list, workspace, runStarts })[0]).toMatchObject({ id: notified.id, updatedAt: 400 })
  expect(recentSessions({ list, workspace, runStarts }, [SessionId('a')])[1]?.id).toBe(notified.id)
})

it('timestamps only idle-to-running transitions and keeps the start after completion', () => {
  const id = SessionId('resumed')
  const status = (running: boolean): SessionStatus => ({ running, completionUnread: false, completionFailed: false, pendingInteraction: undefined })
  let snapshot: SessionStatusSnapshot = new Map([[id, status(true)]])
  let publish!: () => void
  const detach = vi.fn()
  const tracker = trackRunStarts({
    getSnapshot: () => snapshot,
    subscribe(listener) {
      publish = listener
      return detach
    },
  })
  const change = vi.fn()
  const unsubscribe = tracker.subscribe(change)
  const clock = vi.spyOn(Date, 'now').mockReturnValue(200)
  try {
    expect(tracker.getSnapshot().size).toBe(0)
    snapshot = new Map([[id, status(false)]])
    publish()
    snapshot = new Map([[id, status(true)]])
    publish()
    expect(tracker.getSnapshot().get(id)).toBe(200)
    clock.mockReturnValue(300)
    snapshot = new Map([[id, status(true)]])
    publish()
    snapshot = new Map([[id, status(false)]])
    publish()
    expect(tracker.getSnapshot().get(id)).toBe(200)
    expect(change).toHaveBeenCalledOnce()
    snapshot = new Map([[id, status(true)]])
    publish()
    expect(tracker.getSnapshot().get(id)).toBe(300)
    unsubscribe()
    snapshot = new Map()
    publish()
    expect(tracker.getSnapshot().size).toBe(0)
    expect(change).toHaveBeenCalledTimes(2)
  }
  finally {
    clock.mockRestore()
    tracker.dispose()
  }
  expect(detach).toHaveBeenCalledOnce()
})
