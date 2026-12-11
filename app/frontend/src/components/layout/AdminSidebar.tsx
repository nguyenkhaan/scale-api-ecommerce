import { useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'

import { Icon, type IconName } from '@/components/common/Icon'

import { Logo } from './Logo'

type NavItem = { to: string; label: string; icon: IconName; end: boolean }

const sections: { title: string; links: NavItem[] }[] = [
  {
    title: 'Bán hàng',
    links: [
      { to: '/admin', label: 'Tổng quan', icon: 'list', end: true },
      { to: '/admin/products', label: 'Sản phẩm', icon: 'box', end: false },
      { to: '/admin/inventory', label: 'Tồn kho', icon: 'stack', end: false },
      { to: '/admin/categories', label: 'Danh mục', icon: 'stack', end: false },
      { to: '/admin/flash-sales', label: 'Flash sale', icon: 'zap', end: false },
      { to: '/admin/orders', label: 'Đơn hàng', icon: 'orders', end: false },
      { to: '/admin/reconciliations', label: 'Đối soát', icon: 'card', end: false },
      { to: '/admin/store', label: 'Cửa hàng', icon: 'info', end: false },
    ],
  },
  {
    title: 'Vận hành',
    links: [{ to: '/admin/payment-simulator', label: 'Mô phỏng thanh toán', icon: 'card', end: false }],
  },
]

export function AdminSidebar() {
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)

  return (
    <nav className="admin-nav" aria-label="Admin navigation" data-open={open}>
      <div className="admin-nav-head">
        <Logo subtitle="Quản trị" to="/admin" />
        <button type="button" className="btn btn-sm admin-menu-toggle" aria-expanded={open} aria-controls="admin-navigation" onClick={() => setOpen((value) => !value)}>
          Menu
        </button>
      </div>
      <div id="admin-navigation" className="contents">
        {sections.map((section) => (
          <div key={section.title} className="nav-sec">
            <h2>{section.title}</h2>
            {section.links.map((link) => {
              const active = link.end ? pathname === link.to : pathname.startsWith(link.to)
              return (
                <NavLink key={link.to} to={link.to} end={link.end} className="nav-link" aria-current={active ? 'page' : undefined} onClick={() => setOpen(false)}>
                  <Icon name={link.icon} />{link.label}
                </NavLink>
              )
            })}
          </div>
        ))}
        <div className="nav-foot">
          <NavLink to="/"><Icon name="ext" />Xem trang khách hàng</NavLink>
          <span>Thời gian theo giờ hệ thống</span>
        </div>
      </div>
    </nav>
  )
}
