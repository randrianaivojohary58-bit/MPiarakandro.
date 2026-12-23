import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { useToast } from './Toast.jsx'
import { supabase } from '../lib/supabaseClient.js'

export default function RealProspectChat({ prospect }) {
  const { user } = useAuth()
  const toast = useToast()
  const [messages, setMessages] = useState([])
  const [text, setText] = useState('')
  const [loading, setLoading] = useState(true)
  const box = useRef(null)

  // Charge les messages entre l'agent et ce prospect
  useEffect(() => {
    if (!prospect) { setMessages([]); return }
    setLoading(true)
    supabase
      .from('prospect_messages')
      .select('*')
      .eq('prospect_id', prospect.user_id)
      .eq('agent_id', user.id)
      .order('created_at', { ascending: true })
      .then(({ data, error }) => {
        if (error) { toast('Impossible de charger les messages : ' + error.message, 'err'); return }
        setMessages(data)
        setLoading(false)
      })
  }, [prospect, user.id, toast])

  // Temps réel : messages du prospect
  useEffect(() => {
    if (!prospect) return
    const channel = supabase
      .channel('agent_prospect_' + user.id + '_' + prospect.user_id)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'prospect_messages',
        filter: `prospect_id=eq.${prospect.user_id}`,
      }, (payload) => {
        if (payload.new.agent_id === user.id) {
          setMessages((m) => {
            if (m.some((x) => x.id === payload.new.id)) return m
            return [...m, payload.new]
          })
        }
      })
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [prospect, user.id])

  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight
  }, [messages.length])

  const submit = async (e) => {
    e.preventDefault()
    const v = text.trim()
    if (!v || !prospect) return
    setText('')
    try {
      await supabase.from('prospect_messages').insert({
        prospect_id: prospect.user_id,
        agent_id: user.id,
        content: v,
        sender_role: 'AGENT',
      })
    } catch (err) {
      toast('Envoi impossible : ' + err.message, 'err')
    }
  }

  if (!prospect) return <section className="chat"><p className="mu">Choisissez un prospect.</p></section>
  if (loading) return <section className="chat"><p className="mu">Chargement…</p></section>

  return (
    <section className="chat">
      <h2>{prospect.name} <span className="chip" style={{ marginLeft: 8, fontSize: 10 }}>Prospect réel</span></h2>
      <div id="mmsgs" ref={box}>
        {messages.length === 0 && <p className="mu">Aucun message. Écrivez le premier.</p>}
        {messages.map((m) => (
          <div key={m.id} className={'m ' + (m.sender_role === 'AGENT' ? 'a' : 'p')}>
            <span>{m.content}</span>
          </div>
        ))}
      </div>
      <form onSubmit={submit}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Écrire au prospect..." aria-label="Message" />
        <button className="acc" disabled={!text.trim()}>Envoyer</button>
      </form>
    </section>
  )
}