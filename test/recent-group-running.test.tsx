// @vitest-environment jsdom
import type { SessionListState, SessionSummary } from '@deepseek-ai/dsh-api-session-controller/client'
import type { WorkspaceSnapshot } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { SessionStatus } from '@deepseek-ai/dsh-client-ui-session-status/client'
import type { RecentGroupProps } from '../src/client/types'
import { SessionId } from '@deepseek-ai/dsh-session/types'
import { act, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { PINNED } from '../src/client/constants'
import { RecentGroup } from '../src/client/recent-group'
import { createRecentPins } from '../src/client/session-actions'
import { mountRecentStyles } from '../src/client/styles'

vi.mock('@deepseek-ai/dsh-client-ui-primitives/client', () => ({
  AnimatedRows: ({ children, className, rowKeys }: { children: React.ReactNode, className: string, rowKeys: string[] }) => <div className={className} data-keys={rowKeys.join(',')}>{children}</div>,
  HoverCardGroup: ({ children, className }: { children: React.ReactNode, className?: string }) => <div className={className}>{children}</div>,
  HoverCard: ({ anchor, content }: { anchor: React.ReactNode, content: React.ReactNode }) => (
    <div>
      {anchor}
      <div data-testid="hover-card-content">{content}</div>
    </div>
  ),
  IconTriangleRightFillRegular: () => null,
  IconNewChatOutlineRegular: () => null,
  IconEllipsisOutlineRegular: () => null,
  IconPinOutlineRegular: () => null,
  IconPinFillRegular: () => null,
  IconArchiveOutlineRegular: () => null,
  Tooltip: ({ children }: { children: React.ReactNode }) => children,
  Menu: ({ anchor }: { anchor: React.ReactNode }) => <div>{anchor}</div>,
  StateDot: ({ state }: { state: string }) => <span data-state={state} />,
  relativeTime: () => ({ unit: 'now', n: 0 }),
}))

interface Store<T> {
  getSnapshot: () => T
  subscribe: (listener: () => void) => () => void
  set: (value: T) => void
}

function createStore<T>(initial: T): Store<T> {
  let value = initial
  const listeners = new Set<() => void>()
  return {
    getSnapshot: () => value,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    set(next) {
      value = next
      for (const listener of [...listeners])
        listener()
    },
  }
}

it('pins running sessions immediately, tracks real run state, and restores pin order after reload', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const preferences = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => preferences.get(key) ?? null,
    setItem: (key: string, value: string) => {
      preferences.set(key, value)
    },
  })
  const runningNew = SessionId('running-new')
  const runningOld = SessionId('running-old')
  const idle = SessionId('idle')
  const fresh = SessionId('fresh-running')
  const row = (id: SessionId, updatedAt: number, running = false): SessionSummary => ({
    id,
    displayTitle: id,
    updatedAt,
    running,
    blank: false,
    retainedBy: { mainView: 1 },
  })
  const status = (running: boolean, extra: Partial<SessionStatus> = {}): SessionStatus => ({
    running,
    pendingInteraction: undefined,
    completionUnread: false,
    completionFailed: false,
    ...extra,
  })
  const sessions = createStore<SessionListState>({
    ids: [runningOld, runningNew, idle],
    byId: {
      [runningNew]: row(runningNew, 300, true),
      [runningOld]: row(runningOld, 200, true),
      [idle]: row(idle, 100),
    },
    phase: 'ready',
    projectionsBySession: {},
  })
  const workspace = createStore<WorkspaceSnapshot>({
    items: [],
    archivedSessionIds: [],
    pinnedSessionIds: [],
    phase: 'ready',
    state: 'idle',
    error: null,
  })
  const statuses = createStore(new Map<SessionId, SessionStatus>([
    [runningNew, status(true)],
    [runningOld, status(true)],
    [idle, status(false)],
  ]))
  const localeSnapshot = { active: 'en' }
  const labels: Record<string, string> = {
    'actions.archive': 'Archive',
    'actions.pin': 'Pin',
    'actions.unpin': 'Unpin',
    'actions.session.aria': 'Actions',
    'menu.archiveSession': 'Archive session',
    'menu.pinSession': 'Pin session',
    'menu.unpinSession': 'Unpin session',
    'row.pinned': 'Pinned',
    'section.sessions': 'Sessions',
    'status.done': 'Done',
    'status.error': 'Failed',
    'status.idle': 'Idle',
    'status.running': 'Running',
    'status.unread': 'Unread',
    'status.waitingAnswer': 'Waiting for answer',
    'status.waitingApproval': 'Waiting for approval',
    'status.planReview': 'Plan review',
    'time.now': 'now',
    'workspace.defaultName': 'Default workspace',
    'group.ungrouped': 'Ungrouped',
  }
  const removeStyles = mountRecentStyles()
  const makeProps = (pins: ReturnType<typeof createRecentPins>): RecentGroupProps => ({
    useSessions: <Selected,>(selector: (state: SessionListState) => Selected) => useSyncExternalStore(sessions.subscribe, () => selector(sessions.getSnapshot())),
    useWorkspaces: <Selected,>(selector: (state: WorkspaceSnapshot) => Selected) => useSyncExternalStore(workspace.subscribe, () => selector(workspace.getSnapshot())),
    useSessionStatus: <Selected,>(selector: (state: ReadonlyMap<SessionId, SessionStatus>) => Selected) => useSyncExternalStore(statuses.subscribe, () => selector(statuses.getSnapshot())),
    usePanelInfo: <Selected,>(selector: (state: { activePanelId: string | null }) => Selected) => selector({ activePanelId: null }),
    pins,
    useSessionAccess: () => false,
    useContextMenu: () => ({ getTriggerProps: () => ({}) }),
    renderFactorySlot: () => null,
    menus: {
      close: vi.fn(),
      opener: { getSnapshot: () => null, subscribe: () => () => {} },
    },
    slots: {
      subscribe: () => () => {},
      getVersion: () => 0,
      entriesOfSlot: () => [],
    },
    open: vi.fn(),
    start: vi.fn(),
    resolveDefault: vi.fn().mockResolvedValue(undefined),
    locale: {
      subscribe: () => () => {},
      getSnapshot: () => localeSnapshot,
      bind: () => (key: string) => labels[key] ?? key,
    },
  }) as unknown as RecentGroupProps
  const tree = document.createElement('div')
  tree.setAttribute('role', 'tree')
  tree.setAttribute('aria-label', 'Sessions')
  tree.innerHTML = '<div><span><div role="treeitem" aria-expanded="true" data-row-key="workspace:auto">Workspace</div></span><span><div role="treeitem" aria-selected="true">Selected</div></span></div>'
  const host = document.createElement('div')
  const body = document.createElement('div')
  body.append(tree)
  document.body.append(body, host)
  const pins = createRecentPins()
  let root = createRoot(host)
  const order = (): (string | null)[] => Array.from(document.querySelectorAll('.dsh-recent-row'), element => element.getAttribute('data-dsh-recent-session'))
  const rowElement = (id: SessionId): HTMLElement => document.querySelector<HTMLElement>(`.dsh-recent-row[data-dsh-recent-session="${id}"]`)!
  const pinButton = (id: SessionId): HTMLButtonElement => rowElement(id).querySelector<HTMLButtonElement>('.dsh-recent-actions button[aria-pressed]')!
  const stateOf = (id: SessionId): string | null | undefined => rowElement(id).querySelector('.dsh-recent-open .dsh-recent-leading [data-state]')?.getAttribute('data-state')
  const statusText = (id: SessionId): string | null | undefined => rowElement(id).querySelector('.dsh-recent-sr')?.textContent
  const clickPin = async (id: SessionId): Promise<void> => {
    await act(async () => pinButton(id).click())
  }
  try {
    await act(async () => root.render(<RecentGroup {...makeProps(pins)} />))
    expect(order()).toEqual([runningNew, runningOld, idle])
    expect(stateOf(runningNew)).toBe('ongoing')
    expect(statusText(runningNew)).toBe('Running')
    expect(stateOf(runningOld)).toBe('ongoing')
    expect(statusText(runningOld)).toBe('Running')
    // Idle rows never borrow the running state, including for internal pending interactions.
    expect(stateOf(idle)).toBeUndefined()
    expect(statusText(idle)).toBe('Idle')
    await act(async () => statuses.set(new Map(statuses.getSnapshot()).set(idle, status(false, {
      pendingInteraction: { key: 'internal', kind: 'internal-hidden', sessionId: idle },
    }))))
    expect(stateOf(idle)).toBeUndefined()
    expect(statusText(idle)).toBe('Idle')
    expect(order()).toEqual([runningNew, runningOld, idle])

    // Pinning an actively running row moves it above a newer unpinned run immediately.
    await clickPin(runningOld)
    expect(pins.getSnapshot()).toEqual([runningOld])
    expect(JSON.parse(preferences.get(PINNED)!)).toEqual([runningOld])
    expect(order()).toEqual([runningOld, runningNew, idle])
    expect(pinButton(runningOld).getAttribute('aria-pressed')).toBe('true')
    expect(pinButton(runningOld).getAttribute('aria-label')).toBe('Unpin session')
    expect(rowElement(runningOld).querySelector('.dsh-recent-pin')).not.toBeNull()
    expect(pinButton(runningNew).getAttribute('aria-pressed')).toBe('false')
    expect(pinButton(idle).getAttribute('aria-pressed')).toBe('false')
    expect(stateOf(runningOld)).toBe('ongoing')

    // A completed pinned turn remains fixed first; only its own status changes.
    await act(async () => statuses.set(new Map(statuses.getSnapshot()).set(runningOld, status(false, { completionUnread: true }))))
    expect(order()).toEqual([runningOld, runningNew, idle])
    expect(stateOf(runningOld)).toBe('done')
    expect(statusText(runningOld)).toBe('Unread')
    expect(stateOf(runningNew)).toBe('ongoing')
    expect(stateOf(idle)).toBeUndefined()

    // A newly started unpinned run stays below pins. The summary flag covers the no-status baseline.
    await act(async () => {
      const previous = sessions.getSnapshot()
      sessions.set({
        ...previous,
        ids: [...previous.ids, fresh],
        byId: { ...previous.byId, [fresh]: row(fresh, 500, true) },
      })
    })
    expect(order()).toEqual([runningOld, fresh, runningNew, idle])
    expect(stateOf(fresh)).toBe('ongoing')
    expect(statusText(fresh)).toBe('Running')
    expect(stateOf(runningOld)).toBe('done')

    // New pins stack in toggle order, and an actively running row pinned later goes straight to the top.
    await clickPin(idle)
    expect(order()).toEqual([idle, runningOld, fresh, runningNew])
    await clickPin(runningNew)
    expect(order()).toEqual([runningNew, idle, runningOld, fresh])
    expect(pins.getSnapshot()).toEqual([runningNew, idle, runningOld])
    expect(rowElement(runningNew).querySelector('.dsh-recent-pin')).not.toBeNull()
    expect(stateOf(runningNew)).toBe('ongoing')

    // Reload: throw away in-memory pins and live run statuses, then recreate pins from storage.
    await act(async () => root.unmount())
    const restored = createRecentPins()
    expect(restored.getSnapshot()).toEqual([runningNew, idle, runningOld])
    statuses.set(new Map())
    const previous = sessions.getSnapshot()
    sessions.set({
      ...previous,
      byId: Object.fromEntries(Object.entries(previous.byId).map(([id, value]) => [id, { ...value, running: false }])),
    })
    root = createRoot(host)
    await act(async () => root.render(<RecentGroup {...makeProps(restored)} />))
    expect(order()).toEqual([runningNew, idle, runningOld, fresh])
    expect(pinButton(runningNew).getAttribute('aria-pressed')).toBe('true')
    expect(pinButton(idle).getAttribute('aria-pressed')).toBe('true')
    expect(pinButton(runningOld).getAttribute('aria-pressed')).toBe('true')
    expect(pinButton(fresh).getAttribute('aria-pressed')).toBe('false')
    for (const id of [runningNew, idle, runningOld, fresh]) {
      expect(stateOf(id)).toBeUndefined()
      expect(statusText(id)).toBe('Idle')
    }

    // Unpinning returns a finished row to ordinary recency below the remaining pins.
    await clickPin(runningNew)
    expect(restored.getSnapshot()).toEqual([idle, runningOld])
    expect(order()).toEqual([idle, runningOld, fresh, runningNew])
    expect(pinButton(runningNew).getAttribute('aria-pressed')).toBe('false')
    expect(rowElement(runningNew).querySelector('.dsh-recent-pin')).toBeNull()
    expect(JSON.parse(preferences.get(PINNED)!)).toEqual([idle, runningOld])
  }
  finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
    removeStyles()
    document.body.replaceChildren()
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false })
  }
})
