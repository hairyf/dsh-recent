// @vitest-environment jsdom
import type { SessionListState } from '@deepseek-ai/dsh-api-session-controller/client'
import type { WorkspaceSnapshot } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { HostObservable, StoredEntry } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { RecentGroupProps } from '../src/client/types'
import { SessionId } from '@deepseek-ai/dsh-session/types'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { SESSION_HOVER_SLOT, SESSION_LEADING_SLOT, SESSION_TRAILING_SLOT } from '../src/client/constants'
import { RecentGroup } from '../src/client/recent-group'
import { createRecentPins } from '../src/client/session-actions'
import { mountRecentStyles } from '../src/client/styles'

vi.mock('@deepseek-ai/dsh-client-ui-primitives/client', () => ({
  AnimatedRows: ({ children }: { children: React.ReactNode }) => children,
  HoverCardGroup: ({ children }: { children: React.ReactNode }) => children,
  HoverCard: ({ anchor, content }: { anchor: React.ReactNode, content: React.ReactNode }) => (
    <>
      {anchor}
      <div data-testid="hover-card-content">{content}</div>
    </>
  ),
  IconArchiveOutlineRegular: () => null,
  IconEllipsisOutlineRegular: () => null,
  IconNewChatOutlineRegular: () => null,
  IconPinFillRegular: () => null,
  IconPinOutlineRegular: () => null,
  IconTriangleRightFillRegular: () => null,
  Menu: () => null,
  StateDot: () => <span data-testid="state-dot" />,
  Tooltip: ({ children }: { children: React.ReactNode }) => children,
  relativeTime: () => ({ unit: 'now', n: 0 }),
}))

interface SlotFixture {
  slots: RecentGroupProps['slots']
  replace: (key: string, entries: StoredEntry[]) => void
}

function createSlotFixture(initial: Record<string, StoredEntry[]>): SlotFixture {
  const entries: Record<string, StoredEntry[]> = { ...initial }
  const versions: Record<string, number> = {}
  const listeners = new Map<string, Set<() => void>>()
  for (const key of Object.keys(entries))
    versions[key] = 1
  return {
    slots: {
      subscribe(key: string, listener: () => void) {
        let set = listeners.get(key)
        if (!set) {
          set = new Set()
          listeners.set(key, set)
        }
        set.add(listener)
        return () => set.delete(listener)
      },
      getVersion: (key: string) => versions[key] ?? 0,
      entriesOfSlot: (key: string) => entries[key] ?? [],
    } as unknown as RecentGroupProps['slots'],
    replace(key, next) {
      entries[key] = next
      versions[key] = (versions[key] ?? 0) + 1
      for (const listener of [...(listeners.get(key) ?? [])])
        listener()
    },
  }
}

interface LeadingProps {
  sessionId: string
  t: (key: string) => string
  useCatalog: <S>(selector: (value: { label: string }) => S) => S
  useSessions: <S>(selector: (value: SessionListState) => S) => S
}

it('renders official session row decoration slots with injected hooks and follows slot updates', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const preferences = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => preferences.get(key) ?? null,
    setItem: (key: string, value: string) => preferences.set(key, value),
  })
  const idleId = SessionId('idle-session')
  const runningId = SessionId('running-session')
  const base = { displayTitle: 'Task', updatedAt: Date.now(), running: false, blank: false, retainedBy: {} }
  const list: SessionListState = {
    ids: [idleId, runningId],
    byId: {
      [idleId]: { ...base, id: idleId, displayTitle: 'Idle task' },
      [runningId]: { ...base, id: runningId, displayTitle: 'Running task', running: true },
    },
    phase: 'ready',
    projectionsBySession: {},
  }
  const workspace: WorkspaceSnapshot = { items: [], archivedSessionIds: [], pinnedSessionIds: [], phase: 'ready', state: 'idle', error: null }
  const catalogListeners = new Set<() => void>()
  let catalog = { label: 'draft' }
  const catalogSource: HostObservable<{ label: string }> = {
    getSnapshot: () => catalog,
    subscribe(listener) {
      catalogListeners.add(listener)
      return () => {
        catalogListeners.delete(listener)
      }
    },
  }
  const leading = {
    component: ({ sessionId, t, useCatalog, useSessions }: LeadingProps) => (
      <span data-testid="leading-icon">
        {sessionId}
        |
        {useCatalog(value => value.label)}
        |
        {t('row.pinned')}
        |
        {useSessions(list => list.phase)}
      </span>
    ),
    options: { id: 'role-icon', order: 10 },
    inject: () => ({ hooks: { catalog: catalogSource } }),
    locale: 'workspace',
  } as unknown as StoredEntry
  const trailing = {
    component: ({ sessionId }: { sessionId: string }) => <span data-testid="trailing-icon">{sessionId}</span>,
    options: { id: 'panel-row', order: 10 },
  } as unknown as StoredEntry
  const hover = {
    component: ({ sessionId }: { sessionId: string }) => <span data-testid="hover-slot">{sessionId}</span>,
    options: { id: 'schedule-hover', order: 10 },
  } as unknown as StoredEntry
  const fixture = createSlotFixture({
    [SESSION_LEADING_SLOT]: [leading],
    [SESSION_TRAILING_SLOT]: [trailing],
    [SESSION_HOVER_SLOT]: [hover],
  })
  const localeSnapshot = { active: 'en', revision: 0 }
  const locale = {
    subscribe: () => () => {},
    getSnapshot: () => localeSnapshot,
    bind: (ns: string) => (key: string) => key === 'section.sessions' ? 'Sessions' : `${ns}:${key}`,
  }
  const props = {
    useSessions: (selector: (value: SessionListState) => unknown) => selector(list),
    useWorkspaces: (selector: (value: WorkspaceSnapshot) => unknown) => selector(workspace),
    useSessionStatus: (selector: (value: Map<SessionId, never>) => unknown) => selector(new Map<SessionId, never>()),
    usePanelInfo: (selector: (value: { activePanelId: null }) => unknown) => selector({ activePanelId: null }),
    pins: createRecentPins(),
    menus: {},
    slots: fixture.slots,
    useSessionAccess: () => false,
    useContextMenu: () => ({ getTriggerProps: () => ({}) }),
    renderFactorySlot: () => null,
    open: vi.fn(),
    start: vi.fn(),
    resolveDefault: vi.fn().mockResolvedValue(undefined),
    locale,
  } as unknown as RecentGroupProps
  const removeStyles = mountRecentStyles()
  const tree = document.createElement('div')
  tree.setAttribute('role', 'tree')
  tree.setAttribute('aria-label', 'Sessions')
  const body = document.createElement('div')
  body.append(tree)
  const host = document.createElement('div')
  document.body.append(body, host)
  const root = createRoot(host)
  try {
    await act(async () => root.render(<RecentGroup {...props} />))
    const idleRow = document.querySelector<HTMLElement>(`[data-dsh-recent-session="${idleId}"]`)!
    const runningRow = document.querySelector<HTMLElement>(`[data-dsh-recent-session="${runningId}"]`)!
    expect(idleRow.querySelector('[data-testid="leading-icon"]')?.textContent).toBe('idle-session|draft|workspace:row.pinned|ready')
    expect(runningRow.querySelector('[data-testid="leading-icon"]')).toBeNull()
    expect(runningRow.querySelector('[data-testid="state-dot"]')).not.toBeNull()
    expect(idleRow.querySelector('.dsh-recent-rest [data-testid="trailing-icon"]')?.textContent).toBe(idleId)
    expect(runningRow.querySelector('.dsh-recent-rest [data-testid="trailing-icon"]')?.textContent).toBe(runningId)
    expect(Array.from(document.querySelectorAll('[data-testid="hover-slot"]'), el => el.textContent)).toEqual([runningId, idleId])
    catalog = { label: 'active' }
    await act(async () => {
      for (const listener of catalogListeners)
        listener()
    })
    expect(idleRow.querySelector('[data-testid="leading-icon"]')?.textContent).toContain('|active|')
    const updated = {
      component: ({ sessionId }: { sessionId: string }) => <span data-testid="leading-icon">{`updated:${sessionId}`}</span>,
      options: { id: 'role-icon', order: 10 },
    } as unknown as StoredEntry
    await act(async () => fixture.replace(SESSION_LEADING_SLOT, [updated]))
    expect(idleRow.querySelector('[data-testid="leading-icon"]')?.textContent).toBe(`updated:${idleId}`)
    expect(runningRow.querySelector('[data-testid="leading-icon"]')).toBeNull()
  }
  finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
    removeStyles()
    document.body.replaceChildren()
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false })
  }
})
