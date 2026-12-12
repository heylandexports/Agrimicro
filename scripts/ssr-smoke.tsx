/**
 * Render smoke test (no browser needed).
 *
 * Renders every page component to a string with react-dom/server. Effects do not
 * run in SSR, so this does not exercise Firestore — but it does prove that every
 * page module, icon, chart wrapper and shared component imports cleanly and that
 * no component throws on its first render, which a typecheck cannot see.
 *
 * Run with: npm run smoke
 */
import type { ReactNode } from 'react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AppProvider } from '../src/context/AppContext'
import { Landing } from '../src/pages/auth/Landing'
import { Login } from '../src/pages/auth/Login'
import { Register } from '../src/pages/auth/Register'
import { ForgotPassword } from '../src/pages/auth/ForgotPassword'
import { VerifyBatch } from '../src/pages/public/VerifyBatch'
import { NotFound } from '../src/pages/NotFound'
import { Dashboard } from '../src/pages/dashboard/Dashboard'
import { MyFarm } from '../src/pages/farm/MyFarm'
import { Products } from '../src/pages/products/Products'
import { FairPrice } from '../src/pages/pricing/FairPrice'
import { Demand } from '../src/pages/demand/Demand'
import { Orders } from '../src/pages/orders/Orders'
import { Logistics } from '../src/pages/logistics/Logistics'
import { Weather } from '../src/pages/weather/Weather'
import { Community } from '../src/pages/community/Community'
import { Disaster } from '../src/pages/disaster/Disaster'
import { Emergency } from '../src/pages/emergency/Emergency'
import { Schemes } from '../src/pages/schemes/Schemes'
import { SchemeAI } from '../src/pages/schemes/SchemeAI'
import { Vouchers } from '../src/pages/vouchers/Vouchers'
import { Awareness } from '../src/pages/awareness/Awareness'
import { Assistant } from '../src/pages/assistant/Assistant'
import { Traceability } from '../src/pages/traceability/Traceability'
import { Analytics } from '../src/pages/analytics/Analytics'
import { Notifications } from '../src/pages/notifications/Notifications'
import { Profile } from '../src/pages/profile/Profile'
import { Settings } from '../src/pages/profile/Settings'
import { Admin } from '../src/pages/admin/Admin'
import { ExportRecords } from '../src/pages/data/ExportRecords'
import { ImportRecords } from '../src/pages/data/ImportRecords'
import { ReferenceLibrary } from '../src/components/admin/ReferenceLibrary'

const pages: Array<[string, ReactNode]> = [
  ['Landing', <Landing />],
  ['Login', <Login />],
  ['Register', <Register />],
  ['ForgotPassword', <ForgotPassword />],
  ['VerifyBatch', <VerifyBatch />],
  ['NotFound', <NotFound />],
  ['Dashboard', <Dashboard />],
  ['MyFarm', <MyFarm />],
  ['Products', <Products />],
  ['FairPrice', <FairPrice />],
  ['Demand', <Demand />],
  ['Orders', <Orders />],
  ['Logistics', <Logistics />],
  ['Weather', <Weather />],
  ['Community', <Community />],
  ['Disaster', <Disaster />],
  ['Emergency', <Emergency />],
  ['Schemes', <Schemes />],
  ['SchemeAI', <SchemeAI />],
  ['Vouchers', <Vouchers />],
  ['Awareness', <Awareness />],
  ['Assistant', <Assistant />],
  ['Traceability', <Traceability />],
  ['Analytics', <Analytics />],
  ['Notifications', <Notifications />],
  ['Profile', <Profile />],
  ['Settings', <Settings />],
  ['Admin', <Admin />],
  ['ExportRecords', <ExportRecords />],
  ['ImportRecords', <ImportRecords />],
  // The Admin console only renders its real UI for an admin session, which SSR
  // cannot produce, so its panels are rendered here directly instead.
  ['RefLibrary (empty)', <ReferenceLibrary results={null} seeding={false} onSeed={() => {}} />],
  [
    'RefLibrary (seeded)',
    <ReferenceLibrary
      results={[
        { collection: 'governmentSchemes', added: 12, skipped: 0 },
        { collection: 'vouchers', added: 6, skipped: 2 },
        { collection: 'awarenessArticles', added: 8, skipped: 0 },
      ]}
      seeding={false}
      onSeed={() => {}}
    />,
  ],
]

let failures = 0

for (const [name, element] of pages) {
  try {
    const html = renderToString(
      <MemoryRouter initialEntries={['/verify/AGB-TEST-1']}>
        <AppProvider>
          <Routes>
            <Route path="*" element={element} />
          </Routes>
        </AppProvider>
      </MemoryRouter>,
    )
    if (html.length < 120) throw new Error(`suspiciously small output (${html.length} bytes)`)
    console.log(`ok   ${name.padEnd(16)} ${String(html.length).padStart(7)} bytes`)
  } catch (error) {
    failures += 1
    console.error(`FAIL ${name}:`, error)
  }
}

if (failures > 0) {
  console.error(`\n${failures} of ${pages.length} pages failed to render.`)
  process.exit(1)
}

console.log(`\nAll ${pages.length} pages rendered without throwing.`)
