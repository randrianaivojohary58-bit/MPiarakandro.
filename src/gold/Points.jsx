import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabaseClient.js'

// Seuils en points (1 heure d'appel = 4 points)
const level = (p) =>
  p >= 6 ? { name: 'Gold', color: '#c8920a' }
  : p >= 3 ? { name: 'Violet', color: '#8a2be2' }
  : p >= 1.5 ? { name: 'Vert', color: '#1fae62' }
  : { name: 'Rouge', color: '#e5384a' }

export default function Points({ myId }) {
  const [rows, setRows] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    const load = async () => {
      const { data, error } = await supabase.rpc('gold_points')
      setError(error ? error.message : '')
      if (data) setRows(data)
    }
    load()
    const id = setInterval(load, 10000)
    return () => clearInterval(id)
  }, [])

  const me = rows.find((r) => r.user_id === myId)
  if (!me) return <span className="chip" title={error}>Points : –</span>
  const l = level(me.points)
  const value = (Math.floor(me.points * 100) / 100).toFixed(2).replace('.', ',')
  return (
    <span className="chip" style={{ background: l.color, color: '#fff', fontWeight: 700 }}>
      {value} pts, {l.name}
    </span>
  )
}