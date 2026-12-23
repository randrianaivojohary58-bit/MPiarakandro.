import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabaseClient.js'
import { startAgentCall, updateAgentCall } from '../api.js'
import RealProspectChat from '../components/RealProspectChat.jsx'

/* Appel vidéo réel (prospect ou collègue) */
export function useCall(myId, rtc, onEnd) {
  const [call, setCall] = useState(null) // { id, peer, status, t }
  const ref = useRef(null)
  const set = (v) => { ref.current = v; setCall(v) }

  const finish = (msg) => {
    const c = ref.current
    if (!c) return
    set(null)
    rtc.hangup()
    onEnd({ name: c.peer.name, msg, d: c.t ? Math.floor((Date.now() - c.t) / 1000) : 0 })
  }
  const hang = () => { if (ref.current?.id) updateAgentCall(ref.current.id, 'ended').catch(() => {}); finish('Appel terminé') }

  const start = async (peer) => {
    if (ref.current) return
    set({ peer, status: 'ringing' })
    rtc.join(peer.user_id)
    try {
      const row = await startAgentCall(myId, peer.user_id)
      set({ ...ref.current, id: row.id })
    } catch { finish('Appel impossible') }
  }

  const answer = (id, peer) => {
    if (ref.current) return updateAgentCall(id, 'busy').catch(() => {})
    set({ id, peer, status: 'live', t: Date.now() })
    rtc.join(peer.user_id)
    updateAgentCall(id, 'accepted').catch(() => {})
  }

  // La vidéo démarre seulement quand l'autre a vraiment décroché
  const onUpdate = useRef(null)
  onUpdate.current = (row) => {
    const c = ref.current
    if (!c || row.id !== c.id) return
    if (row.status === 'accepted' && c.status === 'ringing') {
      set({ ...c, status: 'live', t: Date.now() })
      setTimeout(() => rtc.startCall(c.peer.user_id, true)?.catch(() => {}), 800)
    } else if (['ended', 'rejected', 'busy'].includes(row.status)) finish('Terminé par le correspondant')
  }
  useEffect(() => {
    const ch = supabase.channel('call_updates_' + myId)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'agent_calls' }, (p) => onUpdate.current(p.new))
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [myId])

  return { call, start, answer, hang }
}

export default function CallPanel({ call, rtc, prospect }) {
  const local = useRef(null)
  const remote = useRef(null)
  useEffect(() => { rtc.onStream((s) => { if (remote.current) remote.current.srcObject = s }) })
  useEffect(() => {
    const s = rtc.localStreamRef.current
    if (local.current && local.current.srcObject !== s) local.current.srcObject = s
  })
  const style = { width: '50%', background: '#000', borderRadius: 8, minHeight: 180 }
  return (
    <>
      {call && (
        <section className="card">
          <h2>{call.peer.name} : {call.status === 'live' ? 'en ligne' : 'ça sonne…'}</h2>
          <div style={{ display: 'flex', gap: 8 }}>
            <video ref={local} autoPlay muted playsInline style={style} />
            <video ref={remote} autoPlay playsInline style={style} />
          </div>
          <div className="row">
            <button onClick={() => rtc.toggleMute()} className={rtc.muted ? 'danger' : ''}>🎤 Micro</button>
            <button onClick={() => rtc.toggleCam()} className={rtc.camOff ? 'danger' : ''}>📷 Caméra</button>
          </div>
        </section>
      )}
      {prospect && <RealProspectChat prospect={prospect} />}
    </>
  )
}