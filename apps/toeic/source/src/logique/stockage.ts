// Lit et écrit la progression dans IndexedDB, la base de données du navigateur.
// Deux tiroirs : « etat » (un élément par partie de l'état) et « journal » (une ligne par réponse).
import { ETAT_VIDE, type Etat, type Reponse } from './types'

const BASE = 'toeic'
type Parties = Omit<Etat, 'journal'>
/**
 * Ce que cet appareil sait du serveur. base : la dernière progression lue là-bas, null si jamais synchronisé.
 * envoi : le numéro de son dernier envoi. epoque et retirees : voir fusion.ts.
 */
export interface Synchro { base: Etat | null; epoque: number; envoi: string; retirees: string[] }
export const SYNCHRO_VIDE: Synchro = { base: null, epoque: 0, envoi: '', retirees: [] }

const fini = <T,>(r: IDBRequest<T>) => new Promise<T>((ok, ko) => { r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error) })

let base: Promise<IDBDatabase> | undefined
function ouvrir(): Promise<IDBDatabase> {
  base ??= new Promise<IDBDatabase>((ok, ko) => {
    const r = indexedDB.open(BASE, 1)
    r.onupgradeneeded = () => {
      r.result.createObjectStore('etat')
      r.result.createObjectStore('journal', { keyPath: 'id' })
    }
    r.onsuccess = () => { r.result.onclose = () => { base = undefined }; ok(r.result) }
    r.onerror = () => ko(r.error)
  }).catch((e) => { base = undefined; throw e })
  return base
}

export async function lire(): Promise<{ etat: Etat; version: string; synchro: Synchro }> {
  const t = (await ouvrir()).transaction(['etat', 'journal'])
  const tiroir = t.objectStore('etat')
  const noms = Object.keys(ETAT_VIDE).filter((n) => n !== 'journal') as (keyof Parties)[]
  // Toutes les lectures partent ensemble : la transaction se ferme dès qu'elle n'a plus rien à faire.
  const [journal, version, synchro, ...valeurs] = await Promise.all([
    fini(t.objectStore('journal').getAll() as IDBRequest<Reponse[]>), fini(tiroir.get('version') as IDBRequest<string | undefined>),
    fini(tiroir.get('synchro') as IDBRequest<Synchro | undefined>),
    ...noms.map((n) => fini(tiroir.get(n) as IDBRequest<unknown>)),
  ])
  const parties = Object.fromEntries(noms.map((n, i) => [n, valeurs[i] ?? ETAT_VIDE[n]])) as unknown as Parties
  return { etat: { ...parties, journal: journal.sort((a, b) => a.date - b.date) }, version: version ?? '', synchro: synchro ?? SYNCHRO_VIDE }
}
export async function lireVersion(): Promise<string> {
  return (await fini((await ouvrir()).transaction('etat').objectStore('etat').get('version') as IDBRequest<string | undefined>)) ?? ''
}

/** Écrit tout ou rien : une réponse, sa révision et la position dans la séance restent cohérentes. */
export async function ecrire(parties: Partial<Parties> & { synchro?: Synchro }, reponses: Reponse[], version: string, vider = false): Promise<void> {
  const b = await ouvrir()
  await new Promise<void>((ok, ko) => {
    const t = b.transaction(['etat', 'journal'], 'readwrite')
    t.oncomplete = () => ok()
    t.onerror = t.onabort = () => ko(t.error)
    if (vider) t.objectStore('journal').clear()
    for (const [nom, valeur] of Object.entries(parties)) t.objectStore('etat').put(valeur, nom)
    for (const r of reponses) t.objectStore('journal').put(r)
    t.objectStore('etat').put(version, 'version')
  })
}
