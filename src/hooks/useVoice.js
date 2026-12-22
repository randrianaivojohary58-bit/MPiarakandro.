import { useCallback, useEffect, useRef, useState } from 'react'

const FEM = /denise|eloise|julie|hortense|am[eé]lie|marie|audrey|female|femme|paulina|vivienne|brigitte|caroline|sylvie|c[eé]line|anna|petra|marlene|vicki|hedda|katja|amala|samantha|zira|jenny|aria|sonia|susan|karen|moira|tessa|fiona|victoria|allison|joanna|emily|google deutsch|google us english|google uk english female/i
const MAL = /henri|paul\b|claude|thomas|male\b|homme|r[eé]my|antoine|guillaume|hugo|jean|nicolas|mathieu|bernard|fabrice|eddy|markus|stefan|yannick|conrad|killian|martin|hans|daniel|david|mark\b|guy|ryan|alex\b|fred\b|george|james|oliver|tom\b|uk english male/i
const SR = typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition)
const LANG = { de: 'de-DE', en: 'en-US' }

/** Synthèse vocale (voix du prospect) et reconnaissance vocale (micro de l'agent). */
export default function useVoice() {
  const voices = useRef([])
  const rec = useRef(null)
  const on = useRef(false)
  const [listening, setListening] = useState(false)

  useEffect(() => {
    if (!('speechSynthesis' in window)) return
    const l = () => { voices.current = speechSynthesis.getVoices() }
    l()
    speechSynthesis.onvoiceschanged = l
    return () => { speechSynthesis.onvoiceschanged = null; speechSynthesis.cancel() }
  }, [])

  const pick = (gender, lang, idx) => {
    const all = voices.current.filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith(lang))
    const g = all.filter((v) => (gender === 'F' ? FEM : MAL).test(v.name))
    const pool = g.length ? g : all
    return pool.length ? pool[idx % pool.length] : null
  }

  const speak = useCallback((text, { lang = 'en', gender = 'M', pitch = 1, rate = 1, idx = 0 } = {}) =>
    new Promise((resolve) => {
      if (!('speechSynthesis' in window)) return setTimeout(resolve, 1200 + text.length * 35)
      speechSynthesis.cancel()
      const u = new SpeechSynthesisUtterance(text.replace(/…/g, ', ... '))
      u.lang = LANG[lang] || 'en-US'
      u.voice = pick(gender, lang, idx)
      const base = gender === 'F' ? (u.voice && FEM.test(u.voice.name) ? 1.05 : 1.3) : (u.voice && MAL.test(u.voice.name) ? 0.95 : 0.78)
      u.pitch = Math.max(0.5, Math.min(2, pitch * base))
      u.rate = rate
      u.onend = u.onerror = () => resolve()
      speechSynthesis.speak(u)
    }), [])

  const stopSpeak = useCallback(() => { if ('speechSynthesis' in window) speechSynthesis.cancel() }, [])

  const listen = useCallback((lang, onText, onError) => {
    if (!SR) { onError?.('unsupported'); return false }
    const r = (rec.current = new SR())
    r.lang = LANG[lang] || 'en-US'
    r.continuous = true
    r.interimResults = false
    r.onresult = (e) => {
      const x = e.results[e.results.length - 1]
      if (x.isFinal) onText(x[0].transcript)
    }
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { on.current = false; setListening(false); onError?.('denied') }
    }
    r.onend = () => { if (on.current) try { r.start() } catch { /* ignore */ } }
    on.current = true
    setListening(true)
    try { r.start() } catch { /* ignore */ }
    return true
  }, [])

  const stopListen = useCallback(() => {
    on.current = false
    setListening(false)
    try { rec.current?.stop() } catch { /* ignore */ }
  }, [])

  return { speak, stopSpeak, listen, stopListen, listening, canListen: !!SR }
}
