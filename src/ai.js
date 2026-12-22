/* IA des prospects et du coach.
   1) dans claude.ai (artefact) : window.claude est fourni, rien à configurer ;
   2) ailleurs : clé VITE_ANTHROPIC_KEY dans .env (démo locale uniquement) ;
   3) sinon : « IA indisponible », l'appli bascule sur des réponses simplifiées. */
const KEY = import.meta.env.VITE_ANTHROPIC_KEY
const MODEL = import.meta.env.VITE_AI_MODEL || 'claude-sonnet-5-5'

export const aiAvailable = () => !!(window.claude?.use || KEY)

export async function askAI(prompt) {
  if (window.claude?.use) {
    const sample = await window.claude.use('sample')
    if (sample) {
      const r = await sample(prompt, { cache: false })
      return String(r?.text ?? r)
    }
  }
  if (KEY) {
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': KEY,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({ model: MODEL, max_tokens: 700, messages: [{ role: 'user', content: prompt }] }),
    })
    if (!r.ok) throw new Error('Erreur IA ' + r.status)
    const d = await r.json()
    return d.content.map((b) => b.text || '').join('')
  }
  const e = new Error('IA indisponible')
  e.code = 'unavailable'
  throw e
}

export async function askJSON(prompt) {
  const t = await askAI(prompt)
  const m = t.match(/\{[\s\S]*\}/)
  if (!m) throw new Error('Réponse IA invalide')
  return JSON.parse(m[0])
}
