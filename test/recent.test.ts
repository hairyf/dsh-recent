import type { Context } from '@deepseek-ai/cordis'
import type { SessionListState, SessionSummary } from '@deepseek-ai/dsh-api-session-controller/client'
import type { WorkspaceSnapshot, WorkspaceView } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { SessionStatus } from '@deepseek-ai/dsh-client-ui-session-status/client'
import type { ProjectionDefinition } from '@deepseek-ai/dsh-session-projection'
import type { EnvironmentId } from '@deepseek-ai/dsh-workspace'
import { createAssistantMessage, createUserMessage } from '@deepseek-ai/dsh-llm'
import { SessionId, SessionSeq } from '@deepseek-ai/dsh-session/types'
import { WorkspaceId } from '@deepseek-ai/dsh-workspace'
import { expect, it } from 'vitest'
import { DEFAULT_WORKSPACE_DIRECTORY, RECENT_LIMIT } from '../src/client/constants'
import { defaultWorkspaceIds, recentSessions, selectedSession, sessionIsActive, sessionRowState, sessionWorkspaceNames, visiblePendingKind } from '../src/client/recent'
import { LAST_ACTIVITY_AT, TURN_STARTED_AT } from '../src/constants'
import { apply } from '../src/index'

it('replays queued messages and work within an existing turn without counting bookkeeping', async () => {
  let projection!: ProjectionDefinition<typeof LAST_ACTIVITY_AT, number>
  await apply({ sessionProjections: { register: (value: typeof projection) => {
    if (value.key === LAST_ACTIVITY_AT)
      projection = value
  } } } as unknown as Context)
  expect(projection.key).toBe(LAST_ACTIVITY_AT)
  expect(projection.stateVersion).toBe(2)
  const time = projection.apply(10, { type: 'turn/start', time: 200, seq: SessionSeq(1), data: { turn: 2 } })
  expect(projection.wire?.view(time)).toBe(200)
  const message = createUserMessage({ content: [{ type: 'text', text: 'continue' }], source: { kind: 'user' } })
  const queued = projection.apply(time, { type: 'agent/inbox/spliced', time: 210, seq: SessionSeq(2), data: { start: 0, target: 'next-step', inserted: [message] } })
  expect(queued).toBe(210)
  expect(projection.apply(queued, { type: 'agent/inbox/spliced', time: 215, seq: SessionSeq(3), data: { start: 0, target: 'next-step', inserted: [], removedCount: 1 } })).toBe(210)
  const prompt = projection.apply(queued, { type: 'user/message', time: 220, seq: SessionSeq(4), data: message, surfaceOp: 'append' })
  expect(prompt).toBe(220)
  const step = projection.apply(prompt, { type: 'step/start', time: 230, seq: SessionSeq(5), data: { turn: 2, step: 3 } })
  expect(step).toBe(230)
  const reply = createAssistantMessage({ content: [{ type: 'text', text: 'done' }], source: { provider: 'test', model: 'test' } })
  const result = projection.apply(step, { type: 'assistant/message', time: 240, seq: SessionSeq(6), surfaceOp: 'append', data: { turn: 2, step: 3, message: reply, stream: [] } })
  expect(result).toBe(240)
  expect(projection.apply(result, { type: 'turn/end', time: 250, seq: SessionSeq(7), data: { turn: 2, reason: { kind: 'completed' } } })).toBe(240)
  expect(projection.apply(result, { type: 'step/start', time: 200, seq: SessionSeq(8), data: { turn: 2, step: 4 } })).toBe(240)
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
    ...Array.from({ length: RECENT_LIMIT + 1 }, (_, i) => row(`older-${i}`, -i)),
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
  const outside = SessionId(`older-${RECENT_LIMIT}`)
  const pinned = recentSessions({ list, workspace }, [outside, SessionId('archived'), SessionId('old')])
  expect(pinned[0]?.id).toBe('old')
  expect(pinned.some(row => row.id === outside)).toBe(false)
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
  const notified = list.byId[outside]!
  const updated = { ...notified, projectionValues: { [LAST_ACTIVITY_AT]: 200 } }
  const refreshed = { ...list, byId: { ...list.byId, [notified.id]: updated } }
  expect(recentSessions({ list: refreshed, workspace })[0]).toMatchObject({ id: notified.id, updatedAt: 200 })
  expect(updated.updatedAt).toBe(-RECENT_LIMIT)
  const live = { ...list, projectionsBySession: { [notified.id]: { values: { [LAST_ACTIVITY_AT]: 300 }, state: 'ready' as const, error: null } } }
  expect(recentSessions({ list: live, workspace })[0]).toMatchObject({ id: notified.id, updatedAt: 300 })
})

it('advances the running sort key only at turn boundaries', async () => {
  let projection!: ProjectionDefinition<typeof TURN_STARTED_AT, number>
  await apply({ sessionProjections: { register: (value: typeof projection) => {
    if (value.key === TURN_STARTED_AT)
      projection = value
  } } } as unknown as Context)
  const start = projection.apply(0, { type: 'turn/start', seq: SessionSeq(1), time: 100, data: { turn: 1 } })
  expect(start).toBe(100)
  expect(projection.apply(start, { type: 'step/start', seq: SessionSeq(2), time: 150, data: { turn: 1, step: 2 } })).toBe(100)
  expect(projection.apply(start, { type: 'turn/start', seq: SessionSeq(3), time: 200, data: { turn: 2 } })).toBe(200)
})

it('orders unpinned rows by active turn start and idle recency', () => {
  const ids = Array.from({ length: RECENT_LIMIT + 4 }, (_, i) => SessionId(`row-${i}`))
  const [first, second, waiting] = ids
  const list: SessionListState = {
    ids,
    phase: 'ready',
    projectionsBySession: {},
    byId: Object.fromEntries(ids.map((id, updatedAt) => [id, { id, updatedAt, displayTitle: id, blank: false, running: id === second, retainedBy: {} }])),
  }
  const workspace: WorkspaceSnapshot = { items: [], archivedSessionIds: [], pinnedSessionIds: [], phase: 'ready', state: 'idle', error: null }
  const status: SessionStatus = { running: true, completionUnread: false, completionFailed: false, pendingInteraction: undefined }
  const statuses = new Map<SessionId, SessionStatus>([[first, status], [waiting, { ...status, running: false, pendingInteraction: { key: 'request', kind: 'approval', sessionId: waiting } }]])
  const rows = (): SessionId[] => recentSessions({ list, workspace, statuses }, []).map(row => row.id)
  expect(rows().slice(0, 5)).toEqual([waiting, second, first, ids.at(-1), ids.at(-2)])
  list.byId[first] = { ...list.byId[first]!, updatedAt: 50, projectionValues: { [TURN_STARTED_AT]: 3 } }
  list.projectionsBySession = {
    [first]: { values: { [LAST_ACTIVITY_AT]: 60 }, state: 'ready', error: null },
    [second]: { values: { [TURN_STARTED_AT]: 4 }, state: 'ready', error: null },
  }
  expect(rows().slice(0, 3)).toEqual([second, first, waiting])
  list.projectionsBySession = { ...list.projectionsBySession, [first]: { values: { [TURN_STARTED_AT]: 70 }, state: 'ready', error: null } }
  expect(rows().slice(0, 3)).toEqual([first, second, waiting])
  list.projectionsBySession = { ...list.projectionsBySession, [second]: { values: { [TURN_STARTED_AT]: 4, [LAST_ACTIVITY_AT]: 80 }, state: 'ready', error: null } }
  expect(rows().slice(0, 3)).toEqual([first, second, waiting])
  statuses.set(second, { ...status, running: false, completionUnread: true })
  expect(rows().slice(0, 4)).toEqual([first, waiting, second, ids.at(-1)])
  expect(rows()).toHaveLength(RECENT_LIMIT)
})

it('keeps pinned rows fixed at the top in pin order across run-state changes', () => {
  const ids = Array.from({ length: RECENT_LIMIT + 4 }, (_, i) => SessionId(`row-${i}`))
  const [first, second, waiting, pin] = ids
  const list: SessionListState = {
    ids,
    phase: 'ready',
    projectionsBySession: {},
    byId: Object.fromEntries(ids.map((id, updatedAt) => [id, { id, updatedAt, displayTitle: id, blank: false, running: id === second, retainedBy: {} }])),
  }
  const workspace: WorkspaceSnapshot = { items: [], archivedSessionIds: [], pinnedSessionIds: [], phase: 'ready', state: 'idle', error: null }
  const status: SessionStatus = { running: true, completionUnread: false, completionFailed: false, pendingInteraction: undefined }
  const statuses = new Map<SessionId, SessionStatus>([[first, status], [waiting, { ...status, running: false, pendingInteraction: { key: 'request', kind: 'approval', sessionId: waiting } }]])
  const pins = [first, ids[9], pin]
  const rows = (order: readonly SessionId[] = pins): SessionId[] => recentSessions({ list, workspace, statuses }, order).map(row => row.id)
  // Idle pins follow an active pinned row; unpinned active rows keep their own activity order below all pins.
  expect(rows().slice(0, 5)).toEqual([first, ids[9], waiting, second, ids.at(-1)])
  list.byId[first] = { ...list.byId[first]!, updatedAt: 50, projectionValues: { [TURN_STARTED_AT]: 3 } }
  list.projectionsBySession = {
    [first]: { values: { [LAST_ACTIVITY_AT]: 60 }, state: 'ready', error: null },
    [second]: { values: { [TURN_STARTED_AT]: 4 }, state: 'ready', error: null },
  }
  // Intermediate activity inside a turn never swaps pinned rows or active rows.
  expect(rows().slice(0, 4)).toEqual([first, ids[9], second, waiting])
  list.projectionsBySession = { ...list.projectionsBySession, [first]: { values: { [TURN_STARTED_AT]: 70 }, state: 'ready', error: null } }
  expect(rows().slice(0, 4)).toEqual([first, ids[9], second, waiting])
  list.projectionsBySession = { ...list.projectionsBySession, [second]: { values: { [TURN_STARTED_AT]: 4, [LAST_ACTIVITY_AT]: 80 }, state: 'ready', error: null } }
  expect(rows().slice(0, 4)).toEqual([first, ids[9], second, waiting])
  // Pinning a running row puts it ahead of every other pin, including an older running pin.
  expect(rows([second, first, ids[9]])[0]).toBe(second)
  expect(rows([second, first, ids[9]]).slice(0, 3)).toEqual([second, first, ids[9]])
  // The pinned running row stays first when its turn completes and it becomes idle.
  statuses.set(second, { ...status, running: false, completionUnread: true })
  expect(rows([second, first, ids[9]]).slice(0, 3)).toEqual([second, first, ids[9]])
  // The pinned row also stays above a newly started unpinned run.
  const fresh = SessionId('fresh-running')
  list.ids = [...ids, fresh]
  list.byId[fresh] = { id: fresh, updatedAt: 500, displayTitle: fresh, blank: false, running: true, retainedBy: {} }
  expect(rows([second, first, ids[9]]).slice(0, 4)).toEqual([second, first, ids[9], fresh])
  // A newly running unpinned row stays below every pinned row.
  expect(rows().slice(0, 5)).toEqual([first, ids[9], fresh, waiting, second])
  expect(rows()).toHaveLength(RECENT_LIMIT)
})

it('derives row activity from real running state and visible pending kinds', () => {
  const row = (extra: Partial<SessionSummary> = {}): SessionSummary => ({
    id: SessionId('state'),
    displayTitle: 'State',
    updatedAt: 1,
    running: false,
    blank: false,
    retainedBy: {},
    ...extra,
  })
  const status = (extra: Partial<SessionStatus> = {}): SessionStatus => ({
    running: false,
    pendingInteraction: undefined,
    completionUnread: false,
    completionFailed: false,
    ...extra,
  })
  expect(sessionRowState(row(), status())).toBe('idle')
  expect(sessionRowState(row({ running: true }), undefined)).toBe('ongoing')
  expect(sessionRowState(row({ running: true }), status({ running: false }))).toBe('idle')
  expect(sessionIsActive(row({ running: true }), undefined)).toBe(true)
  expect(sessionIsActive(row(), status({ running: true }))).toBe(true)
  expect(sessionIsActive(row(), status({ running: false }))).toBe(false)
  expect(sessionIsActive(row({ running: true }), status({ running: false }))).toBe(false)
  expect(sessionIsActive(row(), status({ running: false, pendingInteraction: { key: 'q', kind: 'question', sessionId: SessionId('state') } }))).toBe(true)
  expect(sessionRowState(row(), status({ running: true, pendingInteraction: { key: 'q', kind: 'question', sessionId: SessionId('state') } }))).toBe('warning')
  expect(sessionRowState(row(), status({ completionUnread: true }))).toBe('done')
  expect(sessionRowState(row(), status({ completionUnread: true, completionFailed: true }))).toBe('error')
  expect(sessionRowState(row(), status({ pendingInteraction: { key: 'internal', kind: 'internal-hidden', sessionId: SessionId('state') } }))).toBe('idle')
  expect(sessionIsActive(row(), status({ pendingInteraction: { key: 'internal', kind: 'internal-hidden', sessionId: SessionId('state') } }))).toBe(false)
  expect(visiblePendingKind('approval')).toBe('approval')
  expect(visiblePendingKind('plan-review')).toBe('plan-review')
  expect(visiblePendingKind('internal-hidden')).toBeUndefined()
})

it('matches the Supermesh workspace without relying on the title or a registered DSH default', () => {
  const items = ['C:\\custom\\.supermesh\\workspace', '/other/.supermesh/workspace/', '/tmp/代理工作区', '/tmp/.supermesh/workspace/project', '/tmp/other.supermesh/workspace'].map((path, i) => ({
    workspaceId: WorkspaceId(`ws-${i}`),
    defaultEnvironmentId: `env-${i}` as EnvironmentId,
    title: i ? '代理工作区' : 'Renamed',
    path,
    sessionIds: [],
    createdAt: '',
    updatedAt: '',
  }))
  expect([...defaultWorkspaceIds(items)]).toEqual(['ws-0', 'ws-1'])
  expect([...defaultWorkspaceIds(items, 'auto')]).toEqual(['auto', 'ws-0', 'ws-1'])
})

it('resolves workspace display names for hover cards with disambiguation and fallbacks', () => {
  const renamedId = SessionId('renamed')
  const defaultId = SessionId('default')
  const dupAId = SessionId('dup-a')
  const dupBId = SessionId('dup-b')
  const cwdOnlyId = SessionId('cwd-only')
  const ungroupedId = SessionId('ungrouped')
  const workspaces: WorkspaceView[] = [
    { workspaceId: WorkspaceId('ws-renamed'), defaultEnvironmentId: 'env-renamed' as EnvironmentId, title: 'DSH Supermesh', path: 'E:\\projects\\dsh-supermesh', sessionIds: [renamedId], createdAt: '', updatedAt: '' },
    { workspaceId: WorkspaceId('ws-default'), defaultEnvironmentId: 'env-default' as EnvironmentId, title: DEFAULT_WORKSPACE_DIRECTORY, path: 'C:\\Users\\demo\\Documents\\deepseek-harness\\default-workspace', sessionIds: [defaultId], createdAt: '', updatedAt: '' },
    { workspaceId: WorkspaceId('ws-a'), defaultEnvironmentId: 'env-a' as EnvironmentId, title: 'app', path: 'E:\\work\\frontend\\app', sessionIds: [dupAId], createdAt: '', updatedAt: '' },
    { workspaceId: WorkspaceId('ws-b'), defaultEnvironmentId: 'env-b' as EnvironmentId, title: 'app', path: 'E:\\work\\backend\\app', sessionIds: [dupBId], createdAt: '', updatedAt: '' },
  ]
  const row = (id: SessionId, cwd?: string): SessionSummary => ({
    id,
    displayTitle: id,
    updatedAt: 1,
    running: false,
    blank: false,
    retainedBy: {},
    cwd,
  })
  const names = sessionWorkspaceNames(
    workspaces,
    [
      row(renamedId, 'E:\\projects\\dsh-supermesh'),
      row(defaultId, 'C:\\Users\\demo\\Documents\\deepseek-harness\\default-workspace'),
      row(dupAId, 'E:\\work\\frontend\\app'),
      row(dupBId, 'E:\\work\\backend\\app'),
      row(cwdOnlyId, '/tmp/loose-project/'),
      row(ungroupedId),
    ],
    '默认工作区',
    '未分组',
  )
  expect(names.get(renamedId)).toBe('DSH Supermesh')
  expect(names.get(defaultId)).toBe('默认工作区')
  expect(names.get(dupAId)).toBe('app (frontend\\app)')
  expect(names.get(dupBId)).toBe('app (backend\\app)')
  expect(names.get(cwdOnlyId)).toBe('loose-project')
  expect(names.get(ungroupedId)).toBe('未分组')
})
