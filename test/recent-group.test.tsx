// @vitest-environment jsdom
import type { SessionListState } from '@deepseek-ai/dsh-api-session-controller/client'
import type { WorkspaceSnapshot } from '@deepseek-ai/dsh-api-workspace-controller/client'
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
  IconTriangleRightFillRegular: () => null,
  IconNewChatOutlineRegular: () => null,
  IconEllipsisOutlineRegular: () => null,
  IconPinOutlineRegular: () => null,
  Tooltip: ({ children }: { children: React.ReactNode }) => children,
  Menu: ({ anchor, selectedIds, onSelect }: { anchor: React.ReactNode, selectedIds: string[], onSelect: (id: string) => void }) => (
    <div>
      {anchor}
      <button type="button" aria-pressed={selectedIds.includes(HIDE_DEFAULT)} onClick={() => onSelect(HIDE_DEFAULT)}>Default</button>
    </div>
  ),
  StateDot: () => null,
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
    byId: { [id]: { id, displayTitle: 'Recent task', updatedAt: Date.now(), running: true, blank: false, retainedBy: { mainView: 1 } } },
    phase: 'ready',
    projectionsBySession: {},
  }
  const workspace: WorkspaceSnapshot = { items: [], archivedSessionIds: [], pinnedSessionIds: [], phase: 'ready', state: 'idle', error: null }
  const automatic = { workspaceId: WorkspaceId('auto'), title: 'Renamed', path: '/workspace', sessionIds: [id], createdAt: '', updatedAt: '' }
  const removeStyles = mountRecentStyles()
  const localeSnapshot = { active: 'en' }
  const open = vi.fn()
  const start = vi.fn()
  const resolveDefault = vi.fn().mockResolvedValue(automatic)
  // Only the standard hooks consumed by this component are needed in this isolated Slot harness.
  const props = {
    useSessions: selector => selector(list),
    useWorkspaces: selector => selector(workspace),
    useSessionStatus: selector => selector(new Map()),
    usePanelInfo: selector => selector({ activePanelId: null }),
    pins: createRecentPins(),
    useSessionAccess: () => false,
    useContextMenu: () => ({ getTriggerProps: () => ({}) }),
    renderFactorySlot: () => null,
    menus: {},
    slots: {
      subscribe: () => () => {},
      getVersion: () => 0,
      entriesOfSlot: () => [],
    },
    open,
    start,
    resolveDefault,
    locale: { subscribe: () => () => {}, getSnapshot: () => localeSnapshot, bind: () => () => 'Sessions' },
  } as RecentGroupProps
  const tree = document.createElement('div')
  tree.setAttribute('role', 'tree')
  tree.setAttribute('aria-label', 'Sessions')
  tree.innerHTML = `<div><span><div role="treeitem" aria-expanded="true" data-row-key="workspace:auto">Renamed</div></span>
    <span><div role="treeitem" aria-selected="true">Recent task</div></span></div>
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
    const loaded = { ...props, useWorkspaces: selector => selector({ ...workspace, items: [automatic] }) } as RecentGroupProps
    await act(async () => root.render(<RecentGroup {...loaded} />))
    expect(resolveDefault).toHaveBeenCalledOnce()
    expect(getComputedStyle(tree.firstElementChild!).display).toBe('none')
    expect(getComputedStyle(tree.lastElementChild!).display).not.toBe('none')
    const defaultOption = document.querySelector<HTMLButtonElement>('[aria-pressed]')!
    expect(defaultOption.getAttribute('aria-pressed')).toBe('true')
    await act(async () => defaultOption.click())
    expect(defaultOption.getAttribute('aria-pressed')).toBe('false')
    expect(localStorage.getItem(HIDE_DEFAULT)).toBe('false')
    expect(getComputedStyle(tree.firstElementChild!).display).not.toBe('none')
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
    const toggle = document.querySelector<HTMLButtonElement>('.dsh-recent-toggle')!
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
