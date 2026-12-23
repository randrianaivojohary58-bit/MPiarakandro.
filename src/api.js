/* Couche d'accès aux données via Supabase. */

import { createClient } from '@supabase/supabase-js'
import { supabase } from './lib/supabaseClient.js'

/* ---------- Authentification ---------- */

export async function apiLogin(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: String(email).trim().toLowerCase(),
    password,
  })
  if (error) throw new Error('E-mail ou mot de passe incorrect.')
  return { id: data.user.id, email: data.user.email }
}

export async function apiLogout() {
  const { error } = await supabase.auth.signOut()
  if (error) throw error
}

/* ---------- Équipes ---------- */

export async function listTeams() {
  const { data, error } = await supabase
    .from('teams')
    .select('*, agents(role)')
    .order('id')
  if (error) throw error
  return data.map((t) => ({
    id: t.id, name: t.name, code: t.code, active: t.active,
    mailing: t.agents.filter((a) => a.role === 'MAILING_AGENT').length,
    gold: t.agents.filter((a) => a.role === 'GOLD_CALLER').length,
  }))
}

export async function addTeam({ name, code }) {
  const { error } = await supabase.from('teams').insert({ name, code, active: true })
  if (error) {
    if (error.code === '23505') throw new Error('Ce code d’équipe existe déjà.')
    throw error
  }
}

export async function toggleTeam(id) {
  const { data, error } = await supabase.from('teams').select('active').eq('id', id).single()
  if (error) throw error
  const { error: e2 } = await supabase.from('teams').update({ active: !data.active }).eq('id', id)
  if (e2) throw e2
}

/* ---------- Agents ---------- */

export async function listAgents() {
  const { data, error } = await supabase.from('agents').select('*, teams(name)').order('id')
  if (error) throw error
  return data.map((a) => ({
    id: a.id, user_id: a.user_id, name: a.name, email: a.email, role: a.role,
    teamId: a.team_id, teamName: a.teams?.name || 'Non affecté', active: a.active,
  }))
}

export async function addAgent({ name, email, role, teamId }) {
  const mail = String(email).trim().toLowerCase()
  const password = 'Mp-' + crypto.randomUUID().slice(0, 10)
  // Client séparé : sinon l'inscription remplace la session de l'admin
  const tmp = createClient(supabase.supabaseUrl, supabase.supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false, storageKey: 'tmp-signup' },
  })
  const { data: auth, error: authErr } = await tmp.auth.signUp({ email: mail, password, options: { data: { name } } })
  if (authErr) throw authErr
  const { error } = await supabase.from('agents').insert({
    user_id: auth.user.id, name, email: mail, role, team_id: teamId, active: true,
  })
  if (error) throw error
  return password
}

export async function toggleAgent(id) {
  const { data, error } = await supabase.from('agents').select('active').eq('id', id).single()
  if (error) throw error
  const { error: e2 } = await supabase.from('agents').update({ active: !data.active }).eq('id', id)
  if (e2) throw e2
}

/* ---------- Chat entre agents ---------- */

export async function listColleagues(role) {
  const { data, error } = await supabase
    .from('agents')
    .select('id, user_id, name, email, role, team_id, active')
    .eq('active', true)
    .eq('role', role)
  if (error) throw error
  return data
}

export async function sendAgentMessage(senderId, receiverId, content) {
  const { error } = await supabase.from('agent_messages').insert({ sender_id: senderId, receiver_id: receiverId, content })
  if (error) throw error
}

export async function listAgentMessages(userId, colleagueId) {
  const { data, error } = await supabase
    .from('agent_messages')
    .select('*')
    .or(`and(sender_id.eq.${userId},receiver_id.eq.${colleagueId}),and(sender_id.eq.${colleagueId},receiver_id.eq.${userId})`)
    .order('created_at', { ascending: true })
  if (error) throw error
  return data
}

export async function markMessagesRead(userId, senderId) {
  const { error } = await supabase
    .from('agent_messages')
    .update({ read_at: new Date().toISOString() })
    .eq('receiver_id', userId).eq('sender_id', senderId).is('read_at', null)
  if (error) throw error
}

/** Tous les messages entre agents (admin / Dashboard). */
export async function listAllAgentMessages(limit = 500) {
  const { data, error } = await supabase
    .from('agent_messages')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return data
}

/* ---------- Prospects ---------- */

/** Liste des comptes prospects réels (rôle PROSPECT dans agents). */
export async function listProspects() {
  const { data, error } = await supabase
    .from('agents')
    .select('user_id, name, email, active')
    .eq('role', 'PROSPECT')
    .eq('active', true)
  if (error) throw error
  return data
}

/* ---------- Prospects partagés ---------- */

export async function listSharedProspects() {
  const { data, error } = await supabase
    .from('shared_prospects_with_agent')
    .select('*')
    .order('created_at', { ascending: false })
  if (error) throw error
  return data
}

/** Tous les prospects partagés, sans jointure (brut). */
export async function listAllSharedProspects(limit = 500) {
  const { data, error } = await supabase
    .from('shared_prospects')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return data
}

export async function addSharedProspect({ name, title, lang, trait, t0 }) {
  const { data: u } = await supabase.auth.getUser()
  const { data, error } = await supabase
    .from('shared_prospects')
    .insert({ name, title, lang: lang || 'fr', trait, t0: t0 || 5, created_by: u.user.id })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function updateSharedProspect(id, patch) {
  const { error } = await supabase.from('shared_prospects').update(patch).eq('id', id)
  if (error) throw error
}

/* ---------- Commentaires du live ---------- */

export async function listLiveComments() {
  const { data, error } = await supabase
    .from('live_comments_with_agent')
    .select('*')
    .order('created_at', { ascending: true })
    .limit(100)
  if (error) throw error
  return data
}

/** Tous les commentaires live, brut (admin / Dashboard). */
export async function listAllLiveComments(limit = 500) {
  const { data, error } = await supabase
    .from('live_comments')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return data
}

export async function addLiveComment(userId, content) {
  const { error } = await supabase.from('live_comments').insert({ user_id: userId, content })
  if (error) throw error
}

/* ---------- Appels entre agents ---------- */

export async function startAgentCall(callerId, receiverId) {
  const { data, error } = await supabase
    .from('agent_calls')
    .insert({ caller_id: callerId, receiver_id: receiverId, status: 'ringing' })
    .select()
    .single()
  if (error) throw error
  return data
}

export async function updateAgentCall(id, status) {
  const { error } = await supabase.from('agent_calls').update({ status }).eq('id', id)
  if (error) throw error
}

/** Tous les appels entre agents (admin / Dashboard). */
export async function listAllAgentCalls(limit = 500) {
  const { data, error } = await supabase
    .from('agent_calls')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return data
}

/* ---------- Statistiques agrégées (Dashboard) ---------- */

/**
 * Récupère en une fois les compteurs utiles au Dashboard :
 * nombre d'agents actifs, équipes, messages, appels, prospects partagés,
 * commentaires live, ventes (si table dédiée) — tout depuis Supabase.
 */
export async function getDashboardStats() {
  const [
    agentsRes, teamsRes, msgsRes, callsRes, prospectsRes, liveRes,
  ] = await Promise.all([
    supabase.from('agents').select('id, role, active', { count: 'exact' }),
    supabase.from('teams').select('id, active', { count: 'exact' }),
    supabase.from('agent_messages').select('id', { count: 'exact', head: true }),
    supabase.from('agent_calls').select('id, status', { count: 'exact' }),
    supabase.from('shared_prospects').select('id, status', { count: 'exact' }),
    supabase.from('live_comments').select('id', { count: 'exact', head: true }),
  ])
  if (agentsRes.error) throw agentsRes.error
  if (teamsRes.error) throw teamsRes.error
  if (msgsRes.error) throw msgsRes.error
  if (callsRes.error) throw callsRes.error
  if (prospectsRes.error) throw prospectsRes.error
  if (liveRes.error) throw liveRes.error

  const agents = agentsRes.data || []
  const teams = teamsRes.data || []
  const calls = callsRes.data || []
  const prospects = prospectsRes.data || []

  return {
    agents: {
      total: agents.length,
      active: agents.filter((a) => a.active).length,
      mailing: agents.filter((a) => a.role === 'MAILING_AGENT').length,
      gold: agents.filter((a) => a.role === 'GOLD_CALLER').length,
      admins: agents.filter((a) => a.role === 'ADMIN').length,
    },
    teams: {
      total: teams.length,
      active: teams.filter((t) => t.active).length,
    },
    messages: msgsRes.count ?? 0,
    calls: {
      total: calls.length,
      ringing: calls.filter((c) => c.status === 'ringing').length,
      accepted: calls.filter((c) => c.status === 'accepted').length,
      ended: calls.filter((c) => c.status === 'ended').length,
      busy: calls.filter((c) => c.status === 'busy').length,
      rejected: calls.filter((c) => c.status === 'rejected').length,
    },
    prospects: {
      total: prospects.length,
      transferred: prospects.filter((p) => p.status === 'transferred').length,
    },
    liveComments: liveRes.count ?? 0,
  }
}

/* ---------- Activité consolidée (journal admin) ---------- */

/**
 * Récupère l'activité consolidée par agent à partir de toutes les tables.
 * Retourne un tableau d'objets { user_id, name, email, role, messages_sent, calls_made, calls_received, live_comments, prospects_shared, last_activity }.
 */
export async function getAllActivity() {
  const [agentsRes, msgsRes, callsRes, liveRes, prospectsRes, pmRes] = await Promise.all([
    supabase.from('agents').select('user_id, name, role, email'),
    supabase.from('agent_messages').select('sender_id, created_at'),
    supabase.from('agent_calls').select('caller_id, receiver_id, status, created_at'),
    supabase.from('live_comments').select('user_id, created_at'),
    supabase.from('shared_prospects').select('created_by, created_at'),
    supabase.from('prospect_messages').select('agent_id, created_at').eq('sender_role', 'AGENT'),
  ])
  if (agentsRes.error) throw agentsRes.error
  if (msgsRes.error) throw msgsRes.error
  if (callsRes.error) throw callsRes.error
  if (liveRes.error) throw liveRes.error
  if (prospectsRes.error) throw prospectsRes.error

  if (pmRes.error) throw pmRes.error

  const agents = agentsRes.data || []
  const msgs = [...(msgsRes.data || []), ...(pmRes.data || []).map((m) => ({ sender_id: m.agent_id, created_at: m.created_at }))]
  const calls = callsRes.data || []
  const live = liveRes.data || []
  const prospects = prospectsRes.data || []

  const byId = {}
  for (const a of agents) {
    byId[a.user_id] = {
      user_id: a.user_id,
      name: a.name,
      email: a.email,
      role: a.role,
      messages_sent: 0,
      calls_made: 0,
      calls_received: 0,
      live_comments: 0,
      prospects_shared: 0,
      last_activity: null,
    }
  }
  const touch = (id, ts) => {
    if (!id || !byId[id] || !ts) return
    const cur = byId[id].last_activity
    if (!cur || new Date(ts) > new Date(cur)) byId[id].last_activity = ts
  }
  for (const m of msgs) {
    if (byId[m.sender_id]) byId[m.sender_id].messages_sent++
    touch(m.sender_id, m.created_at)
  }
  for (const c of calls) {
    if (byId[c.caller_id]) { byId[c.caller_id].calls_made++; touch(c.caller_id, c.created_at) }
    if (byId[c.receiver_id]) { byId[c.receiver_id].calls_received++; touch(c.receiver_id, c.created_at) }
  }
  for (const l of live) {
    if (byId[l.user_id]) byId[l.user_id].live_comments++
    touch(l.user_id, l.created_at)
  }
  for (const p of prospects) {
    if (byId[p.created_by]) byId[p.created_by].prospects_shared++
    touch(p.created_by, p.created_at)
  }
  return Object.values(byId)
}