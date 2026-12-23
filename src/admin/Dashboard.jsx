import { useEffect, useState } from 'react'
import { getDashboardStats } from '../api.js'
import { supabase } from '../lib/supabaseClient.js'

export const SHIFTS = [
  { id: 'T1', name: 'Tranche 1', start: '10:00', end: '12:00' },
  { id: 'T2', name: 'Tranche 2', start: '13:00', end: '15:00' },
  { id: 'T3', name: 'Tranche 3', start: '15:15', end: '17:00' },
  { id: 'T4', name: 'Tranche 4', start: '17:15', end: '19:00' },
]
export const KPI = {
  MAILING_AGENT: { names: ['Prospects créés', 'Premiers contacts', 'Conversations actives', 'Relances effectuées', 'Réponses reçues', 'Conversions'], target: [5, 6, 4, 5, 3, 1.5] },
  GOLD_CALLER: { names: ['Appels effectués', 'Appels aboutis', 'Lives réalisés', 'Liens de paiement envoyés', 'Paiements confirmés', 'Ventes réalisées'], target: [8, 5, 1.5, 2, 1.5, 1] },
}
export const ROLES = { MAILING_AGENT: 'Agent Mailing', GOLD_CALLER: 'Agent Gold Caller' }

const pointLevel = (p) => (p >= 6 ? ['gold', 'OR'] : p >= 3 ? ['violet', 'VIOLET'] : p >= 1.5 ? ['green', 'VERT'] : ['red', 'ROUGE'])
const fr = (n) => n.toFixed(2).replace('.', ',')
const isoDay = (date) => date.toLocaleDateString('en-CA', { timeZone: 'Indian/Antananarivo' })
const Tag = ({ value }) => <span className={'tag t-' + pointLevel(value)[0]}>{pointLevel(value)[1]}</span>
export const levelOf = (s) => (s < 80 ? ['red', 'ROUGE', "Sous l'objectif"] : s < 100 ? ['green', 'VERT', 'Objectif atteint'] : s < 120 ? ['violet', 'VIOLET', 'Très bonne'] : ['gold', 'OR', 'Exceptionnelle'])

function Table({ title, heads, rows, empty }) {
  return (
    <section className="panel">
      <h2>{title}</h2>
      <div className="table-wrap">
        <table>
          <thead><tr>{heads.map((h) => <th key={h}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map(([key, ...cells]) => <tr key={key}>{cells.map((c, i) => <td key={i}>{c}</td>)}</tr>)}
            {!rows.length && <tr><td colSpan={heads.length} className="mu">{empty}</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export default function Dashboard() {
  const today = isoDay(new Date())
  const [from, setFrom] = useState(today)
  const [to, setTo] = useState(today)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    let alive = true
    const count = (table) => supabase.from(table).select('id', { count: 'exact', head: true })
      .gte('created_at', from + 'T00:00:00+03:00').lte('created_at', to + 'T23:59:59.999+03:00')
    const load = async () => {
      try {
        const [stats, points, calls, ended, comments] = await Promise.all([
          getDashboardStats(),
          supabase.rpc('agent_points', { d1: from, d2: to }),
          count('agent_calls'), count('agent_calls').eq('status', 'ended'), count('live_comments'),
        ])
        const failed = [points, calls, ended, comments].find((r) => r.error)
        if (failed) throw failed.error
        if (alive) { setData({ stats, points: points.data, calls: calls.count, ended: ended.count, comments: comments.count }); setError('') }
      } catch (e) { if (alive) setError(e.message) }
    }
    load()
    const id = setInterval(load, 15000)
    return () => { alive = false; clearInterval(id) }
  }, [from, to, refresh])

  // Le niveau se calcule sur la moyenne par jour de la période
  const days = Math.round((new Date(to) - new Date(from)) / 86400000) + 1
  const preset = (start) => { setFrom(start); setTo(today) }
  const points = data?.points || []

  const teams = Object.values(points.reduce((acc, r) => {
    const t = (acc[r.team_name] ||= { name: r.team_name, agents: 0, gold: 0, mailing: 0 })
    t.agents++
    t[r.role === 'GOLD_CALLER' ? 'gold' : 'mailing'] += r.points
    return acc
  }, {}))
    .map((t) => ({ ...t, total: t.gold + t.mailing, avg: (t.gold + t.mailing) / t.agents }))
    .sort((a, b) => b.avg - a.avg)

  const agentRows = (role) => points.filter((r) => r.role === role).map((r) =>
    [r.user_id, r.name, r.team_name, fr(r.points), <Tag value={r.points / days} />])

  const cards = data ? [
    ['Gold Callers', data.stats.agents.gold, data.stats.agents.mailing + ' agents Mailing'],
    ['Équipes actives', data.stats.teams.active, data.stats.teams.total + ' au total'],
    ['Appels', data.calls, data.ended + ' terminés'],
    ['Commentaires live', data.comments, 'sur la période'],
  ] : []

  return (
    <>
      <header className="admin-header">
        <div><span className="eyebrow">Vue d’ensemble</span><h1>Tableau de bord</h1></div>
        <button onClick={() => setRefresh((n) => n + 1)}>↻ Actualiser</button>
      </header>
      <section className="panel">
        <div className="filters">
          <label>Du <input type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} /></label>
          <label>Au <input type="date" value={to} min={from} max={today} onChange={(e) => e.target.value && setTo(e.target.value)} /></label>
          <button onClick={() => preset(today)}>Aujourd’hui</button>
          <button onClick={() => preset(isoDay(new Date(Date.now() - 6 * 86400000)))}>7 jours</button>
          <button onClick={() => preset(today.slice(0, 8) + '01')}>Ce mois</button>
        </div>
      </section>
      {error && <p className="mu">Chargement impossible : {error}</p>}
      <div className="stats">
        {cards.map(([label, value, note]) => (
          <article key={label} className="stat"><span>{label}</span><strong>{value}</strong><small>{note}</small></article>
        ))}
      </div>
      <Table title="Performance par équipe" empty="Aucune équipe avec des agents actifs."
        heads={['Équipe', 'Agents', 'Points Gold', 'Points Mailing', 'Total', 'Moyenne / agent', 'Niveau']}
        rows={teams.map((t) => [t.name, t.name, t.agents, fr(t.gold), fr(t.mailing), fr(t.total), fr(t.avg), <Tag value={t.avg / days} />])} />
      <Table title="Points des Gold Callers" empty="Aucun Gold Caller actif."
        heads={['Agent', 'Équipe', 'Points', 'Niveau']} rows={agentRows('GOLD_CALLER')} />
      <Table title="Points des agents Mailing" empty="Aucun agent Mailing actif."
        heads={['Agent', 'Équipe', 'Points', 'Niveau']} rows={agentRows('MAILING_AGENT')} />
    </>
  )
}