import { Navigate, Route, Routes } from 'react-router-dom'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import Login from './auth/Login.jsx'
import MailingApp from './mailing/MailingApp.jsx'
import GoldCaller from './gold/GoldCaller.jsx'
import AdminApp from './admin/AdminApp.jsx'
import ProspectApp from './prospect/ProspectApp.jsx'

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/mailing" element={<ProtectedRoute role="mail"><MailingApp /></ProtectedRoute>} />
      <Route path="/gold" element={<ProtectedRoute role="gold"><GoldCaller /></ProtectedRoute>} />
      <Route path="/admin/*" element={<ProtectedRoute role="admin"><AdminApp /></ProtectedRoute>} />
      <Route path="/prospect" element={<ProtectedRoute role="prospect"><ProspectApp /></ProtectedRoute>} />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  )
}