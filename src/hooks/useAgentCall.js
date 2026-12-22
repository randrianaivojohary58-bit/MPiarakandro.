import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabaseClient.js'

const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] }

export default function useAgentCall({ myId }) {
  const chanRef = useRef(null)
  const pcRef = useRef(null)
  const localStreamRef = useRef(null)
  const remoteStreamRef = useRef(null)
  const peerRef = useRef(null)
  const onMsgRef = useRef(null)
  const onStreamRef = useRef(null)
  const [connected, setConnected] = useState(false)
  const [muted, setMuted] = useState(false)
  const [camOff, setCamOff] = useState(false)

  const channelName = (a, b) => {
    const [x, y] = [a, b].sort()
    return `agent_call_${x}_${y}`
  }

  const join = useCallback((peerId) => {
    leave()
    peerRef.current = peerId
    const chan = supabase.channel(channelName(myId, peerId), { config: { broadcast: { self: false } } })
    chan.on('broadcast', { event: 'msg' }, ({ payload }) => {
      if (onMsgRef.current) onMsgRef.current(payload)
    })
    chan.subscribe()
    chanRef.current = chan
  }, [myId])

  const leave = useCallback(() => {
    try { pcRef.current?.close() } catch { /* ignore */ }
    pcRef.current = null
    localStreamRef.current?.getTracks().forEach((t) => t.stop())
    localStreamRef.current = null
    remoteStreamRef.current = null
    if (chanRef.current) supabase.removeChannel(chanRef.current)
    chanRef.current = null
    peerRef.current = null
    setConnected(false)
  }, [])

  const send = useCallback((kind, payload) => {
    if (!chanRef.current) return
    chanRef.current.send({ type: 'broadcast', event: 'msg', payload: { kind, ...payload } })
  }, [])

  const onMessage = useCallback((cb) => { onMsgRef.current = cb }, [])
  const onStream = useCallback((cb) => { onStreamRef.current = cb }, [])

  // --- WebRTC ---
  const ensurePc = useCallback(async () => {
    if (pcRef.current) return pcRef.current
    const pc = new RTCPeerConnection(ICE)
    pc.onicecandidate = (e) => {
      if (e.candidate) send('ice', { candidate: e.candidate })
    }
    pc.ontrack = (e) => {
      remoteStreamRef.current = e.streams[0]
      if (onStreamRef.current) onStreamRef.current(e.streams[0])
    }
    pc.onconnectionstatechange = () => {
      setConnected(pc.connectionState === 'connected')
    }
    pcRef.current = pc
    return pc
  }, [send])

  const getLocalMedia = useCallback(async (wantVideo = true) => {
    if (localStreamRef.current) return localStreamRef.current
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: wantVideo })
    localStreamRef.current = stream
    return stream
  }, [])

  const startCall = useCallback(async (peerId, wantVideo = true) => {
    join(peerId)
    const pc = await ensurePc()
    const stream = await getLocalMedia(wantVideo)
    stream.getTracks().forEach((t) => pc.addTrack(t, stream))
    const offer = await pc.createOffer()
    await pc.setLocalDescription(offer)
    send('offer', { sdp: pc.localDescription })
  }, [join, ensurePc, getLocalMedia, send])

  const handleMessage = useCallback(async (msg) => {
    if (!msg || !msg.kind) return
    if (msg.kind === 'offer') {
      const pc = await ensurePc()
      const stream = await getLocalMedia(true)
      stream.getTracks().forEach((t) => pc.addTrack(t, stream))
      await pc.setRemoteDescription(msg.sdp)
      const answer = await pc.createAnswer()
      await pc.setLocalDescription(answer)
      send('answer', { sdp: pc.localDescription })
    } else if (msg.kind === 'answer') {
      const pc = pcRef.current
      if (pc) await pc.setRemoteDescription(msg.sdp)
    } else if (msg.kind === 'ice') {
      const pc = pcRef.current
      if (pc) await pc.addIceCandidate(msg.candidate).catch(() => {})
    } else if (msg.kind === 'hangup') {
      leave()
    }
  }, [ensurePc, getLocalMedia, send, leave])

  // Branchement automatique : tout message 'offer/answer/ice' passe par handleMessage
  useEffect(() => {
    const prev = onMsgRef.current
    onMsgRef.current = (msg) => {
      if (prev) prev(msg)
      handleMessage(msg)
    }
    return () => { onMsgRef.current = prev }
  }, [handleMessage])

  const toggleMute = useCallback(() => {
    const t = localStreamRef.current?.getAudioTracks()[0]
    if (!t) return
    t.enabled = !t.enabled
    setMuted(!t.enabled)
  }, [])

  const toggleCam = useCallback(() => {
    const t = localStreamRef.current?.getVideoTracks()[0]
    if (!t) return
    t.enabled = !t.enabled
    setCamOff(!t.enabled)
  }, [])

  const hangup = useCallback(() => {
    send('hangup', {})
    leave()
  }, [send, leave])

  return {
    join, leave, send, onMessage, onStream,
    startCall, handleMessage, hangup,
    toggleMute, toggleCam,
    connected, muted, camOff,
    localStreamRef, remoteStreamRef,
  }
}