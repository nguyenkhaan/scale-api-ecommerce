import { useEffect, useId, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'

import { Icon } from '@/components/common/Icon'

import { roleLabels, useAuth } from '../auth.hook'
import type { AuthState } from '../auth.type'

type AuthNavViewProps = {
  state: AuthState
  onLogout: () => void
  logoutFailed?: boolean
}

/** Header account control: sign-in links for guests, an account disclosure menu for signed-in users. */
export function AuthNavView({ state, onLogout, logoutFailed = false }: AuthNavViewProps) {
  // The menu remembers the page it was opened on, so navigating anywhere closes it without an effect.
  const { pathname } = useLocation()
  const [openOn, setOpenOn] = useState<string | null>(null)
  const open = openOn === pathname
  const toggle = () => setOpenOn(open ? null : pathname)
  const menuId = useId()
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !rootRef.current?.contains(event.target as Node)) setOpenOn(null)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', close)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', close)
    }
  }, [open])

  if (state.status === 'loading') return <span className="header-action" aria-hidden="true"><Icon name="user" /></span>

  if (state.status === 'anonymous') {
    return (
      <>
        <Link className="header-action" to="/login"><Icon name="user" /><span className="label">Đăng nhập</span></Link>
        <Link className="header-action max-sm:hidden" to="/register"><span className="label">Đăng ký</span></Link>
      </>
    )
  }

  const { user } = state
  return (
    <div className="account-menu" ref={rootRef}>
      <button type="button" className="header-action" aria-expanded={open} aria-controls={menuId} onClick={toggle}>
        <Icon name="user" />
        <span className="label">{user.email.split('@')[0]}</span>
        <span className="sr-only">, mở menu tài khoản</span>
      </button>
      {open && (
        <div className="account-pop" id={menuId}>
          <p className="who m-0"><b>{user.email}</b>{roleLabels[user.role]}</p>
          <Link to="/account"><Icon name="user" className="icon-sm" />Tài khoản của tôi</Link>
          <Link to="/orders"><Icon name="orders" className="icon-sm" />Đơn hàng của tôi</Link>
          {user.role === 'admin' && <Link to="/admin"><Icon name="ext" />Trang quản trị</Link>}
          <button type="button" className="danger" onClick={onLogout}><Icon name="logout" />Đăng xuất</button>
        </div>
      )}
      {logoutFailed && <p role="alert" className="account-pop m-0 text-[var(--danger)]">Đăng xuất chưa thành công. Vui lòng thử lại.</p>}
    </div>
  )
}

export function AuthNav() {
  const { state, logout } = useAuth()
  const navigate = useNavigate()
  const [logoutFailed, setLogoutFailed] = useState(false)

  const handleLogout = async () => {
    setLogoutFailed(false)
    try {
      await logout()
      navigate('/', { replace: true })
    } catch {
      setLogoutFailed(true)
    }
  }

  return <AuthNavView state={state} onLogout={() => void handleLogout()} logoutFailed={logoutFailed} />
}
