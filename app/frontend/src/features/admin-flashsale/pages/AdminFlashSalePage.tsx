import { useState } from 'react'
import { useStoreFormat } from '@/context/store-timezone'
import { useNavigate } from 'react-router-dom'
import { Alert, Button } from '@/components/common'
import { loginRedirectPath } from '@/features/auth/auth.hook'
import type { FlashSaleCampaign } from '@/features/flashsale/flashsale.type'
import type { AdminAction } from '../admin-flashsale.logic'
import { effectiveFilter, filterCampaigns, type CampaignFilter } from '../admin-flashsale.view'
import { useAdminFlashSales, type AdminNotice } from '../admin-flashsale.hook'
import { useAdminSkuOptions } from '../admin-sku-options.hook'
import { AdminCampaignList, type AdminFlashSaleListState } from '../components/AdminCampaignList'
import { AdminLiveCampaign } from '../components/AdminLiveCampaign'
import { CampaignFormModal } from '../components/CampaignFormModal'

export type { AdminFlashSaleListState }

/** `null` = closed, `'new'` = create, a campaign = edit that draft. */
type FormTarget = null | 'new' | FlashSaleCampaign

export type AdminFlashSalePageViewProps = {
  list: AdminFlashSaleListState
  busyId: string | null
  notice: AdminNotice | null
  onCreate: () => void
  onAction: (campaign: FlashSaleCampaign, action: AdminAction) => void
  onLoadMore: () => void
  onNoticeAction?: () => void
}

const allCampaigns: CampaignFilter = { tab: 'all', query: '', month: '' }

export function AdminFlashSalePage() {
  const navigate = useNavigate()
  const sales = useAdminFlashSales()
  const skus = useAdminSkuOptions()
  const [formTarget, setFormTarget] = useState<FormTarget>(null)
  const { list } = sales

  const handleNoticeAction = () => {
    if (sales.notice?.recovery === 'login') navigate(loginRedirectPath('/admin/flash-sales', ''), { replace: true })
    else void list.reload()
  }

  const handleAction = (campaign: FlashSaleCampaign, action: AdminAction) => {
    if (action === 'edit') setFormTarget(campaign)
    else void sales.runAction(campaign, action)
  }

  return (
    <>
      <AdminFlashSalePageView
        list={list}
        busyId={sales.busyId}
        notice={sales.notice}
        onCreate={() => setFormTarget('new')}
        onAction={handleAction}
        onLoadMore={() => void list.loadMore()}
        onNoticeAction={handleNoticeAction}
      />

      {formTarget !== null && (
        <CampaignFormModal
          campaign={formTarget === 'new' ? undefined : formTarget}
          skuOptions={skus.options}
          skuLoadError={skus.error}
          onClose={() => setFormTarget(null)}
          onRecover={() => navigate(loginRedirectPath('/admin/flash-sales', ''), { replace: true })}
          onSubmit={async (request) => {
            await sales.save(request, formTarget === 'new' ? undefined : formTarget)
            setFormTarget(null)
          }}
        />
      )}
    </>
  )
}

/** Admin flash sale list (v2 AdminFlashSales): running-campaign summary, then the filterable campaign table. */
export function AdminFlashSalePageView({ list, busyId, notice, onCreate, onAction, onLoadMore, onNoticeAction }: AdminFlashSalePageViewProps) {
  const { timeZone } = useStoreFormat()
  const [filter, setFilter] = useState<CampaignFilter>(allCampaigns)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const live = list.items.find((campaign) => campaign.status === 'active')
  const toggle = (campaignId: string) => setExpandedId((current) => (current === campaignId ? null : campaignId))

  const track = (campaign: FlashSaleCampaign) => {
    if (!filterCampaigns(list.items, effectiveFilter(list.items, filter, timeZone), timeZone).includes(campaign)) setFilter(allCampaigns)
    setExpandedId(campaign.id)
  }

  return (
    <>
      <div className="admin-head">
        <h1>Flash sale</h1>
        <Button onClick={onCreate}><span aria-hidden="true">+</span>Tạo chương trình</Button>
      </div>

      {notice && (
        <Alert tone={notice.kind === 'error' ? 'danger' : 'success'}>
          <p className="font-semibold">{notice.kind === 'error' ? 'Thao tác chưa thành công' : 'Đã cập nhật'}</p>
          <p className="mt-1">{notice.text}</p>
          {notice.kind === 'error' && notice.recovery && onNoticeAction && (
            <Button type="button" variant="secondary" className="mt-3" onClick={onNoticeAction}>
              {notice.recovery === 'login' ? 'Đăng nhập lại' : 'Tải lại danh sách'}
            </Button>
          )}
        </Alert>
      )}

      {live && <AdminLiveCampaign campaign={live} onTrack={() => track(live)} />}

      <AdminCampaignList
        list={list}
        filter={filter}
        onFilter={setFilter}
        expandedId={expandedId}
        onToggle={toggle}
        busyId={busyId}
        onAction={onAction}
        onLoadMore={onLoadMore}
      />
    </>
  )
}
