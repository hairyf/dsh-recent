import type { ReactElement } from 'react'
import type { RecentRowProps } from './types'
import { HoverCard, IconArchiveOutlineRegular, IconPinFillRegular, IconPinOutlineRegular, StateDot, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { useId, useSyncExternalStore } from 'react'
import { ARCHIVE_ACCESS, HOVER_OPEN_DELAY_MS, MENU_BUTTON, MENU_TARGET, SESSION_HOVER_SLOT, SESSION_LEADING_SLOT, SESSION_TRAILING_SLOT } from './constants'
import { archiveFromRecent, recentPinAction } from './session-actions'
import { SessionSlotSeat } from './session-slot'

function noop(): void {}

export function RecentRow({ row, title, workspaceName, selected, pinned, pins, menus, slots, useSessionAccess, useContextMenu, renderFactorySlot, locale, standard, open, state, status, time, hoverTime }: RecentRowProps): ReactElement {
  const opener = useId()
  const t = locale.bind('workspace')
  const canArchive = useSessionAccess(row.id, ARCHIVE_ACCESS)
  const { getTriggerProps } = useContextMenu()
  const menuOpen = useSyncExternalStore(
    listener => menus.opener?.subscribe(listener) ?? noop,
    () => menus.opener?.getSnapshot() === opener,
  )
  const value = { sessionId: row.id, displayTitle: row.title ?? '' }
  const target = { kind: MENU_TARGET, value } as const
  const pin = recentPinAction(pins, row.id, locale)
  const trigger = getTriggerProps(target, undefined, opener)
  const slotProps = { sessionId: row.id, standard, locale, renderFactorySlot, slots }
  const ownRow = (
    <div className="dsh-recent-row" data-dsh-recent-session={row.id} data-row-key={row.id} onContextMenu={trigger.onContextMenu}>
      <button
        type="button"
        className="dsh-recent-open"
        aria-current={selected ? 'page' : undefined}
        onClick={() => open(row.id)}
        {...trigger}
      >
        <span className="dsh-recent-leading">
          {state === 'idle'
            ? <SessionSlotSeat {...slotProps} slot={SESSION_LEADING_SLOT} />
            : <span aria-hidden="true"><StateDot state={state} /></span>}
        </span>
        <span className="dsh-recent-title">{title}</span>
        <span className="dsh-recent-sr">{status}</span>
        <span className="dsh-recent-rest">
          <span className="dsh-recent-time" aria-hidden="true">{time}</span>
          <SessionSlotSeat {...slotProps} slot={SESSION_TRAILING_SLOT} />
          {pinned && <span className="dsh-recent-pin" role="img" aria-label={t('row.pinned')}><IconPinFillRegular size={14} /></span>}
        </span>
      </button>
      <div className="dsh-recent-actions">
        {renderFactorySlot(MENU_BUTTON, { target, label: t('actions.session.aria', { name: title }), size: 'row', opener })}
        {canArchive && (
          <Tooltip label={t('actions.archive')} side="bottom" align="end" delayMs={500} portal>
            <button type="button" aria-label={t('menu.archiveSession')} onClick={() => void archiveFromRecent(menus, value).catch(() => menus.notify(t('toast.workspaceSessionsArchiveFailed')))}>
              <IconArchiveOutlineRegular size={14} />
            </button>
          </Tooltip>
        )}
        <Tooltip label={t(pinned ? 'actions.unpin' : 'actions.pin')} side="bottom" align="end" delayMs={500} portal>
          <button type="button" aria-label={pin.label} aria-pressed={pinned} onClick={pin.run}>
            {pinned ? <IconPinFillRegular size={14} /> : <IconPinOutlineRegular size={14} />}
          </button>
        </Tooltip>
      </div>
    </div>
  )
  return (
    <HoverCard
      anchor={ownRow}
      content={(
        <div className="dsh-recent-hover">
          <div className="dsh-recent-hover-title">{title}</div>
          {workspaceName && <div className="dsh-recent-hover-workspace">{workspaceName}</div>}
          <div className="dsh-recent-hover-time">{hoverTime}</div>
          <SessionSlotSeat {...slotProps} slot={SESSION_HOVER_SLOT} />
          <div className="dsh-recent-hover-status">
            <StateDot state={state} />
            <span>{status}</span>
          </div>
        </div>
      )}
      openDelayMs={HOVER_OPEN_DELAY_MS}
      grouped
      disabled={menuOpen}
      copyText={row.title || undefined}
      copyLabel={t('copy')}
      copiedLabel={t('hover.copied')}
    />
  )
}
