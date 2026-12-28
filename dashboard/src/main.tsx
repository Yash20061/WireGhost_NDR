import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Link, RouterProvider, createBrowserRouter } from 'react-router'
import { ApiError } from './lib/api'
import { RequireAuth } from './lib/auth'
import { AppShell } from './components/AppShell'
import { ToastProvider } from './components/Toast'
import { PageTitle } from './components/ui'
import { Alerts } from './pages/Alerts'
import { Audit } from './pages/Audit'
import { IncidentDetail } from './pages/IncidentDetail'
import { Incidents } from './pages/Incidents'
import { Login } from './pages/Login'
import { Overview } from './pages/Overview'
import './index.css'

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: (count, err) => !(err instanceof ApiError && [401, 403, 404].includes(err.status)) && count < 2,
      refetchOnWindowFocus: true,
    },
  },
})

const router = createBrowserRouter([
  { path: '/login', element: <Login /> },
  {
    element: <RequireAuth><AppShell /></RequireAuth>,
    children: [
      { index: true, element: <Overview /> },
      { path: 'incidents', element: <Incidents /> },
      { path: 'incidents/:code', element: <IncidentDetail /> },
      { path: 'alerts', element: <Alerts /> },
      { path: 'audit', element: <Audit /> },
      { path: '*', element: <PageTitle sub={<Link to="/">Back to the overview</Link>}>Page not found</PageTitle> },
    ],
  },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>
  </StrictMode>,
)
