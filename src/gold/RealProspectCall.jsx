import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabaseClient.js'
import { useToast } from '../components/Toast.jsx'

/**
 * Appel WebRTC vers un prospect réel.
 * Utilise la même table `agent_calls` mais avec `caller_id = agent` et `receiver_id = prospect`.
 */
export default function RealProspectCall({ prospect, agentCall, onEnd }) {
  const toast = useToast()
  const localVideo = useRef(null)
  const remoteVideo = useRef(null)
  const [inCall, setInCall] = useState(false)
  const [status, setStatus] = useState('–')

  // Démarre l'appel
  const start = async () => {
    if (!prospect || inCall) return
    setInCall(true)
    setStatus('📞 Appel vers ' + prospect.name + '…')
    try {
      // Crée la ligne agent_calls
      const { data: u } = await supabase.auth.getUser()
      const { data: row, error } = await supabase
        .from('agent_calls')
        .insert({
          caller_id: u.user.id,
          receiver_id: prospect.user_id,
          status: 'ringing',
        })
        .select()
        .single()
      if (error) throw error
      // Lance WebRTC
      agentCall.join(prospect.user_id)
      agentCall.startCall(prospect.user_id, true).catch(() => {})
      setStatus('🟢 ' + prospect.name + ' a décroché')
    } catch (e) {
      toast('Appel impossible : ' + e.message, 'err')
      setInCall(false)
    }
  }

  // Raccroche
  const hang = async () => {
    setInCall(false)
    setStatus('⏹ Appel terminé')
    agentCall.hangup()
    onEnd?.()
  }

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

  if (!prospect) return null

  return (
    <div className="real-prospect-call">
      <h3>Appel vers {prospect.name}</h3>
      {inCall && (
        <>
          <p className="mu">{status}</p>
          <div style={{ display: 'flex', gap: 8 }}>
            <video ref={localVideo} autoPlay muted playsInline style={{ width: '50%', background: '#000', borderRadius: 8, minHeight: 140 }} />
            <video ref={remoteVideo} autoPlay playsInline style={{ width: '50%', background: '#000', borderRadius: 8, minHeight: 140 }} />
          </div>
          <div className="row">
            <button onClick={() => agentCall.toggleMute()} className={agentCall.muted ? 'danger' : ''}>🎤</button>
            <button onClick={() => agentCall.toggleCam()} className={agentCall.camOff ? 'danger' : ''}>📷</button>
            <button className="danger" onClick={hang}>⛔ Raccrocher</button>
          </div>
        </>
      )}
      {!inCall && (
        <button className="accent" onClick={start}>✆ Appeler {prospect.name}</button>
      )}
    </div>
  )
}