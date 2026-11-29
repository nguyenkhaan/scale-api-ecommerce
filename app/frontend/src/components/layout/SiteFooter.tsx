import { Link } from 'react-router-dom'

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="ss-container">
        <div className="footer-grid">
          <div>
            <h2>SaleScale</h2>
            <ul><li>Flash sale hằng ngày với số suất giới hạn</li><li>Giá và suất do hệ thống xác nhận khi đặt đơn</li></ul>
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
            <ul><li>Hotline 1900 0000 (mô phỏng)</li><li>hotro@salescale.vn</li><li>Thanh toán là mô phỏng, không dùng tiền thật</li></ul>
          </div>
        </div>
        <div className="footer-bottom">
          <span>© 2026 SaleScale · Đồ án mô phỏng hệ thống flash sale</span>
          <span>Thời gian hiển thị theo giờ hệ thống</span>
        </div>
      </div>
    </footer>
  )
}
