import { Link, useSearchParams } from 'react-router-dom'

import { FeedbackState, LoadMoreButton } from '@/components/common'
import { Icon } from '@/components/common/Icon'

import { FlashSaleCampaignRow } from '../components/FlashSaleCampaignRow'
import { useFlashSales } from '../flashsale.hook'
import { groupCampaigns, type CampaignKind } from '../flashsale.view'
import type { FlashSaleCampaign } from '../flashsale.type'

type FlashSalesState = {
  items: FlashSaleCampaign[]
  loading: boolean
  loadingMore: boolean
  error: string | null
  hasMore: boolean
  reload: () => Promise<unknown>
  loadMore: () => Promise<unknown>
}

type Tab = 'all' | CampaignKind

const tabs: { id: Tab; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'upcoming', label: 'Sắp diễn ra' },
  { id: 'live', label: 'Đang diễn ra' },
  { id: 'ended', label: 'Đã kết thúc' },
]

const groupTitles: Record<CampaignKind, string> = { live: 'Đang diễn ra', upcoming: 'Sắp diễn ra', ended: 'Đã kết thúc' }

export type FlashSalesPageViewProps = {
  sales: FlashSalesState
  tab: Tab
  onTabChange: (tab: Tab) => void
}

export function FlashSalesPage() {
  const sales = useFlashSales()
  const [params, setParams] = useSearchParams()
  const requested = params.get('tab')
  const tab: Tab = tabs.some((candidate) => candidate.id === requested) ? (requested as Tab) : 'all'
  return <FlashSalesPageView sales={sales} tab={tab} onTabChange={(next) => setParams(next === 'all' ? {} : { tab: next }, { replace: true })} />
}

/** Campaign list grouped by state (v2 FlashSales): live, upcoming, then ended, with state tabs and counts. */
export function FlashSalesPageView({ sales, tab, onTabChange }: FlashSalesPageViewProps) {
  const groups = groupCampaigns(sales.items)
  const counts: Record<Tab, number> = { all: sales.items.length, live: groups.live.length, upcoming: groups.upcoming.length, ended: groups.ended.length }
  const shown = (['live', 'upcoming', 'ended'] as const).filter((kind) => (tab === 'all' || tab === kind) && groups[kind].length > 0)

  return (
    <>
      <nav className="breadcrumb -mt-3" aria-label="Đường dẫn">
        <Link to="/">Trang chủ</Link><Icon name="chevron" /><span aria-current="page">Flash sale</span>
      </nav>
      <div className="panel cat-list-head">
        <div className="cat-list-title"><span className="flash-title"><Icon name="bolt" />Flash sale</span><h1>Chương trình</h1></div>
        <div className="cat-filter" role="group" aria-label="Lọc chương trình">
          {tabs.map((candidate) => (
            <button key={candidate.id} type="button" aria-pressed={tab === candidate.id} onClick={() => onTabChange(candidate.id)}>
              {candidate.label}<span className="count">{counts[candidate.id]}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="notice notice-info cat-gap">
        <Icon name="info" />
        <span>Giờ bắt đầu, kết thúc và đồng hồ đếm ngược theo <b>giờ hệ thống</b>, không theo đồng hồ máy bạn. Suất sale chỉ được giữ khi đặt đơn thành công.</span>
      </div>

      {sales.loading && <div className="mt-4"><FeedbackState kind="loading" title="Đang tải danh sách flash sale" message="Vui lòng chờ trong giây lát." /></div>}
      {sales.error && (
        <div className="mt-4"><FeedbackState kind="error" title="Không thể tải flash sale" message={sales.error} action={{ label: 'Thử lại', onClick: () => void sales.reload() }} /></div>
      )}
      {!sales.loading && !sales.error && shown.length === 0 && (
        <div className="mt-4">
          <FeedbackState kind="empty" title="Hiện tại không có chương trình Flash Sale nào." message={tab === 'all' ? 'Vui lòng quay lại sau.' : 'Chọn "Tất cả" để xem các chương trình khác.'} />
        </div>
      )}

      {shown.length > 0 && (
        <div className="cat-camp-list">
          {shown.map((kind) => (
            <section key={kind} className="cat-camp-group" aria-labelledby={`group-${kind}`}>
              <h2 className="cat-group-title" id={`group-${kind}`}>{groupTitles[kind]}<span className="count">{groups[kind].length}</span></h2>
              {groups[kind].map((campaign) => <FlashSaleCampaignRow key={campaign.id} campaign={campaign} />)}
            </section>
          ))}
        </div>
      )}

      {sales.hasMore && (
        <div className="mt-6 text-center"><LoadMoreButton loading={sales.loadingMore} onClick={() => void sales.loadMore()} /></div>
      )}
    </>
  )
}
