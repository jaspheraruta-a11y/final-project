import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider } from './AuthContext.jsx'
import LandingPage from './LandingPage.jsx'
import ProtectedRoute from './ProtectedRoute.jsx'
import PublicEntryRoute from './PublicEntryRoute.jsx'
import Layout from './Layout.jsx'
import LoginPage from './LoginPage.jsx'
import RegisterPage from './RegisterPage.jsx'
import UserDashboard from './UserDashboard.jsx'
import SubmitIncident from './SubmitIncident.jsx'
import MyIncidents from './MyIncidents.jsx'
import EditIncident from './EditIncident.jsx'
import UserIncidentDetail from './UserIncidentDetail.jsx'
import AdminDashboard from './AdminDashboard.jsx'
import AdminArchive from './AdminArchive.jsx'
import AdminIncidents from './AdminIncidents.jsx'
import AdminPendingIncidents from './AdminPendingIncidents.jsx'
import AdminResolvedIncidents from './AdminResolvedIncidents.jsx'
import AdminIncidentDetail from './AdminIncidentDetail.jsx'
import AdminInventory from './AdminInventory.jsx'
import AdminUsers from './AdminUsers.jsx'
import AdminIncidentMap from './AdminIncidentMap.jsx'
import ProfilePage from './ProfilePage.jsx'
import SettingsPage from './SettingsPage.jsx'

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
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
      </BrowserRouter>
    </AuthProvider>
  )
}
