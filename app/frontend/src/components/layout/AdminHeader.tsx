import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { Icon } from '@/components/common/Icon'
import type { User } from '@/features/auth/auth.type'

export type AdminHeaderProps = {
  user: User
  onLogout: () => void
}

/** Slim admin top bar: product/SKU search (opens the product list filtered), the signed-in admin and logout. */
export function AdminHeader({ user, onLogout }: AdminHeaderProps) {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  return (
    <header className="admin-top">
      <form className="admin-search" role="search" onSubmit={(event) => {
        event.preventDefault()
        navigate(query.trim() ? `/admin/products?q=${encodeURIComponent(query.trim())}` : '/admin/products')
      }}>
        <Icon name="search" />
        <label className="sr-only" htmlFor="admin-search">Tìm sản phẩm, mã SKU</label>
        <input id="admin-search" type="search" placeholder="Tìm sản phẩm, mã SKU…" value={query} onChange={(event) => setQuery(event.target.value)} />
      </form>
      <div className="admin-user">
        <span className="avatar" aria-hidden="true">{user.email.slice(0, 2).toUpperCase()}</span>
        <span className="email">{user.email}</span>
        <button type="button" className="btn btn-sm" onClick={onLogout}>Đăng xuất</button>
      </div>
    </header>
  )
}
