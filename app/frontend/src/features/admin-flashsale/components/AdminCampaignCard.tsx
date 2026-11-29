import { Button, StatusBadge } from '@/components/common'
import { QuotaBar } from '@/features/flashsale/components/QuotaBar'
import type { FlashSaleCampaign } from '@/features/flashsale/flashsale.type'
import { discountPercent } from '@/features/flashsale/flashsale.view'
import { formatDateTime, formatVND } from '@/lib/format'
import { adminActionLabels, adminActionsFor, type AdminAction } from '../admin-flashsale.logic'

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
  const actions = adminActionsFor(campaign.status)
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
