// L'état de l'appli en mémoire : lu au démarrage, puis enregistré à chaque changement.
import { useSyncExternalStore } from 'react'
import lecons from '../contenu/lecons.json'
import part5 from '../contenu/part5.json'
import part6 from '../contenu/part6.json'
import part7 from '../contenu/part7.json'
import vocabulaire from '../contenu/vocabulaire.json'
import { nettoyer, replanifier } from './actions'
import { creerCatalogue, type Catalogue } from './catalogue'
import { ecrire, lire, lireVersion } from './stockage'
import { ETAT_VIDE, type Etat, type Lecon, type Paquet } from './types'

// src/tests/fichiers.test.ts vérifie ces fichiers avec les mêmes règles que les imports.
export const BASE = [part5, part6, part7, vocabulaire] as unknown as Paquet[]
export const LECONS = lecons as Lecon[]

export interface Vue {
  etat: Etat
  pret: boolean
  /** Message si le navigateur refuse d'enregistrer. */
  panne: string | null
  accueil: { reparties: number; absence: number }
}
let vue: Vue = { etat: ETAT_VIDE, pret: false, panne: null, accueil: { reparties: 0, absence: 0 } }
let version = ''
let file: Promise<unknown> = Promise.resolve()   // les écritures se font l'une après l'autre
const abonnes = new Set<() => void>()

function publier(suite: Partial<Vue>) {
  vue = { ...vue, ...suite }
  abonnes.forEach((f) => f())
}

let paquetsConnus: Paquet[] | undefined
let catalogue: Catalogue
export function catalogueDe(etat: Etat): Catalogue {
  if (paquetsConnus !== etat.paquets) { paquetsConnus = etat.paquets; catalogue = creerCatalogue([...BASE, ...etat.paquets]) }
  return catalogue
}

function enregistrer(avant: Etat, apres: Etat, vider: boolean) {
  const { journal, ...parties } = apres
  const changees = Object.fromEntries(Object.entries(parties).filter(([nom, v]) => vider || v !== avant[nom as keyof Etat]))
  const lignes = vider ? journal : journal.filter((r, i) => r !== avant.journal[i])
  const v = (version = `${Date.now()}-${Math.random()}`)
  file = file.then(() => ecrire(changees, lignes, v, vider)).then(
    () => { if (vue.panne) publier({ panne: null }) },
    () => publier({ panne: 'Le navigateur n\'a pas pu enregistrer ta progression. Exporte une sauvegarde depuis les réglages, puis vérifie l\'espace libre.' }),
  )
}

/** Change l'état et l'enregistre. Une action qui ne change rien n'écrit rien. */
export function agir(action: (etat: Etat, c: Catalogue) => Etat) {
  const avant = vue.etat
  const apres = action(avant, catalogueDe(avant))
  if (apres === avant) return
  publier({ etat: apres })
  enregistrer(avant, apres, false)
}
/** Remplace tout : restauration d'une sauvegarde, ou remise à zéro. */
export function toutRemplacer(etat: Etat) {
  const propre = nettoyer(etat, catalogueDe(etat))
  publier({ etat: propre, accueil: { reparties: 0, absence: 0 } })
  enregistrer(vue.etat, propre, true)
  return file
}

export async function charger() {
  try {
    const lu = await lire()
    version = lu.version
    const propre = nettoyer(lu.etat, catalogueDe(lu.etat))
    const r = replanifier(propre, Date.now())
    publier({ etat: r.etat, pret: true, accueil: { reparties: r.reparties, absence: r.absence } })
    if (r.reparties) enregistrer(propre, r.etat, false)
  } catch {
    publier({ pret: true, panne: 'Le navigateur bloque l\'enregistrement (navigation privée ?). Ta progression sera perdue à la fermeture.' })
  }
}
/** Au retour sur l'appli : un autre onglet a pu avancer entre-temps, et le jour a pu changer. */
export async function rafraichir() {
  await file
  const enBase = await lireVersion().catch(() => version)
  if (enBase !== version) return charger()
  const r = replanifier(vue.etat, Date.now())
  if (r.reparties) { agir(() => r.etat); publier({ accueil: { reparties: r.reparties, absence: r.absence } }) }
}

export const useVue = () => useSyncExternalStore((f) => { abonnes.add(f); return () => abonnes.delete(f) }, () => vue)
export const useEtat = () => useVue().etat
