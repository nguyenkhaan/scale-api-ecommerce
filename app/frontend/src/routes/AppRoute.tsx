import { lazy, Suspense } from 'react'
import { Route, Routes } from 'react-router-dom'

import { FeedbackState } from '@/components/common'
import { CustomerShell } from '@/components/layout/CustomerShell'
import { RequireAuth } from '@/features/auth/components/RequireAuth'
import { RequireRole } from '@/features/auth/components/RequireRole'
import { AccountPage } from '@/features/auth/pages/AccountPage'
import { LoginPage } from '@/features/auth/pages/LoginPage'
import { RegisterPage } from '@/features/auth/pages/RegisterPage'
import { OrderDetailPage } from '@/features/bill/pages/OrderDetailPage'
import { OrdersPage } from '@/features/bill/pages/OrdersPage'
import { CartPage } from '@/features/cart/pages/CartPage'
import { ProductDetailPage } from '@/features/catalog/pages/ProductDetailPage'
import { ProductsPage } from '@/features/catalog/pages/ProductsPage'
import { FlashSaleDetailPage } from '@/features/flashsale/pages/FlashSaleDetailPage'
import { FlashSalesPage } from '@/features/flashsale/pages/FlashSalesPage'
import { HealthPage } from '@/features/health/pages/HealthPage'
import { HomePage } from '@/features/home/pages/HomePage'
import { NotFoundPage } from '@/features/home/pages/NotFoundPage'
import { NotificationsPage } from '@/features/notifications/pages/NotificationsPage'
import { PaymentPage } from '@/features/payment/pages/PaymentPage'

// Lazy-load admin and payment simulator routes so customer storefront initial bundle stays lean (R17).
const AdminShell = lazy(() => import('@/components/layout/AdminShell').then((m) => ({ default: m.AdminShell })))
const AdminPage = lazy(() => import('@/features/admin-flashsale/pages/AdminPage').then((m) => ({ default: m.AdminPage })))
const AdminProductsPage = lazy(() => import('@/features/catalog/pages/AdminProductsPage').then((m) => ({ default: m.AdminProductsPage })))
const AdminProductPage = lazy(() => import('@/features/catalog/pages/AdminProductPage').then((m) => ({ default: m.AdminProductPage })))
const AdminFlashSalePage = lazy(() => import('@/features/admin-flashsale/pages/AdminFlashSalePage').then((m) => ({ default: m.AdminFlashSalePage })))
const InventoryPage = lazy(() => import('@/features/inventory/InventoryPage').then((m) => ({ default: m.InventoryPage })))
const StorePage = lazy(() => import('@/features/admin-p1/StorePage').then((m) => ({ default: m.StorePage })))
const CategoriesPage = lazy(() => import('@/features/admin-p1/CategoriesPage').then((m) => ({ default: m.CategoriesPage })))
const AdminOrdersPage = lazy(() => import('@/features/admin-p1/OrdersPage').then((m) => ({ default: m.OrdersPage })))
const ReconciliationsPage = lazy(() => import('@/features/admin-p1/ReconciliationsPage').then((m) => ({ default: m.ReconciliationsPage })))
const PaymentSimulatorPage = lazy(() => import('@/features/payment/pages/PaymentSimulatorPage').then((m) => ({ default: m.PaymentSimulatorPage })))

const routeFallback = <FeedbackState kind="loading" title="Đang tải trang" message="Vui lòng chờ trong giây lát." />

export function AppRoute() {
  return (
    <Suspense fallback={routeFallback}>
      <Routes>
        <Route element={<CustomerShell />}>
          <Route index element={<HomePage />} />
          <Route path="flash-sales" element={<FlashSalesPage />} />
          <Route path="flash-sales/:campaignId" element={<FlashSaleDetailPage />} />
          <Route path="products" element={<ProductsPage />} />
          <Route path="products/:productId" element={<ProductDetailPage />} />
          <Route
            path="cart"
            element={
              <RequireAuth>
                <CartPage />
              </RequireAuth>
            }
          />
          <Route path="orders" element={<RequireAuth><OrdersPage /></RequireAuth>} />
          <Route path="notifications" element={<RequireAuth><NotificationsPage /></RequireAuth>} />
          <Route path="orders/:orderId" element={<RequireAuth><OrderDetailPage /></RequireAuth>} />
          <Route path="orders/:orderId/payment" element={<RequireAuth><PaymentPage /></RequireAuth>} />
          <Route
            path="account"
            element={
              <RequireAuth>
                <AccountPage />
              </RequireAuth>
            }
          />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="/health" element={<HealthPage />} />
        <Route path="admin" element={<RequireRole role="admin"><AdminShell /></RequireRole>}>
          <Route index element={<AdminPage />} />
          <Route path="products" element={<AdminProductsPage />} />
          <Route path="inventory" element={<InventoryPage />} />
          <Route path="products/:productId" element={<AdminProductPage />} />
          <Route path="flash-sales" element={<AdminFlashSalePage />} />
          <Route path="store" element={<StorePage />} />
          <Route path="categories" element={<CategoriesPage />} />
          <Route path="orders" element={<AdminOrdersPage />} />
          <Route path="reconciliations" element={<ReconciliationsPage />} />
          <Route path="payment-simulator" element={<PaymentSimulatorPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  )
}
