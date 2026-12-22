/* Moteur de réponse local du prospect (remplace l'IA).
   Déterministe : même message + même état => même réponse.
   Aucune dépendance réseau, aucune clé API. */

import { MOOD, clean } from './prospects.js'

// Petit générateur pseudo-aléatoire seedé (pour varier les réponses)
function rng(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const hash = (str) => {
  let h = 0
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0
  return h
}

const pick = (arr, r) => arr[Math.floor(r() * arr.length)]

// Détecte des intentions dans le message de l'agent (en français)
function detectIntent(fr) {
  const t = fr.toLowerCase()
  if (/lien|paiement|paiement sécurisé|https?:\/\//.test(t)) return 'lien'
  if (/prix|coût|combien|tarif|cher/.test(t)) return 'prix'
  if (/garantie|retour|rembours/.test(t)) return 'garantie'
  if (/livraison|délai|quand|expédi/.test(t)) return 'livraison'
  if (/photo|vidéo|image|regarde/.test(t)) return 'media'
  if (/bonjour|salut|bonsoir|hello/.test(t)) return 'salutation'
  if (/merci|reconnaiss/.test(t)) return 'merci'
  if (/problème|plainte|arnaque|escroc|méfiance/.test(t)) return 'mefiance'
  return 'neutre'
}

// Réponses par intention et par niveau de confiance
const REPLIES = {
  salutation: {
    low: ['Bonjour...', 'Oui, bonjour.', 'Qui est à l’appareil ?'],
    mid: ['Bonjour, oui.', 'Bonjour. Vous êtes de la boutique ?'],
    high: ['Bonjour ! Oui, je vous écoute.', 'Bonjour, merci de me répondre.'],
  },
  prix: {
    low: ['C’est combien exactement ?', 'Et le prix, c’est combien ?', 'Ça coûte combien ?'],
    mid: ['D’accord, et le prix total ?', 'Combien je paie au final ?', 'Le prix, c’est bien ça ?'],
    high: ['Très bien, le prix me convient.', 'Ok pour le prix.'],
  },
  garantie: {
    low: ['Et si ça ne me plaît pas ?', 'Vous remboursez si je change d’avis ?', 'Il y a une garantie ?'],
    mid: ['D’accord, et la garantie couvre quoi ?', 'Je peux retourner le produit ?'],
    high: ['Parfait, ça me rassure.'],
  },
  livraison: {
    low: ['Et ça arrive quand ?', 'Vous livrez en combien de temps ?', 'C’est long la livraison ?'],
    mid: ['D’accord, et je le reçois quand ?', 'Livraison rapide ?'],
    high: ['Très bien, ça me va.'],
  },
  media: {
    low: ['J’ai bien reçu la photo.', 'Oui, j’ai vu.'],
    mid: ['Ah oui, je vois mieux.', 'D’accord, la photo est claire.'],
    high: ['Parfait, merci pour la photo.'],
  },
  lien: {
    low: ['Un lien ? Je ne clique pas sur n’importe quoi.', 'C’est sûr ce lien ?'],
    mid: ['D’accord, envoyez le lien.', 'Je regarde le lien.'],
    high: ['J’ouvre le lien tout de suite.', 'Je paie via le lien.'],
  },
  merci: {
    low: ['...', 'Mouais.'],
    mid: ['Je vous remercie.', 'Merci.'],
    high: ['Merci beaucoup.', 'C’est gentil.'],
  },
  mefiance: {
    low: ['Je me méfie un peu, vous savez.', 'C’est pas une arnaque au moins ?'],
    mid: ['J’espère que c’est sérieux.', 'Vous êtes une vraie entreprise ?'],
    high: ['D’accord, je vous fais confiance.'],
  },
  neutre: {
    low: ['Hm.', 'Mouais...', 'Je ne sais pas.', 'Bof.'],
    mid: ['D’accord.', 'Je vois.', 'Ok.', 'Ah bon ?'],
    high: ['Très bien.', 'Parfait.', 'Ça marche.', 'Super.'],
  },
}

const moodFor = (trust) => (trust <= 3 ? 'low' : trust <= 6 ? 'mid' : 'high')

/**
 * Génère la réponse du prospect.
 * @param {object} p - prospect (id, name, trait, t0)
 * @param {object} st - état actuel (msgs, trust, mood, obj, linkSent, sold)
 * @param {string|null} agentFr - dernier message de l'agent (ou null pour première prise de contact)
 * @returns {object} { reply_de, reply_fr, emo, trust, objection, buy, agent_de }
 */
export function respond(p, st, agentFr) {
  const seed = hash(p.id + '|' + (agentFr || '') + '|' + st.msgs.length + '|' + st.trust)
  const r = rng(seed)

  // Première prise de contact : le prospect écrit en premier
  if (!st.msgs.length && !agentFr) {
    const fr = pick(['Bonjour, j’ai vu votre annonce.', 'Bonjour, c’est pour le ' + p.title + ' ?', 'Bonjour, vous êtes la boutique ?'], r)
    return {
      agent_de: '',
      reply_de: fr,
      reply_fr: fr,
      emo: 'neugier',
      trust: st.trust,
      objection: '',
      buy: false,
    }
  }

  const intent = agentFr ? detectIntent(agentFr) : 'neutre'
  const lvl = moodFor(st.trust)
  const replyFr = clean(pick(REPLIES[intent]?.[lvl] || REPLIES.neutre[lvl], r))
  const replyDe = replyFr // pas de traduction réelle : on affiche la même phrase

  // Évolution de la confiance : +1 si l'agent répond bien, -1 si méfiance
  let trust = st.trust
  if (intent === 'lien') trust = st.linkSent ? trust : trust + (st.trust >= 5 ? 1 : -1)
  else if (intent === 'prix' || intent === 'garantie' || intent === 'livraison') trust += st.trust < 8 ? 1 : 0
  else if (intent === 'mefiance') trust -= 1
  else if (intent === 'merci') trust += 1
  trust = Math.max(0, Math.min(10, trust))

  // Vente : si lien envoyé et confiance >= 7
  const buy = !!(st.linkSent && !st.sold && trust >= 7 && intent === 'lien')

  // Objection : si confiance basse et pas encore de lien
  const objection = !st.linkSent && trust <= 4
    ? 'Il hésite encore, il faut le rassurer.'
    : ''

  const emo = trust <= 3 ? 'skepsis' : trust <= 6 ? 'zweifel' : buy ? 'freude' : 'neugier'

  return {
    agent_de: '',
    reply_de: replyDe,
    reply_fr: replyFr,
    emo,
    trust,
    objection,
    buy,
  }
}

// Utilitaire exporté pour que MailingApp puisse savoir si l'IA est "disponible"
// (ici toujours true, car le moteur local est toujours disponible)
export const aiAvailable = () => true