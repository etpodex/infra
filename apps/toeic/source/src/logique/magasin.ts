// L'état de l'appli en mémoire : lu au démarrage, enregistré à chaque changement, puis synchronisé avec le serveur.
import { useSyncExternalStore } from 'react'
import lecons from '../contenu/lecons.json'
import part5 from '../contenu/part5.json'
import part6 from '../contenu/part6.json'
import part7 from '../contenu/part7.json'
import vocabulaire from '../contenu/vocabulaire.json'
import { nettoyer, replanifier } from './actions'
import { creerCatalogue, type Catalogue } from './catalogue'
import { empreinte, fusionner, RETIREES_MAX } from './fusion'
import { DELAI, ecrireServeur, Illisible, lireServeur, Refusee } from './serveur'
import { ecrire, lire, lireVersion, SYNCHRO_VIDE, type Synchro } from './stockage'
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
  serveur: { etat: 'attente' | 'ok' | 'injoignable' | 'illisible' | 'refusee'; quand?: number }
}
let vue: Vue = { etat: ETAT_VIDE, pret: false, panne: null, accueil: { reparties: 0, absence: 0 }, illisible: false, generation: 0, serveur: { etat: 'attente' } }
let synchro: Synchro = SYNCHRO_VIDE
let synchroEcrite: Synchro = SYNCHRO_VIDE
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
if (canal) canal.onmessage = () => void rafraichir(false)

function enregistrer(avant: Etat, apres: Etat, vider: boolean) {
  if (!lu) return
  const v = (version = `${Date.now()}-${Math.random()}`)
  const s = synchro
  file = file.then(async () => {
    const tout = vider || aReecrire
    const { journal, ...parties } = tout ? vue.etat : apres
    try {
      const ecrite = tout ? synchro : s
      await ecrire(
        // Dans la même transaction : une base enregistrée sans les données reçues ferait croire à des suppressions.
        { ...Object.fromEntries(Object.entries(parties).filter(([nom, x]) => tout || x !== avant[nom as keyof Etat])), ...(tout || ecrite !== synchroEcrite ? { synchro: ecrite } : {}) },
        tout ? journal : journal.filter((r, i) => r !== avant.journal[i]), v, tout)
      synchroEcrite = ecrite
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
  const abandonnees = avant.enCours.filter((s) => !apres.enCours.some((x) => x.id === s.id) && !apres.resultats.some((r) => r.id === s.id)).map((s) => s.id)
  if (abandonnees.length) synchro = { ...synchro, retirees: [...synchro.retirees, ...abandonnees].slice(-RETIREES_MAX) }
  publier({ etat: apres })
  enregistrer(avant, apres, false)
  planifier(3000)
}
/** Remplace tout : restauration d'une sauvegarde, ou remise à zéro. */
export function toutRemplacer(etat: Etat) {
  const propre = nettoyer(etat, catalogueDe(etat))
  synchro = { ...synchro, epoque: Math.max(Date.now(), synchro.epoque + 1), retirees: [] }   // remplace aussi sur les autres appareils
  publier({ etat: propre, accueil: { reparties: 0, absence: 0 }, generation: vue.generation + 1 })
  enregistrer(vue.etat, propre, true)
  planifier(0)
  return file
}

/** synchroniserApres : faux si une autre fenêtre vient d'écrire. Elle s'en charge, et se répondre tournerait sans fin. */
export async function charger(synchroniserApres = true) {
  try {
    const base = await lire()
    lu = true
    version = base.version
    synchro = synchroEcrite = base.synchro
    const propre = nettoyer(base.etat, catalogueDe(base.etat))
    const r = replanifier(propre, Date.now())
    // Aucun profil : avant de poser les questions du premier lancement, on regarde si le serveur a une progression.
    const attendre = !r.etat.profil && !vue.pret
    publier({ etat: r.etat, pret: !attendre, illisible: false, accueil: { reparties: r.reparties, absence: r.absence } })
    if (r.reparties) enregistrer(propre, r.etat, false)
    if (attendre) { await synchroniser(4000); publier({ pret: true }) } else if (synchroniserApres) planifier(0)
  } catch {
    publier({ pret: true, illisible: true })
  }
}
/** Choix de continuer quand la base est inaccessible (navigation privée, par exemple) : rien ne sera écrit. */
export const continuerSansEnregistrer = () => {
  lu = false
  publier({ illisible: false, panne: 'Rien n\'est enregistré : ta progression sera perdue à la fermeture. Exporte une sauvegarde avant de partir.' })
}
/** Au retour sur l'appli : un autre onglet a pu avancer entre-temps, et le jour a pu changer. */
export async function rafraichir(synchroniserApres = true) {
  if (!lu) return
  await file
  if (aReecrire) return enregistrer(vue.etat, vue.etat, true)   // la mémoire est plus complète que la base
  const enBase = await lireVersion().catch(() => version)
  if (enBase !== version) return charger(synchroniserApres)
  const r = replanifier(vue.etat, Date.now())
  if (r.reparties) { agir(() => r.etat); publier({ accueil: { reparties: r.reparties, absence: r.absence } }) }
  if (synchroniserApres) planifier(0)
}

// ---------- Synchronisation avec le serveur ----------

let minuteur: ReturnType<typeof setTimeout> | undefined
let echeance = Infinity
let enCours: Promise<void> | undefined

/** Synchronise dans « ms » millisecondes. Plusieurs demandes rapprochées n'en font qu'une, à la plus proche échéance. */
export function planifier(ms: number) {
  const quand = Date.now() + ms
  if (!lu || quand >= echeance) return
  clearTimeout(minuteur)
  echeance = quand
  minuteur = setTimeout(() => { echeance = Infinity; void Promise.resolve(enCours).then(() => synchroniser()) }, ms)
}
/** Une seule à la fois. Une demande planifiée pendant ce temps attend son tour. */
export function synchroniser(delai?: number): Promise<void> {
  enCours ??= echanger(delai).finally(() => { enCours = undefined })
  return enCours
}
async function echanger(delai?: number) {
  if (!lu) return
  try {
    const depart = Date.now()
    const recu = await lireServeur(delai)
    // Un téléphone mis en veille peut se réveiller ici, des heures après : ce qu'il a lu est périmé.
    if (Date.now() - depart > DELAI + 5000) return planifier(1000)
    // À partir d'ici, rien n'attend jusqu'à l'enregistrement : aucune réponse ne peut se glisser au milieu.
    const avant = vue.etat
    const ici = { etat: avant, epoque: synchro.epoque, retirees: synchro.retirees }
    const reuni = recu ? fusionner(ici, recu, recu.envoi && recu.envoi === synchro.envoi ? recu.etat : synchro.base) : ici
    const propre = nettoyer(reuni.etat, catalogueDe(reuni.etat))
    // Seules les parties vraiment changées sont remplacées, pour ne pas redessiner ni réécrire le reste.
    const etat = Object.fromEntries(Object.entries(propre).map(([nom, x]) => {
      const ancien = avant[nom as keyof Etat]
      return [nom, empreinte(x) === empreinte(ancien) ? ancien : x]
    })) as unknown as Etat
    const change = Object.entries(etat).some(([nom, x]) => x !== avant[nom as keyof Etat])
    // base = ce qui a été LU, jamais ce qu'on envoie : si un autre appareil écrase notre envoi, rien n'est perdu.
    const envoyer = !recu || recu.epoque !== reuni.epoque || empreinte(recu.etat) !== empreinte(reuni.etat) || empreinte(recu.retirees) !== empreinte(reuni.retirees)
    const base = recu && ici.epoque > recu.epoque ? ETAT_VIDE : recu?.etat ?? synchro.base   // après un « tout effacer » ici, l'ancien fichier ne compte plus
    const neuve: Synchro = { base, epoque: reuni.epoque, retirees: reuni.retirees, envoi: envoyer ? crypto.randomUUID() : synchro.envoi }
    if (empreinte(neuve) !== empreinte(synchro)) synchro = neuve
    if (change) publier({ etat, generation: vue.generation + (etat.profil !== avant.profil ? 1 : 0) })
    if (change || synchro !== synchroEcrite) enregistrer(avant, etat, reuni.epoque !== ici.epoque)
    if (envoyer) await ecrireServeur(reuni, neuve.envoi)
    // Premier envoi réussi : l'appareil est synchronisé, un « tout effacer » s'appliquera donc partout.
    if (!synchro.base) { synchro = { ...synchro, base: ETAT_VIDE }; enregistrer(vue.etat, vue.etat, false) }
    publier({ serveur: { etat: 'ok', quand: Date.now() } })
  } catch (e) {
    publier({ serveur: { ...vue.serveur, etat: e instanceof Illisible ? 'illisible' : e instanceof Refusee ? 'refusee' : 'injoignable' } })
  }
}

/** Lecture directe, hors affichage : utilisée par les tests. */
export const etatActuel = () => vue
export const useVue = () => useSyncExternalStore((f) => { abonnes.add(f); return () => abonnes.delete(f) }, () => vue)
export const useEtat = () => useVue().etat
