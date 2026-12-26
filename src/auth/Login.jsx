import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import Logo from '../components/Logo.jsx'
import { homeFor, useAuth } from '../context/AuthContext.jsx'
import { getTheme, setTheme } from '../theme.js'
import './Login.css'

const SLOGAN = 'Chaque appel et chaque message, au même endroit.'

export default function Login() {
  const { user, login, loading } = useAuth()
  const nav = useNavigate()
  const [email, setEmail] = useState('')
  const [pass, setPass] = useState('')
  const [show, setShow] = useState(false)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [light, setLight] = useState(() => {
    const t = getTheme()
    return t === 'light' || (t !== 'dark' && window.matchMedia('(prefers-color-scheme: light)').matches)
  })
  const toggleMode = () => { setTheme(light ? 'dark' : 'light'); setLight(!light) }

  if (loading) return <div style={{ padding: 40, textAlign: 'center' }}>Chargement…</div>
  if (user) return <Navigate to={homeFor(user.role)} replace />

  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setMsg('')
    try {
      const u = await login(email, pass)
      nav(homeFor(u.role), { replace: true })
    } catch (err) {
      setMsg(err.message || 'Connexion impossible.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={'login' + (light ? ' light' : '')}>
      <button type="button" className="mode" onClick={toggleMode}>
        {light ? '🌙 Mode sombre' : '☀️ Mode clair'}
      </button>
      <div className="brand">
        <Logo w={168} h={130} className="big" />
        <b>MPiarakandro Concept</b>
        <h1 className="anim" aria-label={SLOGAN}>
          {SLOGAN.split(' ').map((word, i) => (
            <span key={i} aria-hidden="true" style={{ animationDelay: i * 0.15 + 's' }}>{word}&nbsp;</span>
          ))}
        </h1>
      </div>
      <form className="lform" onSubmit={submit}>
        <h2>Connexion</h2>
        <label>Adresse e-mail
          <input
            type="email"
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            disabled={busy}
            placeholder="prenom@mpiarakandro.local"
          />
        </label>
        <label>Mot de passe
          <span className="pw">
            <input
              type={show ? 'text' : 'password'}
              autoComplete="current-password"
              value={pass}
              onChange={(e) => setPass(e.target.value)}
              required
              disabled={busy}
              placeholder="••••••••"
            />
            <button
              type="button"
              onClick={() => setShow(!show)}
              aria-label={show ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
              disabled={busy}
            >
              {show ? 'Masquer' : 'Afficher'}
            </button>
          </span>
        </label>
        <button className="dk" type="submit" disabled={busy}>
          {busy ? 'Connexion…' : 'Se connecter'}
        </button>
        {msg && <div className="err" role="alert">{msg}</div>}
      </form>
    </section>
  )
}