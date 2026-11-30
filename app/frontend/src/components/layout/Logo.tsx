import { Link } from 'react-router-dom'

export function Logo({ subtitle = 'Flash sale mỗi ngày', to = '/' }: { subtitle?: string; to?: string }) {
  return (
    <Link className="logo" to={to} aria-label="SaleScale – Trang chủ">
      <span className="logo-mark" aria-hidden="true">
        <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
          <path d="M14.5 5.2c-1-1.2-2.6-1.9-4.4-1.9-2.6 0-4.4 1.4-4.4 3.4 0 4.3 8.8 2.4 8.8 6.6 0 2-1.9 3.4-4.6 3.4-2 0-3.7-.8-4.7-2.1" stroke="#fff" strokeWidth="2.3" strokeLinecap="round" />
          <path d="M12.6 1.5 10.4 6h3.2l-2.2 4.5" stroke="#ffe14d" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span className="logo-text">
        <b>SaleScale</b>
        <small>{subtitle}</small>
      </span>
    </Link>
  )
}
