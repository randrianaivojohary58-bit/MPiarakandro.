import { useEffect, useState } from 'react'
import { addTeam, listTeams, toggleTeam } from '../api.js'
import Modal from '../components/Modal.jsx'
import { useToast } from '../components/Toast.jsx'

export default function Teams() {
  const toast = useToast()
  const [teams, setTeams] = useState([])
  const [modal, setModal] = useState(false)
  const load = () => listTeams().then(setTeams).catch((e) => toast(e.message, 'err'))
  useEffect(() => { load() }, [])

  const create = async (f) => {
    try { await addTeam({ name: f.get('name').trim(), code: f.get('code').trim().toUpperCase() }); toast('Équipe créée'); load() }
    catch (e) { toast(e.message, 'err'); return false }
  }
  const flip = async (t) => {
    try { await toggleTeam(t.id); toast(t.active ? t.name + ' désactivée' : t.name + ' réactivée'); load() }
    catch (e) { toast(e.message, 'err') }
  }

  return (
    <>
      <header className="admin-header">
        <div><span className="eyebrow">Organisation</span><h1>Gestion des équipes</h1></div>
        <button className="dk" onClick={() => setModal(true)}>+ Nouvelle équipe</button>
      </header>
      <div className="team-grid">
        {teams.map((t) => (
          <article key={t.id} className={'panel team' + (t.active ? '' : ' off')}>
            <h2>{t.name}</h2><small className="mu">{t.code}</small>
            <div className="counts"><div><b>{t.mailing}</b><span>Agents Mailing</span></div><div><b>{t.gold}</b><span>Gold Callers</span></div></div>
            <button onClick={() => flip(t)}>{t.active ? 'Désactiver' : 'Réactiver'}</button>
          </article>
        ))}
      </div>
      {modal && (
        <Modal title="Nouvelle équipe" onClose={() => setModal(false)} onSubmit={create} submitLabel="Créer l’équipe">
          <label>Nom<input name="name" placeholder="Team 06" required /></label>
          <label>Code<input name="code" placeholder="TEAM-06" required /></label>
        </Modal>
      )}
    </>
  )
}