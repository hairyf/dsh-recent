import type { ReactElement } from 'react'
import type { RecentRowProps } from './types'
import { IconArchiveOutlineRegular, IconPinFillRegular, IconPinOutlineRegular, StateDot, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { useId } from 'react'
import { ARCHIVE_ACCESS, MENU_BUTTON, MENU_TARGET } from './constants'
import { archiveFromRecent } from './session-actions'

export function RecentRow({ row, title, selected, pinned, pins, menus, useSessionAccess, useContextMenu, renderFactorySlot, locale, open, state, status, time }: RecentRowProps): ReactElement {
  const opener = useId()
  const t = locale.bind('workspace')
  const canArchive = useSessionAccess(row.id, ARCHIVE_ACCESS)
  const { getTriggerProps } = useContextMenu()
  const value = { sessionId: row.id, displayTitle: row.title ?? '' }
  const target = { kind: MENU_TARGET, value } as const
  return (
    <div className="dsh-recent-row" data-dsh-recent-session={row.id}>
      <button
        type="button"
        className="dsh-recent-open"
        aria-current={selected ? 'page' : undefined}
        title={row.cwd ? `${title}\n${row.cwd}` : title}
        onClick={() => open(row.id)}
        {...getTriggerProps(target, undefined, opener)}
      >
        <span className="dsh-recent-leading" aria-hidden="true">{state !== 'idle' && <StateDot state={state} />}</span>
        <span className="dsh-recent-title">{title}</span>
        <span className="dsh-recent-sr">{status}</span>
        <span className="dsh-recent-rest">
          <span className="dsh-recent-time" aria-hidden="true">{time}</span>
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
          <button type="button" aria-label={t(pinned ? 'menu.unpinSession' : 'menu.pinSession')} aria-pressed={pinned} onClick={() => pins.toggle(row.id)}>
            {pinned ? <IconPinFillRegular size={14} /> : <IconPinOutlineRegular size={14} />}
          </button>
        </Tooltip>
      </div>
    </div>
  )
}
