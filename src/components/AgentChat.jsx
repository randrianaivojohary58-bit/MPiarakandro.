import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { useToast } from './Toast.jsx'
import { listColleagues, listAgentMessages, sendAgentMessage, markMessagesRead, startAgentCall } from '../api.js'
import { supabase } from '../lib/supabaseClient.js'

export default function AgentChat({ role }) {
  const { user } = useAuth()
  const toast = useToast()
  const [colleagues, setColleagues] = useState([])
  const [selected, setSelected] = useState(null)
  const [messages, setMessages] = useState([])
  const [text, setText] = useState('')
  const [loading, setLoading] = useState(true)
  const [unread, setUnread] = useState({})
  const box = useRef(null)
  const selectedRef = useRef(null)
  selectedRef.current = selected
  const colleaguesRef = useRef([])
  colleaguesRef.current = colleagues

  // Charge les collègues
  useEffect(() => {
    listColleagues(role)
      .then((list) => {
        const others = list.filter((c) => c.user_id !== user.id)
        setColleagues(others)
        const init = {}
        others.forEach((c) => { init[c.user_id] = 0 })
        setUnread(init)
      })
      .catch((e) => toast('Impossible de charger les collègues : ' + e.message, 'err'))
      .finally(() => setLoading(false))
  }, [role, user.id, toast])

  // Temps réel : messages reçus
  useEffect(() => {
    const channel = supabase
      .channel('agent_chat_inbox_' + user.id)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'agent_messages',
        filter: `receiver_id=eq.${user.id}`,
      }, (payload) => {
        const from = payload.new.sender_id
        const isOpen = selectedRef.current?.user_id === from
        if (isOpen) {
          setMessages((m) => {
            if (m.some((x) => x.id === payload.new.id)) return m
            return [...m, { id: payload.new.id, sender_id: from, receiver_id: user.id, content: payload.new.content, created_at: payload.new.created_at }]
          })
          markMessagesRead(user.id, from).catch(() => {})
        } else {
          setUnread((u) => ({ ...u, [from]: (u[from] || 0) + 1 }))
          const colleague = colleaguesRef.current.find((c) => c.user_id === from)
          if (colleague) toast(`Nouveau message de ${colleague.name}`, 'ok')
        }
      })
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [user.id, toast])

  // Temps réel : appels entrants
  useEffect(() => {
    const channel = supabase
      .channel('agent_calls_' + user.id)
      .on('postgres_changes', {
        event: 'INSERT', schema: 'public', table: 'agent_calls',
        filter: `receiver_id=eq.${user.id}`,
      }, (payload) => {
        if (payload.new.status === 'ringing') {
          const caller = colleaguesRef.current.find((c) => c.user_id === payload.new.caller_id)
          toast(`📞 Appel entrant de ${caller?.name || 'un collègue'}`, 'ok')
        }
      })
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [user.id, toast])

  // Charge les messages quand on sélectionne
  useEffect(() => {
    if (!selected) { setMessages([]); return }
    listAgentMessages(user.id, selected.user_id)
      .then((msgs) => {
        setMessages(msgs.map((m) => ({
          id: m.id, sender_id: m.sender_id, receiver_id: m.receiver_id,
          content: m.content, created_at: m.created_at,
        })))
        markMessagesRead(user.id, selected.user_id).catch(() => {})
        setUnread((u) => ({ ...u, [selected.user_id]: 0 }))
      })
      .catch((e) => toast('Impossible de charger les messages : ' + e.message, 'err'))
  }, [selected, user.id, toast])

  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight
  }, [messages.length])

  const submit = async (e) => {
    e.preventDefault()
    const v = text.trim()
    if (!v || !selected) return
    setText('')
    try {
      await sendAgentMessage(user.id, selected.user_id, v)
      setMessages((m) => [...m, {
        sender_id: user.id, receiver_id: selected.user_id,
        content: v, created_at: new Date().toISOString(),
      }])
    } catch (err) {
      toast('Envoi impossible : ' + err.message, 'err')
    }
  }

  const callColleague = async (colleague) => {
    try {
      await startAgentCall(user.id, colleague.user_id)
      toast(`Appel vers ${colleague.name}…`)
    } catch (e) {
      toast('Appel impossible : ' + e.message, 'err')
    }
  }

  const sortedColleagues = [...colleagues].sort((a, b) => {
    const ua = unread[a.user_id] || 0
    const ub = unread[b.user_id] || 0
    if (ua !== ub) return ub - ua
    return a.name.localeCompare(b.name)
  })

  if (loading) return <section className="agent-chat"><p className="mu">Chargement…</p></section>

  return (
    <section className="agent-chat">
      <h2>Discussion entre agents {role === 'GOLD_CALLER' ? 'Gold Caller' : 'Mailing'}</h2>
      <div className="agent-chat-layout">
        <ul className="agent-chat-list">
          {sortedColleagues.length === 0 && (
            <li className="mu">Aucun collègue actif pour ce rôle.</li>
          )}
          {sortedColleagues.map((c) => {
            const n = unread[c.user_id] || 0
            return (
              <li key={c.user_id} className="agent-row">
                <button
                  className={selected?.user_id === c.user_id ? 'on' : ''}
                  onClick={() => setSelected(c)}
                >
                  {c.name}
                  {n > 0 && <span className="bd">{n}</span>}
                </button>
                <button
                  className="call-btn"
                  onClick={() => callColleague(c)}
                  title="Appeler ce collègue"
                  aria-label={`Appeler ${c.name}`}
                >
                  📞
                </button>
              </li>
            )
          })}
        </ul>
        <div className="agent-chat-panel">
          {selected ? (
            <>
              <h3>{selected.name}</h3>
              <div className="agent-chat-msgs" ref={box}>
                {messages.length === 0 && (
                  <p className="mu">Aucun message pour l’instant. Écrivez le premier.</p>
                )}
                {messages.map((m, i) => (
                  <div key={i} className={'msg ' + (m.sender_id === user.id ? 'me' : 'them')}>
                    {m.content}
                  </div>
                ))}
              </div>
              <form onSubmit={submit}>
                <input
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Écrire à un collègue..."
                  aria-label="Message"
                />
                <button className="acc" disabled={!text.trim()}>Envoyer</button>
              </form>
            </>
          ) : (
            <p className="mu">Choisissez un collègue pour discuter.</p>
          )}
        </div>
      </div>
    </section>
  )
}