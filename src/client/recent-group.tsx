import type { MenuPoint } from '@deepseek-ai/dsh-client-ui-context-menu/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type { ReactPortal } from 'react'
import type { RecentGroupProps, RecentRowProps, RecentStandardProps } from './types'
import { AnimatedRows, HoverCardGroup, IconEllipsisOutlineRegular, IconNewChatOutlineRegular, IconTriangleRightFillRegular, Menu, relativeTime } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { GROUP_EXPANDED, HIDE_DEFAULT, HIDE_OTHERS, LIST_EXPANDED, PAGE_SIZE, RECENT_LABEL } from './constants'
import { markDefaultWorkspaces, observeNativeSelection, observeRecentMount } from './dom'
import { RecentIcon } from './icons'
import { defaultWorkspaceIds, recentSessions, selectedSession, sessionWorkspaceNames } from './recent'
import { RecentRow } from './recent-row'

function useVisibilityOption(key: string, initial: boolean): readonly [boolean, () => void] {
  const [enabled, setEnabled] = useState(() => {
    try {
      const value = localStorage.getItem(key)
      return value === null ? initial : value === 'true'
    }
    catch {
      return initial
    }
  })
  return [enabled, () => {
    setEnabled(!enabled)
    try {
      localStorage.setItem(key, String(!enabled))
    }
    catch {
      // Private browsing can restrict storage; the option still works for this tab.
    }
  }] as const
}

export function RecentGroup({ useSessions, useWorkspaces, useSessionStatus, usePanelInfo, pins, menus, slots, useSessionAccess, useContextMenu, renderFactorySlot, open, start, resolveDefault, locale, ...rest }: RecentGroupProps): ReactPortal | null {
  const list = useSessions(s => s)
  const workspace = useWorkspaces(s => s)
  const statuses = useSessionStatus(s => s)
  const panelActive = usePanelInfo(s => s.activePanelId !== null)
  const language = useSyncExternalStore(fn => locale.subscribe(fn), () => locale.getSnapshot()).active
  const zh = language.startsWith('zh')
  const groupLabel = zh ? RECENT_LABEL.zh : RECENT_LABEL.en
  const t = locale.bind('workspace')
  const treeLabel = t('section.sessions')
  const more = t('actions.workspace.aria', { name: groupLabel })
  const newSession = t('actions.newSession')
  const defaultWorkspaceName = t('workspace.defaultName')
  const ungroupedName = t('group.ungrouped')
  const [mount, setMount] = useState<HTMLElement | null>(null)
  const [expanded, toggleExpanded] = useVisibilityOption(GROUP_EXPANDED, true)
  const [showAll, toggleAll] = useVisibilityOption(LIST_EXPANDED, false)
  const [closing, setClosing] = useState(false)
  const content = useRef<HTMLDivElement>(null)
  const [openedHere, setOpenedHere] = useState<SessionId>()
  const pinned = useSyncExternalStore(pins.subscribe, pins.getSnapshot)
  const [menu, setMenu] = useState<boolean | MenuPoint>(false)
  const [hideOthers, toggleOthers] = useVisibilityOption(HIDE_OTHERS, false)
  const [hideDefault, toggleDefault] = useVisibilityOption(HIDE_DEFAULT, true)
  const [defaultId, setDefaultId] = useState<string>()
  const defaultIds = useMemo(() => defaultWorkspaceIds(workspace.items, defaultId), [workspace.items, defaultId])
  const hasWorkspaces = workspace.phase === 'ready' && workspace.items.length > 0
  const [error, setError] = useState(false)
  const currentId = useMemo(() => selectedSession(list, panelActive), [list, panelActive])
  const rows = useMemo(() => recentSessions({ list, workspace, statuses }, pinned), [list, workspace, statuses, pinned])
  const workspaceNames = useMemo(
    () => sessionWorkspaceNames(workspace.items, rows, defaultWorkspaceName, ungroupedName),
    [workspace.items, rows, defaultWorkspaceName, ungroupedName],
  )
  const visible = showAll || closing ? rows : rows.slice(0, PAGE_SIZE)
  const standard = { useSessions, useWorkspaces, useSessionStatus, usePanelInfo, useSessionAccess, useContextMenu, ...rest } as RecentStandardProps
  const rowProps = { pins, menus, slots, useSessionAccess, useContextMenu, renderFactorySlot, locale, standard }
  const contentId = useId()

  // Keep the full height until the collapse finishes, including when motion is disabled.
  useEffect(() => {
    if (!closing)
      return
    let cancelled = false
    void Promise.allSettled(content.current?.getAnimations?.().map(animation => animation.finished) ?? []).then(() => {
      if (!cancelled)
        setClosing(false)
    })
    return () => {
      cancelled = true
    }
  }, [closing, mount])

  function toggleGroup(): void {
    setClosing(expanded && showAll)
    if (showAll)
      toggleAll()
    toggleExpanded()
  }

  useEffect(() => observeRecentMount(treeLabel, (next) => {
    setMenu(false)
    setMount(next)
  }), [treeLabel])
  useEffect(() => {
    // With an existing registry DSH can only return the original id or undefined.
    // Never trigger first-use directory creation from a display preference.
    if (!hideDefault || !hasWorkspaces)
      return
    const controller = new AbortController()
    const { signal } = controller
    resolveDefault(signal).then((value) => {
      if (!signal.aborted)
        setDefaultId(value?.workspaceId)
    }).catch((error) => {
      if (!signal.aborted)
        console.warn('dsh-recent: could not identify the default workspace', error)
    })
    return () => controller.abort()
  }, [hideDefault, hasWorkspaces, resolveDefault])
  useEffect(() => {
    if (mount && hideDefault)
      return markDefaultWorkspaces(mount, defaultIds)
  }, [mount, hideDefault, defaultIds])
  useEffect(() => {
    if (mount)
      return observeNativeSelection(mount, () => setOpenedHere(undefined))
    setOpenedHere(undefined)
  }, [mount])
  useEffect(() => {
    if (currentId !== openedHere)
      setOpenedHere(undefined)
  }, [currentId])

  const navigate: RecentGroupProps['open'] = (id) => {
    setError(false)
    try {
      open(id)
      setOpenedHere(id)
    }
    catch {
      setError(true)
    }
  }
  if (!mount)
    return null
  const ready = list.phase === 'ready' && workspace.phase === 'ready'
  return createPortal(
    <section aria-label={groupLabel} data-hide-others={hideOthers || undefined}>
      <div
        className="dsh-recent-header"
        onContextMenu={(event) => {
          if (!event.currentTarget.contains(event.target as Node))
            return
          event.preventDefault()
          event.stopPropagation()
          menus.close()
          const trigger = (event.target as Element).closest('button') ?? event.currentTarget.querySelector('button')
          trigger?.focus({ preventScroll: true })
          setMenu(event.clientX || event.clientY ? { x: event.clientX, y: event.clientY } : true)
        }}
      >
        <button type="button" className="dsh-recent-toggle" aria-expanded={expanded} aria-controls={contentId} onClick={toggleGroup}>
          <span className="dsh-recent-leading" aria-hidden="true">
            <RecentIcon />
            <IconTriangleRightFillRegular />
          </span>
          <span className="dsh-recent-title">{groupLabel}</span>
        </button>
        <div className="dsh-recent-actions">
          <Menu
            portal
            autoFocus
            align="end"
            open={!!menu}
            anchorPoint={typeof menu === 'object' ? menu : undefined}
            anchor={(
              <button type="button" aria-label={more} title={more} aria-haspopup="menu" aria-expanded={!!menu} onClick={() => setMenu(!menu)}>
                <IconEllipsisOutlineRegular aria-hidden="true" />
              </button>
            )}
            items={[
              { id: HIDE_OTHERS, label: zh ? '隐藏其他工作区' : 'Hide other workspaces' },
              { id: HIDE_DEFAULT, label: zh ? '隐藏默认工作区' : 'Hide default workspace' },
            ]}
            selection="check"
            selectedIds={[...(hideOthers ? [HIDE_OTHERS] : []), ...(hideDefault ? [HIDE_DEFAULT] : [])]}
            onSelect={(id) => {
              if (id === HIDE_OTHERS)
                toggleOthers()
              else if (id === HIDE_DEFAULT)
                toggleDefault()
              setMenu(false)
            }}
            onClose={() => setMenu(false)}
          />
          <button type="button" aria-label={t('actions.newSession.aria', { name: groupLabel })} title={newSession} onClick={() => start()}>
            <IconNewChatOutlineRegular aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="dsh-recent-list" ref={content} id={contentId} inert={!expanded}>
        <HoverCardGroup className="dsh-recent-hover-group">
          <AnimatedRows
            className="dsh-recent-content"
            rowKeys={ready && workspace.state !== 'error' ? visible.map(row => row.id) : []}
            ready={ready && workspace.state !== 'error' && expanded && !closing}
            resetKey={`${expanded}/${showAll}`}
          >
            {workspace.state === 'error'
              ? <p className="dsh-recent-message" role="status">{zh ? '无法加载最近会话' : 'Could not load recent sessions'}</p>
              : !ready
                  ? <p className="dsh-recent-message" role="status">{zh ? '加载中…' : 'Loading…'}</p>
                  : rows.length === 0
                    ? <p className="dsh-recent-message">{zh ? '暂无最近会话' : 'No recent sessions'}</p>
                    : visible.map((row) => {
                        const status = statuses.get(row.id)
                        const pendingKind = status?.pendingInteraction?.kind
                        const state: RecentRowProps['state'] = pendingKind
                          ? 'warning'
                          : (status?.running ?? row.running)
                              ? 'ongoing'
                              : status?.completionUnread
                                ? (status.completionFailed ? 'error' : 'done')
                                : 'idle'
                        const label = pendingKind === 'approval'
                          ? t('status.waitingApproval')
                          : pendingKind === 'plan-review'
                            ? t('status.planReview')
                            : pendingKind === 'question'
                              ? t('status.waitingAnswer')
                              : state === 'warning'
                                ? t('status.waitingApproval')
                                : state === 'ongoing'
                                  ? t('status.running')
                                  : state === 'error'
                                    ? t('status.failed')
                                    : state === 'done'
                                      ? t('status.unread')
                                      : t('status.idle')
                        const bucket = relativeTime(row.updatedAt, Date.now())
                        const time = bucket.unit === 'now' ? t('time.now') : t(`time.${bucket.unit}`, { n: bucket.n })
                        const hoverTime = bucket.unit === 'now' ? t('time.now') : t('time.ago', { t: time })
                        const selected = row.id === currentId && (openedHere === currentId || hideOthers || (hideDefault && workspace.items.some(item => defaultIds.has(item.workspaceId) && item.sessionIds.includes(row.id))))
                        return <RecentRow key={row.id} {...rowProps} row={row} title={row.displayTitle || t('session.untitled')} workspaceName={workspaceNames.get(row.id)} pinned={pinned.includes(row.id)} selected={selected} open={navigate} state={state} status={label} time={time} hoverTime={hoverTime} />
                      })}
            {ready && rows.length > PAGE_SIZE && (
              <button type="button" className="dsh-recent-overflow" aria-expanded={showAll} onClick={toggleAll}>
                {showAll || closing ? t('sessions.collapse') : t('sessions.expand', { n: rows.length - visible.length })}
              </button>
            )}
          </AnimatedRows>
        </HoverCardGroup>
      </div>
      {error && <p className="dsh-recent-message" role="alert">{zh ? '打开会话失败，请重试' : 'Could not open session; please try again'}</p>}
    </section>,
    mount,
  )
}
