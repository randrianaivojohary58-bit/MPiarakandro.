import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient.js'

const AuthCtx = createContext(null)

const ROLE_MAP = {
  MAILING_AGENT: 'mail',
  GOLD_CALLER: 'gold',
  ADMIN: 'admin',
}

export const homeFor = (role) => {
  if (role === 'mail' || role === 'MAILING_AGENT') return '/mailing'
  if (role === 'gold' || role === 'GOLD_CALLER') return '/gold'
  return '/admin'
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  // Charge le profil agent depuis la table agents
  const loadProfile = async (authUser) => {
    if (!authUser) { setUser(null); return }
    const { data, error } = await supabase
      .from('agents')
      .select('name, role, email, team_id, active')
      .eq('user_id', authUser.id)
      .single()

    if (error || !data) {
      console.error('Profil agent introuvable:', error?.message)
      setUser(null)
      return
    }
    if (!data.active) {
      await supabase.auth.signOut()
      setUser(null)
      return
    }
    setUser({
      id: authUser.id,
      email: data.email,
      name: data.name,
      role: ROLE_MAP[data.role] || 'mail', // 'mail' | 'gold' | 'admin'
      roleRaw: data.role,
      teamId: data.team_id,
    })
  }

  // Au démarrage : récupère la session existante
  useEffect(() => {
    let mounted = true
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!mounted) return
      loadProfile(session?.user ?? null).finally(() => mounted && setLoading(false))
    })
    // Écoute les changements de session (login, logout, refresh)
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      loadProfile(session?.user ?? null)
    })
    return () => { mounted = false; subscription.unsubscribe() }
  }, [])

  const login = async (email, password) => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: String(email).trim().toLowerCase(),
      password,
    })
    if (error) throw new Error('E-mail ou mot de passe incorrect.')

    // Récupère le profil pour connaître le rôle
    const { data: profile, error: pErr } = await supabase
      .from('agents')
      .select('name, role, email, team_id, active')
      .eq('user_id', data.user.id)
      .single()
    if (pErr || !profile) throw new Error('Profil agent introuvable. Contactez l’administrateur.')
    if (!profile.active) {
      await supabase.auth.signOut()
      throw new Error('Ce compte est désactivé.')
    }

    const u = {
      id: data.user.id,
      email: profile.email,
      name: profile.name,
      role: ROLE_MAP[profile.role] || 'mail',
      roleRaw: profile.role,
      teamId: profile.team_id,
    }
    setUser(u)
    return u
  }

  const logout = async () => {
    await supabase.auth.signOut()
    setUser(null)
  }

  return (
    <AuthCtx.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthCtx.Provider>
  )
}

export const useAuth = () => {
  const ctx = useContext(AuthCtx)
  if (!ctx) throw new Error('useAuth doit être utilisé dans AuthProvider')
  return ctx
}