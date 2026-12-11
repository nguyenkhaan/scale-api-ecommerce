import { Navigate, Route, Routes } from 'react-router-dom'

import { RequireAuth } from '@/features/auth/components/RequireAuth'
import { AccountPage } from '@/features/auth/pages/AccountPage'
import { LoginPage } from '@/features/auth/pages/LoginPage'
import { RegisterPage } from '@/features/auth/pages/RegisterPage'
import { ProductsPage } from '@/features/catalog/pages/ProductsPage'
import { ProductDetailPage } from '@/features/catalog/pages/ProductDetailPage'
import { AdminProductsPage } from '@/features/catalog/pages/AdminProductsPage'
import { AdminProductPage } from '@/features/catalog/pages/AdminProductPage'
import { CartPage } from '@/features/cart/pages/CartPage'
import { RequireRole } from '@/features/auth/components/RequireRole'
import { AdminFlashSalePage } from '@/features/admin-flashsale/pages/AdminFlashSalePage'
import { AdminPage } from '@/features/admin-flashsale/pages/AdminPage'
import { FlashSaleDetailPage } from '@/features/flashsale/pages/FlashSaleDetailPage'
import { FlashSalesPage } from '@/features/flashsale/pages/FlashSalesPage'
import { HealthPage } from '@/features/health/pages/HealthPage'
import { HomePage } from '@/features/home/pages/HomePage'
import { OrderDetailPage } from '@/features/bill/pages/OrderDetailPage'
import { OrdersPage } from '@/features/bill/pages/OrdersPage'
import { PaymentPage } from '@/features/payment/pages/PaymentPage'
import { PaymentSimulatorPage } from '@/features/payment/pages/PaymentSimulatorPage'
import { AdminShell, CustomerShell } from '@/components/layout'
import { StorePage } from '@/features/admin-p1/StorePage'
import { CategoriesPage } from '@/features/admin-p1/CategoriesPage'
import { OrdersPage as AdminOrdersPage } from '@/features/admin-p1/OrdersPage'
import { ReconciliationsPage } from '@/features/admin-p1/ReconciliationsPage'
import { NotificationsPage } from '@/features/notifications/pages/NotificationsPage'
import { InventoryPage } from '@/features/inventory/InventoryPage'

export function AppRoute() {
  return (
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
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
