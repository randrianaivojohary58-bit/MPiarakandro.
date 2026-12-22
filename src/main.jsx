import React from 'react'
import { createRoot } from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import { ToastProvider } from './components/Toast.jsx'
import { applyTheme } from './theme.js'
import './styles/global.css'
import './styles/mailing.css'
import './styles/gold.css'
import './styles/admin.css'

applyTheme()

createRoot(document.getElementById('root')).render(
  <HashRouter>
    <AuthProvider>
      <ToastProvider>
        <App />
      </ToastProvider>
    </AuthProvider>
  </HashRouter>
)
