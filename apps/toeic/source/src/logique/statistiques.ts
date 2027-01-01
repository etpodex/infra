// Les chiffres de l'écran Progrès, et le choix du point faible.
import { ajouter, jourDe, lundiDe } from './dates'
import type { Catalogue } from './catalogue'
import { COMPETENCES, type Competence, type Jour, type Part, type Reponse } from './types'

export interface Mesure { justes: number; total: number; ms: number }
const mesurer = (l: Reponse[]): Mesure => ({
  justes: l.filter((r) => r.juste).length,
  total: l.length,
  // Sans les questions laissées vides, qui fausseraient le temps moyen.
  ms: l.reduce((n, r) => n + r.ms, 0) / Math.max(1, l.filter((r) => r.choix !== null).length),
})
export const parPart = (journal: Reponse[], part: Part | 0) => mesurer(journal.filter((r) => r.part === part))
export const parCompetence = (journal: Reponse[], c: Reponse['competence']) => mesurer(journal.filter((r) => r.competence === c))

/** Compétence la moins maîtrisée, d'après les 20 dernières réponses. Jamais vue = 50 %. */
export function pointFaible(journal: Reponse[], catalogue: Catalogue): Competence {
  const presentes = new Set([...catalogue.questions.values()].map((q) => q.competence))
  const note = (c: Competence) => {
    const l = journal.filter((r) => r.competence === c).slice(-20)
    return (l.filter((r) => r.juste).length + 1) / (l.length + 2)
  }
  const derniere = (c: Competence) => journal.findLast((r) => r.competence === c)?.date ?? 0
  // À note égale, la compétence travaillée il y a le plus longtemps.
  return (Object.keys(COMPETENCES) as Competence[]).filter((c) => presentes.has(c))
    .sort((a, b) => note(a) - note(b) || derniere(a) - derniere(b))[0]!
}

// Points de repère entre bonnes réponses (sur 100) et note Reading. ETS ne publie pas son barème :
// ces valeurs sont une approximation, d'où la fourchette et la mention « non officielle ».
const REPERES: [number, number][] = [[0, 5], [20, 50], [30, 95], [40, 150], [50, 210], [60, 270], [70, 325], [80, 385], [90, 445], [96, 480], [100, 495]]
export function versNote(sur100: number): number {
  const x = Math.min(100, Math.max(0, sur100))
  const i = Math.max(1, REPERES.findIndex(([b]) => b >= x))
  const [b0, n0] = REPERES[i - 1]!
  const [b1, n1] = REPERES[i]!
  return Math.round((n0 + ((x - b0) / (b1 - b0)) * (n1 - n0)) / 5) * 5
}

const POIDS: Record<Part, number> = { 5: 0.3, 6: 0.16, 7: 0.54 }
const MINIMUM: Record<Part, number> = { 5: 15, 6: 4, 7: 10 }   // le diagnostic suffit
const OUBLI_JOURS = 21
export type Estimation = { bas: number; haut: number } | { manque: Partial<Record<Part, number>> }

/** Fourchette de note Reading. Une question revue il y a moins de 3 semaines ne compte pas : on s'en souvient. */
export function estimer(journal: Reponse[]): Estimation {
  const vue = new Map<string, number>()
  const utiles: Record<Part, boolean[]> = { 5: [], 6: [], 7: [] }
  for (const r of journal) {
    if (r.part === 0) continue
    const avant = vue.get(r.question)
    if (avant === undefined || r.date - avant > OUBLI_JOURS * 86_400_000) utiles[r.part].push(r.juste)
    vue.set(r.question, r.date)
  }
  const manque: Partial<Record<Part, number>> = {}
  let moyenne = 0
  let variance = 0
  for (const part of [5, 6, 7] as const) {
    const l = utiles[part].slice(-60)
    if (l.length < MINIMUM[part]) manque[part] = MINIMUM[part] - l.length
    const p = (l.filter(Boolean).length + 1) / (l.length + 2)
    moyenne += POIDS[part] * p
    variance += (POIDS[part] ** 2 * p * (1 - p)) / Math.max(1, l.length)
  }
  if (Object.keys(manque).length > 0) return { manque }
  const marge = Math.max(0.04, 1.28 * Math.sqrt(variance))   // environ 8 chances sur 10
  return { bas: versNote(100 * (moyenne - marge)), haut: versNote(100 * (moyenne + marge)) }
}

/** Les 7 jours de la semaine en cours, du lundi au dimanche. */
export function semaine(joursFaits: Jour[], maintenant: number) {
  const lundi = lundiDe(jourDe(maintenant))
  const faits = new Set(joursFaits)
  return Array.from({ length: 7 }, (_, i) => ajouter(lundi, i)).map((jour) => ({ jour, fait: faits.has(jour) }))
}
