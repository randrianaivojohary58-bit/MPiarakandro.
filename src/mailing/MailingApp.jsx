import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import useActivity from '../hooks/useActivity.js'
import { listProspects } from '../api.js'
import { toggleTheme } from '../theme.js'
import Logo from '../components/Logo.jsx'
import LogoutModal from '../components/LogoutModal.jsx'
import { useToast } from '../components/Toast.jsx'
import RealProspectChat from '../components/RealProspectChat.jsx'
import SharedProspects from '../components/SharedProspects.jsx'
import { supabase } from '../lib/supabaseClient.js'
import ShiftBar, { useShift } from '../components/ShiftBar.jsx'

const POINTS_PER_MESSAGE = 1.5 / 30 // 0,05 pt par message

const levelOf = (pts) => {
  if (pts >= 6) return ['gold', 'Gold']
  if (pts >= 3) return ['violet', 'Violet']
  if (pts >= 1.5) return ['vert', 'Vert']
  return ['rouge', 'Rouge']
}

export default function MailingApp() {
  const { user, logout } = useAuth()
  const [askLogout, setAskLogout] = useState(false)
  const act = useActivity()
  const toast = useToast()
  const filePhoto = useRef(null)
  const fileVideo = useRef(null)
  const shift = useShift(user.id)

  const [tab, setTab] = useState('real')
  const [realProspects, setRealProspects] = useState([])
  const [curReal, setCurReal] = useState(null)
  const [loading, setLoading] = useState(true)
  const [msgCount, setMsgCount] = useState(0)
  const [unread, setUnread] = useState({}) // { prospect_user_id: count }
  const [lastActivity, setLastActivity] = useState({}) // { prospect_user_id: timestamp }
  const curRealRef = useRef(null)
  curRealRef.current = curReal
  const prospectsRef = useRef([])
  prospectsRef.current = realProspects

  // Charge les prospects réels
  useEffect(() => {
    listProspects()
      .then((list) => {
        setRealProspects(list)
        setLoading(false)
        // Initialise les compteurs à 0
        const init = {}
        list.forEach((p) => { init[p.user_id] = 0 })
        setUnread(init)
      })
      .catch((e) => { toast('Impossible de charger les prospects : ' + e.message, 'err'); setLoading(false) })
  }, [toast])

  // Charge le nombre de messages envoyés par cet agent (initial)
  useEffect(() => {
    supabase
      .from('prospect_messages')
      .select('id', { count: 'exact', head: true })
      .eq('agent_id', user.id)
      .eq('sender_role', 'AGENT')
      // depuis minuit, heure de Madagascar
      .gte('created_at', new Date().toLocaleDateString('en-CA', { timeZone: 'Indian/Antananarivo' }) + 'T00:00:00+03:00')
      .then(({ count }) => setMsgCount(count || 0))
  }, [user.id])

  // Temps réel : messages envoyés par l'agent → compteur de points
  useEffect(() => {
    const channel = supabase
      .channel('mailing_points_' + user.id)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'prospect_messages',
        filter: `agent_id=eq.${user.id}`,
      }, (payload) => {
        if (payload.new.sender_role === 'AGENT') {
          setMsgCount((c) => c + 1)
        }
      })
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [user.id])

  // Temps réel : messages reçus des prospects → notification + badge + tri
  useEffect(() => {
    const channel = supabase
      .channel('mailing_inbox_' + user.id)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'prospect_messages',
        filter: `agent_id=eq.${user.id}`,
      }, (payload) => {
        if (payload.new.sender_role !== 'PROSPECT') return
        const fromId = payload.new.prospect_id
        const isOpen = curRealRef.current?.user_id === fromId
        const prospect = prospectsRef.current.find((p) => p.user_id === fromId)
        // Mise à jour du timestamp de dernière activité (pour le tri)
        setLastActivity((l) => ({ ...l, [fromId]: Date.now() }))
        // Incrémente le badge si la conversation n'est pas ouverte
        if (!isOpen) {
          setUnread((u) => ({ ...u, [fromId]: (u[fromId] || 0) + 1 }))
          if (prospect) toast(`Nouveau message de ${prospect.name}`, 'ok')
        }
      })
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [user.id, toast])

  const pickReal = (p) => {
    setCurReal(p)
    // Remet le compteur de non-lus à 0 pour ce prospect
    setUnread((u) => ({ ...u, [p.user_id]: 0 }))
  }

  // Envoi d'un lien bancaire
  const sendLink = async () => {
    if (!curReal) return
    const fr = 'Lien bancaire : https://paiement.exemple.com/' + Math.random().toString(36).slice(2, 10) + ' (lien de paiement sécurisé)'
    try {
      await supabase.from('prospect_messages').insert({
        prospect_id: curReal.user_id,
        agent_id: user.id,
        content: fr,
        sender_role: 'AGENT',
      })
      toast('Lien bancaire envoyé à ' + curReal.name)
      act.log('lien', `${curReal.name} : ${fr}`)
    } catch (e) {
      toast('Envoi impossible : ' + e.message, 'err')
    }
  }

  // Envoi de photos
  const sendPhoto = async (e) => {
    const f = e.target.files[0]
    e.target.value = ''
    if (!f || !curReal) return
    try {
      await supabase.from('prospect_messages').insert({
        prospect_id: curReal.user_id,
        agent_id: user.id,
        content: '📷 Photo envoyée : ' + f.name,
        sender_role: 'AGENT',
      })
      toast('Photo envoyée à ' + curReal.name)
      act.log('media', `${curReal.name} : photo ${f.name}`)
    } catch (e) {
      toast('Envoi impossible : ' + e.message, 'err')
    }
  }

  // Envoi de vidéos
  const sendVideo = async (e) => {
    const f = e.target.files[0]
    e.target.value = ''
    if (!f || !curReal) return
    try {
      await supabase.from('prospect_messages').insert({
        prospect_id: curReal.user_id,
        agent_id: user.id,
        content: '🎬 Vidéo envoyée : ' + f.name,
        sender_role: 'AGENT',
      })
      toast('Vidéo envoyée à ' + curReal.name)
      act.log('media', `${curReal.name} : vidéo ${f.name}`)
    } catch (e) {
      toast('Envoi impossible : ' + e.message, 'err')
    }
  }

  const points = msgCount * POINTS_PER_MESSAGE
  const [lvlClass, lvlName] = levelOf(points)

  // Tri des prospects : non-lus en premier, puis par dernière activité, puis par nom
  const sortedProspects = [...realProspects].sort((a, b) => {
    const ua = unread[a.user_id] || 0
    const ub = unread[b.user_id] || 0
    if (ua !== ub) return ub - ua
    const ta = lastActivity[a.user_id] || 0
    const tb = lastActivity[b.user_id] || 0
    if (ta !== tb) return tb - ta
    return a.name.localeCompare(b.name)
  })

  return (
    <div className="appw mail">
      {askLogout && <LogoutModal onClose={() => setAskLogout(false)} onConfirm={logout} />}
      <main id="mapp-full">
        <aside className="side">
          <Logo w={46} h={36} />
          <strong>MPiarakandro Concept</strong>
          <small>{user.name} · MAILING_AGENT</small>
          <h2>Agent Mailing</h2>
          <div className="st">Prospects réels<b>{realProspects.length}</b></div>
          <div className="st">
            Points mailing
            <span className={'pb ' + lvlClass}>{lvlName}</span>
            <b>{points.toFixed(2).replace('.', ',')} pts</b>
            <small style={{ display: 'block', fontSize: '.75rem', opacity: .7, marginTop: 4 }}>
              {msgCount} message{msgCount > 1 ? 's' : ''} envoyé{msgCount > 1 ? 's' : ''}
            </small>
          </div>
          <div className="rep">Prospects réels uniquement</div>
        </aside>

        <div className="center">
          <h1>Prospects et messages</h1>
          <ShiftBar shift={shift} />

          <div className="tabs">
            <button className={tab === 'real' ? 'on' : ''} onClick={() => setTab('real')}>
              Réels <span className="chip">{realProspects.length}</span>
            </button>
            <button className={tab === 'shared' ? 'on' : ''} onClick={() => setTab('shared')}>
              Partagés
            </button>
          </div>

          {tab === 'real' && (
            <div className="real-layout">
              <aside className="real-list">
                {loading && <p className="mu">Chargement…</p>}
                {!loading && realProspects.length === 0 && <p className="mu">Aucun prospect réel.</p>}
                {sortedProspects.map((p) => {
                  const n = unread[p.user_id] || 0
                  return (
                    <button
                      key={p.user_id}
                      className={curReal?.user_id === p.user_id ? 'on' : ''}
                      onClick={() => pickReal(p)}
                    >
                      <strong>
                        {p.name}
                        {n > 0 && <span className="bd">{n}</span>}
                      </strong>
                      <small>{p.email}</small>
                    </button>
                  )
                })}
              </aside>
              <div className="real-chat">
                {curReal ? (
                  <fieldset disabled={shift.paused} style={{ display: 'contents' }}>
                    <RealProspectChat prospect={curReal} />
                    <div className="chat-actions">
                      <button className="acc" onClick={sendLink}>🏦 Lien bancaire</button>
                      <button onClick={() => filePhoto.current.click()}>📷 Photo</button>
                      <input ref={filePhoto} type="file" accept="image/*" hidden onChange={sendPhoto} />
                      <button onClick={() => fileVideo.current.click()}>🎬 Vidéo</button>
                      <input ref={fileVideo} type="file" accept="video/*" hidden onChange={sendVideo} />
                    </div>
                  </fieldset>
                ) : (
                  <p className="mu" style={{ padding: 24, textAlign: 'center' }}>
                    Choisissez un prospect à gauche pour discuter.
                  </p>
                )}
              </div>
            </div>
          )}

          {tab === 'shared' && <SharedProspects />}
        </div>

        <aside className="act">
          <h3>Session</h3>
          <button onClick={toggleTheme}>🌓 Changer de thème</button>
          <button onClick={() => setAskLogout(true)}>Se déconnecter</button>
        </aside>
      </main>
    </div>
  )
}