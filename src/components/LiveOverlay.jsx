/* Commentaires affichés par-dessus la vidéo, façon TikTok */
export default function LiveOverlay({ comments, children }) {
  const last = comments.slice(-6)
  const start = comments.length - last.length
  return (
    <div style={{ position: 'relative', borderRadius: 12, overflow: 'hidden', background: '#000' }}>
      <style>{`
        .lo-msg { animation: lo-in .3s ease-out; }
        @keyframes lo-in { from { opacity: 0; transform: translateY(12px); } }
        @media (prefers-reduced-motion: reduce) { .lo-msg { animation: none; } }
      `}</style>
      {children}
      <div
        aria-live="polite"
        style={{
          position: 'absolute', left: 8, bottom: 52, maxWidth: '75%', maxHeight: '60%',
          display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'flex-start',
          gap: 4, overflow: 'hidden', pointerEvents: 'none',
        }}
      >
        {last.map((c, i) => (
          <div
            key={start + i}
            className="lo-msg"
            style={{
              background: 'rgba(0,0,0,.45)', color: '#fff', padding: '4px 10px', borderRadius: 14,
              fontSize: 13, overflowWrap: 'anywhere', opacity: 0.45 + (0.55 * (i + 1)) / last.length,
            }}
          >
            <b style={{ color: '#ffd166' }}>{c.u}</b> {c.t}
          </div>
        ))}
      </div>
    </div>
  )
}