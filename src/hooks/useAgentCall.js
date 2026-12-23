import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabaseClient.js'

const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] }

/**
 * Hook d'appel WebRTC + Broadcast.
 * - join(userId) : rejoint le canal Broadcast pour cet appel
 * - startCall(userId, video) : crée l'offre WebRTC
 * - hangup() : raccroche et nettoie
 * - send(kind, data) : envoie un message Broadcast (text, asset)
 * - onMessage(cb) : reçoit les messages Broadcast
 * - onStream(cb) : reçoit le flux vidéo distant
 */
export default function useAgentCall({ myId }) {
  const [muted, setMuted] = useState(false)
  const [camOff, setCamOff] = useState(false)
  const [connected, setConnected] = useState(false)
  const localStreamRef = useRef(null)
  const remoteStreamRef = useRef(null)
  const pcRef = useRef(null)
  const channelRef = useRef(null)
  const peerIdRef = useRef(null)
  const onMessageRef = useRef(() => {})
  const onStreamRef = useRef(() => {})

  // Crée le canal Broadcast pour un appel avec `peerId`
  const join = (peerId) => {
    if (channelRef.current) {
      supabase.removeChannel(channelRef.current)
      channelRef.current = null
    }
    peerIdRef.current = peerId
    const room = [myId, peerId].sort().join('_')
    const channel = supabase.channel('call_' + room, {
      config: { broadcast: { self: false } },
    })
    channel
      .on('broadcast', { event: 'webrtc' }, (payload) => handleSignal(payload.payload))
      .on('broadcast', { event: 'text' }, (payload) => onMessageRef.current({ kind: 'text', ...payload.payload }))
      .on('broadcast', { event: 'asset' }, (payload) => onMessageRef.current({ kind: 'asset', ...payload.payload }))
      .subscribe()
    channelRef.current = channel
  }

  // Prépare la connexion WebRTC (PC + flux local)
  const ensurePC = async (video = true) => {
    if (pcRef.current) return pcRef.current
    const pc = new RTCPeerConnection(ICE)
    pcRef.current = pc
    pc.onicecandidate = (e) => {
      if (e.candidate) channelRef.current?.send({ type: 'broadcast', event: 'webrtc', payload: { type: 'ice', candidate: e.candidate } })
    }
    pc.ontrack = (e) => {
      remoteStreamRef.current = e.streams[0]
      onStreamRef.current(e.streams[0])
      setConnected(true)
    }
    // Flux local
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video, audio: true })
      localStreamRef.current = stream
      stream.getTracks().forEach((t) => pc.addTrack(t, stream))
    } catch (e) {
      // Pas de caméra/micro : on continue en audio seul ou sans flux
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
        localStreamRef.current = stream
        stream.getTracks().forEach((t) => pc.addTrack(t, stream))
      } catch { /* ignore */ }
    }
    return pc
  }

  // Côté appelant : crée l'offre
  const startCall = async (peerId, video = true) => {
    join(peerId)
    const pc = await ensurePC(video)
    const offer = await pc.createOffer()
    await pc.setLocalDescription(offer)
    channelRef.current?.send({ type: 'broadcast', event: 'webrtc', payload: { type: 'offer', sdp: offer } })
  }

  // Traite les signaux WebRTC reçus
  const handleSignal = async (msg) => {
    if (!msg) return
    try {
      if (msg.type === 'offer') {
        const pc = await ensurePC(true)
        await pc.setRemoteDescription(msg.sdp)
        const answer = await pc.createAnswer()
        await pc.setLocalDescription(answer)
        channelRef.current?.send({ type: 'broadcast', event: 'webrtc', payload: { type: 'answer', sdp: answer } })
      } else if (msg.type === 'answer') {
        const pc = pcRef.current
        if (pc) await pc.setRemoteDescription(msg.sdp)
      } else if (msg.type === 'ice') {
        const pc = pcRef.current
        if (pc) await pc.addIceCandidate(msg.candidate)
      }
    } catch (e) {
      console.warn('WebRTC signal error', e)
    }
  }

  // Raccroche
  const hangup = () => {
    pcRef.current?.close()
    pcRef.current = null
    localStreamRef.current?.getTracks().forEach((t) => t.stop())
    localStreamRef.current = null
    remoteStreamRef.current = null
    if (channelRef.current) {
      supabase.removeChannel(channelRef.current)
      channelRef.current = null
    }
    setConnected(false)
    setMuted(false)
    setCamOff(false)
  }

  const leave = hangup

  const send = (kind, data) => {
    channelRef.current?.send({ type: 'broadcast', event: kind, payload: { from: myId, ...data } })
  }

  const toggleMute = () => {
    const s = localStreamRef.current
    if (!s) return
    const audio = s.getAudioTracks()[0]
    if (audio) { audio.enabled = !audio.enabled; setMuted(!audio.enabled) }
  }

  const toggleCam = () => {
    const s = localStreamRef.current
    if (!s) return
    const vid = s.getVideoTracks()[0]
    if (vid) { vid.enabled = !vid.enabled; setCamOff(!vid.enabled) }
  }

  const onMessage = (cb) => { onMessageRef.current = cb }
  const onStream = (cb) => { onStreamRef.current = cb }

  useEffect(() => () => hangup(), []) // eslint-disable-line react-hooks/exhaustive-deps

  return {
    join, startCall, hangup, leave, send,
    onMessage, onStream,
    toggleMute, toggleCam,
    muted, camOff, connected,
    localStreamRef, remoteStreamRef,
  }
}