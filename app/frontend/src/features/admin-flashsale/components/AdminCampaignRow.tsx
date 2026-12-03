import { StatusBadge } from '@/components/common'
import { Icon } from '@/components/common/Icon'
import type { FlashSaleCampaign } from '@/features/flashsale/flashsale.type'
import { useStoreFormat } from '@/context/store-timezone'

import type { AdminAction } from '../admin-flashsale.logic'
import { campaignQuota, hasSales, rowActionLabel, statusNote, windowClock } from '../admin-flashsale.view'
import { AdminCampaignCard } from './AdminCampaignCard'
import { SoldTrack } from './SoldTrack'

type Props = {
  campaign: FlashSaleCampaign
  expanded: boolean
  busy: boolean
  onToggle: () => void
  onAction: (action: AdminAction) => void
}

/** One campaign of the admin list; expands in place to its SKUs and lifecycle actions. */
export function AdminCampaignRow({ campaign, expanded, busy, onToggle, onAction }: Props) {
  const { timeZone, formatDate } = useStoreFormat()
  const live = campaign.status === 'active'
  const quota = campaignQuota(campaign)
  const note = statusNote(campaign.status)
  const detailId = `afs-detail-${campaign.id}`
  const toggles = campaign.status !== 'draft'
  return (
    <>
      <tr className={live ? 'afs-row-live' : undefined}>
        <td data-label="Chương trình">
          <button type="button" className="adm-strong-link afs-name" aria-expanded={expanded} aria-controls={expanded ? detailId : undefined} onClick={onToggle}>
            {campaign.name}
          </button>
          <small className="afs-sub">{campaign.items.length} sản phẩm</small>
        </td>
        <td data-label="Thời gian" className="num"><span className="afs-date">{formatDate(campaign.starts_at)}</span><small className="afs-sub">{windowClock(campaign, timeZone)}</small></td>
        <td data-label="Trạng thái">
          <StatusBadge domain="flashSale" value={campaign.status} audience="admin" showIcon={false} />
          {note && <small className="afs-sub afs-note">{campaign.status === 'scheduled' && <Icon name="lock" />}{note}</small>}
        </td>
        <td data-label="Đã bán">
          {hasSales(campaign.status)
            ? <div className="afs-q"><span className="afs-sold"><b>{quota.sold}</b>/{quota.total}</span><SoldTrack sold={quota.sold} total={quota.total} live={live} /></div>
            : <span className="muted">—</span>}
        </td>
        <td className="adm-cell-abs">
          <div className="row-actions">
            <button
              type="button"
              aria-label={`${rowActionLabel(campaign.status)} ${campaign.name}`}
              aria-expanded={toggles ? expanded : undefined}
              aria-controls={toggles && expanded ? detailId : undefined}
              onClick={toggles ? onToggle : () => onAction('edit')}
            >
              {rowActionLabel(campaign.status)}
            </button>
          </div>
        </td>
      </tr>
      {expanded && (
        <tr className="afs-detail-row">
          <td colSpan={5} id={detailId}><AdminCampaignCard campaign={campaign} busy={busy} onAction={onAction} /></td>
        </tr>
      )}
    </>
  )
}
