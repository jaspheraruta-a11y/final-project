import { Suspense, lazy } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './AuthContext.jsx'
import ProtectedRoute from './ProtectedRoute.jsx'
import PublicEntryRoute from './PublicEntryRoute.jsx'
import Layout from './Layout.jsx'

const LandingPage = lazy(() => import('./LandingPage.jsx'))
const LoginPage = lazy(() => import('./LoginPage.jsx'))
const RegisterPage = lazy(() => import('./RegisterPage.jsx'))
const UserDashboard = lazy(() => import('./UserDashboard.jsx'))
const SubmitIncident = lazy(() => import('./SubmitIncident.jsx'))
const MyIncidents = lazy(() => import('./MyIncidents.jsx'))
const EditIncident = lazy(() => import('./EditIncident.jsx'))
const UserIncidentDetail = lazy(() => import('./UserIncidentDetail.jsx'))
const AdminDashboard = lazy(() => import('./AdminDashboard.jsx'))
const AdminArchive = lazy(() => import('./AdminArchive.jsx'))
const AdminIncidents = lazy(() => import('./AdminIncidents.jsx'))
const AdminPendingIncidents = lazy(() => import('./AdminPendingIncidents.jsx'))
const AdminResolvedIncidents = lazy(() => import('./AdminResolvedIncidents.jsx'))
const AdminIncidentDetail = lazy(() => import('./AdminIncidentDetail.jsx'))
const AdminInventory = lazy(() => import('./AdminInventory.jsx'))
const AdminUsers = lazy(() => import('./AdminUsers.jsx'))
const AdminIncidentMap = lazy(() => import('./AdminIncidentMap.jsx'))
const ProfilePage = lazy(() => import('./ProfilePage.jsx'))
const SettingsPage = lazy(() => import('./SettingsPage.jsx'))

function RouteFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center px-6">
      <div className="card w-full max-w-md p-6 text-center">
        <p className="text-xs uppercase tracking-[0.24em] text-slate-400">Loading</p>
        <h1 className="mt-3 text-2xl font-bold text-white">Preparing your workspace</h1>
        <p className="mt-2 text-sm leading-6 text-slate-300">
          Fetching the next screen so the app stays fast on first load.
        </p>
      </div>
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<PublicEntryRoute><LandingPage /></PublicEntryRoute>} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            <Route element={<ProtectedRoute allowPending><Layout /></ProtectedRoute>}>
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/settings" element={<SettingsPage />} />
            </Route>

            <Route element={<ProtectedRoute role="user"><Layout /></ProtectedRoute>}>
              <Route path="/dashboard" element={<UserDashboard />} />
              <Route path="/submit" element={<SubmitIncident />} />
              <Route path="/my-incidents" element={<MyIncidents />} />
              <Route path="/my-incidents/:id" element={<UserIncidentDetail />} />
              <Route path="/edit-incident/:id" element={<EditIncident />} />
            </Route>

            <Route element={<ProtectedRoute role={['admin', 'officer']}><Layout /></ProtectedRoute>}>
              <Route path="/admin" element={<AdminDashboard />} />
              <Route element={<ProtectedRoute role={['admin', 'officer']} permission="can_manage_incidents" />}>
                <Route path="/admin/incidents" element={<AdminIncidents />} />
                <Route path="/admin/incidents/pending" element={<AdminPendingIncidents />} />
                <Route path="/admin/incidents/resolved" element={<AdminResolvedIncidents />} />
                <Route path="/admin/archive" element={<AdminArchive />} />
                <Route path="/admin/incidents/:id" element={<AdminIncidentDetail />} />
              </Route>
              <Route element={<ProtectedRoute role={['admin', 'officer']} permission="can_manage_incident_map" />}>
                <Route path="/admin/map" element={<AdminIncidentMap />} />
              </Route>
              <Route element={<ProtectedRoute role={['admin', 'officer']} permission="can_export_reports" />}>
                <Route path="/admin/inventory" element={<AdminInventory />} />
              </Route>
            </Route>

            <Route element={<ProtectedRoute role={['admin', 'officer']} permission="can_view_users"><Layout /></ProtectedRoute>}>
              <Route path="/admin/users" element={<AdminUsers />} />
            </Route>

            <Route element={<ProtectedRoute role="admin"><Layout /></ProtectedRoute>}>
              <Route path="/admin/settings" element={<SettingsPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </AuthProvider>
  )
}
