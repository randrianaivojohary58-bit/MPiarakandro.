# MPiarakandro Concept — React (sans serveur)

Une seule connexion, trois espaces : **Agent Mailing**, **Gold Caller**, **Administration**.
Aucun Laravel ni API : les comptes, équipes, agents et journaux sont stockés dans le navigateur.

## Démarrer
```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # dossier dist/ à déposer sur Cloudflare, Netlify, etc.
```

## Comptes de démo
Mot de passe = prénom + `123`, par exemple `kamil@mpiarakandro.local` / `kamil123`.
- Mailing : kamil, johary, dean, nandriana, ronan
- Gold Caller : pela, patricia, elvina, rishi (ou `gold@mpiarakandro.demo` / `demo1234`)
- Administration : toavina, jessica, andolala (ou `admin@mpiarakandro.local` / `admin123`)

## IA des prospects (facultatif)
Sans clé, le Gold Caller répond avec des phrases simples et le Mailing affiche
« IA indisponible ». Pour activer Claude, mettez votre clé dans `.env` :
```
VITE_ANTHROPIC_KEY=sk-ant-...
```
Attention : une clé placée dans le navigateur est visible par tous les visiteurs.
Utilisez-la seulement en local. Pour un site public, il faudrait un petit serveur
qui garde la clé secrète.

## Structure
- `src/api.js` : « serveur » local (agents, équipes, connexion), à remplacer plus tard par de vrais appels.
- `src/ai.js` : appel à Claude. `src/activity.js` : journal d'activité.
- `src/auth`, `mailing`, `gold`, `admin` : les trois espaces. `src/hooks` : voix et journal.
