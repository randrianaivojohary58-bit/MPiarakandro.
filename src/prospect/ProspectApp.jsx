import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { useToast } from '../components/Toast.jsx'
import Logo from '../components/Logo.jsx'
import LogoutModal from '../components/LogoutModal.jsx'
import LiveOverlay from '../components/LiveOverlay.jsx'
import { toggleTheme } from '../theme.js'
import { supabase } from '../lib/supabaseClient.js'
import useAgentCall from '../hooks/useAgentCall.js'
import { useLives, LiveViewer } from '../hooks/useLive.jsx'
import { startAgentCall, updateAgentCall, listLiveComments, addLiveComment } from '../api.js'

export default function ProspectApp() {
  const { user, logout } = useAuth()
  const [askLogout, setAskLogout] = useState(false)
  const toast = useToast()
  const agentCall = useAgentCall({ myId: user.id })

  const [messages, setMessages] = useState([])
  const [text, setText] = useState('')
  const [agents, setAgents] = useState([])
  const [selected, setSelected] = useState(null)
  const [loading, setLoading] = useState(true)
  const [inCall, setInCall] = useState(false)
  const [callStatus, setCallStatus] = useState('–')
  const [incoming, setIncoming] = useState(null)
  const localVideo = useRef(null)
  const remoteVideo = useRef(null)
  const currentCallRow = useRef(null)
  const box = useRef(null)
  const selectedRef = useRef(null)
  selectedRef.current = selected
  const agentsRef = useRef([])
  agentsRef.current = agents

  // Live sidebar
  const { lives: liveAgents } = useLives(user.id, user.name)
  const [viewingLive, setViewingLive] = useState(null)
  const [liveComments, setLiveComments] = useState([])
  const [liveDraft, setLiveDraft] = useState('')
  const liveBox = useRef(null)

  // Charge les agents
  useEffect(() => {
    supabase
      .from('agents')
      .select('user_id, name, role, active')
      .in('role', ['MAILING_AGENT', 'GOLD_CALLER'])
      .eq('active', true)
      .then(({ data, error }) => {
        if (error) { toast('Impossible de charger les agents : ' + error.message, 'err'); return }
        setAgents(data)
        if (data.length) setSelected(data[0])
        setLoading(false)
      })
  }, [toast])

  // Messages du prospect avec l'agent sélectionné
  useEffect(() => {
    if (!selected) { setMessages([]); return }
    supabase
      .from('prospect_messages_with_agent')
      .select('*')
      .eq('prospect_id', user.id)
      .eq('agent_id', selected.user_id)
      .order('created_at', { ascending: true })
      .then(({ data, error }) => {
        if (error) { toast('Impossible de charger les messages : ' + error.message, 'err'); return }
        setMessages(data)
      })
  }, [selected, user.id, toast])

  // Temps réel : messages reçus
  useEffect(() => {
    if (!selected) return
    const channel = supabase
      .channel('prospect_inbox_' + user.id)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'prospect_messages',
        filter: `prospect_id=eq.${user.id}`,
      }, (payload) => {
        if (payload.new.agent_id === selectedRef.current?.user_id) {
          setMessages((m) => {
            if (m.some((x) => x.id === payload.new.id)) return m
            return [...m, payload.new]
          })
        }
      })
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [selected, user.id])

  // Temps réel : appels entrants
  useEffect(() => {
    const channel = supabase
      .channel('prospect_calls_' + user.id)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'agent_calls',
        filter: `receiver_id=eq.${user.id}`,
      }, (payload) => {
        if (payload.new.status !== 'ringing') return
        const callerId = payload.new.caller_id
        const caller = agentsRef.current.find((a) => a.user_id === callerId)
        const callerName = caller?.name || 'un agent'
        if (inCall) {
          updateAgentCall(payload.new.id, 'busy').catch(() => {})
          toast(`📞 Appel de ${callerName} ignoré (déjà en appel)`, 'err')
          return
        }
        currentCallRow.current = { id: payload.new.id, direction: 'in' }
        updateAgentCall(payload.new.id, 'accepted').catch(() => {})
        setIncoming({ id: payload.new.id, caller_id: callerId, caller_name: callerName })
        startCallToAgent({ user_id: callerId, name: callerName }, { caller: false })
      })
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [user.id, inCall, toast])

  // Temps réel : commentaires du live
  useEffect(() => {
    if (!viewingLive) return
    listLiveComments()
      .then((list) => setLiveComments(list.map((m) => ({ u: m.agent_name || 'Agent', t: m.content }))))
      .catch(() => {})
    const channel = supabase
      .channel('live_comments_prospect_' + user.id)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'live_comments',
      }, (payload) => {
        setLiveComments((c) => {
          if (c.some((x) => x.id === payload.new.id)) return c
          return [...c, { id: payload.new.id, u: payload.new.user_id === user.id ? 'Moi' : 'Agent', t: payload.new.content }]
        })
      })
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [viewingLive, user.id])

  // Branche les flux vidéo
  useEffect(() => {
    if (!agentCall) return
    if (localVideo.current && agentCall.localStreamRef.current) {
      localVideo.current.srcObject = agentCall.localStreamRef.current
    }
    agentCall.onStream((stream) => {
      if (remoteVideo.current) remoteVideo.current.srcObject = stream
    })
  }, [agentCall, inCall])

  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight }, [messages.length])
  useEffect(() => { if (liveBox.current) liveBox.current.scrollTop = liveBox.current.scrollHeight }, [liveComments.length])

  const submit = async (e) => {
    e.preventDefault()
    const v = text.trim()
    if (!v || !selected) return
    setText('')
    try {
      await supabase.from('prospect_messages').insert({
        prospect_id: user.id,
        agent_id: selected.user_id,
        content: v,
        sender_role: 'PROSPECT',
      })
    } catch (err) {
      toast('Envoi impossible : ' + err.message, 'err')
    }
  }

  const startCallToAgent = async (agent, opts = {}) => {
    if (inCall || !agent) return
    setInCall(true)
    setCallStatus('📞 Appel vers ' + agent.name + '…')
    try {
      agentCall.join(agent.user_id)
      if (opts.caller !== false) {
        agentCall.startCall(agent.user_id, true).catch(() => {})
      }
      setCallStatus('🟢 ' + agent.name + ' a décroché')
    } catch (e) {
      toast('Appel impossible : ' + e.message, 'err')
      setInCall(false)
    }
  }

  const launchCall = async () => {
    if (!selected || inCall) return
    if (selected.role !== 'GOLD_CALLER') {
      toast('Seuls les Gold Callers peuvent être appelés.', 'err')
      return
    }
    try {
      const row = await startAgentCall(user.id, selected.user_id)
      currentCallRow.current = { id: row.id, direction: 'out' }
    } catch (e) {
      toast('Appel impossible : ' + e.message, 'err')
      return
    }
    startCallToAgent(selected, { caller: true })
  }

  const hangCall = () => {
    if (currentCallRow.current) {
      updateAgentCall(currentCallRow.current.id, 'ended').catch(() => {})
      currentCallRow.current = null
    }
    setIncoming(null)
    agentCall.hangup()
    setInCall(false)
    setCallStatus('⏹ Appel terminé')
  }

  const publishLive = async () => {
    const v = liveDraft.trim()
    if (!v) return
    setLiveDraft('')
    try {
      await addLiveComment(user.id, v)
    } catch (e) {
      toast('Commentaire impossible : ' + e.message, 'err')
    }
  }

  if (loading) return <div style={{ padding: 40, textAlign: 'center' }}>Chargement…</div>

  const isGold = selected?.role === 'GOLD_CALLER'

  return (
    <div className="appw prospect">
      {askLogout && <LogoutModal onClose={() => setAskLogout(false)} onConfirm={() => { if (inCall) hangCall(); logout() }} />}
      <header className="top">
        <Logo w={40} h={31} />
        <b>MPiarakandro <i>PROSPECT</i></b>
        <span className="chip">{user.name}</span>
        <span className="sp" />
        <button className="ghost" onClick={toggleTheme} aria-label="Changer de thème">🌓</button>
        <button className="ghost" onClick={() => setAskLogout(true)}>Se déconnecter</button>
      </header>

      <main className="prospect-layout">
        <aside className="prospect-agents">
          <h2>Agents</h2>
          <ul>
            {agents.map((a) => (
              <li key={a.user_id}>
                <button
                  className={selected?.user_id === a.user_id ? 'on' : ''}
                  onClick={() => setSelected(a)}
                >
                  {a.name} <small>{a.role === 'MAILING_AGENT' ? 'Mailing' : 'Gold Caller'}</small>
                </button>
              </li>
            ))}
          </ul>
        </aside>

        <section className="prospect-chat">
          <h2>{selected ? selected.name : 'Choisissez un agent'}</h2>

          {isGold && !inCall && (
            <div className="row" style={{ marginBottom: 8 }}>
              <button className="accent" onClick={launchCall}>✆ Appeler {selected.name}</button>
            </div>
          )}

          {incoming && !inCall && (
            <div className="banner ring">
              <span className="phone">📞</span>
              <div><strong>Appel entrant de {incoming.caller_name}</strong><small>Décrochage automatique…</small></div>
              <button className="danger" onClick={() => {
                updateAgentCall(incoming.id, 'rejected').catch(() => {})
                setIncoming(null)
              }}>Refuser</button>
            </div>
          )}

          {inCall && (
            <div className="call-video" style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
              <video ref={localVideo} autoPlay muted playsInline style={{ width: '50%', background: '#000', borderRadius: 8, minHeight: 120 }} />
              <video ref={remoteVideo} autoPlay playsInline style={{ width: '50%', background: '#000', borderRadius: 8, minHeight: 120 }} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <button onClick={() => agentCall.toggleMute()} className={agentCall.muted ? 'danger' : ''}>🎤</button>
                <button onClick={() => agentCall.toggleCam()} className={agentCall.camOff ? 'danger' : ''}>📷</button>
                <button className="danger" onClick={hangCall}>⛔</button>
              </div>
            </div>
          )}
          {inCall && <p className="mu">{callStatus}</p>}

          <div className="prospect-msgs" ref={box}>
            {messages.length === 0 && <p className="mu">Aucun message. Écrivez le premier.</p>}
            {messages.map((m) => (
              <div key={m.id} className={'msg ' + (m.sender_role === 'PROSPECT' ? 'me' : 'them')}>
                {m.content}
              </div>
            ))}
          </div>
          <form onSubmit={submit}>
            <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Écrire à l'agent..." aria-label="Message" disabled={!selected} />
            <button className="acc" disabled={!selected || !text.trim()}>Envoyer</button>
          </form>
        </section>

        <aside className="prospect-live">
          <h2>🔴 Lives des Gold Callers</h2>
          <ul className="live-agents">
            {liveAgents.length === 0 && <li className="mu">Aucun live en cours.</li>}
            {liveAgents.map((a) => (
              <li key={a.id}>
                <button
                  className={viewingLive?.id === a.id ? 'on' : ''}
                  onClick={() => { setViewingLive(a); setLiveComments([]) }}
                >
                  🔴 {a.name}
                </button>
              </li>
            ))}
          </ul>

          {viewingLive && (
            <div className="live-view">
              <h3>Vous regardez {viewingLive.name}</h3>
              {liveAgents.some((a) => a.id === viewingLive.id)
                ? <LiveOverlay comments={liveComments}><LiveViewer key={viewingLive.id} hostId={viewingLive.id} myId={user.id} /></LiveOverlay>
                : <p className="mu">Ce live est terminé.</p>}
              <form onSubmit={(e) => { e.preventDefault(); publishLive() }} className="live-form">
                <input value={liveDraft} onChange={(e) => setLiveDraft(e.target.value)} placeholder="Commenter le live..." aria-label="Commentaire" />
                <button className="acc" disabled={!liveDraft.trim()}>Envoyer</button>
              </form>
            </div>
          )}
        </aside>
      </main>
    </div>
  )
}