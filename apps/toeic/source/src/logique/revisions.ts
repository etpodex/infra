// La répétition espacée : quand une erreur doit revenir.
import { ajouter, numeroDeJour } from './dates'
import type { Jour, Question, Revision } from './types'

/** Les rendez-vous, comptés depuis le jour de l'erreur : J+1, J+3, J+7, J+16, J+35. */
export const JALONS = [1, 3, 7, 16, 35]
export const ACQUIS = JALONS.length

export const cleDe = (q: Question) => (q.part === 5 && q.regle ? `regle:${q.regle}` : `question:${q.id}`)
export const cleDuMot = (id: string) => `mot:${id}`

export const estDue = (r: Revision, aujourdhui: Jour) => r.etape < ACQUIS && r.du <= aujourdhui

/** Une erreur : retour à J+1, même si la révision était déjà avancée. */
export const apresEchec = (ancienne: Revision | undefined, cle: string, question: string, aujourdhui: Jour): Revision =>
  ({ cle, etape: 0, du: ajouter(aujourdhui, JALONS[0]!), ratee: question, echecs: (ancienne?.echecs ?? 0) + 1 })

/**
 * Une réussite le jour prévu (ou après) : on passe au rendez-vous suivant.
 * L'écart est compté depuis aujourd'hui : en retard de 4 jours, tout se décale de 4 jours.
 */
export function apresReussite(r: Revision, aujourdhui: Jour): Revision {
  if (!estDue(r, aujourdhui)) return r
  const etape = r.etape + 1
  if (etape >= ACQUIS) return { ...r, etape: ACQUIS }
  return { ...r, etape, du: ajouter(aujourdhui, JALONS[etape]! - JALONS[etape - 1]!) }
}

/** Un mot nouveau : connu, il revient à J+3 ; inconnu, à J+1. */
export const nouveauMot = (cle: string, id: string, juste: boolean, aujourdhui: Jour): Revision =>
  juste ? { cle, etape: 1, du: ajouter(aujourdhui, JALONS[1]!), ratee: '', echecs: 0 } : apresEchec(undefined, cle, id, aujourdhui)

/** Les plus fragiles d'abord, puis les plus anciennes. */
const parUrgence = (a: Revision, b: Revision) => a.etape - b.etape || a.du.localeCompare(b.du) || a.cle.localeCompare(b.cle)
export const dues = (revisions: Record<string, Revision>, aujourdhui: Jour) =>
  Object.values(revisions).filter((r) => estDue(r, aujourdhui)).sort(parUrgence)

/**
 * Trop de révisions d'un coup (absence, examen raté) : on en garde « plafond » pour aujourd'hui et
 * on répartit le reste sur les prochains jours disponibles, sans dépasser le plafond.
 */
export function etaler(revisions: Record<string, Revision>, aujourdhui: Jour, plafond: number, jours: number[]): Record<string, Revision> {
  const enTrop = dues(revisions, aujourdhui).slice(plafond)
  if (enTrop.length === 0) return revisions
  const resultat = { ...revisions }
  const charge = new Map<Jour, number>()
  for (const r of Object.values(revisions)) if (r.etape < ACQUIS && r.du > aujourdhui) charge.set(r.du, (charge.get(r.du) ?? 0) + 1)
  let jour = ajouter(aujourdhui, 1)
  for (const r of enTrop) {
    while ((charge.get(jour) ?? 0) >= plafond || (jours.length > 0 && !jours.includes(numeroDeJour(jour)))) jour = ajouter(jour, 1)
    resultat[r.cle] = { ...r, du: jour }
    charge.set(jour, (charge.get(jour) ?? 0) + 1)
  }
  return resultat
}
