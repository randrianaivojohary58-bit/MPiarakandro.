import { useState } from 'react'
import { Navigate, NavLink, Route, Routes } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { toggleTheme } from '../theme.js'
import Logo from '../components/Logo.jsx'
import LogoutModal from '../components/LogoutModal.jsx'
import Dashboard from './Dashboard.jsx'
import Agents from './Agents.jsx'
import Teams from './Teams.jsx'
import Activity from './Activity.jsx'
import Settings from './Settings.jsx'

const NAV = [
  ['dashboard', 'Tableau de bord', '▦'],
  ['agents', 'Gestion des agents', '♙'],
  ['teams', 'Gestion des équipes', '♧'],
  ['activity', 'Activité des agents', '◔'],
  ['settings', 'Paramètres', '⚙'],
]

export default function AdminApp() {
  const { user, logout } = useAuth()
  const [askLogout, setAskLogout] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const [open, setOpen] = useState(false)
  const initial = user.name.replace(/^(M\.|Mme)\s+/, '')[0].toUpperCase()

  return (
    <div className="appw">
      {askLogout && <LogoutModal onClose={() => setAskLogout(false)} onConfirm={logout} />}
      <main className={'admin-layout' + (collapsed ? ' collapsed' : '') + (open ? ' open' : '')}>
        <button className="admin-overlay" aria-label="Fermer le menu" onClick={() => setOpen(false)} />
        <aside className="admin-sidebar">
          <div className="admin-brand">
            <Logo w={44} h={34} />
            <div className="txt"><strong>CALL CENTER</strong><small>MANAGER</small></div>
            <button className="collapse" aria-label="Replier le menu" onClick={() => setCollapsed(!collapsed)}>{collapsed ? '»' : '«'}</button>
          </div>
          <div className="admin-user">
            <div className="admin-avatar">{initial}</div>
            <div className="txt"><strong>{user.name}</strong><span>Administrateur</span></div>
          </div>
          <div className="admin-nav-label txt">ESPACE ADMINISTRATION</div>
          <nav className="admin-nav">
            {NAV.map(([to, label, icon]) => (
              <NavLink key={to} to={to} onClick={() => setOpen(false)} className={({ isActive }) => (isActive ? 'on' : '')}>
                <span>{icon}</span><span className="txt">{label}</span>
              </NavLink>
            ))}
          </nav>
          <div className="admin-bottom">
            <button onClick={toggleTheme}><span>☾</span><span className="txt">Changer de thème</span></button>
            <button onClick={() => setAskLogout(true)}><span>↪</span><span className="txt">Se déconnecter</span></button>
          </div>
        </aside>
        <section className="admin-content">
          <button className="admin-burger" aria-label="Ouvrir le menu" onClick={() => setOpen(true)}>☰</button>
          <Routes>
            <Route index element={<Navigate to="dashboard" replace />} />
            <Route path="dashboard" element={<Dashboard />} />
            <Route path="agents" element={<Agents />} />
            <Route path="teams" element={<Teams />} />
            <Route path="activity" element={<Activity />} />
            <Route path="settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="dashboard" replace />} />
          </Routes>
        </section>
      </main>
    </div>
  )
}