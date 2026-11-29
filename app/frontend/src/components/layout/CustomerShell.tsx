import { Outlet } from 'react-router-dom'

import { CustomerHeader } from './CustomerHeader'
import { SiteFooter } from './SiteFooter'

export function CustomerShell() {
  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg)] text-[var(--ink)]">
      <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:rounded focus:bg-white focus:px-3 focus:py-2">Bỏ qua tới nội dung chính</a>
      <CustomerHeader />
      <main id="main-content" className="ss-container site-main site-main-pad w-full flex-1">
        <Outlet />
      </main>
      <SiteFooter />
    </div>
  )
}
