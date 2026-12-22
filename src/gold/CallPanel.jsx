import { useEffect, useRef, useState } from 'react'
import Coach from './Coach.jsx'
import {
  DM, EM, EMO_LABEL, FB, PERS, R, VM, VOICE_FX, REA, classify, fmt, moodDelta,
  newProspect, parseReply,
} from './prospects.js'
import { respondCall, aiAvailable } from './callEngine.js'

const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const beep = () => {
  try {
    const a = new AudioContext(), o = a.createOscillator(), g = a.createGain()
    o.frequency.value = 440; o.connect(g); g.connect(a.destination); g.gain.value = 0.08
    o.start(); setTimeout(() => { o.stop(); a.close() }, 700)
  } catch { /* ignore */ }
}

/** Moteur d'appel : prospect simulé OU agent réel (via WebRTC + Broadcast). */
export function useCallEngine({ voice, agentCall, onChat, onViewer, onHeart, onEnd, onOutcome, onCallStart }) {
  const [cfg, setCfg] = useState({ k: 'random', g: 'any', lang: 'mix' })
  const [pr, setPr] = useState(null)
  const prRef = useRef(null)
  const [callee, setCallee] = useState(null)
  const calleeRef = useRef(null)
  const [mood, setMood] = useState(50)
  const moodRef = useRef(50)
  const [moodHist, setMoodHist] = useState([])
  const [inCall, setInCall] = useState(false)
  const cr = useRef(null)
  const deaf = useRef(false)
  const used = useRef(false)
  const acted = useRef(false)
  const [status, setStatus] = useState('–')
  const [lines, setLines] = useState([])
  const [talking, setTalking] = useState(false)
  const [ringing, setRinging] = useState(false)
  const [emo, setEmo] = useState('')
  const [last, setLast] = useState(null)
  const [t2, setT2] = useState(0)
  const [auto, setAuto] = useState(true)
  const autoRef = useRef(true)
  const cdRef = useRef(0)
  const [cd, setCd] = useState(0)
  const [mic, setMic] = useState(false)
  const cb = useRef({})
  cb.current = { onChat, onViewer, onHeart, onEnd, onOutcome, onCallStart }

  const adjMood = (d) => {
    moodRef.current = Math.max(0, Math.min(100, moodRef.current + d))
    setMood(moodRef.current)
    if (cr.current) setMoodHist((h) => [...h, moodRef.current])
  }

  function newPros(c = cfg) {
    if (cr.current) return
    const p = newProspect(c)
    prRef.current = p; setPr(p)
    calleeRef.current = { type: 'prospect', id: p.name, name: p.name }
    setCallee(calleeRef.current)
    moodRef.current = p.mood; setMood(p.mood); setMoodHist([]); setEmo('')
    setStatus(p.av ? '🟢 Disponible' : '🔴 Occupé')
    used.current = false
  }
  useEffect(() => { newPros() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const changeCfg = (patch) => { const c = { ...cfg, ...patch }; setCfg(c); newPros(c) }

  async function say(text, e = 'neutral') {
    const p = prRef.current, P = PERS[p.k], fx = VOICE_FX[e] || VOICE_FX.neutral
    deaf.current = true; setTalking(true); setEmo(EMO_LABEL[e])
    setLines((l) => [...l, { c: 'pr', w: p.name, t: text }])
    await voice.speak(text, { lang: p.lang, gender: p.g, pitch: P.p * fx[0], rate: P.r * fx[1], idx: Object.keys(PERS).indexOf(p.k) })
    setTimeout(() => { deaf.current = false }, 700)
    setTalking(false)
  }

  async function turn(kind, intent, c) {
    const p = prRef.current
    setStatus('💭 ' + p.name + ' réfléchit…')
    let o = respondCall(p, c, kind, moodRef.current)
    if (o && !o.line) o = null
    if (!o) {
      const cold = moodRef.current < 18
      o = {
        line: cold ? FB[p.lang].cold[0] : R(FB[p.lang][intent] || FB[p.lang].other),
        emo: cold ? 'colere' : moodRef.current > 65 ? 'joie' : moodRef.current < 40 ? 'froid' : 'neutre',
        fin: cold,
        rdv: false,
      }
    } else adjMood(DM[o.emo] || 0)
    if (!o.fin && moodRef.current < 28 && c.h.length >= 2 && Math.random() < 0.3) o = { line: R(FB[p.lang].cold), emo: 'froid', fin: true, rdv: false }
    if (moodRef.current < 8) o.fin = true
    if (cr.current !== c) return
    c.h.push({ r: 'p', t: o.line })
    setStatus('🗣 ' + p.name + ' parle')
    await say(o.line, EM[o.emo])
    if (cr.current === c) setStatus('🟢 En ligne')
    if (o.rdv) { cb.current.onChat('Prospect prêt pour un RDV – validez !'); cb.current.onHeart() }
    if (o.fin) {
      if (o.emo === 'colere' || o.emo === 'froid') cb.current.onViewer(REA.cold)
      finish(o.rdv ? 'Appel terminé – RDV possible' : 'Le prospect a raccroché' + (moodRef.current < 35 ? " (pas d'humeur)" : ''))
    }
  }

  function finish(msg) {
    const c = cr.current
    if (!c) return
    const p = prRef.current
    const agent = calleeRef.current?.type === 'agent' ? calleeRef.current : null
    const d = ((Date.now() - c.t) / 1000) | 0
    const talkSec = c.t2 ? (Date.now() - c.t2) / 1000 : 0
    c.end = true
    setLast({ h: c.h.slice(), p: agent || p, mood: moodRef.current, agent })
    voice.stopSpeak(); setTalking(false); setRinging(false); setT2(0)
    cr.current = null; used.current = true
    setInCall(false); setStatus('⏹ ' + msg)
    cb.current.onEnd({ p: agent || p, d, msg, talkSec, agent })
    cb.current.onChat(`${msg} (${fmt(d)})`)
    if (agent) agentCall?.hangup?.()
  }

  /** Appel vers un prospect simulé. */
  async function startCall() {
    if (cr.current) return
    if (used.current) newPros()
    calleeRef.current = { type: 'prospect', id: prRef.current.name, name: prRef.current.name }
    setCallee(calleeRef.current)
    const p = prRef.current
    const c = (cr.current = { t: Date.now(), t2: 0, talk: false, end: false, pitched: false, h: [] })
    setInCall(true); setLines([]); setMoodHist([moodRef.current]); setStatus('📞 Ça sonne…'); setRinging(true)
    cb.current.onCallStart(); cb.current.onChat('Appel vers ' + p.name); cb.current.onViewer(REA.ring)
    beep(); await sleep(2400); beep(); await sleep(1800)
    setRinging(false)
    if (cr.current !== c) return
    if (!p.av) {
      setStatus('🔴 Occupé – messagerie')
      await say(VM(p)); cb.current.onViewer(REA.busy); finish('Pas de réponse'); return
    }
    setStatus('🟢 Décroché automatiquement'); cb.current.onChat(p.name + ' a décroché automatiquement')
    c.t2 = Date.now(); setT2(c.t2); c.talk = true
    await turn('hello', 'hello', c)
    c.talk = false
  }

  /** Appel vers un agent réel (WebRTC + Broadcast). */
  async function startCallToAgent(agent, opts = {}) {
    if (cr.current) return
    if (!agent) return
    calleeRef.current = { type: 'agent', id: agent.user_id, user_id: agent.user_id, name: agent.name }
    setCallee(calleeRef.current)
    const c = (cr.current = { t: Date.now(), t2: 0, talk: false, end: false, pitched: false, h: [] })
    setInCall(true); setLines([]); setMoodHist([]); setStatus('📞 Appel vers ' + agent.name + '…'); setRinging(true)
    cb.current.onCallStart()
    cb.current.onChat('Appel vers ' + agent.name)
    cb.current.onViewer(REA.ring)
    beep(); await sleep(1200)
    setRinging(false)
    if (cr.current !== c) return
    setStatus('🟢 ' + agent.name + ' a décroché')
    cb.current.onChat(agent.name + ' a décroché')
    c.t2 = Date.now(); setT2(c.t2)
    // Lance WebRTC si demandé (par défaut : vidéo oui si opts.video)
    if (agentCall) {
      agentCall.join(agent.user_id)
      if (opts.caller) {
        // Côté appelant : on crée l'offre
        agentCall.startCall(agent.user_id, opts.video !== false).catch(() => {})
      }
    }
    c.talk = false
  }

  async function agentSay(text) {
    const c = cr.current
    if (!c || c.talk || c.end || !text.trim()) return
    voice.stopSpeak()
    setLines((l) => [...l, { c: 'a', w: 'Vous', t: text }])
    c.h.push({ r: 'a', t: text })
    const isAgent = calleeRef.current?.type === 'agent'
    if (isAgent) {
      // Envoi réel vers l'autre agent
      agentCall?.send?.('text', { from: 'me', text })
      return
    }
    const it = classify(text.toLowerCase())
    adjMood(moodDelta(text, prRef.current, c.pitched, it))
    if (it === 'pitch') c.pitched = true
    if (Math.random() < 0.4) cb.current.onViewer()
    c.talk = true
    await sleep(400 + Math.random() * 600)
    if (cr.current !== c) return
    await turn('reply', it, c)
    c.talk = false
  }

  async function sendAsset(k) {
    const c = cr.current
    if (!c) { cb.current.onChat("Lancez d'abord un appel"); return }
    if (c.talk) return
    const L = { bank: 'le lien bancaire', photo: 'des photos', video: 'la vidéo de présentation' }[k]
    const isAgent = calleeRef.current?.type === 'agent'
    const target = isAgent ? calleeRef.current.name : prRef.current.name
    setLines((l) => [...l, { c: 'a', w: 'Vous', t: '📎 Envoyé : ' + L }])
    c.h.push({ r: 'a', t: `(envoie ${L} par message pendant l'appel)` })
    cb.current.onChat(L + ' envoyé à ' + target)
    if (isAgent) {
      agentCall?.send?.('asset', { asset: k, label: L })
      return
    }
    adjMood(k === 'bank' ? (c.pitched && moodRef.current >= 45 ? 4 : -9) : 5)
    c.talk = true
    await sleep(900 + Math.random() * 700)
    if (cr.current !== c) return
    await turn('reply', 'other', c)
    c.talk = false
  }

  // Réception d'un message de l'autre agent
  useEffect(() => {
    if (!agentCall) return
    agentCall.onMessage((msg) => {
      if (!msg) return
      if (msg.kind === 'text') {
        setLines((l) => [...l, { c: 'pr', w: calleeRef.current?.name || 'Agent', t: msg.text }])
      } else if (msg.kind === 'asset') {
        setLines((l) => [...l, { c: 'pr', w: calleeRef.current?.name || 'Agent', t: '📎 ' + msg.label }])
      }
    })
  }, [agentCall])

  function outcome(o) {
    cb.current.onOutcome(o)
    if (cr.current) finish({ rdv: '✅ RDV obtenu', rap: '⏰ Rappel', ref: '❌ Refus' }[o])
    newPros()
  }

  function toggleMic() {
    if (mic) { voice.stopListen(); setMic(false); return }
    const ok = voice.listen(prRef.current.lang, (t) => { if (!deaf.current && cr.current) agentSay(t) },
      (err) => { setMic(false); cb.current.onChat(err === 'denied' ? 'Micro refusé : autorisez-le dans la barre d’adresse.' : 'Reconnaissance vocale non supportée (utilisez Chrome) – écrivez à la place') })
    setMic(ok)
  }

  autoRef.current = auto
  const startRef = useRef(startCall); startRef.current = startCall
  useEffect(() => {
    const mark = () => { acted.current = true }
    window.addEventListener('pointerdown', mark, { once: true })
    const id = setInterval(() => {
      if (cr.current || !autoRef.current || !acted.current) { cdRef.current = 0; setCd(0); return }
      if (calleeRef.current?.type === 'agent') { cdRef.current = 0; setCd(0); return }
      if (!cdRef.current) cdRef.current = 8
      cdRef.current--; setCd(cdRef.current)
      if (cdRef.current <= 0) { cdRef.current = 0; startRef.current() }
    }, 1000)
    return () => { clearInterval(id); window.removeEventListener('pointerdown', mark); voice.stopSpeak(); voice.stopListen(); cr.current = null }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  return {
    cfg, changeCfg, pr, callee, mood, moodHist, inCall, status, lines, talking, ringing, emo, last, t2, auto, setAuto, cd, mic,
    aiOk: aiAvailable(), newPros: () => newPros(), startCall, startCallToAgent,
    hang: () => finish('Vous avez raccroché'),
    agentSay, sendAsset, outcome, toggleMic, transcript: () => cr.current?.h || [],
  }
}

const spark = (h) => {
  const n = Math.max(h.length, 2)
  return h.map((y, i) => `${((i / (n - 1)) * 200).toFixed(1)},${(44 - y * 0.42).toFixed(1)}`).join(' ')
}

export default function CallPanel({ eng, agentCall }) {
  const [text, setText] = useState('')
  const box = useRef(null)
  const localVideo = useRef(null)
  const remoteVideo = useRef(null)

  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight }, [eng.lines.length])
  const submit = () => { const v = text; setText(''); eng.agentSay(v) }
  const p = eng.pr
  const isAgentCall = eng.callee?.type === 'agent'

  // Branche les flux vidéo locaux et distants
  useEffect(() => {
    if (!agentCall) return
    if (localVideo.current && agentCall.localStreamRef.current) {
      localVideo.current.srcObject = agentCall.localStreamRef.current
    }
  }, [agentCall, eng.inCall])

  useEffect(() => {
    if (!agentCall) return
    agentCall.onStream((stream) => {
      if (remoteVideo.current) remoteVideo.current.srcObject = stream
    })
  }, [agentCall])

  return (
    <section className="card">
      <h2>
        {isAgentCall
          ? <>Conversation avec l’agent <span className="chip soft">📞 {eng.callee.name}</span></>
          : 'Conversation avec le prospect'}
      </h2>

      {!isAgentCall && (
        <>
          <div className="row">
            <select value={eng.cfg.k} onChange={(e) => eng.changeCfg({ k: e.target.value })} disabled={eng.inCall} aria-label="Personnalité">
              <option value="charismatique">Charismatique</option><option value="direct">Direct</option>
              <option value="egocentrique">Égocentrique</option><option value="raffine">Raffiné</option>
              <option value="introverti">Introverti</option><option value="random">Aléatoire</option>
            </select>
            <select style={{ flex: 'none', width: 'auto' }} value={eng.cfg.g} onChange={(e) => eng.changeCfg({ g: e.target.value })} disabled={eng.inCall} aria-label="Genre">
              <option value="any">♀♂</option><option value="F">Femme</option><option value="M">Homme</option>
            </select>
            <button onClick={eng.newPros} disabled={eng.inCall} title="Nouveau prospect">🔄</button>
          </div>
          <div className="row">
            <select value={eng.cfg.lang} onChange={(e) => eng.changeCfg({ lang: e.target.value })} disabled={eng.inCall} aria-label="Langue">
              <option value="mix">🇩🇪🇬🇧 Deutsch + English</option><option value="de">🇩🇪 Deutsch</option><option value="en">🇬🇧 English</option>
            </select>
            {p && <span className="chip soft">{p.lang === 'de' ? '🇩🇪' : '🇬🇧'} {PERS[p.k].e} {p.k}</span>}
          </div>
          <div className="emo">{eng.emo}</div>
          <small className="mu">Humeur du prospect · <b>{Math.round(eng.mood)}%</b></small>
          <div className="bar"><i style={{ width: eng.mood + '%' }} /></div>
          <svg className="spark" viewBox="0 0 200 46" preserveAspectRatio="none"><polyline fill="none" stroke="#e8923a" strokeWidth="2" points={spark(eng.moodHist)} /></svg>
        </>
      )}

      {/* Vidéo WebRTC en mode agent */}
      {isAgentCall && (
        <div className="call-video" style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
          <video ref={localVideo} autoPlay muted playsInline style={{ width: '50%', background: '#000', borderRadius: 8, minHeight: 140 }} />
          <video ref={remoteVideo} autoPlay playsInline style={{ width: '50%', background: '#000', borderRadius: 8, minHeight: 140 }} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <button onClick={() => agentCall?.toggleMute()} className={agentCall?.muted ? 'danger' : ''}>🎤</button>
            <button onClick={() => agentCall?.toggleCam()} className={agentCall?.camOff ? 'danger' : ''}>📷</button>
          </div>
        </div>
      )}

      <div className="tr" ref={box}>
        {eng.lines.length === 0 && (
          <p className="mu">
            {isAgentCall ? 'La conversation avec l’agent s’affiche ici.' : 'La transcription de l’appel s’affiche ici.'}
          </p>
        )}
        {eng.lines.map((l, i) => <p key={i} className={l.c}><b>{l.w} : </b>{l.t}</p>)}
      </div>

      <div className={'wave' + (eng.talking ? ' on' : '')}>{Array.from({ length: 24 }, (_, i) => <i key={i} style={{ animationDelay: i * 40 + 'ms' }} />)}</div>

      <div className="row">
        <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()}
          placeholder={isAgentCall ? "Écrire à l'agent…" : 'Speak or type to the prospect (Deutsch / English)…'}
          disabled={!eng.inCall} aria-label="Votre phrase" />
        <button className="accent" onClick={submit} disabled={!eng.inCall}>Dire</button>
        <button onClick={eng.toggleMic} className={eng.mic ? 'danger' : ''} aria-label="Micro">🎙</button>
      </div>

      <div className="row">
        <button className="accent" onClick={() => eng.sendAsset('bank')} disabled={!eng.inCall}>🏦 Lien bancaire</button>
        <button className="accent" onClick={() => eng.sendAsset('photo')} disabled={!eng.inCall}>📷 Photos</button>
        <button className="accent" onClick={() => eng.sendAsset('video')} disabled={!eng.inCall}>🎬 Vidéo</button>
      </div>

      <Coach eng={eng} />
    </section>
  )
}