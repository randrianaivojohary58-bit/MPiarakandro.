import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import useActivity from '../hooks/useActivity.js'
import { respond } from './prospectEngine.js'
import { listAgents, listAgentMessages, sendAgentMessage, markMessagesRead } from '../api.js'
import { supabase } from '../lib/supabaseClient.js'
import { toggleTheme } from '../theme.js'
import Logo from '../components/Logo.jsx'
import { useToast } from '../components/Toast.jsx'
import PerformanceCard from './PerformanceCard.jsx'
import ProspectList from './ProspectList.jsx'
import ChatPanel from './ChatPanel.jsx'
import SharedProspects from '../components/SharedProspects.jsx'
import { MOOD, PROSPECTS, clean, freshState, pointsOf } from './prospects.js'

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

export default function MailingApp() {
  const { user, logout } = useAuth()
  const act = useActivity()
  const toast = useToast()
  const file = useRef(null)

  const [S, setS] = useState(() => {
    const saved = act.getData()?.p || {}
    return Object.fromEntries(PROSPECTS.map((p) => [p.id, { ...freshState(p), ...(saved[p.id] || {}), busy: false, unread: 0 }]))
  })
  const [ventes, setVentes] = useState(() => act.getData()?.ventes || 0)
  const [cur, setCur] = useState(null)
  const [agents, setAgents] = useState([])
  const [agentStates, setAgentStates] = useState({})
  const curRef = useRef(null)
  curRef.current = cur
  const agentsRef = useRef([])
  agentsRef.current = agents
  const patch = (id, fn) => setS((s) => ({ ...s, [id]: fn(s[id]) }))

  // Charge les agents du même rôle (collègues)
  useEffect(() => {
    listAgents()
      .then((list) => {
        const colleagues = list.filter((a) => a.active && a.role === 'MAILING_AGENT' && a.user_id !== user.id)
        setAgents(colleagues)
        const init = {}
        colleagues.forEach((a) => { init[a.user_id] = { msgs: [], busy: false, unread: 0 } })
        setAgentStates(init)
      })
      .catch((e) => toast('Impossible de charger les agents : ' + e.message, 'err'))
  }, [user.id, toast])

  // Temps réel : écoute les nouveaux messages reçus par l'utilisateur
  useEffect(() => {
    const channel = supabase
      .channel('agent_messages_inbox_' + user.id)
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'agent_messages',
        filter: `receiver_id=eq.${user.id}`,
      }, (payload) => {
        const from = payload.new.sender_id
        const isOpen = curRef.current === from
        setAgentStates((s) => {
          const prev = s[from] || { msgs: [], busy: false, unread: 0 }
          if (prev.msgs.some((m) => m.id === payload.new.id)) return s
          return {
            ...s,
            [from]: {
              ...prev,
              msgs: [...prev.msgs, {
                id: payload.new.id,
                who: 'p',
                de: payload.new.content,
                fr: payload.new.content,
                t: Date.now(),
              }],
              unread: isOpen ? 0 : (prev.unread || 0) + 1,
            },
          }
        })
        if (!isOpen) {
          const colleague = agentsRef.current.find((a) => a.user_id === from)
          if (colleague) toast(`Nouveau message de ${colleague.name}`, 'ok')
        }
      })
      .subscribe((status) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.warn('Canal Supabase interrompu, tentative de reconnexion…')
        }
      })
    return () => supabase.removeChannel(channel)
  }, [user.id, toast])

  // Sauvegarde locale + résumé
  useEffect(() => {
    let conv = 0, sent = 0, replies = 0, treated = 0
    const p = {}
    PROSPECTS.forEach((q) => {
      const s = S[q.id]
      const a = s.msgs.filter((m) => m.who === 'a').length
      const r = s.msgs.filter((m) => m.who === 'p').length
      sent += a; replies += r
      if (a) treated++
      if (a && r) conv++
      p[q.id] = { msgs: s.msgs.map(({ media, ...m }) => m), note: s.note, trust: s.trust, mood: s.mood, obj: s.obj, linkSent: s.linkSent, sold: s.sold }
    })
    act.setData({ p, ventes }, { conv, sent, replies, treated, ventes, pts: pointsOf(S) })
  }, [S, ventes]) // eslint-disable-line react-hooks/exhaustive-deps

  // Réponse du prospect simulé
  async function ask(p, agentFr, st) {
    try {
      const r = respond(p, st, agentFr)
      const de = clean(r.reply_de), fr = clean(r.reply_fr)
      if (!de) throw new Error('réponse vide')
      await wait(600 + Math.random() * 1900)
      const emo = MOOD[r.emo] !== undefined ? r.emo : 'neutral'
      const t = Math.round(+r.trust)
      const trust = Number.isFinite(t) ? Math.max(0, Math.min(10, t)) : st.trust
      const sold = !!(r.buy && st.linkSent && !st.sold && trust >= 6)
      act.log('reponse', `${p.name} : ${fr}`)
      if (sold) { setVentes((v) => v + 1); act.log('vente', 'Vente conclue avec ' + p.name); toast('Vente conclue avec ' + p.name) }
      patch(p.id, (c) => {
        const msgs = [...c.msgs]
        if (agentFr) { const i = msgs.length - 1; if (msgs[i]?.who === 'a') msgs[i] = { ...msgs[i], de: clean(r.agent_de) || agentFr } }
        msgs.push({ who: 'p', de, fr, emo, t: Date.now() })
        return { ...c, msgs, trust, mood: emo, obj: clean(r.objection), busy: false, sold: c.sold || sold, note: sold ? 'Vente conclue' : c.note, unread: curRef.current === p.id ? 0 : c.unread + 1 }
      })
    } catch (e) {
      patch(p.id, (c) => {
        const msgs = [...c.msgs]
        const i = msgs.length - 1
        if (agentFr && msgs[i]?.de === '…') msgs[i] = { ...msgs[i], de: agentFr }
        return { ...c, msgs, busy: false }
      })
    }
  }

  // Envoi vers un prospect simulé ou un agent
  function send(fr, media) {
    if (!cur) return
    const colleague = agents.find((a) => a.user_id === cur)
    if (colleague) {
      if (!fr.trim()) return
      sendAgentMessage(user.id, cur, fr.trim())
        .then(() => {
          setAgentStates((s) => ({
            ...s,
            [cur]: {
              ...s[cur],
              msgs: [...(s[cur]?.msgs || []), { who: 'a', de: fr.trim(), fr: fr.trim(), t: Date.now() }],
            },
          }))
        })
        .catch((e) => toast('Envoi impossible : ' + e.message, 'err'))
      return
    }
    const p = PROSPECTS.find((x) => x.id === cur)
    const st = S[p.id]
    if (st.busy || !fr) return
    const next = { ...st, msgs: [...st.msgs, { who: 'a', de: '…', fr, media, t: Date.now() }], busy: true }
    setS((s) => ({ ...s, [p.id]: next }))
    act.log(/^Lien bancaire/.test(fr) ? 'lien' : media ? 'media' : 'message', `${p.name} : ${fr}`)
    ask(p, fr, next)
  }

  // Sélection d'un prospect ou d'un agent
  function pick(id) {
    setCur(id)
    const colleague = agents.find((a) => a.user_id === id)
    if (colleague) {
      setAgentStates((s) => ({ ...s, [id]: { ...s[id], unread: 0 } }))
      listAgentMessages(user.id, id)
        .then((msgs) => {
          setAgentStates((s) => ({
            ...s,
            [id]: {
              ...s[id],
              msgs: msgs.map((m) => ({
                id: m.id,
                who: m.sender_id === user.id ? 'a' : 'p',
                de: m.content,
                fr: m.content,
                t: new Date(m.created_at).getTime(),
              })),
              unread: 0,
            },
          }))
          markMessagesRead(user.id, id).catch(() => {})
        })
        .catch((e) => toast('Impossible de charger les messages : ' + e.message, 'err'))
      return
    }
    const p = PROSPECTS.find((x) => x.id === id)
    const st = S[id]
    patch(id, (c) => ({ ...c, unread: 0 }))
    if (!st.msgs.length && !st.busy) { patch(id, (c) => ({ ...c, busy: true })); ask(p, null, { ...st, busy: true }) }
  }

  // Lien bancaire
  const sendLink = () => {
    if (!cur) return
    const colleague = agents.find((a) => a.user_id === cur)
    if (colleague) {
      const fr = 'Lien bancaire : https://paiement.exemple.com/' + Math.random().toString(36).slice(2, 10) + ' (lien de paiement sécurisé)'
      sendAgentMessage(user.id, cur, fr)
        .then(() => {
          setAgentStates((s) => ({
            ...s,
            [cur]: { ...s[cur], msgs: [...(s[cur]?.msgs || []), { who: 'a', de: fr, fr, t: Date.now() }] },
          }))
        })
        .catch((e) => toast('Envoi impossible : ' + e.message, 'err'))
      return
    }
    patch(cur, (c) => ({ ...c, linkSent: true }))
    const p = PROSPECTS.find((x) => x.id === cur)
    const st = { ...S[cur], linkSent: true }
    const fr = 'Lien bancaire : https://paiement.exemple.com/' + Math.random().toString(36).slice(2, 10) + ' (lien de paiement sécurisé)'
    if (st.busy) return
    const next = { ...st, msgs: [...st.msgs, { who: 'a', de: '…', fr, t: Date.now() }], busy: true }
    setS((s) => ({ ...s, [p.id]: next }))
    act.log('lien', `${p.name} : ${fr}`)
    ask(p, fr, next)
  }

  // Photos et vidéos
  const sendMedia = (e) => {
    const f = e.target.files[0]
    e.target.value = ''
    if (!f || !cur) return
    const video = f.type.startsWith('video/')
    const colleague = agents.find((a) => a.user_id === cur)
    if (colleague) {
      const fr = video ? 'Vidéo envoyée' : 'Photo envoyée'
      sendAgentMessage(user.id, cur, fr)
        .then(() => {
          setAgentStates((s) => ({
            ...s,
            [cur]: {
              ...s[cur],
              msgs: [...(s[cur]?.msgs || []), {
                who: 'a',
                de: fr,
                fr,
                t: Date.now(),
                media: { url: URL.createObjectURL(f), video },
              }],
            },
          }))
        })
        .catch((e) => toast('Envoi impossible : ' + e.message, 'err'))
      return
    }
    send(video ? 'Vidéo envoyée au prospect' : 'Photo envoyée au prospect', { url: URL.createObjectURL(f), video })
  }

  // Passer au Gold Caller
  const toGold = () => {
    if (!cur) return
    const colleague = agents.find((a) => a.user_id === cur)
    if (colleague) {
      const fr = 'Prospect transféré au Gold Caller'
      sendAgentMessage(user.id, cur, fr)
        .then(() => {
          setAgentStates((s) => ({
            ...s,
            [cur]: { ...s[cur], msgs: [...(s[cur]?.msgs || []), { who: 'a', de: fr, fr, t: Date.now() }] },
          }))
        })
        .catch((e) => toast('Envoi impossible : ' + e.message, 'err'))
      toast('Message envoyé à ' + colleague.name)
      act.log('transfert', colleague.name + ' : transfert vers Gold Caller')
      return
    }
    const p = PROSPECTS.find((x) => x.id === cur)
    patch(cur, (c) => ({ ...c, note: 'Transféré au Gold Caller', msgs: [...c.msgs, { who: 's', de: p.name + ' transféré au Gold Caller', t: Date.now() }] }))
    act.log('transfert', p.name + ' transféré au Gold Caller')
    toast(p.name + ' transféré au Gold Caller')
  }

  const colleague = agents.find((a) => a.user_id === cur)
  const prospect = colleague ? null : (PROSPECTS.find((p) => p.id === cur) || null)
  const state = prospect ? S[cur] : (colleague ? agentStates[cur] : null)
  const conv = PROSPECTS.filter((p) => S[p.id].msgs.some((m) => m.who === 'a') && S[p.id].msgs.some((m) => m.who === 'p')).length
  const treated = PROSPECTS.filter((p) => S[p.id].msgs.some((m) => m.who === 'a')).length
  const off = !cur || state?.busy

  const merged = [
    ...PROSPECTS.map((p) => ({ ...p, kind: 'prospect' })),
    ...agents.map((a) => ({ id: a.user_id, name: a.name, title: 'Agent Mailing', kind: 'agent', user_id: a.user_id })),
  ]

  // Clé de re-render : change quand le total des non-lus change
  const unreadKey = Object.values(agentStates).reduce((s, a) => s + (a.unread || 0), 0)

  return (
    <div className="appw mail">
      <main id="mapp">
        <aside className="side">
          <Logo w={46} h={36} />
          <strong>MPiarakandro Concept</strong>
          <small>{user.name} · MAILING_AGENT</small>
          <h2>Agent Mailing</h2>
          <div className="st">Conversations<b>{conv}</b></div>
          <div className="st">Ventes<b>{ventes}</b></div>
          <div className="st">Prospects traités<b>{treated}</b></div>
          <PerformanceCard pts={pointsOf(S)} />
          <div className="rep">Prospect simulé (sans IA)</div>
        </aside>
        <div className="center">
          <h1>Prospects et messages</h1>
          <ProspectList
            key={unreadKey}
            prospects={merged}
            states={{ ...S, ...agentStates }}
            current={cur}
            onPick={pick}
          />
          <ChatPanel
            prospect={colleague ? { name: colleague.name } : prospect}
            state={state}
            onSend={send}
            isAgent={!!colleague}
          />
          <SharedProspects />
        </div>
        <aside className="act">
          <h3>Envoyer au prospect</h3>
          <button className="acc" onClick={sendLink} disabled={off}>Envoyer un lien bancaire</button>
          <button onClick={() => file.current.click()} disabled={off}>Envoyer photos et vidéos</button>
          <input ref={file} type="file" accept="image/*,video/*" hidden onChange={sendMedia} />
          <h3>Prospect</h3>
          <button onClick={toGold} disabled={!cur}>Passer au Gold Caller</button>
          <h3>Session</h3>
          <button onClick={toggleTheme}>🌓 Changer de thème</button>
          <button onClick={logout}>Se déconnecter</button>
        </aside>
      </main>
    </div>
  )
}