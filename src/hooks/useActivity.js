import { useMemo } from 'react'
import { useAuth } from '../context/AuthContext.jsx'
import { activity } from '../activity.js'

/** Journal d'activité lié à l'utilisateur connecté. */
export default function useActivity() {
  const { user } = useAuth()
  return useMemo(() => ({
    log: (kind, text) => user && activity.log(user, kind, text),
    getData: () => (user ? activity.getData(user) : {}),
    setData: (data, sum) => user && activity.setData(user, data, sum),
  }), [user])
}
