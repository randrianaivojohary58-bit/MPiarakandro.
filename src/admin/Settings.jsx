import { useState } from 'react'
import { getTheme, setTheme } from '../theme.js'

export default function Settings() {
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
    </>
  )
}