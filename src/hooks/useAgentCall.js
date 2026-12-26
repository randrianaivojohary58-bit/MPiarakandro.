import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabaseClient.js'

const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] }
// Serveur TURN facultatif, pour les réseaux qui bloquent la vidéo directe
if (import.meta.env.VITE_TURN_URL) {
  ICE.iceServers.push({
    urls: import.meta.env.VITE_TURN_URL,
    username: import.meta.env.VITE_TURN_USERNAME,
    credential: import.meta.env.VITE_TURN_CREDENTIAL,
  })
}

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
  const pcPromiseRef = useRef(null)
  const callerRef = useRef(false)
  const readyRef = useRef(Promise.resolve())
  const iceQueueRef = useRef([])
  const sessionRef = useRef(0) // change à chaque raccrochage
  const [, setLocalReady] = useState(false)

  const signal = (payload) => channelRef.current?.send({ type: 'broadcast', event: 'webrtc', payload })

  // Rejoint le canal de l'appel (une seule fois par appel)
  const join = (peerId) => {
    if (channelRef.current && peerIdRef.current === peerId) return readyRef.current
    if (channelRef.current) supabase.removeChannel(channelRef.current)
    peerIdRef.current = peerId
    const room = [myId, peerId].sort().join('_')
    const channel = supabase.channel('call_' + room, { config: { broadcast: { self: false } } })
    channelRef.current = channel
    readyRef.current = new Promise((resolve) => {
      channel
        .on('broadcast', { event: 'webrtc' }, (p) => handleSignal(p.payload))
        .on('broadcast', { event: 'text' }, (p) => onMessageRef.current({ kind: 'text', ...p.payload }))
        .on('broadcast', { event: 'asset' }, (p) => onMessageRef.current({ kind: 'asset', ...p.payload }))
        .subscribe((status) => {
          if (status !== 'SUBSCRIBED') return
          signal({ type: 'ready' })
          resolve()
        })
    })
    return readyRef.current
  }

  const getMedia = async (video) => {
    try {
      return await navigator.mediaDevices.getUserMedia({ video, audio: true })
    } catch (e) {
      alert(`Caméra indisponible (${e.name}). L'appel continue sans image.`)
      try {
        return await navigator.mediaDevices.getUserMedia({ audio: true })
      } catch (e2) {
        alert(`Micro indisponible (${e2.name}).`)
        return null
      }
    }
  }

  // Prépare la connexion : une seule fois, et seulement quand la caméra est prête
  const ensurePC = (video = true) => {
    if (pcPromiseRef.current) return pcPromiseRef.current
    const session = sessionRef.current
    pcPromiseRef.current = (async () => {
      const stream = await getMedia(video)
      if (session !== sessionRef.current) { // raccroché entre-temps
        stream?.getTracks().forEach((t) => t.stop())
        return null
      }
      const pc = new RTCPeerConnection(ICE)
      pcRef.current = pc
      pc.onicecandidate = (e) => e.candidate && signal({ type: 'ice', candidate: e.candidate })
      pc.ontrack = (e) => {
        remoteStreamRef.current = e.streams[0]
        onStreamRef.current(e.streams[0])
        setConnected(true)
      }
      localStreamRef.current = stream
      stream?.getTracks().forEach((t) => pc.addTrack(t, stream))
      // Sans caméra ou micro, on reçoit quand même l'autre personne
      if (callerRef.current) {
        for (const kind of ['audio', 'video']) {
          if (!stream?.getTracks().some((t) => t.kind === kind)) pc.addTransceiver(kind, { direction: 'recvonly' })
        }
      }
      setLocalReady(true)
      return pc
    })()
    return pcPromiseRef.current
  }

  // Côté appelant : l'offre part seulement quand l'autre a répondu « ready »
  const startCall = async (peerId, video = true) => {
    callerRef.current = true
    const ready = join(peerId)
    await ensurePC(video)
    await ready
    signal({ type: 'hello' })
  }

  const addQueuedIce = async (pc) => {
    for (const c of iceQueueRef.current.splice(0)) await pc.addIceCandidate(c)
  }

  const handleSignal = async (msg) => {
    if (!msg) return
    try {
      if (msg.type === 'hello') {
        signal({ type: 'ready' })
      } else if (msg.type === 'ready' && callerRef.current) {
        const pc = await ensurePC(true)
        if (!pc || pc.remoteDescription) return
        if (pc.signalingState === 'stable') await pc.setLocalDescription(await pc.createOffer())
        signal({ type: 'offer', sdp: pc.localDescription })
      } else if (msg.type === 'offer') {
        const pc = await ensurePC(true)
        if (!pc || pc.signalingState !== 'stable' || pc.remoteDescription) return
        await pc.setRemoteDescription(msg.sdp)
        await addQueuedIce(pc)
        await pc.setLocalDescription(await pc.createAnswer())
        signal({ type: 'answer', sdp: pc.localDescription })
      } else if (msg.type === 'answer') {
        const pc = pcRef.current
        if (pc?.signalingState !== 'have-local-offer') return
        await pc.setRemoteDescription(msg.sdp)
        await addQueuedIce(pc)
      } else if (msg.type === 'ice') {
        const pc = pcRef.current
        if (pc?.remoteDescription) await pc.addIceCandidate(msg.candidate)
        else iceQueueRef.current.push(msg.candidate)
      }
    } catch (e) {
      console.warn('WebRTC signal error', e)
    }
  }

  // Raccroche
  const hangup = () => {
    sessionRef.current++
    pcPromiseRef.current = null
    callerRef.current = false
    iceQueueRef.current = []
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
  const onStream = (cb) => {
    onStreamRef.current = cb
    if (remoteStreamRef.current) cb(remoteStreamRef.current)
  }

  useEffect(() => () => hangup(), []) // eslint-disable-line react-hooks/exhaustive-deps

  return {
    join, startCall, hangup, leave, send,
    onMessage, onStream,
    toggleMute, toggleCam,
    muted, camOff, connected,
    localStreamRef, remoteStreamRef,
  }
}