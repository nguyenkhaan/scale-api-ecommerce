import { useStoreFormat } from '@/context/store-timezone'
import { Link } from 'react-router-dom'

import { ProductImage } from '@/components/common/ProductImage'
import { categoryIcon } from '@/features/catalog/catalog.view'
import type { CatalogCategory } from '@/features/catalog/catalog.type'
import type { FlashSaleCampaign } from '@/features/flashsale/flashsale.service'


// Editorial spotlight beside the banner; it points at a real category (v2 data decision: fixed text, live link).
const spotlightSlug = 'lam-dep'

type Props = { upcoming?: FlashSaleCampaign; categories: CatalogCategory[] }

/** Two small cards beside the banner: the next campaign, and a category spotlight (or the payment rule). */
export function PromoSide({ upcoming, categories }: Props) {
  const { formatClock, relativeDay } = useStoreFormat()
  const spotlight = categories.find((category) => category.slug === spotlightSlug)
  return (
    <div className="promo-side">
      {upcoming ? (
        <Link className="promo-mini" to={`/flash-sales/${upcoming.id}`}>
          <div className="thumb"><ProductImage src={upcoming.items[0]?.image_url} /></div>
          <div>
            <span className="badge badge-brand">Sắp diễn ra</span>
            <h3>{upcoming.name}</h3>
            <p>Bắt đầu {formatClock(upcoming.starts_at)} {relativeDay(upcoming.starts_at)} · {upcoming.items.length} sản phẩm</p>
          </div>
        </Link>
      ) : (
        <Link className="promo-mini" to="/flash-sales">
          <div className="thumb"><img src="/img/cat-sale.svg" alt="" /></div>
          <div>
            <span className="badge badge-neutral">Lịch sale</span>
            <h3>Xem các chương trình flash sale</h3>
            <p>Thời gian mở bán theo giờ hệ thống</p>
          </div>
        </Link>
      )}
      {spotlight ? (
        <Link className="promo-mini" to={`/products?category_id=${spotlight.id}`}>
          <div className="thumb"><img src={categoryIcon(spotlight.slug)} alt="" /></div>
          <div>
            <span className="badge badge-warning">Mới về</span>
            <h3>Chăm sóc da mùa nắng</h3>
            <p>Sản phẩm {spotlight.name.toLowerCase()} đang bán</p>
          </div>
        </Link>
      ) : (
        <Link className="promo-mini" to="/orders">
          <div className="thumb"><img src="/img/co-empty-cart.svg" alt="" /></div>
          <div>
            <span className="badge badge-warning">Lưu ý</span>
            <h3>Thanh toán trong 5 phút</h3>
            <p>Đơn giữ suất 5 phút sau khi đặt; quá hạn sẽ tự hủy và trả suất.</p>
          </div>
        </Link>
      )}
    </div>
  )
}
