import { useStoreFormat } from '@/context/store-timezone'
import { Button, StatusBadge } from '@/components/common'
import { QuotaBar } from '@/features/flashsale/components/QuotaBar'
import type { FlashSaleCampaign } from '@/features/flashsale/flashsale.type'
import { discountPercent } from '@/features/flashsale/flashsale.view'
import { formatVND } from '@/lib/format'
import { adminActionLabels, adminActionsFor, type AdminAction } from '../admin-flashsale.logic'
import { useEffect, useState } from 'react'
import { adminP1, type SaleStatistics } from '@/features/admin-p1/admin-p1.service'

type Props = {
  campaign: FlashSaleCampaign
  busy: boolean
  onAction: (action: AdminAction) => void
}

const actionVariant: Record<AdminAction, 'primary' | 'secondary' | 'danger' | 'ghost'> = {
  edit: 'secondary',
  schedule: 'primary',
  cancel_schedule: 'secondary',
  stop: 'danger',
}

/** A campaign's detail, shown when its list row is expanded: lifecycle actions, then a line-only table of its SKUs. */
export function AdminCampaignCard({ campaign, busy, onAction }: Props) {
  const { formatDateTime } = useStoreFormat()
  const actions = adminActionsFor(campaign.status)
  const [stats, setStats] = useState<SaleStatistics | null>(null)
  const [statsError, setStatsError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let active = true
    adminP1.statistics(campaign.id).then((data) => { if (active) { setStats(data); setStatsError(false) } }).catch(() => { if (active) setStatsError(true) })
    return () => { active = false }
  }, [campaign.id, attempt])
  return (
    <article className="afs-detail">
      <div className="panel-head flex-wrap">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="panel-title">{campaign.name}</h3>
            <StatusBadge domain="flashSale" value={campaign.status} audience="admin" />
          </div>
          <p className="m-0 mt-1 text-xs text-[var(--muted)]">Thời gian: {formatDateTime(campaign.starts_at)} — {formatDateTime(campaign.ends_at)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {actions.length === 0 && <span className="text-xs text-[var(--muted)]">Chỉ xem</span>}
          {actions.map((action) => (
            <Button key={action} variant={actionVariant[action]} className="btn-sm" disabled={busy} onClick={() => onAction(action)}>
              {adminActionLabels[action]}
            </Button>
          ))}
        </div>
      </div>
      {statsError ? <p className="p1-pad" role="alert">Không thể tải thống kê. <button className="btn btn-sm" onClick={() => setAttempt((value) => value + 1)}>Thử lại</button></p> : stats ? <div className="p1-statistics" aria-label="Thống kê chương trình"><div><span>Đang giữ</span><b>{stats.reserved}</b></div><div><span>Đã bán</span><b>{stats.sold}</b></div><div><span>Checkout bị từ chối</span><b>{stats.rejected_checkouts}</b></div><p>Số lượt từ chối chỉ tính từ khi chức năng được triển khai.</p></div> : <p className="p1-pad">Đang tải thống kê…</p>}
      <div className="overflow-x-auto">
        <table className="data-table">
          <thead>
            <tr><th scope="col">Sản phẩm</th><th scope="col">Giá sale</th><th scope="col">Suất</th><th scope="col">Giới hạn</th></tr>
          </thead>
          <tbody>
            {campaign.items.map((item) => {
              const percent = discountPercent(item.sale_price, item.regular_price)
              return (
                <tr key={item.id}>
                  <td><b className="font-medium">{item.product_name}</b><span className="num block text-xs text-[var(--muted)]">{item.sku_code}</span></td>
                  <td className="whitespace-nowrap">
                    <span className="price text-sm">{formatVND(item.sale_price)}</span>{' '}
                    <del className="price-old">{formatVND(item.regular_price)}</del>
                    {percent > 0 && <span className="discount ml-1">-{percent}%</span>}
                  </td>
                  <td className="min-w-44"><QuotaBar item={item} /></td>
                  <td className="whitespace-nowrap">Tối đa {item.purchase_limit}/khách</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </article>
  )
}
