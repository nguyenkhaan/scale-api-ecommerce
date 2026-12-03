import { FeedbackState, LoadMoreButton } from '@/components/common'
import { useStoreFormat } from '@/context/store-timezone'
import type { FlashSaleCampaign } from '@/features/flashsale/flashsale.type'

import type { AdminAction } from '../admin-flashsale.logic'
import { adminSaleTabs, effectiveFilter, filterCampaigns, monthOptions, tabCount, type CampaignFilter } from '../admin-flashsale.view'
import { AdminCampaignRow } from './AdminCampaignRow'

export type AdminFlashSaleListState = {
  items: FlashSaleCampaign[]
  loading: boolean
  loadingMore: boolean
  error: string | null
  hasMore: boolean
  reload: () => Promise<unknown>
  loadMore: () => Promise<unknown>
}

type Props = {
  list: AdminFlashSaleListState
  filter: CampaignFilter
  onFilter: (filter: CampaignFilter) => void
  expandedId: string | null
  onToggle: (campaignId: string) => void
  busyId: string | null
  onAction: (campaign: FlashSaleCampaign, action: AdminAction) => void
  onLoadMore: () => void
}

/** Campaign table with status tabs, name search and a month filter; filtering is local to the loaded pages. */
export function AdminCampaignList({ list, filter: requested, onFilter, expandedId, onToggle, busyId, onAction, onLoadMore }: Props) {
  const { timeZone } = useStoreFormat()
  const filter = effectiveFilter(list.items, requested, timeZone)
  const shown = filterCampaigns(list.items, filter, timeZone)
  return (
    <section className="panel admin-panel" aria-labelledby="afs-list-t">
      <h2 id="afs-list-t" className="sr-only">Danh sách chương trình</h2>
      <div className="tabs afs-tabs" role="group" aria-label="Lọc theo trạng thái">
        {adminSaleTabs.map((tab) => (
          <button key={tab.id} type="button" className="tab" aria-pressed={filter.tab === tab.id} onClick={() => onFilter({ ...filter, tab: tab.id })}>
            {tab.label} <span className="afs-n">{tabCount(list.items, tab.id)}</span>
          </button>
        ))}
      </div>
      <div className="filters">
        <label className="sr-only" htmlFor="fs-q">Tìm chương trình</label>
        <input id="fs-q" className="input" type="search" placeholder="Tìm theo tên" value={filter.query} onChange={(event) => onFilter({ ...filter, query: event.target.value })} />
        <label className="sr-only" htmlFor="fs-m">Tháng</label>
        <select id="fs-m" className="select" value={filter.month} onChange={(event) => onFilter({ ...filter, month: event.target.value })}>
          <option value="">Mọi tháng</option>
          {monthOptions(list.items, timeZone).map((month) => <option key={month.key} value={month.key}>{month.label}</option>)}
        </select>
      </div>

      {list.error && (
        <FeedbackState kind="error" title="Không thể tải danh sách chiến dịch" message={list.error} action={{ label: 'Thử lại', onClick: () => void list.reload() }} />
      )}
      {list.loading && <FeedbackState kind="loading" title="Đang tải danh sách chiến dịch" message="Vui lòng chờ trong giây lát." />}
      {!list.loading && !list.error && list.items.length === 0 && (
        <FeedbackState kind="empty" title="Chưa có chiến dịch Flash Sale nào." message="Tạo bản nháp đầu tiên để bắt đầu." />
      )}
      {list.items.length > 0 && shown.length === 0 && (
        <FeedbackState kind="empty" title="Không có chương trình phù hợp." message="Đổi bộ lọc hoặc tạo chương trình mới." />
      )}

      {shown.length > 0 && (
        <div className="table-wrap">
          <table className="data-table adm-cards afs-table">
            <thead>
              <tr>
                <th scope="col">Chương trình</th>
                <th scope="col">Thời gian <span className="afs-th-note">(giờ hệ thống)</span></th>
                <th scope="col">Trạng thái</th>
                <th scope="col">Đã bán</th>
                <th scope="col"><span className="sr-only">Thao tác</span></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((campaign) => (
                <AdminCampaignRow
                  key={campaign.id}
                  campaign={campaign}
                  expanded={expandedId === campaign.id}
                  busy={busyId === campaign.id}
                  onToggle={() => onToggle(campaign.id)}
                  onAction={(action) => onAction(campaign, action)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
      {list.hasMore && (
        <div className="admin-more"><LoadMoreButton loading={list.loadingMore} onClick={onLoadMore} /></div>
      )}
    </section>
  )
}
