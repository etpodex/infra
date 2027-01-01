// Rassemble tout le contenu (celui de l'appli et celui que tu importes) pour le retrouver par identifiant.
import type { Mot, Paquet, Part, Question, Texte } from './types'

/** Ce que l'écran affiche : une question de Part 5, 6 ou 7, ou un mot (part 0). */
export interface Affichee extends Omit<Question, 'part' | 'competence'> {
  part: Part | 0
  competence: Question['competence'] | 'vocabulaire'
  document?: Texte
  mot?: Mot
}
export interface Catalogue {
  questions: Map<string, Question>
  textes: Map<string, Texte>
  mots: Map<string, Mot>
  /** Le texte auquel appartient une question de Part 6 ou 7. */
  texteDe: Map<string, Texte>
}

export function creerCatalogue(paquets: Paquet[]): Catalogue {
  const c: Catalogue = { questions: new Map(), textes: new Map(), mots: new Map(), texteDe: new Map() }
  for (const p of paquets) {
    for (const q of p.questions ?? []) c.questions.set(q.id, q)
    for (const t of p.textes ?? []) {
      c.textes.set(t.id, t)
      for (const q of t.questions) { c.questions.set(q.id, q); c.texteDe.set(q.id, t) }
    }
    for (const m of p.vocabulaire ?? []) c.mots.set(m.id, m)
  }
  return c
}
export const existe = (c: Catalogue, id: string) => c.questions.has(id) || c.mots.has(id)

/** Un hasard reproductible : la même graine donne toujours la même suite. */
export function hasard(graine: string): () => number {
  let h = 2166136261
  for (const lettre of graine) h = Math.imul(h ^ lettre.charCodeAt(0), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) + 0x9e3779b9 | 0
    return ((h ^ (h >>> 13)) >>> 0) / 4294967296
  }
}
export function melanger<T>(liste: readonly T[], alea: () => number): T[] {
  const l = [...liste]
  for (let i = l.length - 1; i > 0; i--) {
    const j = Math.floor(alea() * (i + 1))
    ;[l[i], l[j]] = [l[j]!, l[i]!]
  }
  return l
}

/** Les mots proposés pour « mot » : lui-même et 3 pièges, mélangés. */
export function tirerChoix(c: Catalogue, mot: Mot, graine: string): Mot[] {
  const alea = hasard(graine + mot.id)
  // « qualifié » et « qualifié, habile » seraient deux bonnes réponses : on écarte un sens en commun.
  const sens = (m: Mot) => m.fr.toLowerCase().split(/[^\p{L}]+/u).filter((x) => x.length > 3)
  const interdits = new Set(sens(mot))
  const autres = melanger([...c.mots.values()].filter((m) => m.id !== mot.id && m.fr !== mot.fr && !sens(m).some((x) => interdits.has(x))), alea)
  // D'abord les mots du même thème et de même nature : ce sont les pièges utiles.
  const proche = (m: Mot) => (m.nature === mot.nature ? 0 : 2) + (m.theme === mot.theme ? 0 : 1)
  const pieges: Mot[] = []
  for (const m of autres.sort((a, b) => proche(a) - proche(b))) {
    if (pieges.length === 3) break
    if (!pieges.some((p) => p.fr === m.fr)) pieges.push(m)
  }
  return melanger([mot, ...pieges], alea)
}

/** La question à afficher. Pour un mot, la séance garde les choix tirés au départ. */
export function trouver(c: Catalogue, id: string, seance: { id: string; choixMots?: Record<string, string[]> }): Affichee | undefined {
  const q = c.questions.get(id)
  if (q) return { ...q, document: c.texteDe.get(id) }
  const mot = c.mots.get(id)
  if (!mot) return undefined
  const gardes = (seance.choixMots?.[id] ?? []).flatMap((x) => c.mots.get(x) ?? [])
  const choix = gardes.length === 4 && gardes.includes(mot) ? gardes : tirerChoix(c, mot, seance.id)
  return {
    id, part: 0, competence: 'vocabulaire', difficulte: 1, mot,
    texte: mot.en,
    choix: choix.map((m) => m.fr),
    reponse: choix.indexOf(mot),
    explications: {
      regle: `« ${mot.en} » veut dire « ${mot.fr} ».`,
      indice: '',
      choix: choix.map((m) => (m === mot ? 'C\'est le sens de ce mot.' : `C'est la traduction de « ${m.en} ».`)),
      traduction: '',
    },
  }
}
