import { useEffect, useState } from 'react'
import { addAgent, listAgents, listTeams, toggleAgent } from '../api.js'
import Modal from '../components/Modal.jsx'
import { useToast } from '../components/Toast.jsx'
import { ROLES } from './Dashboard.jsx'

export default function Agents() {
  const toast = useToast()
  const [agents, setAgents] = useState([])
  const [teams, setTeams] = useState([])
  const [q, setQ] = useState('')
  const [role, setRole] = useState('ALL')
  const [modal, setModal] = useState(false)
  const [created, setCreated] = useState(null)

  const load = () => Promise.all([listAgents(), listTeams()]).then(([a, t]) => { setAgents(a); setTeams(t) }).catch((e) => toast('Chargement impossible : ' + e.message, 'err'))
  useEffect(() => { load() }, [])

  const shown = agents.filter((a) =>
    (role === 'ALL' || a.role === role) && (a.name + a.email).toLowerCase().includes(q.toLowerCase()))

  const create = async (f) => {
    try {
      const name = f.get('name').trim(), email = f.get('email').trim(), r = f.get('role')
      const password = await addAgent({ name, email, role: r, teamId: r === 'PROSPECT' ? null : +f.get('team') || null })
      setCreated({ email, password })
      toast('Agent ajouté'); load()
    } catch (e) { toast(e.message, 'err'); return false }
  }
  const flip = async (a) => {
    try { await toggleAgent(a.id); toast(a.active ? a.name + ' désactivé' : a.name + ' réactivé'); load() }
    catch (e) { toast(e.message, 'err') }
  }

  return (
    <>
      <header className="admin-header">
        <div><span className="eyebrow">Ressources</span><h1>Gestion des agents</h1></div>
        <button className="dk" onClick={() => setModal(true)}>+ Nouvel agent</button>
      </header>
      {created && (
        <section className="panel">
          <p>Compte créé : <b>{created.email}</b>, mot de passe <code>{created.password}</code>. Notez-le maintenant.</p>
          <button onClick={() => setCreated(null)}>C’est noté</button>
        </section>
      )}
      <section className="panel">
        <div className="filters">
          <input placeholder="Rechercher un nom ou un e-mail" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Rechercher" />
          <select value={role} onChange={(e) => setRole(e.target.value)} aria-label="Rôle" style={{ width: 'auto' }}>
            <option value="ALL">Tous les rôles</option>
            <option value="MAILING_AGENT">Agent Mailing</option>
            <option value="GOLD_CALLER">Agent Gold Caller</option>
            <option value="PROSPECT">Prospect</option>
          </select>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Nom</th><th>E-mail</th><th>Rôle</th><th>Équipe</th><th>Statut</th><th /></tr></thead>
            <tbody>
              {shown.map((a) => (
                <tr key={a.id} className={a.active ? '' : 'off'}>
                  <td><span className="avatar sm">{a.name[0]}</span> {a.name}</td>
                  <td>{a.email}</td><td>{ROLES[a.role] || (a.role === 'PROSPECT' ? 'Prospect' : a.role)}</td><td>{a.teamName}</td>
                  <td><span className={'tag ' + (a.active ? 't-green' : 't-red')}>{a.active ? 'ACTIF' : 'INACTIF'}</span></td>
                  <td><button onClick={() => flip(a)}>{a.active ? 'Désactiver' : 'Réactiver'}</button></td>
                </tr>
              ))}
              {!shown.length && <tr><td colSpan="6" className="mu">Aucun agent ne correspond à la recherche.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
      {modal && (
        <Modal title="Nouvel agent" onClose={() => setModal(false)} onSubmit={create} submitLabel="Ajouter l’agent">
          <label>Nom complet<input name="name" required /></label>
          <label>Adresse e-mail<input name="email" type="email" required /></label>
          <label>Rôle
            <select name="role"><option value="MAILING_AGENT">Agent Mailing</option><option value="GOLD_CALLER">Agent Gold Caller</option><option value="PROSPECT">Prospect</option></select>
          </label>
          <label>Équipe (ignorée pour un prospect)
            <select name="team">{teams.filter((t) => t.active).map((t) => <option key={t.id} value={t.id}>{t.name} ({t.code})</option>)}</select>
          </label>
        </Modal>
      )}
    </>
  )
}