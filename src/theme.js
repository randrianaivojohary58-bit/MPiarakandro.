const K = 'mpi_theme'
export const getTheme = () => localStorage.getItem(K) || 'system'

export function applyTheme(pref = getTheme()) {
  const dark = pref === 'dark' || (pref === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
}
export function setTheme(pref) {
  localStorage.setItem(K, pref)
  applyTheme(pref)
}
export const toggleTheme = () =>
  setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark')
