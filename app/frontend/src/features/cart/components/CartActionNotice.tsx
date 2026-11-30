import { Link } from 'react-router-dom'

import type { CartActionNoticeState } from '../cart.hook'

type Props = {
  notice: CartActionNoticeState | null
  loginNext: string
}

export function CartActionNotice({ notice, loginNext }: Props) {
  if (!notice) return null
  const isError = notice.kind === 'error'
  return (
    <div role={isError ? 'alert' : 'status'} className={`cart-toast ${isError ? 'err' : 'ok'}`}>
      <b>{notice.text}</b>
      {notice.kind === 'success' && <small>Giỏ hàng chưa giữ hàng. Suất sale chỉ được giữ khi đặt đơn thành công.</small>}
      {notice.loginRequired && <Link to={`/login?next=${encodeURIComponent(loginNext)}`}>Đăng nhập</Link>}
      {notice.kind === 'success' && <Link to="/cart">Xem giỏ hàng</Link>}
    </div>
  )
}
