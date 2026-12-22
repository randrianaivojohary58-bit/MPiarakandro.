import { useState } from 'react'
import { activity } from '../activity.js'
import { resetDemo } from '../api.js'
import { useToast } from '../components/Toast.jsx'
import { getTheme, setTheme } from '../theme.js'

export default function Settings() {
  const toast = useToast()
  const [theme, setT] = useState(getTheme())
  const pick = (v) => { setT(v); setTheme(v) }

  return (
    <>
      <header className="admin-header"><div><span className="eyebrow">Configuration</span><h1>Paramètres</h1></div></header>
      <section className="panel">
        <h2>Apparence</h2>
        <div className="seg" role="radiogroup" aria-label="Thème">
          {[['light', 'Clair'], ['dark', 'Sombre'], ['system', 'Selon l’appareil']].map(([v, l]) => (
            <button key={v} role="radio" aria-checked={theme === v} className={theme === v ? 'on' : ''} onClick={() => pick(v)}>{l}</button>
          ))}
        </div>
      </section>
      <section className="panel">
        <h2>Données de démonstration</h2>
        <p className="mu">Les équipes, agents et journaux sont stockés dans ce navigateur uniquement.</p>
        <div className="row">
          <button onClick={async () => { await resetDemo(); toast('Agents et équipes réinitialisés') }}>↺ Réinitialiser agents et équipes</button>
          <button className="danger" onClick={() => { activity.clear(); toast('Journal d’activité effacé') }}>Effacer le journal d’activité</button>
        </div>
      </section>
    </>
  )
}
