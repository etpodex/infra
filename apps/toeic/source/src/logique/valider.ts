// Vérifie tout fichier importé avant de l'utiliser : contenu ou sauvegarde.
// Rien n'est exécuté : React affiche ces textes tels quels, même s'ils contiennent du HTML.
import { estJour } from './dates'
import {
  CAUSES, COMPETENCES, ETAT_VIDE, GENRES, NATURES, THEMES,
  type Etat, type Mot, type Paquet, type Question, type Texte,
} from './types'

export const TAILLE_MAX = 20_000_000   // 20 Mo
type Objet = Record<string, unknown>
class Invalide extends Error {}
const refuser = (ou: string, pourquoi: string): never => { throw new Invalide(`${ou} : ${pourquoi}`) }

// Chaque fonction rend la valeur avec son type, ou s'arrête avec un message qui dit où est le problème.
const objet = (x: unknown, ou: string): Objet => (typeof x === 'object' && x !== null && !Array.isArray(x) ? (x as Objet) : refuser(ou, 'un objet est attendu'))
const liste = (x: unknown, ou: string, max = 100_000): unknown[] => (Array.isArray(x) && x.length <= max ? x : refuser(ou, 'une liste est attendue'))
const texte = (x: unknown, ou: string, max = 10_000, vide = false): string =>
  (typeof x === 'string' && x.length <= max && (vide || x.trim() !== '') ? x : refuser(ou, `un texte${vide ? '' : ' non vide'} est attendu`))
const nombre = (x: unknown, ou: string, min: number, max: number): number =>
  (typeof x === 'number' && Number.isFinite(x) && x >= min && x <= max ? x : refuser(ou, `un nombre entre ${min} et ${max} est attendu`))
const entier = (x: unknown, ou: string, min: number, max: number): number => (Number.isInteger(nombre(x, ou, min, max)) ? (x as number) : refuser(ou, 'un entier est attendu'))
const parmi = <T extends string | number>(x: unknown, ou: string, valeurs: readonly T[]): T => (valeurs.includes(x as T) ? (x as T) : refuser(ou, `valeurs possibles : ${valeurs.join(', ')}`))
const cles = <T extends object>(o: T) => Object.keys(o) as (keyof T & string)[]
const identifiant = (x: unknown, ou: string): string => (/^[a-z0-9][\w.-]{0,79}$/i.test(texte(x, ou, 80)) ? (x as string) : refuser(ou, 'lettres sans accent, chiffres, points et tirets seulement'))
const jour = (x: unknown, ou: string) => (estJour(x) ? x : refuser(ou, 'une date comme 2027-01-31 est attendue'))

function question(x: unknown, ou: string, parts: readonly (5 | 6 | 7)[]): Question {
  const o = objet(x, ou)
  const id = identifiant(o.id, `${ou}.id`)
  ou = `question ${id}`
  const part = parmi(o.part, `${ou}.part`, parts)
  const competence = parmi(o.competence, `${ou}.competence`, cles(COMPETENCES))
  if (!(COMPETENCES[competence].parts as readonly number[]).includes(part)) refuser(`${ou}.competence`, `${competence} n'existe pas en Part ${part}`)
  const enonce = texte(o.texte, `${ou}.texte`, 2000, part === 6)
  if (part === 5 && enonce.split('-------').length !== 2) refuser(`${ou}.texte`, 'un seul trou écrit ------- est attendu')
  const choix = liste(o.choix, `${ou}.choix`, 4).map((c, i) => texte(c, `${ou}.choix[${i}]`, 500))
  if (choix.length !== 4 || new Set(choix.map(simplifier)).size !== 4) refuser(`${ou}.choix`, '4 choix différents sont attendus')
  const e = objet(o.explications, `${ou}.explications`)
  const raisons = liste(e.choix, `${ou}.explications.choix`, 4).map((c, i) => texte(c, `${ou}.explications.choix[${i}]`, 2000))
  if (raisons.length !== 4) refuser(`${ou}.explications.choix`, 'une explication par choix est attendue')
  const regle = o.regle === undefined ? undefined : identifiant(o.regle, `${ou}.regle`)
  if (part === 5 && !regle) refuser(`${ou}.regle`, 'la règle testée est obligatoire en Part 5')
  return {
    id, part, competence, ...(regle ? { regle } : {}), texte: enonce, choix,
    difficulte: parmi(o.difficulte, `${ou}.difficulte`, [1, 2, 3] as const),
    reponse: entier(o.reponse, `${ou}.reponse`, 0, 3),
    explications: {
      regle: texte(e.regle, `${ou}.explications.regle`), indice: texte(e.indice, `${ou}.explications.indice`, 2000),
      choix: raisons, traduction: texte(e.traduction, `${ou}.explications.traduction`),
    },
  }
}

function unTexte(x: unknown, ou: string): Texte {
  const o = objet(x, ou)
  const id = identifiant(o.id, `${ou}.id`)
  ou = `texte ${id}`
  const part = parmi(o.part, `${ou}.part`, [6, 7] as const)
  const documents = liste(o.documents, `${ou}.documents`, 3).map((d, i) => {
    const doc = objet(d, `${ou}.documents[${i}]`)
    return { type: texte(doc.type, `${ou}.documents[${i}].type`, 100), texte: texte(doc.texte, `${ou}.documents[${i}].texte`), traduction: texte(doc.traduction, `${ou}.documents[${i}].traduction`) }
  })
  if (documents.length === 0) refuser(`${ou}.documents`, 'au moins un document est attendu')
  const questions = liste(o.questions, `${ou}.questions`, 10).map((q, i) => question(q, `${ou}.questions[${i}]`, [part]))
  if (questions.length === 0) refuser(`${ou}.questions`, 'au moins une question est attendue')
  if (new Set(questions.map((q) => q.id)).size !== questions.length) refuser(`${ou}.questions`, 'deux questions ont le même id')
  if (part === 6) questions.forEach((_, i) => { if (documents[0]!.texte.split(`[${i + 1}]`).length !== 2) refuser(`${ou}.documents`, `le trou [${i + 1}] doit apparaître une fois`) })
  return {
    id, part, documents, questions, genre: parmi(o.genre, `${ou}.genre`, cles(GENRES)), titre: texte(o.titre, `${ou}.titre`, 200),
    vocabulaire: liste(o.vocabulaire ?? [], `${ou}.vocabulaire`, 50).map((v, i) => {
      const m = objet(v, `${ou}.vocabulaire[${i}]`)
      return { en: texte(m.en, `${ou}.vocabulaire[${i}].en`, 200), fr: texte(m.fr, `${ou}.vocabulaire[${i}].fr`, 200) }
    }),
  }
}

function mot(x: unknown, ou: string): Mot {
  const o = objet(x, ou)
  const id = identifiant(o.id, `${ou}.id`)
  ou = `mot ${id}`
  return {
    id, theme: parmi(o.theme, `${ou}.theme`, cles(THEMES)), nature: parmi(o.nature, `${ou}.nature`, NATURES),
    en: texte(o.en, `${ou}.en`, 200), fr: texte(o.fr, `${ou}.fr`, 200), exemple: texte(o.exemple, `${ou}.exemple`, 500),
  }
}

function paquet(x: unknown): Paquet {
  const o = objet(x, 'fichier')
  if (o.format !== 1) refuser('fichier.format', 'la valeur 1 est attendue')
  const p = {
    format: 1 as const, nom: texte(o.nom, 'fichier.nom', 100),
    questions: liste(o.questions ?? [], 'fichier.questions', 5000).map((q, i) => question(q, `questions[${i}]`, [5])),
    textes: liste(o.textes ?? [], 'fichier.textes', 1000).map((t, i) => unTexte(t, `textes[${i}]`)),
    vocabulaire: liste(o.vocabulaire ?? [], 'fichier.vocabulaire', 10_000).map((m, i) => mot(m, `vocabulaire[${i}]`)),
  }
  if (p.questions.length + p.textes.length + p.vocabulaire.length === 0) refuser('fichier', 'aucune question, aucun texte, aucun mot')
  return p
}

export type Verdict<T> = { ok: true; valeur: T } | { ok: false; erreur: string }
function essayer<T>(lire: () => T): Verdict<T> {
  try { return { ok: true, valeur: lire() } } catch (e) {
    if (e instanceof Invalide) return { ok: false, erreur: e.message }
    if (e instanceof SyntaxError) return { ok: false, erreur: 'Ce fichier n\'est pas du JSON valide.' }
    throw e
  }
}
export const lirePaquet = (json: string): Verdict<Paquet> => essayer(() => paquet(JSON.parse(json)))

// ---------- Doublons ----------

/** « The  Team. » et « the team » sont le même texte. */
const simplifier = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}$€%-]+/gu, ' ').trim()
const empreinteQuestion = (q: Question) => `q|${simplifier(q.texte)}|${q.choix.map(simplifier).sort().join('|')}`
const empreinteTexte = (t: Texte) => `t|${t.documents.map((d) => simplifier(d.texte)).join('|')}`
const empreinteMot = (m: Mot) => `m|${simplifier(m.en)}`

/** Retire ce qui existe déjà : même identifiant, ou même contenu sous un autre identifiant. */
export function sansDoublons(nouveau: Paquet, existants: Paquet[]): { paquet: Paquet; doublons: string[] } {
  const connus = new Set<string>()
  const doublons: string[] = []
  const garder = (ids: string[], empreinte: string) => {
    const marques = [...ids.map((id) => `id|${id}`), empreinte]
    if (marques.some((m) => connus.has(m))) return false
    marques.forEach((m) => connus.add(m))
    return true
  }
  const trier = (p: Paquet): Paquet => {
    const filtrer = <T extends { id: string }>(l: T[] | undefined, ids: (x: T) => string[], empreinte: (x: T) => string) =>
      (l ?? []).filter((x) => garder(ids(x), empreinte(x)) || (doublons.push(x.id), false))
    return {
      ...p,
      questions: filtrer(p.questions, (q) => [q.id], empreinteQuestion),
      textes: filtrer(p.textes, (t) => [t.id, ...t.questions.map((q) => q.id)], empreinteTexte),
      vocabulaire: filtrer(p.vocabulaire, (m) => [m.id], empreinteMot),
    }
  }
  existants.forEach(trier)
  doublons.length = 0
  return { paquet: trier(nouveau), doublons }
}

// ---------- Sauvegarde ----------

const PARTS = [0, 5, 6, 7] as const
const TYPES = ['jour', 'express', 'libre', 'diagnostic', 'court', 'examen'] as const
const DATE_MAX = 8.64e15   // la plus grande date que JavaScript accepte

function etat(x: unknown): Etat {
  const o = objet(x, 'donnees')
  const date = (v: unknown, ou: string) => nombre(v, ou, 0, DATE_MAX)
  const reponses = (v: unknown, ou: string, n: number) => {
    const l = liste(v, ou).map((r) => (r === null ? null : entier(r, ou, 0, 3)))
    return l.length === n ? l : refuser(ou, 'une réponse par question est attendue')
  }
  const profil = (): Etat['profil'] => {
    if (o.profil === null) return null
    const p = objet(o.profil, 'profil')
    const jours = liste(p.jours, 'profil.jours', 7).map((j) => entier(j, 'profil.jours', 1, 7))
    if (jours.length === 0) refuser('profil.jours', 'au moins un jour est attendu')
    const l = p.listening === undefined ? undefined : objet(p.listening, 'profil.listening')
    return {
      minutes: parmi(p.minutes, 'profil.minutes', [10, 20, 40] as const), jours: [...new Set(jours)].sort(),
      diagnostic: parmi(p.diagnostic, 'profil.diagnostic', ['a-faire', 'fait', 'passe'] as const), raccourcis: p.raccourcis !== false,
      ...(p.dateExamen === undefined ? {} : { dateExamen: jour(p.dateExamen, 'profil.dateExamen') }),
      ...(p.ancienReading === undefined ? {} : { ancienReading: entier(p.ancienReading, 'profil.ancienReading', 5, 495) }),
      ...(p.rappelListening === undefined ? {} : { rappelListening: jour(p.rappelListening, 'profil.rappelListening') }),
      ...(l ? { listening: { score: entier(l.score, 'profil.listening.score', 5, 495), date: jour(l.date, 'profil.listening.date') } } : {}),
    }
  }
  const choixMots = (v: unknown, ou: string) => (v === undefined ? {} : {
    choixMots: Object.fromEntries(Object.entries(objet(v, ou)).map(([mot, l]) => [identifiant(mot, ou), liste(l, ou, 4).map((x) => identifiant(x, ou))])),
  })
  const revisions: Etat['revisions'] = {}
  for (const [cle, v] of Object.entries(objet(o.revisions, 'revisions'))) {
    const r = objet(v, `revisions.${cle}`)
    if (!/^(regle|question|mot):[a-z0-9][\w.-]{0,79}$/i.test(cle)) refuser(`revisions.${cle}`, 'clé inconnue')
    revisions[cle] = { cle, etape: entier(r.etape, `${cle}.etape`, 0, 5), du: jour(r.du, `${cle}.du`), ratee: texte(r.ratee, `${cle}.ratee`, 80, true), echecs: entier(r.echecs, `${cle}.echecs`, 0, 1e6) }
  }
  return {
    profil: profil(), revisions,
    enCours: liste(o.enCours, 'enCours', 6).map((v, n) => {
      const s = objet(v, `enCours[${n}]`)
      const ou = `enCours[${n}]`
      const questions = liste(s.questions, `${ou}.questions`, 1000).map((q) => identifiant(q, `${ou}.questions`))
      if (questions.length === 0) refuser(`${ou}.questions`, 'au moins une question est attendue')
      const ms = liste(s.ms, `${ou}.ms`).map((m) => nombre(m, `${ou}.ms`, 0, 1e12))
      if (ms.length !== questions.length) refuser(`${ou}.ms`, 'une durée par question est attendue')
      return {
        id: identifiant(s.id, `${ou}.id`), type: parmi(s.type, `${ou}.type`, TYPES), titre: texte(s.titre, `${ou}.titre`, 200), questions, ms,
        etapes: liste(s.etapes, `${ou}.etapes`, 20).map((e) => {
          const t = objet(e, `${ou}.etapes`)
          return {
            titre: texte(t.titre, `${ou}.etapes.titre`, 200), debut: entier(t.debut, `${ou}.etapes.debut`, 0, questions.length), fin: entier(t.fin, `${ou}.etapes.fin`, 0, questions.length),
            ...(t.secondes === undefined ? {} : { secondes: nombre(t.secondes, `${ou}.etapes.secondes`, 0, 1e6) }),
          }
        }),
        i: entier(s.i, `${ou}.i`, 0, questions.length - 1), reponses: reponses(s.reponses, `${ou}.reponses`, questions.length),
        drapeaux: liste(s.drapeaux, `${ou}.drapeaux`).map((d) => entier(d, `${ou}.drapeaux`, 0, questions.length - 1)),
        debut: date(s.debut, `${ou}.debut`), maj: date(s.maj, `${ou}.maj`),
        ...choixMots(s.choixMots, `${ou}.choixMots`),
        ...(s.limite === undefined ? {} : { limite: date(s.limite, `${ou}.limite`) }),
        ...(s.dejaVues === undefined ? {} : { dejaVues: entier(s.dejaVues, `${ou}.dejaVues`, 0, 1000) }),
      }
    }),
    journal: liste(o.journal, 'journal', 1_000_000).map((v, n) => {
      const r = objet(v, `journal[${n}]`)
      const ou = `journal[${n}]`
      return {
        id: texte(r.id, `${ou}.id`, 120), question: identifiant(r.question, `${ou}.question`), part: parmi(r.part, `${ou}.part`, PARTS),
        competence: parmi(r.competence, `${ou}.competence`, [...cles(COMPETENCES), 'vocabulaire'] as const),
        juste: typeof r.juste === 'boolean' ? r.juste : refuser(`${ou}.juste`, 'vrai ou faux est attendu'),
        choix: r.choix === null ? null : entier(r.choix, `${ou}.choix`, 0, 3), ms: nombre(r.ms, `${ou}.ms`, 0, 1e12), date: date(r.date, `${ou}.date`),
        type: parmi(r.type, `${ou}.type`, TYPES), ...(r.cause === undefined ? {} : { cause: parmi(r.cause, `${ou}.cause`, cles(CAUSES)) }),
      }
    }),
    joursFaits: liste(o.joursFaits, 'joursFaits').map((j) => jour(j, 'joursFaits')),
    resultats: liste(o.resultats, 'resultats').map((v, n) => {
      const r = objet(v, `resultats[${n}]`)
      const ou = `resultats[${n}]`
      const questions = liste(r.questions, `${ou}.questions`, 1000).map((q) => identifiant(q, `${ou}.questions`))
      return {
        id: identifiant(r.id, `${ou}.id`), type: parmi(r.type, `${ou}.type`, TYPES), titre: texte(r.titre, `${ou}.titre`, 200), date: date(r.date, `${ou}.date`),
        questions, reponses: reponses(r.reponses, `${ou}.reponses`, questions.length), justes: entier(r.justes, `${ou}.justes`, 0, questions.length), ms: nombre(r.ms, `${ou}.ms`, 0, 1e12),
        ...choixMots(r.choixMots, `${ou}.choixMots`),
        ...(r.dejaVues === undefined ? {} : { dejaVues: entier(r.dejaVues, `${ou}.dejaVues`, 0, 1000) }),
      }
    }),
    paquets: liste(o.paquets, 'paquets', 100).map(paquet),
  }
}

export const MARQUE = 'sauvegarde-toeic'
export const lireSauvegarde = (json: string): Verdict<Etat> => essayer(() => {
  const o = objet(JSON.parse(json), 'fichier')
  if (o.type !== MARQUE || o.version !== 1) refuser('fichier', 'ce n\'est pas une sauvegarde de cette appli')
  return { ...ETAT_VIDE, ...etat(o.donnees) }
})
export const ecrireSauvegarde = (donnees: Etat, maintenant: number) =>
  JSON.stringify({ type: MARQUE, version: 1, date: new Date(maintenant).toISOString(), donnees }, null, 1)
