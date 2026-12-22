import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import useActivity from '../hooks/useActivity.js'
import useVoice from '../hooks/useVoice.js'
import useAgentCall from '../hooks/useAgentCall.js'
import { toggleTheme } from '../theme.js'
import Logo from '../components/Logo.jsx'
import AgentChat from '../components/AgentChat.jsx'
import SharedProspects from '../components/SharedProspects.jsx'
import CallPanel, { useCallEngine } from './CallPanel.jsx'
import History from './History.jsx'
import { GEN, R, REA, VN, fmt } from './prospects.js'
import {
  listLiveComments, addLiveComment, listColleagues,
  startAgentCall, updateAgentCall,
} from '../api.js'
import { supabase } from '../lib/supabaseClient.js'

const SK = 'gc_sec_' + new Date().toDateString()

export default function GoldCaller() {
  const { user, logout } = useAuth()
  const act = useActivity()
  const voice = useVoice()
  const agentCall = useAgentCall({ myId: user.id })

  const [live, setLive] = useState(false)
  const [liveSec, setLiveSec] = useState(0)
  const [viewers, setViewers] = useState(0)
  const [gold, setGold] = useState(0)
  const [comments, setComments] = useState([{ u: 'Système', t: 'Bienvenue Gold Caller ! Lancez le live puis appelez un prospect.', c: 'sys' }])
  const [draft, setDraft] = useState('')
  const [hearts, setHearts] = useState([])
  const [stats, setStats] = useState({ c: 0, r: 0, w: 0, n: 0 })
  const [hist, setHist] = useState([])
  const [lastDur, setLastDur] = useState(0)
  const [sec, setSec] = useState(() => { try { return +localStorage.getItem(SK) || 0 } catch { return 0 } })
  const [now, setNow] = useState(Date.now())
  const [camOn, setCamOn] = useState(false)
  const stream = useRef(null)
  const video = useRef(null)
  const msgs = useRef(null)

  // Collègues + cible d'appel
  const [colleagues, setColleagues] = useState([])
  const [callTarget, setCallTarget] = useState('prospect')

  // Appel entrant en attente
  const [incoming, setIncoming] = useState(null)
  const incomingRef = useRef(null)
  incomingRef.current = incoming

  // Ligne agent_calls en cours (pour clôture)
  const currentCallRow = useRef(null)

  const addComment = useCallback((u, t, c = '') => setComments((l) => [...l.slice(-79), { u, t, c }]), [])
  const heart = useCallback(() => {
    const h = { id: Math.random(), e: R(['❤️', '🔥', '👏', '🪙', '💜']), left: 55 + Math.random() * 30 }
    setHearts((l) => [...l, h])
    setTimeout(() => setHearts((l) => l.filter((x) => x.id !== h.id)), 2000)
  }, [])
  const viewer = useCallback((arr) => addComment(R(VN), R(arr || GEN)), [addComment])

  const eng = useCallEngine({
    voice,
    agentCall,
    onChat: (t) => addComment('Système', t, 'sys'),
    onViewer: viewer,
    onHeart: heart,
    onCallStart: () => { setStats((s) => ({ ...s, c: s.c + 1 })); act.log('appel', 'Appel lancé') },
    onEnd: ({ p, d, msg, talkSec, agent }) => {
      setHist((h) => [{ name: p.name, lang: p.lang || 'fr', msg, d, agent: !!agent }, ...h].slice(0, 8))
      setLastDur(d)
      setSec((s) => { const n = s + talkSec; try { localStorage.setItem(SK, n) } catch { /* ignore */ } return n })
      act.log('fin', `${p.name} : ${msg} (${fmt(d)})`)
      if (currentCallRow.current) {
        updateAgentCall(currentCallRow.current.id, 'ended').catch(() => {})
        currentCallRow.current = null
      }
      setIncoming(null)
    },
    onOutcome: (o) => {
      setStats((s) => ({ ...s, [o === 'rdv' ? 'r' : o === 'rap' ? 'w' : 'n']: s[o === 'rdv' ? 'r' : o === 'rap' ? 'w' : 'n'] + 1 }))
      if (o === 'rdv') { setGold((g) => g + 10); for (let i = 0; i < 6; i++) setTimeout(heart, i * 150) }
      viewer(REA[o])
      act.log('resultat', { rdv: 'RDV obtenu', rap: 'Rappel', ref: 'Refus' }[o])
    },
  })

  // Charge les collègues
  useEffect(() => {
    listColleagues('GOLD_CALLER')
      .then((list) => setColleagues(list.filter((c) => c.user_id !== user.id)))
      .catch(() => {})
  }, [user.id])

  // Temps réel : appels entrants vers moi
  useEffect(() => {
    const channel = supabase
      .channel('agent_calls_inbox_' + user.id)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'agent_calls',
        filter: `receiver_id=eq.${user.id}`,
      }, (payload) => {
        if (payload.new.status !== 'ringing') return
        const callerId = payload.new.caller_id
        const caller = colleagues.find((c) => c.user_id === callerId)
        const callerName = caller?.name || 'un collègue'
        if (eng.inCall) {
          updateAgentCall(payload.new.id, 'busy').catch(() => {})
          addComment('Système', `Appel entrant de ${callerName} ignoré (déjà en appel)`, 'sys')
          return
        }
        currentCallRow.current = { id: payload.new.id, direction: 'in' }
        updateAgentCall(payload.new.id, 'accepted').catch(() => {})
        setIncoming({ id: payload.new.id, caller_id: callerId, caller_name: callerName })
        eng.startCallToAgent({ user_id: callerId, name: callerName }, { caller: false, video: true })
      })
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [user.id, colleagues, eng, addComment])

  // Horloge
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id) }, [])
  const callSec = eng.t2 ? Math.floor((now - eng.t2) / 1000) : 0
  const pointsSec = sec + (eng.t2 ? (now - eng.t2) / 1000 : 0)

  // Charge les commentaires du live depuis Supabase
  useEffect(() => {
    listLiveComments()
      .then((list) => {
        setComments((c) => [
          ...c,
          ...list.map((m) => ({ u: m.agent_name || 'Agent', t: m.content, c: 'me' })),
        ])
      })
      .catch(() => {})
  }, [])

  // Temps réel : nouveaux commentaires du live
  useEffect(() => {
    const channel = supabase
      .channel('live_comments_channel')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'live_comments' }, (payload) => {
        setComments((c) => [
          ...c,
          { u: payload.new.user_id === user.id ? 'Moi' : 'Agent', t: payload.new.content, c: 'me' },
        ])
      })
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [user.id])

  // Live simulé
  useEffect(() => {
    if (!live) return
    const t0 = Date.now()
    const a = setInterval(() => setLiveSec(((Date.now() - t0) / 1000) | 0), 1000)
    const b = setInterval(() => {
      setViewers((v) => Math.max(1, v + ((Math.random() * 7 - 3) | 0)))
      if (Math.random() < 0.5) viewer()
      if (Math.random() < 0.2) { const g = 1 + ((Math.random() * 5) | 0); setGold((x) => x + g); addComment(R(VN), `sent ${g} 🪙 Gold`, 'gift'); heart() }
      if (Math.random() < 0.5) heart()
    }, 2600)
    return () => { clearInterval(a); clearInterval(b) }
  }, [live, viewer, addComment, heart])

  useEffect(() => { if (msgs.current) msgs.current.scrollTop = msgs.current.scrollHeight }, [comments.length])

  const toggleLive = () => {
    if (!live) { setViewers(12); setLiveSec(0); addComment('Système', 'Le live a démarré', 'sys'); act.log('live', 'Live démarré') }
    else { addComment('Système', 'Live terminé', 'sys'); act.log('live', 'Live terminé'); if (eng.inCall) eng.hang() }
    setLive(!live)
  }

  async function toggleCam() {
    if (stream.current) {
      stream.current.getTracks().forEach((t) => t.stop()); stream.current = null; setCamOn(false); return
    }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720, facingMode: 'user' }, audio: true })
    } catch (e) {
      try { stream.current = await navigator.mediaDevices.getUserMedia({ video: true }) }
      catch (e2) {
        addComment('Système', e2.name === 'NotAllowedError' ? 'Caméra bloquée : autorisez-la dans la barre d’adresse.' : e2.name === 'NotFoundError' ? 'Aucune caméra détectée.' : 'Caméra indisponible (' + e2.name + ')', 'sys')
        return
      }
    }
    setCamOn(true)
  }
  useEffect(() => { if (camOn && video.current) { video.current.srcObject = stream.current; video.current.play().catch(() => {}) } }, [camOn])
  useEffect(() => () => stream.current?.getTracks().forEach((t) => t.stop()), [])

  const publish = async () => {
    if (!draft.trim()) return
    try {
      await addLiveComment(user.id, draft.trim())
      setDraft('')
    } catch (e) {
      addComment('Système', 'Commentaire impossible : ' + e.message, 'sys')
    }
  }
  const addTest = () => setSec((s) => { const n = s + 600; try { localStorage.setItem(SK, n) } catch { /* ignore */ } return n })
  const quit = () => { if (eng.inCall) { hangCall() } voice.stopListen(); agentCall.leave(); logout() }
  const p = eng.pr

  const selectedAgent = useMemo(
    () => colleagues.find((c) => c.user_id === callTarget) || null,
    [colleagues, callTarget]
  )

  // Lancer un appel (prospect ou agent)
  const launchCall = () => {
    if (eng.inCall) return
    if (selectedAgent) {
      startAgentCall(user.id, selectedAgent.user_id)
        .then((row) => { currentCallRow.current = { id: row.id, direction: 'out' } })
        .catch(() => {})
      eng.startCallToAgent(selectedAgent, { caller: true, video: true })
    } else {
      eng.startCall()
    }
  }

  // Raccrocher proprement
  const hangCall = () => {
    if (currentCallRow.current) {
      updateAgentCall(currentCallRow.current.id, 'ended').catch(() => {})
      currentCallRow.current = null
    }
    setIncoming(null)
    agentCall.hangup()
    eng.hang()
  }

  return (
    <div className="appw gold" id="app">
      <header className="top">
        <Logo w={40} h={31} />
        <b>GOLD <i>CALLER</i></b>
        <span className="chip">{user.name}</span>
        {live && <span className="chip live on">● LIVE {fmt(liveSec)}</span>}
        <span className="sp" />
        <span className="chip">👁 {viewers}</span>
        <span className="chip">🪙 {gold} Gold</span>
        <span className="chip">{eng.inCall ? '🔴 En appel' : '🟢 Agent libre'}</span>
        <button className="ghost" onClick={toggleTheme} aria-label="Changer de thème">🌓</button>
      </header>

      <main id="gc">
        <div className="center">
          <h1>Mon live</h1>
          <p className="mu">Rejoindre automatiquement quand je suis libre :{' '}
            <label className="inl"><input type="checkbox" checked={eng.auto} onChange={(e) => eng.setAuto(e.target.checked)} />
              <span className="accent-text">{eng.auto && !eng.inCall && eng.cd ? `– prochain appel dans ${eng.cd}s` : eng.auto && !eng.inCall ? '(cliquez une fois sur la page)' : ''}</span>
            </label>
          </p>

          {/* Bannière d'appel entrant */}
          {incoming && !eng.inCall && (
            <div className="banner ring">
              <span className="phone">📞</span>
              <div><strong>Appel entrant de {incoming.caller_name}</strong><small>Décrochage automatique…</small></div>
              <button className="danger" onClick={() => {
                updateAgentCall(incoming.id, 'rejected').catch(() => {})
                setIncoming(null)
              }}>Refuser</button>
            </div>
          )}

          <div className={'banner' + (eng.inCall ? '' : ' idle')}>
            <span className="phone">✆</span>
            <div>
              <strong>
                {eng.inCall && eng.callee
                  ? (eng.callee.type === 'agent' ? '📞 Agent : ' + eng.callee.name : '📞 Appel : ' + eng.callee.name)
                  : 'Aucun appel en cours'}
              </strong>
              <small>{eng.status}</small>
            </div>
            <time>{fmt(callSec)}</time>
          </div>

          <div className="tiles">
            <div>
              <video ref={video} autoPlay muted playsInline className="cam" style={{ display: camOn ? 'block' : 'none' }} />
              {!camOn && <div className="av">🎙️</div>}
              <i>{live ? 'En direct' : 'Hors ligne'}</i><b>Moi</b>
            </div>
            <div>
              <div className={'pa' + (eng.talking ? ' talk' : '') + (eng.ringing ? ' ring' : '')}>
                {eng.callee?.type === 'agent' ? '🧑‍💼' : (p ? (p.g === 'F' ? '👩' : '👨') : '👤')}
              </div>
              <i>{eng.callee?.type === 'agent' ? 'Agent' : 'PR'}</i>
              <b>
                {eng.callee?.type === 'agent'
                  ? eng.callee.name
                  : (p ? `${p.name} (${p.job})` : 'Aucun prospect')}
              </b>
            </div>
          </div>

          <CallPanel eng={eng} agentCall={agentCall} />

          <section className="card">
            <h2>Commentaires du live</h2>
            <div className="msgs" ref={msgs}>
              {comments.map((c, i) => <div key={i} className={'m ' + c.c}><b>{c.u} </b>{c.t}</div>)}
            </div>
            <div className="row">
              <input value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && publish()} placeholder="Ajouter un commentaire" />
              <button className="accent" onClick={publish}>Publier</button>
            </div>
          </section>

          <SharedProspects />
          <AgentChat role="GOLD_CALLER" />
        </div>

        <aside className="actions">
          <h3>Live</h3>
          <button className="accent" onClick={toggleLive}>{live ? '⏹ Arrêter le live' : '▶ Passer en live'}</button>
          <button onClick={toggleCam}>{camOn ? '📷 Caméra : on' : '📷 Caméra'}</button>
          <button onClick={eng.toggleMic}>🎤 Micro : {eng.mic ? 'on' : 'off'}</button>

          <h3>Envoyer au prospect / à l’agent</h3>
          <button className="accent" onClick={() => eng.sendAsset('bank')} disabled={!eng.inCall}>🏦 Lien bancaire</button>
          <button className="accent" onClick={() => eng.sendAsset('photo')} disabled={!eng.inCall}>📷 Photos</button>
          <button className="accent" onClick={() => eng.sendAsset('video')} disabled={!eng.inCall}>🎬 Vidéo</button>

          <h3>Appel</h3>
          <label className="mu" style={{ display: 'block', fontSize: 12, marginBottom: 4 }}>Appeler…</label>
          <select value={callTarget} onChange={(e) => setCallTarget(e.target.value)} disabled={eng.inCall} aria-label="Cible de l'appel" style={{ width: '100%', marginBottom: 6 }}>
            <option value="prospect">🎯 Prospect simulé</option>
            {colleagues.length > 0 && <optgroup label="Agents">
              {colleagues.map((c) => (
                <option key={c.user_id} value={c.user_id}>🧑‍💼 {c.name}</option>
              ))}
            </optgroup>}
          </select>
          <button className="accent" onClick={launchCall} disabled={eng.inCall}>
            ✆ {selectedAgent ? `Appeler ${selectedAgent.name}` : 'Appeler le prospect'}
          </button>
          <button className="danger" onClick={hangCall} disabled={!eng.inCall}>⛔ Raccrocher</button>

          <h3>Résultat de l’appel</h3>
          <div className="grid3">
            <button className="accent" onClick={() => eng.outcome('rdv')}>✅ RDV</button>
            <button onClick={() => eng.outcome('rap')}>⏰ Rappel</button>
            <button className="danger" onClick={() => eng.outcome('ref')}>❌ Refus</button>
          </div>
          <History sec={pointsSec} stats={stats} hist={hist} lastDur={lastDur} />
          <button className="mini" onClick={addTest}>+10 min (test)</button>
          <h3>Session</h3>
          <button className="danger" onClick={quit}>Se déconnecter</button>
        </aside>
      </main>
      {hearts.map((h) => <div key={h.id} className="fl" style={{ left: h.left + 'vw', top: '65vh' }}>{h.e}</div>)}
    </div>
  )
}