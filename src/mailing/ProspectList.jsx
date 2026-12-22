import { useMemo } from 'react'

export default function ProspectList({ prospects, states, current, onPick }) {
  const sorted = useMemo(() => {
    return [...prospects].sort((a, b) => {
      const sa = states[a.id] || { msgs: [], unread: 0 }
      const sb = states[b.id] || { msgs: [], unread: 0 }
      const ua = sa.unread || 0
      const ub = sb.unread || 0
      if (ua !== ub) return ub - ua // non-lus en premier
      const la = sa.msgs?.length ? sa.msgs[sa.msgs.length - 1] : null
      const lb = sb.msgs?.length ? sb.msgs[sb.msgs.length - 1] : null
      const ta = la?.t || 0
      const tb = lb?.t || 0
      if (ta !== tb) return tb - ta // dernier message le plus récent
      return a.name.localeCompare(b.name)
    })
  }, [prospects, states])

  return (
    <ul id="list">
      {sorted.map((p) => {
        const st = states[p.id] || { msgs: [], busy: false, unread: 0 }
        const last = [...(st.msgs || [])].reverse().find((m) => m.who !== 's')
        const preview = st.busy
          ? 'en train d’écrire…'
          : last
            ? (last.who === 'p' ? last.fr || last.de : last.fr || last.de)
            : (p.kind === 'agent' ? 'Agent Mailing' : st.note || p.title)
        const unread = st.unread || 0
        return (
          <li key={p.id}>
            <button className={current === p.id ? 'on' : ''} onClick={() => onPick(p.id)}>
              <strong>
                {p.name}
                {unread > 0 && <span className="bd">{unread}</span>}
                {p.kind === 'agent' && (
                  <span className="chip" style={{ marginLeft: 6, fontSize: 10 }}>Agent</span>
                )}
              </strong>
              <small>{preview}</small>
            </button>
          </li>
        )
      })}
    </ul>
  )
}