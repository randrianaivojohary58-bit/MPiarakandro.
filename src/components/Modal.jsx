import { useEffect } from 'react'

export default function Modal({ title, onClose, onSubmit, children, submitLabel = 'Enregistrer' }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal" role="dialog" aria-modal="true" aria-label={title}
        onSubmit={async (e) => { e.preventDefault(); if ((await onSubmit(new FormData(e.target))) !== false) onClose() }}>
        <h2>{title}</h2>
        {children}
        <div className="modal-actions">
          <button type="button" onClick={onClose}>Annuler</button>
          <button type="submit" className="dk">{submitLabel}</button>
        </div>
      </form>
    </div>
  )
}
