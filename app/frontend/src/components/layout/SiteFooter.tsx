import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { adminP1 } from '@/features/admin-p1/admin-p1.service'
import { useStoreFormat } from '@/context/store-timezone'

export function SiteFooter() {
  const store = useQuery({ queryKey: ['store'], queryFn: adminP1.getStore, retry: false })
  const { timeZone } = useStoreFormat()
  return (
    <footer className="site-footer">
      <div className="ss-container">
        <div className="footer-grid">
          <div>
            {store.data?.logo_url && <img src={store.data.logo_url} alt={`Logo ${store.data.name}`} className="p1-store-logo" />}
            <h2>{store.data?.name ?? 'SaleScale'}</h2>
            <ul><li>{store.data?.description || 'Flash sale hằng ngày với số suất giới hạn'}</li><li>Giá và suất do hệ thống xác nhận khi đặt đơn</li></ul>
          </div>
          <div>
            <h2>Mua sắm</h2>
            <ul><li><Link to="/flash-sales">Chương trình flash sale</Link></li><li><Link to="/products">Tất cả sản phẩm</Link></li><li><Link to="/cart">Giỏ hàng</Link></li></ul>
          </div>
          <div>
            <h2>Đơn hàng</h2>
            <ul><li><Link to="/orders">Đơn của tôi</Link></li><li>Thanh toán trong 5 phút sau khi đặt</li><li>Đơn quá hạn tự hủy và trả suất</li></ul>
          </div>
          <div>
            <h2>Hỗ trợ</h2>
            <ul>{store.data?.contact && <li>{store.data.contact}</li>}<li>Thanh toán là mô phỏng, không dùng tiền thật</li></ul>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© 2026 SaleScale · Đồ án mô phỏng hệ thống flash sale</span>
          <span>{timeZone ? `Thời gian hiển thị theo ${timeZone}` : 'Thời gian hiển thị theo múi giờ thiết bị'}</span>
        </div>
      </div>
    </footer>
  )
}
