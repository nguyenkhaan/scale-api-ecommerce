import { useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'

import { Icon } from '@/components/common/Icon'
import { AuthNav } from '@/features/auth/components/AuthNav'
import { useAuth } from '@/features/auth/auth.hook'
import { useCartQuery } from '@/features/cart/cart.hook'
import { useCategoriesQuery } from '@/features/catalog/catalog.hook'

import { Logo } from './Logo'

export function CustomerHeader() {
  const location = useLocation()
  const initialQuery = new URLSearchParams(location.search).get('query') ?? ''
  return (
    <header className="site-header">
      <div className="ss-container header-main">
        <Logo />
        <HeaderSearch key={location.search} initialQuery={initialQuery} />
        <nav className="header-actions" aria-label="Tài khoản và giỏ hàng">
          <NavLink className="header-action" to="/orders"><Icon name="orders" /><span className="label">Đơn hàng</span></NavLink>
          <NavLink className="header-action" to="/notifications"><Icon name="bell" /><span className="label">Thông báo</span></NavLink>
          <AuthNav />
          <CartLink />
        </nav>
      </div>
      <CategoryBar />
    </header>
  )
}

// Popular searches are fixed on the storefront (v2 data decision); each one matches seeded product names.
const searchHints = ['áo thun', 'tai nghe bluetooth', 'nồi chiên không dầu', 'kem chống nắng', 'sạc dự phòng']

function HeaderSearch({ initialQuery }: { initialQuery: string }) {
  const navigate = useNavigate()
  const [query, setQuery] = useState(initialQuery)
  const search = (value: string) => navigate(value === '' ? '/products' : `/products?query=${encodeURIComponent(value)}`)
  return (
    <form className="search" role="search" onSubmit={(event) => { event.preventDefault(); search(query.trim()) }}>
      <div className="search-box">
        <Icon name="search" />
        <label className="sr-only" htmlFor="customer-search">Tìm sản phẩm</label>
        <input id="customer-search" type="search" value={query} placeholder="Tìm áo thun, tai nghe, nồi chiên…" onChange={(event) => setQuery(event.target.value)} />
        <button type="submit">Tìm kiếm</button>
      </div>
      <div className="search-hints" aria-label="Gợi ý tìm kiếm">
        {searchHints.map((hint) => <Link key={hint} to={`/products?query=${encodeURIComponent(hint)}`}>{hint}</Link>)}
      </div>
    </form>
  )
}

function CartLink() {
  const { state } = useAuth()
  const signedIn = state.status === 'authenticated'
  const count = useCartQuery(signedIn).data?.items.length ?? 0
  return (
    <NavLink className="header-action cart" to="/cart" aria-label={signedIn ? `Giỏ hàng, ${count} sản phẩm` : 'Giỏ hàng'}>
      <Icon name="cart" />
      {signedIn && count > 0 && <span className="cart-count" aria-hidden="true">{count > 99 ? '99+' : count}</span>}
      <span className="label">Giỏ hàng</span>
    </NavLink>
  )
}

function CategoryBar() {
  const categories = useCategoriesQuery().data?.items ?? []
  const { search } = useLocation()
  const selected = new URLSearchParams(search).get('category_id')
  return (
    <div className="header-sub">
      <nav className="ss-container" aria-label="Danh mục">
        <NavLink className="flash-link" to="/flash-sales"><Icon name="bolt" />Flash sale</NavLink>
        {categories.slice(0, 8).map((category) => (
          <Link key={category.id} to={`/products?category_id=${category.id}`} aria-current={selected === category.id ? 'page' : undefined}>
            {category.name}
          </Link>
        ))}
        <span className="clock-note"><Icon name="clock" />Giá và suất do hệ thống xác nhận khi đặt đơn</span>
      </nav>
    </div>
  )
}
