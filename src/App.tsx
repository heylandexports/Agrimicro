import type { ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { Sprout } from 'lucide-react'
import { useApp } from './context/AppContext'
import { AppLayout } from './components/layout/AppLayout'
import { Landing } from './pages/auth/Landing'
import { Login } from './pages/auth/Login'
import { Register } from './pages/auth/Register'
import { ForgotPassword } from './pages/auth/ForgotPassword'
import { VerifyBatch } from './pages/public/VerifyBatch'
import { NotFound } from './pages/NotFound'
import { Dashboard } from './pages/dashboard/Dashboard'
import { MyFarm } from './pages/farm/MyFarm'
import { Products } from './pages/products/Products'
import { FairPrice } from './pages/pricing/FairPrice'
import { Demand } from './pages/demand/Demand'
import { Orders } from './pages/orders/Orders'
import { Logistics } from './pages/logistics/Logistics'
import { Weather } from './pages/weather/Weather'
import { Community } from './pages/community/Community'
import { Disaster } from './pages/disaster/Disaster'
import { Emergency } from './pages/emergency/Emergency'
import { Schemes } from './pages/schemes/Schemes'
import { SchemeAI } from './pages/schemes/SchemeAI'
import { Vouchers } from './pages/vouchers/Vouchers'
import { Awareness } from './pages/awareness/Awareness'
import { Assistant } from './pages/assistant/Assistant'
import { Traceability } from './pages/traceability/Traceability'
import { Analytics } from './pages/analytics/Analytics'
import { Notifications } from './pages/notifications/Notifications'
import { Profile } from './pages/profile/Profile'
import { Settings } from './pages/profile/Settings'
import { Admin } from './pages/admin/Admin'
import { ExportRecords } from './pages/data/ExportRecords'
import { ImportRecords } from './pages/data/ImportRecords'

function Splash() {
  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'grid',
        placeItems: 'center',
        background: 'var(--color-canvas)',
        padding: '1.5rem',
      }}
      role="status"
      aria-live="polite"
    >
      <div style={{ textAlign: 'center' }}>
        <span
          aria-hidden
          style={{
            width: 56,
            height: 56,
            borderRadius: 16,
            margin: '0 auto 0.75rem',
            display: 'grid',
            placeItems: 'center',
            background: 'var(--color-deep)',
            color: 'var(--color-accent)',
          }}
        >
          <Sprout size={28} />
        </span>
        <p style={{ margin: 0, fontWeight: 800, fontSize: '1.05rem' }}>AgriGrow</p>
        <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--color-muted)' }}>
          Opening your farmer portal…
        </p>
      </div>
    </div>
  )
}

/** Blocks the app area until a session exists, remembering where the farmer was going. */
function RequireAuth({ children }: { children: ReactNode }) {
  const { uid, ready } = useApp()
  const location = useLocation()
  if (!ready) return <Splash />
  if (!uid) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  return <>{children}</>
}

/** Sign-in and registration are pointless once a session exists. */
function GuestOnly({ children }: { children: ReactNode }) {
  const { uid, ready } = useApp()
  if (!ready) return <Splash />
  if (uid) return <Navigate to="/app" replace />
  return <>{children}</>
}

export default function App() {
  const { ready } = useApp()
  if (!ready) return <Splash />

  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route
        path="/login"
        element={
          <GuestOnly>
            <Login />
          </GuestOnly>
        }
      />
      <Route
        path="/register"
        element={
          <GuestOnly>
            <Register />
          </GuestOnly>
        }
      />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/verify/:batchCode" element={<VerifyBatch />} />

      <Route
        path="/app"
        element={
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        }
      >
        <Route index element={<Dashboard />} />
        <Route path="farm" element={<MyFarm />} />
        <Route path="products" element={<Products />} />
        <Route path="fair-price" element={<FairPrice />} />
        <Route path="demand" element={<Demand />} />
        <Route path="orders" element={<Orders />} />
        <Route path="export" element={<ExportRecords />} />
        <Route path="import" element={<ImportRecords />} />
        <Route path="logistics" element={<Logistics />} />
        <Route path="weather" element={<Weather />} />
        <Route path="community" element={<Community />} />
        <Route path="disaster" element={<Disaster />} />
        <Route path="emergency" element={<Emergency />} />
        <Route path="schemes" element={<Schemes />} />
        <Route path="scheme-ai" element={<SchemeAI />} />
        <Route path="vouchers" element={<Vouchers />} />
        <Route path="awareness" element={<Awareness />} />
        <Route path="assistant" element={<Assistant />} />
        <Route path="traceability" element={<Traceability />} />
        <Route path="analytics" element={<Analytics />} />
        <Route path="notifications" element={<Notifications />} />
        <Route path="profile" element={<Profile />} />
        <Route path="settings" element={<Settings />} />
        <Route path="admin" element={<Admin />} />
        <Route path="*" element={<NotFound />} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  )
}
