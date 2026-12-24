import { Link } from 'react-router-dom'

import { FeedbackState } from '@/components/common'

export function NotFoundPage() {
  return (
    <FeedbackState
      kind="notFound"
      title="Không tìm thấy trang (404)"
      message="Đường dẫn bạn mở không tồn tại hoặc đã được thay đổi."
    >
      <div className="mt-3 flex flex-wrap justify-center gap-3">
        <Link to="/" className="btn btn-primary">Về trang chủ</Link>
        <Link to="/products" className="btn">Xem sản phẩm</Link>
        <Link to="/flash-sales" className="btn">Xem Flash Sale</Link>
      </div>
    </FeedbackState>
  )
}
