import type { SessionSummary } from '@deepseek-ai/dsh-api-session-controller/client'
import type { WorkspaceView } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { StateDotState } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { SessionStatus } from '@deepseek-ai/dsh-client-ui-session-status/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { RecentState } from './types'
import { LAST_ACTIVITY_AT, TURN_STARTED_AT } from '../constants'
import { AGENT_WORKSPACE_SUFFIX, DEFAULT_WORKSPACE_DIRECTORY, RECENT_LIMIT } from './constants'

export function defaultWorkspaceIds(items: readonly WorkspaceView[], defaultId?: string): ReadonlySet<string> {
  const ids = new Set<string>()
  if (defaultId)
    ids.add(defaultId)
  for (const item of items) {
    const path = item.path.replaceAll('\\', '/').replace(/\/+$/, '')
    if (path.endsWith(AGENT_WORKSPACE_SUFFIX))
      ids.add(item.workspaceId)
  }
  return ids
}

/** Pending requests a Session row renders as a warning; other kinds stay internal to their owning domain. */
export function visiblePendingKind(kind: string | undefined): 'approval' | 'plan-review' | 'question' | undefined {
  switch (kind) {
    case 'approval':
    case 'plan-review':
    case 'question':
      return kind
    default:
      return undefined
  }
}

/** Whether a row is actually running or waiting on a visible user interaction. */
export function sessionIsActive(row: SessionSummary, status: SessionStatus | undefined): boolean {
  return visiblePendingKind(status?.pendingInteraction?.kind) !== undefined || (status?.running ?? row.running)
}

/** Row state shown by Recent, matching the official Session row precedence. */
export function sessionRowState(row: SessionSummary, status: SessionStatus | undefined): StateDotState {
  const pendingKind = visiblePendingKind(status?.pendingInteraction?.kind)
  if (pendingKind)
    return 'warning'
  if (status?.running ?? row.running)
    return 'ongoing'
  if (status?.completionUnread)
    return status.completionFailed ? 'error' : 'done'
  return 'idle'
}

export function recentSessions({ list, workspace, statuses }: RecentState, pins: readonly SessionId[] = []): SessionSummary[] {
  const archived = new Set(workspace.archivedSessionIds)
  const rank = new Map(pins.map((id, i) => [id, i]))
  const active = new Set<SessionId>()
  const pinRank = (id: SessionId): number => rank.get(id) ?? pins.length
  const rows = list.ids
    .map(id => list.byId[id])
    .filter(row => row && !row.blank && !row.parentId && row.origin !== 'subagent' && row.origin !== 'side' && !archived.has(row.id))
    .map((row) => {
      const status = statuses?.get(row.id)
      const running = sessionIsActive(row, status)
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
  // Pinned rows are fixed above every unpinned row in pin order, regardless of run state.
  return rows.sort((a, b) => pinRank(a.id) - pinRank(b.id))
}

export function selectedSession(list: RecentState['list'], panelActive: boolean): SessionId | undefined {
  return panelActive ? undefined : Object.values(list.byId).find(row => (row.retainedBy.mainView ?? 0) > 0)?.id
}

function pathBasename(path: string): string {
  const trimmed = path.replace(/[\\/]+$/, '')
  if (!trimmed)
    return path
  const index = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'))
  return index >= 0 ? trimmed.slice(index + 1) : trimmed
}

function displayWorkspaceTitle(title: string, defaultWorkspaceLabel: string): string {
  return title === DEFAULT_WORKSPACE_DIRECTORY ? defaultWorkspaceLabel : title
}

function distinguishingSuffixes(workspaces: readonly { id: string, title: string, path: string }[]): Map<string, string> {
  const rows = workspaces.map(workspace => ({ ...workspace, parts: workspace.path.split(/([\\/])/) }))
  const suffix = (parts: readonly string[], count: number): string => parts.slice(-(2 * count - 1)).join('')
  const suffixes = new Map<string, string>()
  for (const row of rows) {
    const peers = rows.filter(other => other !== row && other.title === row.title)
    if (peers.length === 0)
      continue
    let count = 1
    while (2 * count - 1 < row.parts.length && (suffix(row.parts, count) === '' || peers.some(peer => suffix(peer.parts, count) === suffix(row.parts, count))))
      count += 1
    const resolved = suffix(row.parts, count)
    if (resolved)
      suffixes.set(row.id, resolved)
  }
  return suffixes
}

export function sessionWorkspaceNames(
  workspaces: readonly WorkspaceView[],
  rows: readonly SessionSummary[],
  defaultWorkspaceLabel: string,
  ungroupedLabel: string,
): Map<SessionId, string> {
  const normalized = workspaces.map(workspace => ({
    id: workspace.workspaceId,
    title: displayWorkspaceTitle(workspace.title, defaultWorkspaceLabel),
    path: workspace.path,
    sessionIds: workspace.sessionIds,
  }))
  const suffixes = distinguishingSuffixes(normalized)
  const bySession = new Map<SessionId, string>()
  for (const workspace of normalized) {
    const suffix = suffixes.get(workspace.id)
    const label = suffix ? `${workspace.title} (${suffix})` : workspace.title
    for (const sessionId of workspace.sessionIds) {
      if (!bySession.has(sessionId))
        bySession.set(sessionId, label)
    }
  }
  const names = new Map<SessionId, string>()
  for (const row of rows) {
    const owned = bySession.get(row.id)
    if (owned) {
      names.set(row.id, owned)
      continue
    }
    if (row.cwd) {
      const base = pathBasename(row.cwd)
      names.set(row.id, displayWorkspaceTitle(base, defaultWorkspaceLabel))
      continue
    }
    names.set(row.id, ungroupedLabel)
  }
  return names
}
