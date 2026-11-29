import type { ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'

import { FeedbackState } from '@/components/common'
import { Icon } from '@/components/common/Icon'
import { CartActionNotice } from '@/features/cart/components/CartActionNotice'
import { useAddToCart } from '@/features/cart/cart.hook'
import { isApiError } from '@/lib/api-error'
import { formatClock, formatClockDate } from '@/lib/format'

import { CountdownBoxes } from '../components/CountdownBoxes'
import { FlashSaleSkuCard } from '../components/FlashSaleSkuCard'
import { usePublicFlashSaleQuery } from '../flashsale.hook'
import { campaignKind } from '../flashsale.view'
import type { FlashSaleCampaign, FlashSaleItem } from '../flashsale.service'

const stateText = { live: 'Đang diễn ra', upcoming: 'Sắp diễn ra', ended: 'Đã kết thúc' } as const

export function FlashSaleDetailPage() {
  const { campaignId = '' } = useParams()
  const query = usePublicFlashSaleQuery(campaignId)
  const cartAction = useAddToCart()
  const navigate = useNavigate()

  if (query.isPending) return <FeedbackState kind="loading" title="Đang tải chương trình" message="Vui lòng chờ trong giây lát." />
  if (query.isError || !query.data) {
    const notFound = isApiError(query.error) && query.error.status === 404
    return (
      <FeedbackState
        kind={notFound ? 'notFound' : 'error'}
        title={notFound ? 'Không tìm thấy chương trình' : 'Không thể tải chương trình'}
        message={notFound ? 'Chương trình không tồn tại hoặc chưa được công bố.' : 'Vui lòng thử lại sau ít phút.'}
        action={notFound ? undefined : { label: 'Thử lại', onClick: () => void query.refetch() }}
      >
        <Link to="/flash-sales" className="link-more">Xem các chương trình khác</Link>
      </FeedbackState>
    )
  }

  // "Mua ngay" adds the sale line and opens the cart, where the customer previews the final price.
  const buy = async (item: FlashSaleItem) => {
    const added = await cartAction.add({ skuId: item.sku_id, amount: 1, priceSource: 'flash_sale', flashSaleItemId: item.id }, item.product_name)
    if (added) navigate('/cart')
  }
  return (
    <FlashSaleDetailView
      campaign={query.data}
      busySkuId={cartAction.busyKey}
      onBuy={(item) => void buy(item)}
      notice={<CartActionNotice notice={cartAction.notice} loginNext={`/flash-sales/${campaignId}`} />}
    />
  )
}

type ViewProps = {
  campaign: FlashSaleCampaign
  busySkuId: string | null
  onBuy: (item: FlashSaleItem) => void
  notice?: ReactNode
}

/** Campaign page (v2 FlashSaleDetail): red banner with the window and countdown, SKU grid and the rules. */
export function FlashSaleDetailView({ campaign, busySkuId, onBuy, notice }: ViewProps) {
  const kind = campaignKind(campaign.status)
  const closed = kind === 'ended'
  const window = `${formatClock(campaign.starts_at)} – ${formatClock(campaign.ends_at)}, ${new Date(campaign.starts_at).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' })}`
  return (
    <>
      <nav className="breadcrumb -mt-3" aria-label="Đường dẫn">
        <Link to="/flash-sales" className="cat-back"><Icon name="chevron" />Tất cả chương trình</Link>
      </nav>
      <section className={`cat-hero${closed ? ' cat-hero-closed' : ''}`} aria-labelledby="fs-title">
        <div>
          <div className="cat-hero-top">
            <span className="flash-title"><Icon name="bolt" />Flash sale</span>
            <span className="badge cat-badge-on-sale">{kind === 'live' ? <Icon name="bolt" /> : kind === 'upcoming' ? <Icon name="clock" /> : null}{stateText[kind]}</span>
          </div>
          <h1 id="fs-title">{campaign.name}</h1>
          <p className="cat-hero-win"><Icon name="calendar" />Khung giờ: <b className="num">{window}</b></p>
        </div>
        <div className="cat-hero-side">
          {kind === 'live' && <div className="cat-hero-timer"><span>Kết thúc sau</span><CountdownBoxes target={campaign.ends_at} /></div>}
          {kind === 'upcoming' && <div className="cat-hero-timer"><span>Mở sau</span><CountdownBoxes target={campaign.starts_at} /></div>}
          <span className="cat-hero-note"><Icon name="info" />Thời gian chính thức theo hệ thống</span>
        </div>
        <img className="cat-hero-art" src="/img/flash-hero.svg" alt="" />
      </section>

      {kind === 'upcoming' && (
        <div className="notice notice-info cat-gap" role="status">
          <Icon name="clock" />
          <div><b>Chưa mở bán</b><p>Chương trình mở lúc {formatClockDate(campaign.starts_at)}. Bạn có thể xem trước sản phẩm, nút mua sẽ mở khi chương trình bắt đầu.</p></div>
        </div>
      )}
      {closed && (
        <div className="notice cat-notice-neutral cat-gap" role="status">
          <Icon name="info" />
          <div><b>Chương trình đã kết thúc</b><p>{campaign.name} đã kết thúc lúc {formatClockDate(campaign.ends_at)}. Sản phẩm vẫn mua được theo giá thường.</p></div>
        </div>
      )}
      {notice && <div className="cat-gap">{notice}</div>}

      <div className="cat-detail cat-gap">
        <section aria-labelledby="sku-title">
          <div className="cat-sku-head"><h2 id="sku-title">Sản phẩm tham gia <span className="muted">({campaign.items.length} SKU)</span></h2></div>
          <ul className="cat-sku-grid">
            {campaign.items.map((item) => (
              <FlashSaleSkuCard key={item.id} item={item} kind={kind} startsAt={campaign.starts_at} busy={busySkuId === item.sku_id} onBuy={onBuy} />
            ))}
          </ul>
        </section>
        <aside className="panel cat-rules" aria-labelledby="rules-title">
          <h2 id="rules-title" className="pd-section-title">Thông tin chương trình</h2>
          <table className="spec">
            <tbody>
              <tr><th scope="row">Khung giờ</th><td className="num">{window}</td></tr>
              <tr><th scope="row">Trạng thái</th><td>{stateText[kind]}</td></tr>
              <tr><th scope="row">Sản phẩm</th><td>{campaign.items.length} SKU</td></tr>
              <tr><th scope="row">Giới hạn</th><td>Theo từng SKU, mỗi tài khoản</td></tr>
            </tbody>
          </table>
          <div className="trust">
            {closed && <div><Icon name="info" /><span>Giá flash sale không còn áp dụng. Sản phẩm vẫn mua được theo <b>giá thường</b>.</span></div>}
            <div><Icon name="lock" /><span>Thêm vào giỏ <b>chưa giữ suất</b>. Suất sale chỉ được giữ khi đặt đơn thành công.</span></div>
            <div><Icon name="shield" /><span>Giá cuối cùng do hệ thống xác nhận ở bước xem trước đơn.</span></div>
            <div><Icon name="clock" /><span>Giờ mở, đóng và đồng hồ đếm ngược theo giờ hệ thống.</span></div>
          </div>
        </aside>
      </div>
    </>
  )
}
