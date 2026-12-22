import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import Logo from '../components/Logo.jsx'
import { homeFor, useAuth } from '../context/AuthContext.jsx'

export default function Login() {
  const { user, login, loading } = useAuth()
  const nav = useNavigate()
  const [email, setEmail] = useState('')
  const [pass, setPass] = useState('')
  const [show, setShow] = useState(false)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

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
    <section className="login">
      <div className="brand">
        <Logo w={168} h={130} className="big" />
        <b>MPiarakandro Concept</b>
        <h1>Chaque appel et chaque message, au même endroit.</h1>
        <p>Une seule connexion pour la plateforme : Agent Mailing, Gold Caller et Administration.</p>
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