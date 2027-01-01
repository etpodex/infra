// Choisit les questions d'une séance, du diagnostic et des examens.
import { melanger, tirerChoix, type Catalogue } from './catalogue'
import { jourDe } from './dates'
import { cleDuMot, dues } from './revisions'
import { pointFaible } from './statistiques'
import { COMPETENCES, type Competence, type Etape, type Etat, type Genre, type Part, type Question, type Seance, type Texte, type Theme, type TypeSeance } from './types'

/** Secondes conseillées par question : Part 5 en 10 min, Part 6 en 8 min, Part 7 en 55 min. */
export const SECONDES: Record<Part, number> = { 5: 20, 6: 30, 7: 61 }

/** Ce que contient une séance selon le temps disponible. 5 = la version courte des jours chargés. */
export const QUOTAS = {
  5: { revisions: 4, mots: 2, faible: 3, serie5: 3, serieTexte: 0 },
  10: { revisions: 8, mots: 4, faible: 5, serie5: 6, serieTexte: 0 },
  20: { revisions: 15, mots: 6, faible: 8, serie5: 0, serieTexte: 5 },
  40: { revisions: 25, mots: 10, faible: 12, serie5: 9, serieTexte: 8 },
} as const

interface Morceau { titre: string; questions: string[]; chrono?: boolean }

export function creerSeance(type: TypeSeance, titre: string, morceaux: Morceau[], maintenant: number, c: Catalogue, plus: Partial<Seance> = {}): Seance {
  const questions: string[] = []
  const etapes: Etape[] = []
  for (const m of morceaux.filter((x) => x.questions.length > 0)) {
    const debut = questions.length
    questions.push(...m.questions)
    const secondes = m.questions.reduce((n, id) => n + (SECONDES[c.questions.get(id)?.part ?? 5]), 0)
    etapes.push({ titre: m.titre, debut, fin: questions.length, ...(m.chrono ? { secondes } : {}) })
  }
  const id = `s${maintenant}-${Math.floor(Math.random() * 1e6)}`
  const choixMots = Object.fromEntries(questions.flatMap((q) => { const m = c.mots.get(q); return m ? [[q, tirerChoix(c, m, id).map((x) => x.id)]] : [] }))
  return {
    id, choixMots, type, titre, questions, etapes, i: 0,
    reponses: questions.map(() => null), ms: questions.map(() => 0), drapeaux: [], debut: maintenant, maj: maintenant, ...plus,
  }
}

/** Date de la dernière fois où chaque question a été posée. Jamais = 0. */
function dernieresVues(etat: Etat) {
  const vues = new Map<string, number>()
  for (const r of etat.journal) vues.set(r.question, r.date)
  return (id: string) => vues.get(id) ?? 0
}
type Vue = (id: string) => number
type Alea = () => number

/** Les moins récentes d'abord, au hasard à égalité. */
const anciennes = <T,>(liste: T[], date: (x: T) => number, alea: Alea) => melanger(liste, alea).sort((a, b) => date(a) - date(b))
const vueDuTexte = (vue: Vue) => (t: Texte) => Math.max(0, ...t.questions.map((q) => vue(q.id)))

/** La question qui fait réviser cette clé. Part 5 : une autre phrase de la même règle que celle ratée. */
export function questionPourReviser(cle: string, ratee: string, c: Catalogue, vue: Vue, alea: Alea): string | undefined {
  const [genre, id] = [cle.slice(0, cle.indexOf(':')), cle.slice(cle.indexOf(':') + 1)]
  if (genre === 'mot') return c.mots.has(id) ? id : undefined
  if (genre === 'question') return c.questions.has(id) ? id : undefined
  const meme = [...c.questions.values()].filter((q) => q.part === 5 && q.regle === id)
  const autres = meme.filter((q) => q.id !== ratee)
  return anciennes(autres.length > 0 ? autres : meme, (q) => vue(q.id), alea)[0]?.id
}

function questionsDeCompetence(competence: Competence, n: number, c: Catalogue, vue: Vue, alea: Alea, exclues: Set<string>): string[] {
  const libres = (q: Question) => !exclues.has(q.id)
  if ((COMPETENCES[competence].parts as readonly number[]).includes(5)) {
    return anciennes([...c.questions.values()].filter((q) => q.competence === competence && libres(q)), (q) => vue(q.id), alea).slice(0, n).map((q) => q.id)
  }
  // Part 6 et 7 : le texte entier, sinon on lit beaucoup pour répondre à une seule question.
  const textes = anciennes([...c.textes.values()].filter((t) => t.questions.some((q) => q.competence === competence) && t.questions.every(libres)), vueDuTexte(vue), alea)
  return remplir(textes, n)
}
/** Ajoute des textes entiers tant qu'on ne dépasse pas n (au moins un). */
function remplir(textes: Texte[], n: number): string[] {
  const ids: string[] = []
  for (const t of textes) if (ids.length === 0 || ids.length + t.questions.length <= n) ids.push(...t.questions.map((q) => q.id))
  return ids
}

export function seanceDuJour(etat: Etat, c: Catalogue, minutes: 5 | 10 | 20 | 40, maintenant: number, alea: Alea = Math.random): Seance {
  const quota = QUOTAS[minutes]
  const vue = dernieresVues(etat)
  const prises = new Set<string>()
  const prendre = (ids: string[]) => { const neuves = ids.filter((id) => !prises.has(id)); neuves.forEach((id) => prises.add(id)); return neuves }

  const revisions = prendre(dues(etat.revisions, jourDe(maintenant)).flatMap((r) => questionPourReviser(r.cle, r.ratee, c, vue, alea) ?? []).slice(0, quota.revisions))
  // Les questions d'un même texte se suivent, pour ne le lire qu'une fois.
  revisions.sort((a, b) => (c.texteDe.get(a)?.id ?? '').localeCompare(c.texteDe.get(b)?.id ?? ''))
  const mots = prendre(melanger([...c.mots.keys()].filter((id) => !etat.revisions[cleDuMot(id)]), alea).slice(0, quota.mots))

  const faible = pointFaible(etat.journal, c)
  const exercices = prendre(questionsDeCompetence(faible, quota.faible, c, vue, alea, prises))

  const part5 = anciennes([...c.questions.values()].filter((q) => q.part === 5 && !prises.has(q.id)), (q) => vue(q.id), alea)
  // Plus le point faible est en grammaire, plus la série peut porter sur la lecture, et inversement.
  const lecture = quota.serieTexte > 0
    ? remplir(anciennes([...c.textes.values()].filter((t) => t.questions.every((q) => !prises.has(q.id))), vueDuTexte(vue), alea), quota.serieTexte) : []
  const serie = prendre([...part5.slice(0, quota.serie5).map((q) => q.id), ...lecture])

  return creerSeance(minutes === 5 ? 'express' : 'jour', minutes === 5 ? 'Séance de 5 minutes' : 'Séance du jour', [
    { titre: 'Révisions', questions: revisions },
    { titre: 'Mots nouveaux', questions: mots },
    { titre: `Point faible : ${COMPETENCES[faible].nom}`, questions: exercices },
    { titre: 'Mini-série chronométrée', questions: serie, chrono: true },
  ], maintenant, c)
}

export type Filtre = { part: 5; competence: Competence } | { part: 6 | 7; competence?: Competence; genre?: Genre } | { part: 0; theme: Theme }
/** Entraînement libre : 10 questions de grammaire, 10 mots, ou un à deux textes. */
export function seanceLibre(etat: Etat, c: Catalogue, filtre: Filtre, titre: string, maintenant: number, alea: Alea = Math.random): Seance {
  const vue = dernieresVues(etat)
  let ids: string[]
  if (filtre.part === 0) ids = anciennes([...c.mots.values()].filter((m) => m.theme === filtre.theme), (m) => vue(m.id), alea).slice(0, 10).map((m) => m.id)
  else if (filtre.part === 5) ids = questionsDeCompetence(filtre.competence, 10, c, vue, alea, new Set())
  else {
    const textes = [...c.textes.values()].filter((t) => t.part === filtre.part && (!filtre.genre || t.genre === filtre.genre)
      && (!filtre.competence || t.questions.some((q) => q.competence === filtre.competence)))
    ids = remplir(anciennes(textes, vueDuTexte(vue), alea), 8)
  }
  return creerSeance('libre', titre, [{ titre, questions: ids }], maintenant, c)
}

// ---------- Diagnostic et examens ----------

const nbDocs = (t: Texte) => Math.min(3, t.documents.length)

/** Des textes dont le nombre de questions fait exactement « total », en prenant les premiers de la liste si possible. */
export function textesPourTotal(textes: Texte[], total: number): Texte[] | null {
  const impossibles = new Set<string>()   // évite de refaire une recherche déjà ratée
  function chercher(i: number, reste: number): Texte[] | null {
    if (reste === 0) return []
    if (i >= textes.length || reste < 0 || impossibles.has(`${i}:${reste}`)) return null
    const avec = chercher(i + 1, reste - textes[i]!.questions.length)
    if (avec) return [textes[i]!, ...avec]
    const sans = chercher(i + 1, reste)
    if (!sans) impossibles.add(`${i}:${reste}`)
    return sans
  }
  return chercher(0, total)
}

/** Part 5 : une question par compétence, à tour de rôle, pour les couvrir toutes. */
function part5Variee(n: number, c: Catalogue, vue: Vue, alea: Alea): string[] {
  const files = new Map<string, string[]>()
  for (const q of anciennes([...c.questions.values()].filter((x) => x.part === 5), (x) => vue(x.id), alea)) files.set(q.competence, [...(files.get(q.competence) ?? []), q.id])
  const ids: string[] = []
  while (ids.length < n && [...files.values()].some((f) => f.length > 0)) {
    for (const f of melanger([...files.values()], alea)) if (ids.length < n && f.length > 0) ids.push(f.shift()!)
  }
  return melanger(ids, alea)
}

const PLANS = {
  diagnostic: { titre: 'Diagnostic', part5: 16, part6: 1, simples: 10, doubles: 0, triples: 0, minutes: 0 },
  court: { titre: 'Mode court', part5: 14, part6: 2, simples: 13, doubles: 1, triples: 1, minutes: 37 },
  examen: { titre: 'Examen blanc', part5: 30, part6: 4, simples: 29, doubles: 2, triples: 3, minutes: 75 },
} as const

/** Prépare un test sans le démarrer. « limite » est ajoutée au clic sur « Commencer ». */
export function composerTest(type: keyof typeof PLANS, etat: Etat, c: Catalogue, maintenant: number, alea: Alea = Math.random): Seance {
  const plan = PLANS[type]
  const vue = dernieresVues(etat)
  const textes = (part: 6 | 7, docs: number) => anciennes([...c.textes.values()].filter((t) => t.part === part && nbDocs(t) === docs), vueDuTexte(vue), alea)
  // Un vrai texte de Part 6 a 4 questions, un groupe de documents en a 5.
  const part6 = textes(6, 1).filter((t) => t.questions.length === 4).slice(0, plan.part6)
  const simples = textesPourTotal(textes(7, 1), plan.simples) ?? textesPourTotal([...c.textes.values()].filter((t) => t.part === 7 && nbDocs(t) === 1), plan.simples) ?? []
  const groupes = [...textes(7, 2).filter((t) => t.questions.length === 5).slice(0, plan.doubles), ...textes(7, 3).filter((t) => t.questions.length === 5).slice(0, plan.triples)]
  const ids = (l: Texte[]) => l.flatMap((t) => t.questions.map((q) => q.id))
  const seance = creerSeance(type, plan.titre, [
    { titre: 'Part 5', questions: part5Variee(plan.part5, c, vue, alea) },
    { titre: 'Part 6', questions: ids(part6) },
    { titre: 'Part 7', questions: ids([...simples, ...groupes]) },
  ], maintenant, c)
  return { ...seance, dejaVues: seance.questions.filter((id) => vue(id) > 0).length }
}
export const demarrer = (s: Seance, maintenant: number): Seance => {
  const minutes = s.type in PLANS ? PLANS[s.type as keyof typeof PLANS].minutes : 0
  return { ...s, debut: maintenant, maj: maintenant, ...(minutes ? { limite: maintenant + minutes * 60_000 } : {}) }
}
