import { useState } from 'react'
import { classify, moodDelta } from './prospects.js'

const SUGGESTIONS = {
  hello: 'Bonjour, je suis ravi de vous joindre. Avez-vous deux minutes ?',
  intro: 'Je vous appelle au sujet de notre offre. Puis-je vous expliquer en deux mots ?',
  pitch: 'Concrètement, cela vous permet de gagner du temps et de réduire vos coûts.',
  price: 'Le prix est de X euros, avec un paiement en plusieurs fois possible.',
  close: 'Je vous propose un créneau de 15 minutes cette semaine. Jeudi à 14h vous conviendrait ?',
  bye: 'Merci de votre temps, bonne journée.',
  other: 'Pouvez-vous me préciser ce qui vous intéresse le plus ?',
}

export default function Coach({ eng }) {
  const [sug, setSug] = useState('')
  const [coach, setCoach] = useState('')

  function run(kind) {
    if (kind === 'sug') {
      if (!eng.inCall) { setSug("Lancez d'abord un appel pour obtenir une suggestion."); return }
      const lastAgent = [...eng.transcript()].reverse().find((x) => x.r === 'a')
      const it = lastAgent ? classify(lastAgent.t.toLowerCase()) : 'other'
      setSug(SUGGESTIONS[it] || SUGGESTIONS.other)
      return
    }
    if (kind === 'coach') {
      if (!eng.last?.h.length) { setCoach("Terminez d'abord un appel pour obtenir un coaching."); return }
      const h = eng.last.h
      const agentTurns = h.filter((x) => x.r === 'a').length
      const prospectTurns = h.filter((x) => x.r === 'p').length
      const mood = Math.round(eng.last.mood)
      const rdv = /RDV/i.test(h.map((x) => x.t).join(' ')) || mood >= 60
      const lines = [
        `Note : ${mood >= 70 ? '8' : mood >= 50 ? '6' : mood >= 30 ? '4' : '2'}/10`,
        `Points forts :`,
        `• ${agentTurns > prospectTurns ? 'Vous avez bien mené l’échange.' : 'Vous avez laissé le prospect parler.'}`,
        `• ${mood >= 50 ? 'Le prospect est resté réceptif.' : 'Le prospect a montré des signes de méfiance.'}`,
        `À améliorer :`,
        `• ${rdv ? 'Concluez plus tôt pour verrouiller le RDV.' : 'Posez une question ouverte pour découvrir le besoin.'}`,
        `• ${mood < 40 ? 'Rassurez sur la garantie et le sérieux.' : 'Proposez un créneau précis.'}`,
        `Phrase modèle : « ${SUGGESTIONS.close} »`,
      ]
      setCoach(lines.join('\n'))
    }
  }

  return (
    <>
      <div className="row">
        <button style={{ flex: 1 }} onClick={() => run('sug')}>💡 Suggestion : que répondre ?</button>
        <button style={{ flex: 1 }} onClick={() => run('coach')}>🎓 Coach : mon dernier appel</button>
      </div>
      {sug && <div className="sug">{sug}</div>}
      {coach && <div className="coach" style={{ whiteSpace: 'pre-line' }}>{coach}</div>}
    </>
  )
}