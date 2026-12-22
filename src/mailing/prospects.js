export const PROSPECTS = [
  { id: 1, t0: 3, name: 'Klaus Brenner', age: 58, city: 'Stuttgart', title: 'Massagegerät Pro', trait: 'skeptisch, misstrauisch gegenüber Telefonverkäufern, fragt nach Preis, Garantie und Rückgabe, kauft erst, wenn er wirklich überzeugt ist' },
  { id: 2, t0: 5, name: 'Monika Hartmann', age: 64, city: 'Leipzig', title: 'Kochtopf-Set Premium', trait: 'freundlich und gesprächig, schweift ab und erzählt gern Persönliches (Enkel, Garten, Kochen), fragt nach Lieferzeit' },
  { id: 3, t0: 4, name: 'Jürgen Neumann', age: 49, city: 'Hamburg', title: 'Akku-Staubsauger X5', trait: 'ständig in Eile, antwortet sehr knapp und direkt, wird schnell ungeduldig, will nur Preis und Lieferdatum' },
  { id: 4, t0: 4, name: 'Sabine Köhler', age: 52, city: 'München', title: 'Bettwäsche-Set Seide', trait: 'interessiert, aber sehr preisbewusst, fragt nach Rabatt oder Ratenzahlung, vergleicht mit anderen Angeboten' },
  { id: 5, t0: 3, name: 'Helmut Wagner', age: 71, city: 'Dresden', title: 'Wetterstation Digital', trait: 'älter, nicht technikaffin, versteht Online-Zahlung und Links schlecht, hat Angst vor Betrug, fragt dreimal nach' },
  { id: 6, t0: 8, name: 'Petra Schulz', age: 45, city: 'Köln', title: 'Luftreiniger Clean+', trait: 'kaufbereit und entscheidungsfreudig, herzlich, will nur noch den Zahlungslink' },
]

export const MOOD = {
  freude: 'joyeux', begeisterung: 'enthousiaste', neugier: 'curieux', zweifel: 'hésitant', skepsis: 'sceptique',
  aerger: 'énervé', ungeduld: 'impatient', verwirrung: 'perdu', traurigkeit: 'triste', dankbarkeit: 'reconnaissant', neutral: '',
}

export const freshState = (p) => ({
  msgs: [], unread: 0, busy: false, note: '', trust: p.t0, mood: 'neutral', obj: '', linkSent: false, sold: false,
})

/** 1 message du prospect = 0,05 pt (30 messages = 1,5 pt). */
export const pointsOf = (S) =>
  PROSPECTS.reduce((a, p) => a + (S[p.id]?.msgs.filter((m) => m.who === 'p').length || 0), 0) * 1.5 / 30

export const level = (pts) =>
  pts >= 10 ? ['gold', 'Gold'] : pts >= 5 ? ['violet', 'Violet'] : pts >= 1.5 ? ['vert', 'Vert'] : ['rouge', 'Rouge']

/** Supprime emojis et émoticônes : le prospect est censé écrire comme un humain. */
export const clean = (t) =>
  String(t ?? '')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, '')
    .replace(/:-?[)(DPp]|;-?\)/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()

export function buildPrompt(p, st, agentFr) {
  const h = st.msgs.filter((m) => m.who !== 's')
    .map((m) => (m.who === 'a' ? 'Agent: ' : p.name.split(' ')[0] + ': ') + m.de).join('\n') || '(noch keine Nachrichten)'
  return `Du bist ${p.name}, ${p.age} Jahre, aus ${p.city}. Du chattest per Handy mit einem Mitarbeiter eines Call-Centers. Du bist ein echter Mensch mit eigenem Leben, KEINE KI und kein Assistent. Du hast die Verkaufssendung "${p.title}" gesehen und dich gemeldet.
Charakter: ${p.trait}.
Dein innerer Zustand: Vertrauen zum Agenten ${st.trust}/10 (0 = misstrauisch, 10 = überzeugt und bereit zu zahlen). Letzte Stimmung: ${st.mood}. Offener Einwand: ${st.obj || 'keiner'}. Zahlungslink bekommen: ${st.linkSent ? 'ja' : 'nein'}. Schon bezahlt: ${st.sold ? 'ja' : 'nein'}.

SO SCHREIBST DU:
- Wie ein echter Mensch im Chat: Deutsch, du siezt, meist 1 kurzer Satz, manchmal nur ein Wort ("hm", "ok", "na ja"), selten 2 bis 3 Sätze. Mal Tippfehler, mal Kleinschreibung, mal Gedankenstrich oder "...".
- Zeige Gefühle nur durch Wortwahl, Satzbau und Satzzeichen. KEINE Emojis, KEINE Emoticons, keine Sternchen-Aktionen.
- Reagiere genau auf das, was der Agent gerade gesagt hat. Beantwortet er deine Frage gut und ehrlich, wirst du wärmer. Weicht er aus, drängelt er oder wiederholt sich, wirst du genervt oder misstrauischer.
- Merke dir den ganzen Verlauf. Frage nichts, was schon beantwortet wurde. Wiederhole nicht deine eigenen Sätze.
- Verboten: Kundenservice-Floskeln ("Gerne", "Selbstverständlich"), Aufzählungen, Erwähnung einer KI.
- Erfinde keine Produktfakten oder Preise, die der Agent nicht genannt hat. Frag lieber nach.
- Kündigt die Nachricht ein Foto oder Video an, hast du es gesehen, kannst den Inhalt aber nicht genau beschreiben: reagiere kurz passend zu deinem Charakter.
- Dein Vertrauen ändert sich pro Nachricht höchstens um 2 Punkte.

Bisheriger Chat:
${h}

${agentFr ? 'Neue Nachricht des Agenten (auf Französisch): ' + agentFr : 'Der Agent hat noch nichts geschrieben. Schreibe DU die erste Nachricht, so wie jemand, der gerade auf die Sendung reagiert.'}

Antworte NUR mit JSON, ohne Text davor oder danach:
{"agent_de":"deutsche Übersetzung der Agenten-Nachricht (leer, wenn keine)","reply_de":"deine Antwort","reply_fr":"natürliche französische Übersetzung deiner Antwort","emo":"genau eins von freude, begeisterung, neugier, zweifel, skepsis, aerger, ungeduld, verwirrung, traurigkeit, dankbarkeit, neutral","trust":ganze Zahl 0-10,"objection":"offener Hauptwiderstand auf Französisch, kurz, oder leer","buy":false}
"buy" ist nur true, wenn der Agent einen Zahlungslink geschickt hat, dein Vertrauen mindestens 7 ist und du jetzt wirklich bezahlst.`
}
