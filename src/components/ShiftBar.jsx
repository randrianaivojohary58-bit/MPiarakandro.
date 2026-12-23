import { useEffect, useState } from 'react'
import { SHIFTS } from '../admin/Dashboard.jsx'

const TZ = { timeZone: 'Indian/Antananarivo' }
const mmss = (s) => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0')

/* État de pause, conservé si la page est rechargée (remis à zéro chaque jour) */
export function useShift(userId) {
  const key = 'pause_' + userId
  const day = new Date().toLocaleDateString('en-CA', TZ)
  const [pause, setPause] = useState(() => {
    try {
      const v = JSON.parse(localStorage.getItem(key))
      if (v?.day === day) return v
    } catch { /* stockage indisponible */ }
    return { day, since: 0, total: 0 }
  })
  const [now, setNow] = useState(Date.now())
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(id) }, [])

  const toggle = () => {
    const next = pause.since
      ? { day, since: 0, total: pause.total + Date.now() - pause.since }
      : { day, since: Date.now(), total: pause.total }
    setPause(next)
    try { localStorage.setItem(key, JSON.stringify(next)) } catch { /* ignore */ }
  }

  const current = pause.since ? Math.max(0, Math.floor((now - pause.since) / 1000)) : 0
  return { paused: !!pause.since, toggle, current, total: Math.floor(pause.total / 1000) + current }
}

export default function ShiftBar({ shift, disabled = false }) {
  const time = new Date().toLocaleTimeString('en-GB', TZ).slice(0, 5)
  const active = SHIFTS.find((s) => time >= s.start && time < s.end)
  const next = SHIFTS.find((s) => time < s.start)

  return (
    <section className="card">
      <h2>
        {active ? `${active.name} en cours (${active.start} – ${active.end})`
          : next ? `Hors tranche, ${next.name} à ${next.start}`
          : 'Journée terminée'}
      </h2>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        {SHIFTS.map((s) => (
          <span key={s.id} className="chip" style={s === active ? { background: '#1fae62', color: '#fff', fontWeight: 700 } : { opacity: time >= s.end ? 0.5 : 1 }}>
            {s.name} : {s.start} – {s.end}
          </span>
        ))}
      </div>
      <div className="row">
        <button className={shift.paused ? 'accent' : ''} onClick={shift.toggle} disabled={disabled}>
          {shift.paused ? '▶ Reprendre' : '⏸ Pause'}
        </button>
        <span className="mu">
          {shift.paused && `En pause depuis ${mmss(shift.current)}. `}Pause aujourd’hui : {mmss(shift.total)}
        </span>
      </div>
    </section>
  )
}