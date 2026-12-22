import { TIERS, fmt, tierOf } from './prospects.js'

export default function History({ sec, stats, hist, lastDur }) {
  const pts = sec / 600
  const i = tierOf(pts), T = TIERS[i], nx = TIERS[i + 1]
  const w = nx ? Math.min(100, ((pts - T.m) / (nx.m - T.m)) * 100) : 100
  return (
    <>
      <h3>Performance</h3>
      <div className={'tier' + (i === 3 ? ' gold' : '')} style={{ '--tc': T.c }}>
        <small>{T.e} Niveau {T.n} · {T.t}</small>
        <strong>{pts.toFixed(1).replace('.', ',')} pts</strong>
        <div className="bar"><i style={{ width: w + '%' }} /></div>
        <small>{Math.floor(sec / 60)} min d’appel · {nx ? `encore ${Math.ceil((nx.m - pts) * 10)} min pour le niveau ${nx.n}` : 'objectif dépassé 🔥'}</small>
      </div>
      <div className="kpis">
        <div className="kpi"><small>Appels</small><strong>{stats.c}</strong></div>
        <div className="kpi"><small>RDV</small><strong>{stats.r}</strong></div>
        <div className="kpi"><small>Rappels</small><strong>{stats.w}</strong></div>
        <div className="kpi"><small>Refus</small><strong>{stats.n}</strong></div>
        <div className="kpi"><small>Conversion</small><strong>{stats.c ? Math.round((stats.r / stats.c) * 100) : 0}%</strong></div>
        <div className="kpi"><small>Dernier appel</small><strong>{lastDur ? fmt(lastDur) : '–'}</strong></div>
      </div>
      <h3>Historique</h3>
      <div className="hist">
        {hist.length === 0 && <small className="mu">Aucun appel</small>}
        {hist.map((h, k) => (
          <div className="h" key={k}><i>{h.lang === 'de' ? '🇩🇪' : '🇬🇧'}</i><span>{h.name} · {h.msg}</span><em>{fmt(h.d)}</em></div>
        ))}
      </div>
    </>
  )
}
