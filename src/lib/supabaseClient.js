import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
// Accepte les deux noms courants : ANON_KEY (standard Supabase) ou PUBLISHABLE_KEY
const key =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

if (!url || !key) {
  console.error(
    '[supabaseClient] Variables manquantes. Vérifie ton .env à la racine :\n' +
    '  VITE_SUPABASE_URL=https://<ton-projet>.supabase.co\n' +
    '  VITE_SUPABASE_ANON_KEY=<ta clé anon>\n' +
    '  (ou VITE_SUPABASE_PUBLISHABLE_KEY si tu utilises ce nom)\n' +
    'Puis REDÉMARRE `npm run dev` (Vite ne recharge pas .env à chaud).'
  )
  throw new Error(
    'Supabase non configuré : VITE_SUPABASE_URL et clé anon/publishable introuvables.'
  )
}

export const supabase = createClient(url, key)