import { useEffect, useState } from 'react'
import { getAllActivity } from '../api.js'
import { useToast } from '../components/Toast.jsx'

const ROLE_LABEL = { MAILING_AGENT: 'Agent Mailing', GOLD_CALLER: 'Gold Caller', ADMIN: 'Administrateur', PROSPECT: 'Prospect' }

export default function Activity() {
  const toast = useToast()
  const [rows, setRows] = useState([])
  const [sel, setSel] = useState(null)

  const load = () => {
    getAllActivity()
      .then(setRows)
      .catch((e) => toast('Erreur : ' + e.message, 'err'))
  }
  useEffect(() => { load() }, [])

  const fdt = (t) => (t ? new Date(t).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : 'Jamais')

  return (
    <>
      <header className="admin-header">
        <div><span className="eyebrow">Suivi</span><h1>Activité des agents</h1></div>
        <button onClick={load}>↻ Actualiser</button>
      </header>
      <section className="panel">
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Agent</th><th>Rôle</th><th>Messages</th><th>Appels émis</th>
                <th>Appels reçus</th><th>Live</th><th>Prospects</th><th>Dernière activité</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.user_id} className="click" onClick={() => setSel(a)}>
                  <td>{a.name}<br /><small className="mu">{a.email}</small></td>
                  <td>{ROLE_LABEL[a.role] || a.role}</td>
                  <td>{a.messages_sent}</td>
                  <td>{a.calls_made}</td>
                  <td>{a.calls_received}</td>
                  <td>{a.live_comments}</td>
                  <td>{a.prospects_shared}</td>
                  <td>{fdt(a.last_activity)}</td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan="8" className="mu">Aucune activité.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      {sel && (
        <section className="panel">
          <h2>Détail de {sel.name}</h2>
          <p>{sel.messages_sent} message(s), {sel.calls_made} appel(s) émis, {sel.calls_received} reçu(s). Dernière activité : {fdt(sel.last_activity)}.</p>
        </section>
      )}
    </>
  )
}