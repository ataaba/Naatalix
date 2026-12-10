import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useAdminAuthStore } from '@/store/adminAuthStore'
import AdminLayout from '@/components/AdminLayout'
import AdminLoginPage from '@/pages/AdminLoginPage'
import AdminDashboardPage from '@/pages/AdminDashboardPage'
import AdminCompaniesPage from '@/pages/AdminCompaniesPage'
import AdminCompanyDetailPage from '@/pages/AdminCompanyDetailPage'
import AdminStaffPage from '@/pages/AdminStaffPage'
import AdminPlansPage from '@/pages/AdminPlansPage'
import AdminTicketsPage from '@/pages/AdminTicketsPage'
import AdminAuditLogsPage from '@/pages/AdminAuditLogsPage'
import AdminIntegrationsPage from '@/pages/AdminIntegrationsPage'

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 60_000, retry: 1 } },
})

function RequireAdminAuth({ children }: { children: React.ReactNode }) {
  const token = useAdminAuthStore((s) => s.token)
  if (!token) return <Navigate to="/login" replace />
  return <>{children}</>
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<AdminLoginPage />} />

          <Route
            element={
              <RequireAdminAuth>
                <AdminLayout />
              </RequireAdminAuth>
            }
          >
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard"        element={<AdminDashboardPage />} />
            <Route path="/companies"        element={<AdminCompaniesPage />} />
            <Route path="/companies/:id"    element={<AdminCompanyDetailPage />} />
            <Route path="/staff"             element={<AdminStaffPage />} />
            <Route path="/plans"             element={<AdminPlansPage />} />
            <Route path="/tickets"           element={<AdminTicketsPage />} />
            <Route path="/audit-logs"        element={<AdminAuditLogsPage />} />
            <Route path="/integrations"      element={<AdminIntegrationsPage />} />
          </Route>

          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  )
}
