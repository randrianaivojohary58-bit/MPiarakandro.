import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { useToast } from './Toast.jsx'
import { listSharedProspects, addSharedProspect, updateSharedProspect } from '../api.js'

export default function SharedProspects() {
  const { user } = useAuth()
  const toast = useToast()
  const [list, setList] = useState([])
  const [name, setName] = useState('')
  const [title, setTitle] = useState('')
  const [loading, setLoading] = useState(true)

  const load = () => {
    listSharedProspects()
      .then(setList)
      .catch((e) => toast('Impossible de charger les prospects : ' + e.message, 'err'))
      .finally(() => setLoading(false))
  }
  useEffect(() => { load() }, [])

  const create = async (e) => {
    e.preventDefault()
    if (!name.trim()) return
    try {
      await addSharedProspect({ name: name.trim(), title: title.trim(), lang: 'fr', trait: '', t0: 5 })
      setName(''); setTitle('')
      toast('Prospect créé')
      load()
    } catch (err) {
      toast('Création impossible : ' + err.message, 'err')
    }
  }

  const transfer = async (p) => {
    try {
      await updateSharedProspect(p.id, { status: 'transferred', assigned_to: null })
      toast(`${p.name} transféré`)
      load()
    } catch (err) {
      toast('Transfert impossible : ' + err.message, 'err')
    }
  }

  if (loading) return <section className="panel"><p className="mu">Chargement…</p></section>

  return (
    <section className="panel">
      <h2>Prospects partagés</h2>
      <form onSubmit={create} className="row">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nom du prospect" />
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Produit / titre" />
        <button className="acc" type="submit">+ Ajouter</button>
      </form>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Nom</th><th>Produit</th><th>Statut</th><th>Créé par</th><th /></tr></thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id}>
                <td>{p.name}</td>
                <td>{p.title}</td>
                <td><span className="chip">{p.status}</span></td>
                <td>{p.agent_name || '–'}</td>
                <td>
                  {p.status !== 'transferred' && (
                    <button onClick={() => transfer(p)}>Transférer</button>
                  )}
                </td>
              </tr>
            ))}
            {!list.length && <tr><td colSpan="5" className="mu">Aucun prospect partagé.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  )
}