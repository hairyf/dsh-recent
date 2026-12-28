// @vitest-environment jsdom
import type { SessionListState } from '@deepseek-ai/dsh-api-session-controller/client'
import type { WorkspaceSnapshot } from '@deepseek-ai/dsh-api-workspace-controller/client'
import type { EnvironmentId } from '@deepseek-ai/dsh-workspace'
import type { RecentGroupProps } from '../src/client/types'
import { SessionId } from '@deepseek-ai/dsh-session/types'
import { WorkspaceId } from '@deepseek-ai/dsh-workspace'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { HIDE_DEFAULT, LIST_EXPANDED, PAGE_SIZE } from '../src/client/constants'
import { RecentGroup } from '../src/client/recent-group'
import { createRecentPins } from '../src/client/session-actions'
import { mountRecentStyles } from '../src/client/styles'

vi.mock('@deepseek-ai/dsh-client-ui-primitives/client', () => ({
  AnimatedRows: ({ children, className, rowKeys }: { children: React.ReactNode, className: string, rowKeys: string[] }) => <div className={className} data-keys={rowKeys.join(',')}>{children}</div>,
  HoverCardGroup: ({ children, className }: { children: React.ReactNode, className?: string }) => <div className={className}>{children}</div>,
  HoverCard: ({ anchor, content, disabled, grouped, openDelayMs, copyText }: { anchor: React.ReactNode, content: React.ReactNode, disabled?: boolean, grouped?: boolean, openDelayMs?: number, copyText?: string }) => (
    <span data-testid="hover-card" data-disabled={String(Boolean(disabled))} data-grouped={String(Boolean(grouped))} data-delay={String(openDelayMs ?? '')} data-copy={copyText ?? ''}>
      {anchor}
      <div data-testid="hover-card-content">{content}</div>
    </span>
  ),
  IconTriangleRightFillRegular: () => null,
  IconNewChatOutlineRegular: () => null,
  IconEllipsisOutlineRegular: () => null,
  IconPinOutlineRegular: () => null,
  Tooltip: ({ children }: { children: React.ReactNode }) => children,
  Menu: ({ anchor, items, selectedIds, onSelect }: { anchor: React.ReactNode, items: { id: string, label: string }[], selectedIds: string[], onSelect: (id: string) => void }) => (
    <div>
      {anchor}
      <button type="button" aria-pressed={selectedIds.includes(HIDE_DEFAULT)} onClick={() => onSelect(HIDE_DEFAULT)}>{items.find(item => item.id === HIDE_DEFAULT)?.label}</button>
    </div>
  ),
  StateDot: ({ state }: { state: string }) => <span data-state={state} />,
  relativeTime: () => ({ unit: 'now', n: 0 }),
}))

it('renders first, opens or starts a session, reflects selection and unmounts cleanly', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const preferences = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => preferences.get(key) ?? null,
    setItem: (key: string, value: string) => preferences.set(key, value),
  })
  const id = SessionId('recent-session')
  const list: SessionListState = {
    ids: [id],
    byId: { [id]: { id, title: 'Recent task', displayTitle: 'Recent task', cwd: '/workspace', updatedAt: Date.now(), running: true, blank: false, retainedBy: { mainView: 1 } } },
    phase: 'ready',
    projectionsBySession: {},
  }
  const workspace: WorkspaceSnapshot = { items: [], archivedSessionIds: [], pinnedSessionIds: [], phase: 'ready', state: 'idle', error: null }
  const automatic = { workspaceId: WorkspaceId('auto'), defaultEnvironmentId: 'env-auto' as EnvironmentId, title: 'Renamed', path: '/workspace', sessionIds: [id], createdAt: '', updatedAt: '' }
  const removeStyles = mountRecentStyles()
  const localeSnapshot = { active: 'en' }
  const open = vi.fn()
  const start = vi.fn()
  const resolveDefault = vi.fn().mockResolvedValue(automatic)
  const openerListeners = new Set<() => void>()
  let activeOpener: string | null = null
  let capturedOpener: string | undefined
  // Only the standard hooks consumed by this component are needed in this isolated Slot harness.
  const props = {
    useSessions: selector => selector(list),
    useWorkspaces: selector => selector(workspace),
    useSessionStatus: selector => selector(new Map()),
    usePanelInfo: selector => selector({ activePanelId: null }),
    pins: createRecentPins(),
    useSessionAccess: () => false,
    useContextMenu: () => ({
      getTriggerProps: (_target, _handlers, opener) => {
        capturedOpener = opener
        return {}
      },
    }),
    renderFactorySlot: () => null,
    menus: {
      close: vi.fn(),
      opener: {
        getSnapshot: () => activeOpener,
        subscribe: (listener: () => void) => {
          openerListeners.add(listener)
          return () => openerListeners.delete(listener)
        },
      },
    },
    slots: {
      subscribe: () => () => {},
      getVersion: () => 0,
      entriesOfSlot: () => [],
    },
    open,
    start,
    resolveDefault,
    locale: {
      subscribe: () => () => {},
      getSnapshot: () => localeSnapshot,
      bind: () => (key: string) => ({
        'section.sessions': 'Sessions',
        'status.running': 'Running',
        'status.idle': 'Idle',
        'time.now': 'now',
        'workspace.defaultName': 'Default workspace',
        'group.ungrouped': 'Ungrouped',
      }[key] ?? key),
    },
  } as RecentGroupProps
  const tree = document.createElement('div')
  tree.setAttribute('role', 'tree')
  tree.setAttribute('aria-label', 'Sessions')
  tree.innerHTML = `<div><span><div role="treeitem" aria-expanded="true" data-row-key="workspace:auto">Renamed</div></span>
    <span><div role="treeitem" aria-selected="true">Recent task</div></span></div>
    <div><span><div role="treeitem" aria-expanded="false" data-row-key="workspace:agent">代理工作区</div></span></div>
    <div><span><div role="treeitem" aria-expanded="false" data-row-key="workspace:other">Default workspace</div></span></div>`
  const host = document.createElement('div')
  const body = document.createElement('div')
  body.append(tree)
  document.body.append(body, host)
  const root = createRoot(host)
  try {
    await act(async () => root.render(<RecentGroup {...props} />))
    const row = document.querySelector<HTMLButtonElement>('.dsh-recent-open')!
    expect(document.querySelector('.dsh-recent-content')?.getAttribute('data-keys')).toBe(Array.from(document.querySelectorAll('.dsh-recent-row'), row => row.getAttribute('data-row-key')).join(','))
    expect(body.previousElementSibling?.className).toBe('dsh-recent')
    expect(document.querySelector('.dsh-recent-toggle')?.textContent).toBe('Recent')
    localeSnapshot.active = 'zh-CN'
    await act(async () => root.render(<RecentGroup {...props} />))
    expect(document.querySelector('.dsh-recent-toggle')?.textContent).toBe('最近活动')
    expect(document.querySelector('.dsh-recent section')?.getAttribute('aria-label')).toBe('最近活动')
    localeSnapshot.active = 'en'
    expect(resolveDefault).not.toHaveBeenCalled()
    const agent = { ...automatic, workspaceId: WorkspaceId('agent'), defaultEnvironmentId: 'env-agent' as EnvironmentId, title: '代理工作区', path: 'C:\\custom\\.supermesh\\workspace' }
    const loaded = { ...props, useWorkspaces: selector => selector({ ...workspace, items: [automatic, { ...agent, sessionIds: [] }] }) } as RecentGroupProps
    await act(async () => root.render(<RecentGroup {...loaded} />))
    expect(resolveDefault).toHaveBeenCalledOnce()
    expect(row.getAttribute('title')).toBeNull()
    const hoverCard = document.querySelector<HTMLElement>('[data-testid="hover-card"]')!
    expect(hoverCard.getAttribute('data-grouped')).toBe('true')
    expect(hoverCard.getAttribute('data-delay')).toBe('800')
    expect(hoverCard.getAttribute('data-copy')).toBe('Recent task')
    expect(hoverCard.getAttribute('data-disabled')).toBe('false')
    expect(hoverCard.querySelector('.dsh-recent-hover-title')?.textContent).toBe('Recent task')
    expect(hoverCard.querySelector('.dsh-recent-hover-workspace')?.textContent).toBe('Renamed')
    expect(hoverCard.querySelector('.dsh-recent-hover-time')?.textContent).toBe('now')
    expect(hoverCard.querySelector('.dsh-recent-hover-status')?.textContent).toBe('Running')
    activeOpener = capturedOpener ?? null
    await act(async () => {
      for (const listener of openerListeners)
        listener()
    })
    expect(hoverCard.getAttribute('data-disabled')).toBe('true')
    activeOpener = null
    await act(async () => {
      for (const listener of openerListeners)
        listener()
    })
    expect(hoverCard.getAttribute('data-disabled')).toBe('false')
    expect(getComputedStyle(tree.firstElementChild!).display).toBe('none')
    expect(getComputedStyle(tree.children[1]!).display).toBe('none')
    expect(getComputedStyle(tree.lastElementChild!).display).not.toBe('none')
    const toggle = document.querySelector<HTMLButtonElement>('.dsh-recent-toggle')!
    const context = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 40, clientY: 20 })
    await act(async () => {
      toggle.dispatchEvent(context)
    })
    expect(context.defaultPrevented).toBe(true)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    expect(document.querySelector('.dsh-recent-header [aria-haspopup]')?.getAttribute('aria-expanded')).toBe('true')
    const defaultOption = document.querySelector<HTMLButtonElement>('[aria-pressed]')!
    expect(defaultOption.textContent).toBe('Hide default workspace')
    localeSnapshot.active = 'zh-CN'
    await act(async () => root.render(<RecentGroup {...loaded} />))
    expect(defaultOption.textContent).toBe('隐藏默认工作区')
    localeSnapshot.active = 'en'
    await act(async () => root.render(<RecentGroup {...loaded} />))
    expect(defaultOption.getAttribute('aria-pressed')).toBe('true')
    await act(async () => defaultOption.click())
    expect(defaultOption.getAttribute('aria-pressed')).toBe('false')
    expect(localStorage.getItem(HIDE_DEFAULT)).toBe('false')
    expect(getComputedStyle(tree.firstElementChild!).display).not.toBe('none')
    expect(getComputedStyle(tree.children[1]!).display).not.toBe('none')
    await act(async () => document.querySelector<HTMLButtonElement>('.dsh-recent-actions > button:last-child')!.click())
    expect(start).toHaveBeenCalledOnce()
    expect(row.textContent).toContain('Recent task')
    expect(row.textContent).toContain('Running')
    expect(row.getAttribute('aria-current')).toBeNull()
    await act(async () => row.click())
    expect(row.getAttribute('aria-current')).toBe('page')
    expect(open).toHaveBeenCalledExactlyOnceWith(id)
    open.mockImplementationOnce(() => {
      throw new Error('Unavailable')
    })
    await act(async () => row.click())
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('Could not open session')
    const ids = Array.from({ length: PAGE_SIZE + 1 }, (_, i) => SessionId(`session-${i}`))
    const many = { ...list, ids, byId: Object.fromEntries(ids.map(sessionId => [sessionId, { ...list.byId[id], id: sessionId }])) }
    await act(async () => root.render(<RecentGroup {...props} useSessions={selector => selector(many)} />))
    const overflow = document.querySelector<HTMLButtonElement>('.dsh-recent-overflow')!
    await act(async () => overflow.click())
    expect(document.querySelectorAll('.dsh-recent-row')).toHaveLength(ids.length)
    await act(async () => toggle.click())
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    expect(document.getElementById(toggle.getAttribute('aria-controls')!)?.hasAttribute('inert')).toBe(true)
    expect(localStorage.getItem(LIST_EXPANDED)).toBe('false')
    await act(async () => toggle.click())
    expect(overflow.getAttribute('aria-expanded')).toBe('false')
    expect(document.querySelectorAll('.dsh-recent-row')).toHaveLength(PAGE_SIZE)
  }
  finally {
    await act(async () => root.unmount())
    vi.unstubAllGlobals()
    removeStyles()
    expect(document.querySelector('.dsh-recent')).toBeNull()
    document.body.replaceChildren()
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: false })
  }
})
