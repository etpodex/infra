// Réunit la progression de cet appareil et celle du serveur. Fonctions pures, sans réseau ni affichage.
// Quand : à chaque synchronisation, appelé par magasin.ts.
//
// Comme Git, on compare à un point commun : « base », la dernière progression lue sur le serveur.
// Sans elle, une séance absente d'un côté serait ambiguë : terminée ici, ou commencée là-bas ?
import type { Etat, Paquet, Profil, Revision, Seance } from './types'

/** epoque : heure du dernier « tout effacer » ou de la dernière restauration. 0 si jamais. */
export interface Copie { etat: Etat; epoque: number }

/** Le même texte pour deux contenus égaux, quel que soit l'ordre des champs. */
export const empreinte = (x: unknown): string =>
  JSON.stringify(x, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v)) ?? ''
const pareil = (a: unknown, b: unknown) => a === b || empreinte(a) === empreinte(b)

type Fiches<T> = Record<string, T>
/**
 * Réunit deux listes rangées par clé. Modifié d'un seul côté : ce côté gagne. Des deux : « conflit » décide.
 * base absente : rien n'est considéré comme supprimé, on garde tout.
 */
function reunir<T>(ici: Fiches<T>, serveur: Fiches<T>, base: Fiches<T> | undefined, conflit: (ici: T, serveur: T, base?: T) => T): Fiches<T> {
  const suite: Fiches<T> = {}
  for (const cle of new Set([...Object.keys(serveur), ...Object.keys(ici)])) {
    const a = ici[cle], b = serveur[cle], avant = base?.[cle]
    if (a === undefined || b === undefined) { if (avant === undefined) suite[cle] = (a ?? b)! }
    else if (pareil(a, b) || (avant !== undefined && pareil(b, avant))) suite[cle] = a
    else suite[cle] = avant !== undefined && pareil(a, avant) ? b : conflit(a, b, avant)
  }
  return suite
}
const ranger = <T,>(liste: T[], cle: (x: T) => string): Fiches<T> => Object.fromEntries(liste.map((x) => [cle(x), x]))

/** Dans le doute, on garde la révision la moins avancée : revoir une fois de trop ne coûte rien. */
function revision(a: Revision, b: Revision, base?: Revision): Revision {
  const reportee = (r: Revision) => base !== undefined && r.etape === base.etape && r.echecs === base.echecs
  if (reportee(a) !== reportee(b)) return reportee(a) ? b : a   // simple report de date contre vraie réponse
  const choisie = a.etape !== b.etape ? (a.etape < b.etape ? a : b) : a.du <= b.du ? a : b
  return { ...choisie, echecs: Math.max(a.echecs, b.echecs) }
}
/** La même séance avancée sur deux appareils : la plus récente, complétée par les réponses de l'autre. */
function seance(a: Seance, b: Seance): Seance {
  const [neuve, autre] = a.maj >= b.maj ? [a, b] : [b, a]
  return {
    ...neuve, reponses: neuve.reponses.map((r, i) => r ?? autre.reponses[i] ?? null),
    ms: neuve.ms.map((m, i) => Math.max(m, autre.ms[i] ?? 0)), drapeaux: [...new Set([...neuve.drapeaux, ...autre.drapeaux])],
  }
}
/** Une séance de chaque type au plus, comme dans actions.ts. */
const uneParType = (l: Seance[]) => l.filter((s) => !l.some((x) => x.type === s.type && x !== s && (x.maj > s.maj || (x.maj === s.maj && x.id > s.id))))

const RANG = { 'a-faire': 0, passe: 1, fait: 2 }
function profil(a: Profil | null, b: Profil | null, base: Profil | null | undefined): Profil | null {
  if (!a || !b) return a ?? b
  const champs = (p: Profil) => p as unknown as Fiches<unknown>
  const suite = reunir(champs(a), champs(b), base ? champs(base) : undefined, (_, serveur) => serveur) as unknown as Profil
  const listening = a.listening && b.listening ? (a.listening.date > b.listening.date ? a : b).listening : suite.listening
  return { ...suite, diagnostic: RANG[a.diagnostic] > RANG[b.diagnostic] ? a.diagnostic : b.diagnostic, ...(listening ? { listening } : {}) }
}
const clePaquet = (p: Paquet) => empreinte([p.questions, p.textes, p.vocabulaire].map((l) => (l ?? []).map((x) => x.id)))
const parDate = (a: { date: number }, b: { date: number }) => a.date - b.date

/** base : null si cet appareil n'a encore jamais été synchronisé. */
export function fusionner(ici: Copie, serveur: Copie, base: Etat | null): Copie {
  // Tout effacer ou restaurer remplace la progression partout, sauf sur un appareil qui arrive avec la sienne.
  if (base && ici.epoque !== serveur.epoque) return ici.epoque > serveur.epoque ? ici : serveur
  const a = ici.etat, b = serveur.etat
  const id = (x: { id: string }) => x.id
  // Réponses, résultats, jours faits et révisions ne se suppriment jamais un par un : pas de base, on garde tout.
  const etat: Etat = {
    profil: profil(a.profil, b.profil, base?.profil),
    revisions: reunir(a.revisions, b.revisions, undefined, (x, y) => revision(x, y, base?.revisions[x.cle])),
    enCours: uneParType(Object.values(reunir(ranger(a.enCours, id), ranger(b.enCours, id), base ? ranger(base.enCours, id) : undefined, seance))),
    journal: Object.values(reunir(ranger(a.journal, id), ranger(b.journal, id), undefined, (x, y) => {
      const avant = base?.journal.find((r) => r.id === x.id)
      return avant && pareil(y, avant) ? x : avant && pareil(x, avant) ? y : x.date <= y.date ? x : y
    })).sort(parDate),
    joursFaits: [...new Set([...a.joursFaits, ...b.joursFaits])].sort(),
    resultats: Object.values(reunir(ranger(a.resultats, id), ranger(b.resultats, id), undefined, (x, y) => (x.date <= y.date ? x : y))).sort(parDate),
    paquets: Object.values(reunir(ranger(a.paquets, clePaquet), ranger(b.paquets, clePaquet), base ? ranger(base.paquets, clePaquet) : undefined, (x) => x)),
  }
  // Une séance terminée sur un appareil ne doit pas rester ouverte sur l'autre.
  etat.enCours = etat.enCours.filter((s) => !etat.resultats.some((r) => r.id === s.id))
  return { etat, epoque: Math.max(ici.epoque, serveur.epoque) }
}
