/* Moteur de réponse local pour les Gold Callers (remplace l'IA).
   Déterministe : même état + même message => même réponse.
   Aucune dépendance réseau, aucune clé API. */

import { FB, PERS, R, classify, moodDelta } from './prospects.js'

/**
 * Génère la réponse du prospect pendant un appel.
 * @param {object} p - prospect (name, lang, job, k, g, obj)
 * @param {object} c - contexte d'appel (h: historique, pitched: bool)
 * @param {string} kind - 'hello' | 'reply'
 * @param {number} mood - humeur actuelle (0-100)
 * @returns {object} { line, emo, fin, rdv }
 */
export function respondCall(p, c, kind, mood) {
  const lang = p.lang
  const cold = mood < 18
  const low = mood < 40
  const high = mood > 65

  // Première prise de contact : le prospect décroche
  if (kind === 'hello') {
    const line = cold
      ? R(FB[lang].cold)
      : R(FB[lang].hello)
    return {
      line,
      emo: cold ? 'froid' : 'neutre',
      fin: false,
      rdv: false,
    }
  }

  // Dernier message de l'agent
  const lastAgent = [...c.h].reverse().find((x) => x.r === 'a')
  const intent = lastAgent ? classify(lastAgent.t.toLowerCase()) : 'other'

  // Si l'humeur est très basse, le prospect raccroche
  if (mood < 8) {
    return {
      line: R(FB[lang].cold),
      emo: 'colere',
      fin: true,
      rdv: false,
    }
  }

  // Si l'agent a pitché et que l'humeur est bonne, le prospect peut accepter un RDV
  if (intent === 'close' && c.pitched && mood >= 50) {
    return {
      line: R(FB[lang].close),
      emo: 'joie',
      fin: false,
      rdv: true,
    }
  }

  // Réponse par intention
  const pool = FB[lang][intent] || FB[lang].other
  const line = R(pool)
  const emo = cold ? 'froid' : low ? 'hesite' : high ? 'joie' : 'neutre'

  // Fin d'appel si l'agent dit au revoir
  const fin = intent === 'bye'
  // RDV si l'agent propose un créneau et que l'humeur est bonne
  const rdv = intent === 'close' && mood >= 45 && !fin

  return { line, emo, fin, rdv }
}

// Toujours disponible (pas de clé API)
export const aiAvailable = () => true