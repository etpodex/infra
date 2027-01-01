// Réunit la progression de cet appareil et celle du serveur. Fonctions pures, sans réseau ni affichage.
// Quand : à chaque synchronisation, appelé par magasin.ts.
//
// Comme Git, on compare à un point commun : « base », la dernière progression lue sur le serveur.
// Il dit quel côté a changé. En cas d'égalité, le choix ne dépend jamais de l'appareil : sinon deux
// appareils se renverraient leur version sans fin.
import { jourDe } from './dates'
import type { Etat, Paquet, Profil, Revision, Seance } from './types'

/**
 * epoque : heure du dernier « tout effacer » ou de la dernière restauration. 0 si jamais.
 * retirees : les séances abandonnées. Les noter évite de deviner : une séance absente peut aussi être trop récente.
 */
export interface Copie { etat: Etat; epoque: number; retirees: string[] }
export const RETIREES_MAX = 300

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

/** Départage fixe : le même gagnant sur tous les appareils. */
const premier = <T,>(a: T, b: T): T => (empreinte(a) <= empreinte(b) ? a : b)
/** La même chose finie sur deux appareils : la première, et à la même heure la plus remplie. */
const plusAncien = <T extends { date: number }>(a: T, b: T, rempli: (x: T) => number): T =>
  a.date !== b.date ? (a.date < b.date ? a : b) : rempli(a) !== rempli(b) ? (rempli(a) > rempli(b) ? a : b) : premier(a, b)

/** Dans le doute, on garde la révision la moins avancée : revoir une fois de trop ne coûte rien. */
function revision(a: Revision, b: Revision, base?: Revision): Revision {
  if (base) {
    const reportee = (r: Revision) => r.etape === base.etape && r.echecs === base.echecs
    if (reportee(a) !== reportee(b)) return reportee(a) ? b : a   // simple report de date contre vraie réponse
    if (reportee(a) && (a.du === base.du) !== (b.du === base.du)) return a.du === base.du ? b : a   // un seul côté a reporté
  }
  const choisie = a.etape !== b.etape ? (a.etape < b.etape ? a : b) : a.du !== b.du ? (a.du < b.du ? a : b) : premier(a, b)
  return { ...choisie, echecs: Math.max(a.echecs, b.echecs) }
}
/** La même séance avancée sur deux appareils : la plus récente, complétée par les réponses de l'autre. */
function seance(a: Seance, b: Seance): Seance {
  const neuve = a.maj !== b.maj ? (a.maj > b.maj ? a : b) : premier(a, b)
  const autre = neuve === a ? b : a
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

/** Après un « tout effacer » ou une restauration : l'époque la plus récente gagne, avec ce qui a été fait depuis ailleurs. */
function remplacer(gagnant: Copie, perdant: Copie): Copie {
  const depuis = <T extends { date: number }>(l: T[]) => l.filter((x) => x.date > gagnant.epoque)
  const p = perdant.etat
  const journal = depuis(p.journal), resultats = depuis(p.resultats)
  const vues = new Set(journal.map((r) => r.question))
  const recentes: Etat = {
    ...p, profil: null, paquets: [], journal, resultats, joursFaits: resultats.map((r) => jourDe(r.date)),
    revisions: Object.fromEntries(Object.entries(p.revisions).filter(([cle, r]) => vues.has(r.ratee) || vues.has(cle.slice(cle.indexOf(':') + 1)))),
    enCours: p.enCours.filter((s) => s.debut > gagnant.epoque),
  }
  return fusionner(gagnant, { etat: recentes, epoque: gagnant.epoque, retirees: [] }, null)
}

/** base : null si cet appareil n'a encore jamais été synchronisé. */
export function fusionner(ici: Copie, serveur: Copie, base: Etat | null): Copie {
  // Tout effacer ou restaurer remplace la progression partout, sauf sur un appareil qui arrive avec la sienne.
  if (base && ici.epoque !== serveur.epoque) return ici.epoque > serveur.epoque ? remplacer(ici, serveur) : remplacer(serveur, ici)
  const a = ici.etat, b = serveur.etat
  const id = (x: { id: string }) => x.id
  const retirees = [...new Set([...serveur.retirees, ...ici.retirees])].slice(-RETIREES_MAX)
  // Seul un paquet de questions peut disparaître par comparaison avec la base. Le reste : on garde tout.
  const fermees = new Set([...retirees, ...a.resultats.map(id), ...b.resultats.map(id)])
  const etat: Etat = {
    profil: profil(a.profil, b.profil, base?.profil),
    revisions: reunir(a.revisions, b.revisions, undefined, (x, y) => revision(x, y, base?.revisions[x.cle])),
    // Terminée ou abandonnée sur un appareil : elle ne doit pas rester ouverte sur l'autre.
    enCours: uneParType(Object.values(reunir(ranger(a.enCours, id), ranger(b.enCours, id), undefined, seance)).filter((s) => !fermees.has(s.id))),
    journal: Object.values(reunir(ranger(a.journal, id), ranger(b.journal, id), undefined, (x, y) => {
      const avant = base?.journal.find((r) => r.id === x.id)
      return avant && pareil(y, avant) ? x : avant && pareil(x, avant) ? y : plusAncien(x, y, (r) => (r.choix === null ? 0 : 1))
    })).sort(parDate),
    joursFaits: [...new Set([...a.joursFaits, ...b.joursFaits])].sort(),
    resultats: Object.values(reunir(ranger(a.resultats, id), ranger(b.resultats, id), undefined, (x, y) => plusAncien(x, y, (r) => r.reponses.filter((z) => z !== null).length))).sort(parDate),
    paquets: Object.values(reunir(ranger(a.paquets, clePaquet), ranger(b.paquets, clePaquet), base ? ranger(base.paquets, clePaquet) : undefined, (x) => x)),
  }
  return { etat, epoque: Math.max(ici.epoque, serveur.epoque), retirees }
}
