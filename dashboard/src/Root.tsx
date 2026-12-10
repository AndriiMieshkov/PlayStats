import { lazy, Suspense } from 'react'
import App from './App'

// The admin panel is a separate chunk: dashboard visitors never download it
const AdminApp = lazy(() => import('./admin/AdminApp'))

/** /admin → admin panel, anything else → dashboard. */
export default function Root() {
  const isAdmin = window.location.pathname.replace(/\/+$/, '') === '/admin'
  return isAdmin ? (
    <Suspense fallback={null}>
      <AdminApp />
    </Suspense>
  ) : (
    <App />
  )
}
