import { useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabaseClient.js'

const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] }
const tx = (ch, event, payload) => ch.send({ type: 'broadcast', event, payload })

/* Qui est en live (Supabase Presence). À appeler une seule fois par page. */
export function useLives(myId, name) {
  const [lives, setLives] = useState([])
  const ch = useRef(null)
  useEffect(() => {
    const c = supabase.channel('lives', { config: { presence: { key: myId } } })
    c.on('presence', { event: 'sync' }, () => {
      setLives(Object.entries(c.presenceState())
        .filter(([id]) => id !== myId)
        .map(([id, v]) => ({ id, name: v[0].name })))
    }).subscribe()
    ch.current = c
    return () => { supabase.removeChannel(c) }
  }, [myId])
  const setOnAir = (on) => (on ? ch.current?.track({ name }) : ch.current?.untrack())
  return { lives, setOnAir }
}

/* Diffuseur : envoie sa caméra à chaque spectateur. Renvoie le nombre de spectateurs. */
export function useBroadcast(myId, stream) {
  const [viewers, setViewers] = useState(0)
  useEffect(() => {
    if (!stream) return
    const peers = new Map()
    const c = supabase.channel('live_' + myId)
    const count = () => setViewers(peers.size)
    const drop = (id) => { peers.get(id)?.close(); peers.delete(id); count() }
    c.on('broadcast', { event: 'join' }, async ({ payload: { from } }) => {
      drop(from)
      const pc = new RTCPeerConnection(ICE)
      peers.set(from, pc); count()
      stream.getTracks().forEach((t) => pc.addTrack(t, stream))
      pc.onicecandidate = (e) => e.candidate && tx(c, 'ice-v', { to: from, c: e.candidate })
      await pc.setLocalDescription(await pc.createOffer())
      tx(c, 'offer', { to: from, sdp: pc.localDescription })
    })
      .on('broadcast', { event: 'answer' }, ({ payload }) => peers.get(payload.from)?.setRemoteDescription(payload.sdp))
      .on('broadcast', { event: 'ice-h' }, ({ payload }) => peers.get(payload.from)?.addIceCandidate(payload.c).catch(() => {}))
      .on('broadcast', { event: 'leave' }, ({ payload }) => drop(payload.from))
      .subscribe()
    return () => {
      peers.forEach((pc) => pc.close())
      setViewers(0)
      supabase.removeChannel(c)
    }
  }, [myId, stream])
  return viewers
}

/* Spectateur : reçoit la vidéo du diffuseur. */
export function LiveViewer({ hostId, myId }) {
  const video = useRef(null)
  useEffect(() => {
    let pc
    const c = supabase.channel('live_' + hostId)
    c.on('broadcast', { event: 'offer' }, async ({ payload }) => {
      if (payload.to !== myId) return
      pc?.close()
      pc = new RTCPeerConnection(ICE)
      pc.ontrack = (e) => { if (video.current) video.current.srcObject = e.streams[0] }
      pc.onicecandidate = (e) => e.candidate && tx(c, 'ice-h', { from: myId, c: e.candidate })
      await pc.setRemoteDescription(payload.sdp)
      await pc.setLocalDescription(await pc.createAnswer())
      tx(c, 'answer', { from: myId, sdp: pc.localDescription })
    })
      .on('broadcast', { event: 'ice-v' }, ({ payload }) => payload.to === myId && pc?.addIceCandidate(payload.c).catch(() => {}))
      .subscribe((s) => s === 'SUBSCRIBED' && tx(c, 'join', { from: myId }))
    return () => { tx(c, 'leave', { from: myId }); pc?.close(); supabase.removeChannel(c) }
  }, [hostId, myId])
  return <video ref={video} autoPlay playsInline controls style={{ width: '100%', background: '#000', borderRadius: 8, minHeight: 180 }} />
}