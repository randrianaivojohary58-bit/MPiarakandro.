import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import useAgentCall from '../hooks/useAgentCall.js'
import { useLives, useBroadcast, LiveViewer } from '../hooks/useLive.jsx'
import { toggleTheme } from '../theme.js'
import Logo from '../components/Logo.jsx'
import LogoutModal from '../components/LogoutModal.jsx'
import Points from './Points.jsx'
import LiveOverlay from '../components/LiveOverlay.jsx'
import ShiftBar, { useShift } from '../components/ShiftBar.jsx'
import SharedProspects from '../components/SharedProspects.jsx'
import CallPanel, { useCall } from './CallPanel.jsx'
import { fmt } from './prospects.js'
import { listLiveComments, addLiveComment, listColleagues, listProspects, updateAgentCall } from '../api.js'
import { supabase } from '../lib/supabaseClient.js'
import './GoldCaller.css'

export default function GoldCaller() {
  const { user, logout } = useAuth()
  const [askLogout, setAskLogout] = useState(false)
  const rtc = useAgentCall({ myId: user.id })
  const [colleagues, setColleagues] = useState([])
  const [prospects, setProspects] = useState([])
  const [target, setTarget] = useState('')
  const [hist, setHist] = useState([])
  const [comments, setComments] = useState([])
  const [draft, setDraft] = useState('')
  const [stream, setStream] = useState(null)
  const [viewing, setViewing] = useState(null)
  const [, tick] = useState(0)
  const video = useRef(null)
  const shift = useShift(user.id)

  const { call, start, answer, hang } = useCall(user.id, rtc, (h) => setHist((l) => [h, ...l].slice(0, 10)))
  const { lives, setOnAir } = useLives(user.id, user.name)
  const viewers = useBroadcast(user.id, stream)
  const people = [...prospects, ...colleagues]
  const selected = people.find((x) => x.user_id === target)
  const prospect = prospects.find((x) => x.user_id === (call?.peer.user_id || target))

  useEffect(() => {
    listColleagues('GOLD_CALLER').then((l) => setColleagues(l.filter((c) => c.user_id !== user.id))).catch(() => {})
    listProspects().then(setProspects).catch(() => {})
    const add = (u, t) => setComments((c) => [...c.slice(-79), { u, t }])
    listLiveComments().then((l) => l.forEach((m) => add(m.agent_name || 'Agent', m.content))).catch(() => {})
    const ch = supabase.channel('live_comments_gold_' + user.id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'live_comments' },
        (p) => add(p.new.user_id === user.id ? 'Moi' : 'Spectateur', p.new.content))
      .subscribe()
    const id = setInterval(() => tick((n) => n + 1), 1000)
    return () => { supabase.removeChannel(ch); clearInterval(id) }
  }, [user.id])

  // Appels entrants (décrochage automatique)
  const incoming = useRef(null)
  incoming.current = (row) => {
    if (row.status !== 'ringing') return
    if (shift.paused) { updateAgentCall(row.id, 'busy').catch(() => {}); return }
    const peer = people.find((x) => x.user_id === row.caller_id)
    answer(row.id, peer || { user_id: row.caller_id, name: 'Correspondant' })
  }
  useEffect(() => {
    const ch = supabase.channel('agent_calls_inbox_' + user.id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'agent_calls', filter: `receiver_id=eq.${user.id}` },
        (p) => incoming.current(p.new))
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [user.id])

  useEffect(() => { if (video.current) video.current.srcObject = stream }, [stream])
  useEffect(() => () => stream?.getTracks().forEach((t) => t.stop()), [stream])

  const toggleLive = async () => {
    if (stream) { setOnAir(false); setStream(null); return }
    try {
      setStream(await navigator.mediaDevices.getUserMedia({ video: true, audio: true }))
      setOnAir(true)
    } catch (e) { alert('Caméra indisponible : ' + e.name) }
  }
  const publish = async (e) => {
    e.preventDefault()
    if (!draft.trim()) return
    try { await addLiveComment(user.id, draft.trim()); setDraft('') } catch (err) { alert(err.message) }
  }
  const quit = () => { hang(); setOnAir(false); rtc.leave(); logout() }

  return (
    <div className="appw gold" id="app">
      {askLogout && <LogoutModal onClose={() => setAskLogout(false)} onConfirm={quit} />}
      <header className="top">
        <Logo w={40} h={31} />
        <b>GOLD <i>CALLER</i></b>
        <span className="chip">{user.name}</span>
        <Points myId={user.id} />
        {stream && <span className="chip live on">● LIVE, {viewers} spectateur(s)</span>}
        <span className="sp" />
        <span className="chip">{call ? '🔴 En appel' : shift.paused ? '⏸ En pause' : '🟢 Agent libre'}</span>
        <button className="ghost" onClick={toggleTheme} aria-label="Changer de thème">🌓</button>
      </header>

      <main id="gc">
        <div className="center">
          <ShiftBar shift={shift} disabled={!!call} />
          <CallPanel call={call} rtc={rtc} prospect={prospect} />

          <section className="card">
            <h2>Mon live</h2>
            {stream ? (
              <LiveOverlay comments={comments}>
                <video ref={video} autoPlay muted playsInline className="cam" style={{ width: '100%', display: 'block' }} />
              </LiveOverlay>
            ) : <p className="mu">Hors ligne.</p>}
            <form className="row" onSubmit={publish}>
              <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Ajouter un commentaire" />
              <button className="accent">Publier</button>
            </form>
          </section>

          {lives.length > 0 && (
            <section className="card">
              <h2>Lives en cours</h2>
              <div className="live-list">
                {lives.map((l) => <button key={l.id} onClick={() => setViewing(viewing === l.id ? null : l.id)}>🔴 {l.name}</button>)}
              </div>
              {lives.some((l) => l.id === viewing) && (
                <LiveOverlay comments={comments}>
                  <LiveViewer key={viewing} hostId={viewing} myId={user.id} />
                </LiveOverlay>
              )}
            </section>
          )}

          <SharedProspects />
        </div>

        <aside className="actions">
          <h3>Live</h3>
          <button className="accent" onClick={toggleLive}>{stream ? '⏹ Arrêter le live' : '▶ Passer en live'}</button>

          <h3>Appel vidéo</h3>
          <select value={target} onChange={(e) => setTarget(e.target.value)} disabled={!!call} aria-label="Personne à appeler">
            <option value="">Choisir…</option>
            <optgroup label="Prospects">{prospects.map((x) => <option key={x.user_id} value={x.user_id}>👤 {x.name}</option>)}</optgroup>
            <optgroup label="Collègues">{colleagues.map((x) => <option key={x.user_id} value={x.user_id}>🧑‍💼 {x.name}</option>)}</optgroup>
          </select>
          <button className="accent" onClick={() => start(selected)} disabled={!!call || !selected || shift.paused}>✆ Appeler</button>
          <button className="danger" onClick={hang} disabled={!call}>⛔ Raccrocher</button>
          {call?.t && <p>{fmt((Date.now() - call.t) / 1000)}</p>}

          <h3>Historique</h3>
          {hist.map((h, i) => <p key={i} className="mu">{h.name}, {h.msg} ({fmt(h.d)})</p>)}

          <h3>Session</h3>
          <button className="danger" onClick={() => setAskLogout(true)}>Se déconnecter</button>
        </aside>
      </main>
    </div>
  )
}