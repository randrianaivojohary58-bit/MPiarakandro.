import { useEffect, useMemo, useState } from 'react'
import { listAgents, listTeams } from '../api.js'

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

// Seuls ces rôles ont des KPI de production
const KPI_ROLES = new Set(Object.keys(KPI))

const rng = (seed) => () => {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const DAYS = 90
const today = new Date(); today.setHours(0, 0, 0, 0)

/** Données de performance simulées (reproductibles) : un total par jour d'activité. */
function daily(a) {
  const kpi = KPI[a.role]
  if (!kpi) return [] // rôle sans KPI (ex. ADMIN) → pas de données
  const r = rng(a.id * 7919), skill = 0.7 + r() * 0.6, t = kpi.target, out = []
  for (let d = 0; d < DAYS; d++) {
    const date = new Date(today); date.setDate(date.getDate() - d)
    if (date.getDay() === 0) continue
    const vals = t.map(() => 0)
    SHIFTS.forEach((_, si) => { const f = [1.05, 0.95, 1, 0.9][si]; t.forEach((x, i) => { vals[i] += x * skill * f * (0.55 + r() * 0.9) }) })
    out.push({ d, vals, n: SHIFTS.length })
  }
  return out
}
function score(rows, role) {
  const kpi = KPI[role]
  if (!kpi) return 0
  const t = kpi.target, n = rows.reduce((s, x) => s + x.n, 0)
  if (!n) return 0
  const v = t.map((_, i) => rows.reduce((s, x) => s + x.vals[i], 0))
  return t.reduce((s, x, i) => s + Math.min(v[i] / (x * n), 1.5), 0) / t.length * 100
}
export const levelOf = (s) => (s < 80 ? ['red', 'ROUGE', "Sous l'objectif"] : s < 100 ? ['green', 'VERT', 'Objectif atteint'] : s < 120 ? ['violet', 'VIOLET', 'Très bonne'] : ['gold', 'OR', 'Exceptionnelle'])

export default function Dashboard() {
  const [agents, setAgents] = useState([])
  const [teams, setTeams] = useState([])
  const [role, setRole] = useState('ALL')

  useEffect(() => { Promise.all([listAgents(), listTeams()]).then(([a, t]) => { setAgents(a); setTeams(t) }) }, [])

  // On ne garde que les agents actifs qui ont un rôle KPI (exclut ADMIN et rôles inconnus)
  const rows = useMemo(
    () => agents.filter((a) => a.active && KPI_ROLES.has(a.role)).map((a) => ({ a, days: daily(a) })),
    [agents]
  )
  const shown = rows.filter((r) => role === 'ALL' || r.a.role === role)
  const scored = shown.map((r) => ({ ...r, s: score(r.days.filter((x) => x.d < 30), r.a.role) })).sort((x, y) => y.s - x.s)
  const avg = scored.length ? scored.reduce((s, x) => s + x.s, 0) / scored.length : 0
  const weeks = Array.from({ length: 8 }, (_, w) => {
    const v = shown.map((r) => score(r.days.filter((x) => Math.floor(x.d / 7) === 7 - w), r.a.role))
    return v.length ? v.reduce((s, x) => s + x, 0) / v.length : 0
  })
  const max = Math.max(120, ...weeks)

  return (
    <>
      <header className="admin-header">
        <div><span className="eyebrow">Vue d’ensemble</span><h1>Tableau de bord</h1></div>
        <select value={role} onChange={(e) => setRole(e.target.value)} aria-label="Filtrer par rôle" style={{ width: 'auto' }}>
          <option value="ALL">Tous les agents</option>
          <option value="MAILING_AGENT">Agents Mailing</option>
          <option value="GOLD_CALLER">Agents Gold Caller</option>
        </select>
      </header>
      <div className="stats">
        <article className="stat"><span>Agents actifs</span><strong>{rows.length}</strong><small>{agents.length} au total</small></article>
        <article className="stat"><span>Équipes actives</span><strong>{teams.filter((t) => t.active).length}</strong><small>{teams.length} au total</small></article>
        <article className="stat"><span>Score moyen (30 j)</span><strong>{Math.round(avg)} %</strong><small>{levelOf(avg)[2]}</small></article>
        <article className="stat"><span>Au niveau Or</span><strong>{scored.filter((x) => x.s >= 120).length}</strong><small>agents exceptionnels</small></article>
      </div>

      <section className="panel">
        <h2>Score moyen par semaine</h2>
        <svg viewBox="0 0 400 140" className="chart" role="img" aria-label="Score moyen sur 8 semaines">
          <line x1="0" x2="400" y1={130 - (100 / max) * 120} y2={130 - (100 / max) * 120} stroke="currentColor" strokeDasharray="4 4" opacity=".35" />
          {weeks.map((v, i) => (
            <g key={i}>
              <rect x={14 + i * 48} y={130 - (v / max) * 120} width="30" height={(v / max) * 120} rx="5" className={'lv-' + levelOf(v)[0]} />
              <text x={29 + i * 48} y="138" textAnchor="middle" fontSize="8" fill="currentColor">S{i + 1}</text>
            </g>
          ))}
        </svg>
        <small className="mu">Ligne pointillée : objectif (100 %)</small>
      </section>

      <section className="panel">
        <h2>Performances et KPI (30 derniers jours)</h2>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Agent</th><th>Rôle</th><th>Équipe</th><th>Score</th><th>Niveau</th></tr></thead>
            <tbody>
              {scored.map(({ a, s }) => (
                <tr key={a.id}>
                  <td>{a.name}</td><td>{ROLES[a.role] || a.role}</td><td>{a.teamName}</td>
                  <td><div className="score"><strong>{Math.round(s)} %</strong><div className="bar"><span className={'lv-' + levelOf(s)[0]} style={{ width: Math.min(s / 1.5, 100) + '%' }} /></div></div></td>
                  <td><span className={'tag t-' + levelOf(s)[0]}>{levelOf(s)[1]}</span></td>
                </tr>
              ))}
              {!scored.length && <tr><td colSpan="5" className="mu">Aucun agent actif.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <section className="panel">
        <h2>Présences et horaires</h2>
        <div className="shifts">
          {SHIFTS.map((s, i) => {
            const present = rows.filter((r) => rng(r.a.id * 31 + i)() > 0.18).length
            return (
              <article key={s.id} className="shift">
                <strong>{s.name}</strong><span>{s.start} – {s.end}</span>
                <b>{present}/{rows.length}</b><small>agents présents</small>
              </article>
            )
          })}
        </div>
      </section>
    </>
  )
}