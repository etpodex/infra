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
  /** La progression n'a pas pu être lue : l'appli attend un choix avant de continuer. */
  illisible: boolean
  /** Change à chaque restauration, pour que les formulaires ouverts se remplissent à nouveau. */
  generation: number
}
let vue: Vue = { etat: ETAT_VIDE, pret: false, panne: null, accueil: { reparties: 0, absence: 0 }, illisible: false, generation: 0 }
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

let lu = false          // tant que la lecture n'a pas réussi, on n'écrit rien : on écraserait la progression
let aReecrire = false   // une écriture a échoué : la suivante doit tout réécrire, sinon il manquerait des réponses
// Prévient les autres fenêtres de l'appli qu'elles doivent relire la progression.
const canal = typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel('toeic')
if (canal) canal.onmessage = () => void rafraichir()

function enregistrer(avant: Etat, apres: Etat, vider: boolean) {
  if (!lu) return
  const v = (version = `${Date.now()}-${Math.random()}`)
  file = file.then(async () => {
    const tout = vider || aReecrire
    const { journal, ...parties } = tout ? vue.etat : apres
    try {
      await ecrire(
        Object.fromEntries(Object.entries(parties).filter(([nom, x]) => tout || x !== avant[nom as keyof Etat])),
        tout ? journal : journal.filter((r, i) => r !== avant.journal[i]), v, tout)
      aReecrire = false
      canal?.postMessage('')
      if (vue.panne) publier({ panne: null })
    } catch {
      aReecrire = true
      publier({ panne: 'Le navigateur n\'a pas pu enregistrer ta progression. Exporte une sauvegarde depuis les réglages, puis vérifie l\'espace libre.' })
    }
  })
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
  publier({ etat: propre, accueil: { reparties: 0, absence: 0 }, generation: vue.generation + 1 })
  enregistrer(vue.etat, propre, true)
  return file
}

export async function charger() {
  try {
    const base = await lire()
    lu = true
    version = base.version
    const propre = nettoyer(base.etat, catalogueDe(base.etat))
    const r = replanifier(propre, Date.now())
    publier({ etat: r.etat, pret: true, illisible: false, accueil: { reparties: r.reparties, absence: r.absence } })
    if (r.reparties) enregistrer(propre, r.etat, false)
  } catch {
    publier({ pret: true, illisible: true })
  }
}
/** Choix de continuer quand la base est inaccessible (navigation privée, par exemple) : rien ne sera écrit. */
export const continuerSansEnregistrer = () =>
  publier({ illisible: false, panne: 'Rien n\'est enregistré : ta progression sera perdue à la fermeture. Exporte une sauvegarde avant de partir.' })
/** Au retour sur l'appli : un autre onglet a pu avancer entre-temps, et le jour a pu changer. */
export async function rafraichir() {
  if (!lu) return
  await file
  if (aReecrire) return enregistrer(vue.etat, vue.etat, true)   // la mémoire est plus complète que la base
  const enBase = await lireVersion().catch(() => version)
  if (enBase !== version) return charger()
  const r = replanifier(vue.etat, Date.now())
  if (r.reparties) { agir(() => r.etat); publier({ accueil: { reparties: r.reparties, absence: r.absence } }) }
}

export const useVue = () => useSyncExternalStore((f) => { abonnes.add(f); return () => abonnes.delete(f) }, () => vue)
export const useEtat = () => useVue().etat
