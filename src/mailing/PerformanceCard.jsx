import { level } from './prospects.js'

export default function PerformanceCard({ pts }) {
  const [cls, name] = level(pts)
  return (
    <div className="st" id="perf">
      Performance
      <span className={'pb ' + cls}>{name}</span>
      <b>{pts.toFixed(2).replace('.', ',')} pts</b>
    </div>
  )
}
