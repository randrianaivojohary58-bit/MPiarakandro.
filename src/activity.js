/* Journal d'activité par compte, stocké dans le navigateur. */
const K = 'mpi_act_v1'
let mem = null
const load = () => {
  if (!mem) { try { mem = JSON.parse(localStorage.getItem(K)) || {} } catch { mem = {} } }
  return mem
}
const save = () => { try { localStorage.setItem(K, JSON.stringify(mem)) } catch { /* ignore */ } }
const rec = (u) => {
  const m = load()
  return m[u.email] || (m[u.email] = { n: u.name, r: u.role, logins: 0, last: 0, ev: [], data: {}, sum: {} })
}
const push = (a, k, x) => {
  a.ev.unshift({ t: Date.now(), k, x: String(x).slice(0, 300) })
  if (a.ev.length > 300) a.ev.length = 300
  a.last = Date.now()
}

export const activity = {
  login(u) { const a = rec(u); a.n = u.name; a.r = u.role; a.logins++; push(a, 'login', 'Connexion'); save() },
  log(u, k, x) { push(rec(u), k, x); save() },
  getData(u) { return rec(u).data },
  setData(u, data, sum) { const a = rec(u); a.data = data; a.sum = sum; save() },
  all() { return load() },
  clear() { mem = {}; save() },
}
