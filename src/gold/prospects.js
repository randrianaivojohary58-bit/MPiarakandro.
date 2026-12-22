export const R = (a) => a[(Math.random() * a.length) | 0]
export const fmt = (s) => String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(Math.floor(s % 60)).padStart(2, '0')

export const NM = {
  de: [['Lukas', 'M'], ['Anna', 'F'], ['Felix', 'M'], ['Laura', 'F'], ['Jonas', 'M'], ['Sophie', 'F'], ['Markus', 'M'], ['Katrin', 'F'], ['Stefan', 'M'], ['Julia', 'F']],
  en: [['James', 'M'], ['Emily', 'F'], ['Oliver', 'M'], ['Sarah', 'F'], ['Daniel', 'M'], ['Charlotte', 'F'], ['Michael', 'M'], ['Megan', 'F'], ['Tom', 'M'], ['Hannah', 'F']],
}
export const JOBS = ['gérant de boutique', 'directrice RH', 'médecin', 'agent immobilier', 'chef de chantier', 'avocate', 'restaurateur']
export const OBJ = [
  "le budget : tu trouves toujours que c'est trop cher",
  "tu as déjà un fournisseur dont tu es content",
  "tu manques de temps",
  "tu te méfies des appels commerciaux et des arnaques",
  "tu dois en parler à ton associé ou à ton conjoint avant de décider",
  "tu ne vois pas en quoi ça te concerne",
]

/* p = hauteur de la voix, r = vitesse, e = émoji */
export const PERS = {
  charismatique: { e: '😎', p: 1.05, r: 1, desc: "charismatique : chaleureux, magnétique, sûr de lui, fait des compliments, rit volontiers, négocie avec charme" },
  direct: { e: '🧐', p: 0.9, r: 1.15, desc: "direct : sec, pressé, phrases très courtes, va droit au but, veut des chiffres et un bénéfice concret, coupe court au blabla" },
  egocentrique: { e: '👑', p: 0.95, r: 1.02, desc: "égocentrique : ramène tout à lui, se vante, minimise les autres, interrompt, veut un traitement de faveur" },
  raffine: { e: '🥂', p: 1.1, r: 0.9, desc: "raffiné : langage soutenu et poli, calme, élégant, exigeant sur la qualité et les garanties, jamais vulgaire" },
  introverti: { e: '🤫', p: 1, r: 0.85, desc: "introverti : timide, hésitant, parle doucement avec des « euh » et des silences, a besoin d'être mis en confiance, préfère l'écrit" },
}

/* Répliques de secours quand l'IA n'est pas disponible */
export const FB = {
  de: { hello: ['Hallo?', 'Ja, bitte?'], intro: ['Ach so. Und worum geht es?', 'Hm, okay. Ich höre.'], pitch: ['Und was habe ich davon?', 'Klingt interessant, aber erklären Sie mir das genauer.'], price: ['Was soll das denn kosten?', 'Das ist mir zu teuer.'], close: ['Na gut, ein kurzer Termin wäre möglich.', 'Schicken Sie mir einen Terminvorschlag.'], bye: ['Dann auf Wiederhören.'], other: ['Hm, ich weiß nicht.', 'Können Sie das präzisieren?'], cold: ['Dafür habe ich keine Zeit. Auf Wiederhören.'] },
  en: { hello: ['Hello?', 'Yeah, hello, who is this?'], intro: ['Okay. What is this about?', 'Hm, go ahead.'], pitch: ['And what is in it for me?', 'Sounds interesting, but explain it better.'], price: ['How much would that cost?', "That's too expensive."], close: ['Alright, a short meeting could work.', 'Send me a time and I will check.'], bye: ['Okay, goodbye.'], other: ["Hm, I'm not sure.", 'Can you be more specific?'], cold: ["I don't have time for this. Goodbye."] },
}
export const VM = (p) => p.lang === 'de'
  ? `Hier ist die Mailbox von ${p.name}. Bitte hinterlassen Sie eine Nachricht nach dem Signalton.`
  : `You've reached ${p.name}'s voicemail. Please leave a message after the tone.`

/* Intentions détectées dans la phrase de l'agent (FR / EN / DE) */
export const INTENTS = [
  ['bye', /au revoir|bonne journ|bonne soir|merci de votre temps|goodbye|bye\b|have a (nice|great)|auf wiedersehen|tsch[üu]ss|sch[öo]nen tag/],
  ['close', /rendez-vous|rdv|démo|créneau|rappeler|demain|semaine|jeudi|mercredi|meeting|appointment|schedule|tomorrow|next week|termin|treffen|morgen|n[äa]chste woche/],
  ['price', /prix|tarif|coût|co[uû]te|euros?|ariary|gratuit|remise|price|cost|discount|free\b|preis|kosten|gratis|rabatt/],
  ['pitch', /propos|solution|offre|service|produit|permet|avantage|aider|entreprise|société|offer|product|benefit|help|angebot|l[öo]sung|produkt|helfen|vorteil/],
  ['intro', /bonjour|bonsoir|allô|je m.appelle|je suis|j.appelle|hello|good (morning|afternoon)|my name|calling from|guten tag|hallo|mein name|ich bin/],
]
export const classify = (t) => { for (const [k, re] of INTENTS) if (re.test(t)) return k; return 'other' }

/* Effet de la phrase de l'agent sur l'humeur du prospect */
export function moodDelta(text, p, pitched, intent) {
  const t = text.toLowerCase(), w = t.split(/\s+/).length
  let d = 0
  if (/bonjour|merci|s.il vous pla|excusez|madame|monsieur|please|thank|sorry|bitte|danke|entschuldig|herr |frau /.test(t)) d += 4
  if (t.includes('?')) d += 4
  if (t.includes(p.name.toLowerCase())) d += 5
  if (w > 45) d -= 7
  if (/garanti|incroyable|vraiment|obligé|dernière chance|guarantee|incredible|last chance|garantiert|unglaublich|letzte chance/.test(t)) d -= 3
  if (intent === 'close' && !pitched) d -= 9
  if (w < 2) d -= 3
  return d
}

export const EM = { joie: 'joy', colere: 'mad', froid: 'cold', hesite: 'hes', neutre: 'neutral' }
export const DM = { joie: 8, neutre: 0, hesite: -1, froid: -7, colere: -14 }
export const EMO_LABEL = { joy: '😄 enthousiaste', mad: '😠 énervé', cold: '🥶 froid', hes: '🤔 hésitant', neutral: '😐 neutre' }
export const VOICE_FX = { joy: [1.12, 1.06], cold: [0.88, 0.95], mad: [1.05, 1.22], hes: [1, 0.88], neutral: [1, 1] }

export function newProspect({ k, g, lang }) {
  const kk = k === 'random' ? R(Object.keys(PERS)) : k
  const lg = lang === 'mix' ? R(['de', 'en']) : lang
  const n = R(NM[lg].filter((x) => g === 'any' || x[1] === g))
  return { k: kk, lang: lg, name: n[0], g: n[1], job: R(JOBS), av: Math.random() < 0.7, mood: (25 + Math.random() * 50) | 0, obj: R(OBJ) }
}

export function promptProspect(p, c, kind, mood) {
  const F = p.g === 'F', de = p.lang === 'de'
  const tx = c.h.map((h) => (h.r === 'a' ? 'Agent' : p.name) + ' : ' + h.t).join('\n') || "(l'appel vient de commencer)"
  return `Tu es ${p.name}, ${F ? 'une femme' : 'un homme'} ${de ? 'germanophone (Allemagne)' : 'anglophone (Royaume-Uni ou États-Unis)'}, ${p.job}, au téléphone. Tu parles UNIQUEMENT ${de ? 'en allemand naturel, parlé' : 'en anglais naturel, parlé'}, quelle que soit la langue du reste de ces consignes. Respecte ton genre dans la langue. Un commercial « Gold Caller » d'un centre d'appels t'appelle sans que tu l'aies prévu pour te proposer une offre dont tu ne sais encore rien : tu la découvres par ce qu'il dit.
Personnalité : ${PERS[p.k].desc}.
Ton objection secrète : ${p.obj}. Tu ne la lâches que si l'agent y répond vraiment bien.
Humeur actuelle : ${Math.round(mood)}/100 (plus c'est bas, plus tu es sec, impatient ou méfiant).${mood < 30 ? " Tu es de mauvaise humeur aujourd'hui et tu n'as pas envie de discuter : sois sec, coupe court et raccroche avec [FIN] sauf si l'agent est vraiment excellent." : ''}
Règles : tu es une vraie personne, pas un assistant. Ne propose jamais ton aide. Réagis précisément aux mots de l'agent (reprends un détail, pose une question, objecte). Varie tes tournures, ne répète pas tes répliques précédentes. 1 à 3 phrases courtes (max ${p.k === 'direct' ? 18 : p.k === 'introverti' ? 22 : 40} mots), registre oral (${de ? '« also », « naja », « hm », « ach so », « Moment mal »' : '« well », « look », « uh », « I mean », « right »'}), hésitations, rires, soupirs, coupures avec « … ». Pas de liste, pas de didascalie, pas d'émoji. Tu n'acceptes un rendez-vous que si l'agent t'a donné une vraie raison et a traité ton objection. Si tu n'es pas d'humeur à discuter (mauvais moment, agent insistant, lourd ou agressif), tu peux couper court et raccrocher, parfois dès la première réplique : termine alors par [FIN]. S'il t'envoie un lien bancaire trop tôt ou te presse, tu te braques ; s'il t'envoie des photos ou une vidéo utiles, tu t'ouvres.
Commence par une étiquette d'émotion entre crochets, toujours en français, parmi [joie] [neutre] [hesite] [froid] [colere]. Ajoute [RDV] à la fin si tu acceptes clairement un rendez-vous, [FIN] si tu raccroches ou si l'échange est terminé.
Dialogue :
${tx}

${kind === 'hello' ? 'Tu décroches ton téléphone : dis ton allô à ta manière (' + (de ? '« Hallo ? », « Ja, bitte ? »…' : '« Hello? », « Yeah? »…') + ').' : 'Donne ta prochaine réplique.'}`
}

export function parseReply(t) {
  const m = t.match(/\[(joie|neutre|hesite|hésite|froid|colere|colère)\]/i)
  const emo = m ? m[1].toLowerCase().replace('é', 'e').replace('è', 'e') : 'neutre'
  return { emo, rdv: /\[RDV\]/i.test(t), fin: /\[FIN\]/i.test(t), line: t.replace(/\[[^\]]*\]/g, '').trim() }
}

const tr = (h, p) => h.map((x) => (x.r === 'a' ? 'Agent' : p.name) + ' : ' + x.t).join('\n')

export const promptSuggest = (p, h, mood) =>
  `Tu souffles à l’oreille d’un agent « Gold Caller » en plein appel avec un prospect simulé (${p.name}, ${p.job}, personnalité ${p.k}, langue ${p.lang === 'de' ? 'allemand' : 'anglais'}, humeur ${Math.round(mood)}/100).\n\n${tr(h, p) || '(appel qui commence)'}\n\nRéponds en français, texte brut sans markdown, 3 lignes exactement :\nRessenti du prospect : …\nObjection probable : …\nÀ dire maintenant (dans la langue du prospect) : « … »`

export const promptCoach = (L) =>
  `Tu es coach de vente expert en centre d’appels. Voici l’appel d’un agent « Gold Caller » avec un prospect simulé (${L.p.name}, ${L.p.job}, personnalité ${L.p.k}, objection secrète : ${L.p.obj}, humeur finale ${Math.round(L.mood)}/100).\n\n${tr(L.h, L.p)}\n\nRéponds en français, texte brut sans markdown ni astérisques, au format exact :\nNote : X/10\nPoints forts : (2 puces avec « • »)\nÀ améliorer : (2 puces avec « • »)\nPhrase modèle à dire à la prochaine occasion (dans la langue du prospect) : « … »\nSois précis, cite les mots de l’agent, bienveillant mais honnête.`

/* Spectateurs simulés du live */
export const VN = ['Sandy', 'Rojo', 'Miora', 'Faly', 'Naivo', 'Bema', 'Zo', 'Lova', 'Tsiry', 'Aina']
export const GEN = ['Great live! 🔥', 'Hi everyone 👋', 'Love that voice', 'Will he sign or not? 😂', 'Keep going Gold Caller!', 'Nice smile 😍', 'Ask about his budget!', 'Great pitch', 'A bit softer maybe', 'We hear you live 🎧', 'Ask for the meeting!', 'Handle the objection!']
export const REA = {
  rdv: ['Meeting booked!!! 🎉', 'GG great closing 👏', 'Gold Caller on fire 🔥'],
  ref: ['Ouch… next one will be better', 'It happens, keep going 💪'],
  rap: ['Nice, a callback is still hope'],
  ring: ['It is ringing… 📞', 'So tense 😬'],
  busy: ['He is busy, too bad', 'Voicemail… 😕'],
  cold: ["He's getting angry 😅", 'Careful, he might hang up!'],
}

/* Niveaux de performance : 1 point = 10 minutes d'appel */
export const TIERS = [
  { n: 'Rouge', m: 0, c: '#e5384a', t: 'moins de 8 pts', e: '🔴' },
  { n: 'Vert', m: 8, c: '#1fae62', t: '8 à 15 pts', e: '🟢' },
  { n: 'Violet', m: 15, c: '#8a2be2', t: '15 à 25 pts', e: '🟣' },
  { n: 'Gold', m: 25, c: 'linear-gradient(135deg,#c0701f,#f5c542)', t: '25 pts et +', e: '🥇' },
]
export const tierOf = (pts) => (pts >= 25 ? 3 : pts >= 15 ? 2 : pts >= 8 ? 1 : 0)
