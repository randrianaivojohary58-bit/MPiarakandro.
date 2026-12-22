import { useEffect, useRef, useState } from 'react'
import { MOOD } from './prospects.js'

export default function ChatPanel({ prospect, state, onSend, isAgent = false }) {
  const [text, setText] = useState('')
  const box = useRef(null)

  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight
  }, [state?.msgs?.length, state?.busy])

  const submit = (e) => {
    e.preventDefault()
    const v = text.trim()
    if (!v) return
    setText('')
    onSend(v)
  }

  const off = !prospect || state?.busy
  const msgs = state?.msgs || []

  return (
    <section className="chat">
      <h2>
        {prospect ? prospect.name : 'Choisissez un prospect'}
        {isAgent && <span className="chip" style={{ marginLeft: 8, fontSize: 10 }}>Agent</span>}
      </h2>
      <div id="mmsgs" ref={box}>
        {prospect && msgs.map((m, i) => {
          if (m.who === 's') return <div key={i} className="sys">{m.de}</div>
          const waiting = m.who === 'a' && m.de === '…'
          return (
            <div key={i} className={'m ' + m.who}>
              {m.media?.url && (m.media.video
                ? <video src={m.media.url} controls />
                : <img src={m.media.url} alt="Photo envoyée" />)}
              <span>{waiting ? m.fr : m.de}</span>
              {m.who === 'p' && MOOD[m.emo] && <small className="mood">{MOOD[m.emo]}</small>}
              {!waiting && m.fr && m.fr !== m.de && <i>FR : {m.fr}</i>}
            </div>
          )
        })}
        {prospect && state?.busy && (
          <div className="m p dots" aria-label="écrit…"><span /><span /><span /></div>
        )}
      </div>
      <form onSubmit={submit}>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={isAgent ? 'Écrire à un agent' : 'Écrivez votre message en français'}
          aria-label="Message"
          disabled={off}
        />
        <button className="acc" disabled={off}>Envoyer</button>
      </form>
    </section>
  )
}