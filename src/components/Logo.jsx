export default function Logo({ w = 40, h = 31, className = '' }) {
  return <img className={'logo ' + className} src="/logo.webp" alt="Logo MPiarakandro Concept" style={{ width: w, height: h }} />
}
