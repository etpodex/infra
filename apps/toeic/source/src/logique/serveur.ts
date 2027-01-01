// Parle au serveur : lit et écrit progression.json. Quand : à chaque synchronisation, appelé par magasin.ts.
// nginx range ce fichier dans /srv/data/toeic (voir ../../../nginx.conf). Il a la forme d'une sauvegarde exportée.
import type { Copie } from './fusion'
import { ecrireSauvegarde, lireSauvegarde } from './valider'

const ADRESSE = 'donnees/progression.json'
const DELAI = 15_000

export class Illisible extends Error {}

/** envoi : le numéro de l'envoi qui a écrit ce fichier, pour qu'un appareil reconnaisse le sien. */
export interface Recu extends Copie { envoi: string }

/** Rend null si le serveur n'a encore rien. Le contenu est vérifié comme un fichier importé. */
export async function lireServeur(delai = DELAI): Promise<Recu | null> {
  const r = await fetch(ADRESSE, { cache: 'no-cache', signal: AbortSignal.timeout(delai) })
  if (r.status === 404) return null
  if (!r.ok) throw new Error(`Réponse ${r.status}`)
  const json = await r.text()
  const v = lireSauvegarde(json)
  if (!v.ok) throw new Illisible(v.erreur)
  const { epoque, envoi } = JSON.parse(json) as Record<string, unknown>
  return { etat: v.valeur, epoque: typeof epoque === 'number' && Number.isFinite(epoque) && epoque >= 0 ? epoque : 0, envoi: typeof envoi === 'string' ? envoi : '' }
}
export async function ecrireServeur({ etat, epoque }: Copie, envoi: string): Promise<void> {
  const json = JSON.stringify({ ...JSON.parse(ecrireSauvegarde(etat, Date.now())), epoque, envoi })
  // Ne jamais envoyer un fichier que les autres appareils refuseraient de lire.
  const v = lireSauvegarde(json)
  if (!v.ok) throw new Illisible(v.erreur)
  const r = await fetch(ADRESSE, { method: 'PUT', body: json, headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(DELAI) })
  if (!r.ok) throw new Error(`Réponse ${r.status}`)
}
