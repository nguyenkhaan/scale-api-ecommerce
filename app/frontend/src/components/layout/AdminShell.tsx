import { useState } from 'react'
import { Outlet, useNavigate } from 'react-router-dom'
import { AdminHeader } from './AdminHeader'
import { AdminSidebar } from './AdminSidebar'
import { useAuth } from '@/features/auth/auth.hook'

export function AdminShell() {
  const { state, logout } = useAuth()
  const navigate = useNavigate()
  const [logoutFailed, setLogoutFailed] = useState(false)

  if (state.status !== 'authenticated') return <Outlet />

  async function handleLogout() {
    setLogoutFailed(false)
    try {
      await logout()
      navigate('/', { replace: true })
    } catch {
      setLogoutFailed(true)
    }
  }

  return (
    <div className="admin text-[var(--ink)]">
      <AdminSidebar />
      <div>
        <AdminHeader user={state.user} onLogout={() => void handleLogout()} />
        {logoutFailed && <p role="alert" className="notice notice-danger m-0 rounded-none">Đăng xuất chưa thành công. Vui lòng thử lại.</p>}
        <main id="admin-main-content" className="admin-body">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
