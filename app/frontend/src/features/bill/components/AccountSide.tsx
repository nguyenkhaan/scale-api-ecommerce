import { useContext } from 'react'
import { NavLink } from 'react-router-dom'

import { Icon } from '@/components/common/Icon'
import { AuthContext } from '@/context/AuthContext'

/**
 * Account side bar of the order pages. Users have no display name yet, so the email name stands in. It reads the
 * context directly so the page views still render without an auth provider (tests, static rendering).
 */
export function AccountSide() {
  const state = useContext(AuthContext)?.state
  const name = state?.status === 'authenticated' ? state.user.email.split('@')[0] : ''
  return (
    <aside className="ord-side" aria-label="Tài khoản">
      <div className="ord-side-user">
        <span className="avatar" aria-hidden="true">{name.slice(0, 2).toUpperCase()}</span>
        <div><small>Tài khoản của</small><b>{name}</b></div>
      </div>
      <nav className="ord-side-nav" aria-label="Mục tài khoản">
        <NavLink to="/account" className={({ isActive }) => (isActive ? 'active' : undefined)}><Icon name="user" />Thông tin tài khoản</NavLink>
        <NavLink to="/orders" className={({ isActive }) => (isActive ? 'active' : undefined)}><Icon name="orders" />Đơn của tôi</NavLink>
        <NavLink to="/notifications" className={({ isActive }) => (isActive ? 'active' : undefined)}><Icon name="bell" />Thông báo</NavLink>
        <NavLink to="/cart" className={({ isActive }) => (isActive ? 'active' : undefined)}><Icon name="cart" />Giỏ hàng</NavLink>
      </nav>
    </aside>
  )
}
