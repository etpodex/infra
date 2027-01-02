// La forme de toutes les données de l'appli. Aucun code ici, seulement des définitions.

// ---------- Contenu (fichiers JSON) ----------

export const COMPETENCES = {
  temps: { nom: 'Temps des verbes', parts: [5] },
  formes: { nom: 'Formes de mots', parts: [5] },
  prepositions: { nom: 'Prépositions', parts: [5] },
  connecteurs: { nom: 'Connecteurs', parts: [5] },
  pronoms: { nom: 'Pronoms', parts: [5] },
  relatives: { nom: 'Relatives', parts: [5] },
  conditionnels: { nom: 'Conditionnels', parts: [5] },
  passif: { nom: 'Passif et accord', parts: [5] },
  comparatifs: { nom: 'Comparatifs', parts: [5] },
  gerondif: { nom: 'Gérondif ou infinitif', parts: [5] },
  quantites: { nom: 'Quantités', parts: [5] },
  participes: { nom: 'Participes -ing et -ed', parts: [5] },
  lexique: { nom: 'Mots en contexte', parts: [5] },
  coherence: { nom: 'Cohérence du texte', parts: [6] },
  insertion: { nom: 'Insertion de phrase', parts: [6, 7] },
  idee: { nom: 'Idée principale', parts: [7] },
  detail: { nom: 'Détail', parts: [7] },
  inference: { nom: 'Inférence', parts: [7] },
  synonyme: { nom: 'Synonyme', parts: [7] },
  croisement: { nom: 'Croisement de documents', parts: [7] },
} as const satisfies Record<string, { nom: string; parts: readonly number[] }>
export type Competence = keyof typeof COMPETENCES

export const GENRES = { email: 'E-mails et notes', annonce: 'Annonces', article: 'Articles', chat: 'Chats', multiple: 'Documents multiples' } as const
export type Genre = keyof typeof GENRES

export const THEMES = {
  contrats: 'Contrats', rh: 'Ressources humaines', finance: 'Finance', voyages: 'Voyages',
  achats: 'Achats', reunions: 'Réunions', logistique: 'Logistique',
} as const
export type Theme = keyof typeof THEMES
export const NATURES = ['nom', 'verbe', 'adjectif', 'expression'] as const
export type Nature = (typeof NATURES)[number]

export type Part = 5 | 6 | 7

export interface Question {
  id: string
  part: Part
  competence: Competence
  /** Part 5 : la règle testée. Une erreur revient avec une autre phrase de la même règle. */
  regle?: string
  difficulte: 1 | 2 | 3
  texte: string
  choix: string[]
  /** Position de la bonne réponse, de 0 à 3. */
  reponse: number
  explications: { regle: string; indice: string; choix: string[]; traduction: string }
}
export interface Texte {
  id: string
  part: 6 | 7
  genre: Genre
  titre: string
  documents: { type: string; texte: string; traduction: string }[]
  questions: Question[]
  vocabulaire: { en: string; fr: string }[]
}
export interface Mot { id: string; theme: Theme; nature: Nature; en: string; fr: string; exemple: string }
/** Un fichier de contenu : ceux de src/contenu/ et ceux que tu importes ont la même forme. */
export interface Paquet { format: 1; nom: string; questions?: Question[]; textes?: Texte[]; vocabulaire?: Mot[] }
/** Dans un exemple, *un mot entre étoiles* est mis en valeur. Dans une phrase française, _un mot anglais_ passe en italique. */
export interface Lecon {
  competence: Competence
  resume: string
  /** L'idée générale, un paragraphe par case. */
  comprendre: string[]
  /** Les mots de grammaire employés dans la leçon, chacun entre « guillemets », avec leur sens. */
  mots?: string[]
  /** forme : la construction à retenir, par exemple « have + participe passé ». retenir : la règle en une phrase courte (moins de 15 mots). */
  points: { titre: string; forme?: string; texte: string; retenir?: string; exemples: { en: string; fr: string; note?: string }[] }[]
  pieges: { faux: string; juste: string; raison: string }[]
  /** Les étapes à suivre le jour de l'examen, dans l'ordre. */
  methode: string[]
  /** Une question résolue pas à pas. document : le texte à lire, en Part 6 et 7. */
  exemple: { document?: string; texte: string; choix: string[]; reponse: number; etapes: string[]; traduction: string }
}

// ---------- Progression (gardée dans le navigateur et sur le serveur) ----------

/** Un jour s'écrit « 2027-01-31 » : il se compare et se trie comme un texte. */
export type Jour = string

export interface Profil {
  dateExamen?: Jour
  ancienReading?: number
  minutes: 10 | 20 | 40
  /** Jours disponibles : 1 = lundi, 7 = dimanche. */
  jours: number[]
  diagnostic: 'a-faire' | 'fait' | 'passe'
  listening?: { score: number; date: Jour }
  rappelListening?: Jour
  raccourcis: boolean
}
export const CAUSES = { regle: 'Règle inconnue', vocabulaire: 'Vocabulaire', piege: 'Piège', temps: 'Manque de temps' } as const
export type Cause = keyof typeof CAUSES

export type TypeSeance = 'jour' | 'express' | 'libre' | 'diagnostic' | 'court' | 'examen'

/** Une ligne du journal : une réponse donnée. */
export interface Reponse {
  id: string
  question: string
  /** 0 = un mot de vocabulaire. */
  part: Part | 0
  competence: Competence | 'vocabulaire'
  juste: boolean
  choix: number | null
  ms: number
  date: number
  type: TypeSeance
  cause?: Cause
}
/** cle : « regle:... » en Part 5, « question:... » en Part 6 et 7, « mot:... » pour le vocabulaire. */
export interface Revision {
  cle: string
  /** Position dans J+1, J+3, J+7, J+16, J+35. 5 = acquis. */
  etape: number
  du: Jour
  /** La dernière question ratée, pour ne pas reposer la même phrase. */
  ratee: string
  echecs: number
}
export interface Etape { titre: string; debut: number; fin: number; secondes?: number }
export interface Seance {
  id: string
  type: TypeSeance
  titre: string
  questions: string[]
  etapes: Etape[]
  /** Position de la question affichée. */
  i: number
  /** Réponses par position : un tableau de même longueur que questions. */
  reponses: (number | null)[]
  ms: number[]
  drapeaux: number[]
  debut: number
  maj: number
  /** Examen : l'heure limite. Le chronomètre continue même si l'appli est fermée. */
  limite?: number
  dejaVues?: number
  /** Pour chaque mot, les 4 mots proposés. Gardés : importer du vocabulaire ne doit pas changer une question en cours. */
  choixMots?: Record<string, string[]>
}
export interface Resultat {
  id: string
  type: TypeSeance
  titre: string
  date: number
  questions: string[]
  reponses: (number | null)[]
  justes: number
  ms: number
  dejaVues?: number
  choixMots?: Record<string, string[]>
}
export interface Etat {
  profil: Profil | null
  revisions: Record<string, Revision>
  enCours: Seance[]
  journal: Reponse[]
  joursFaits: Jour[]
  resultats: Resultat[]
  paquets: Paquet[]
}
export const ETAT_VIDE: Etat = { profil: null, revisions: {}, enCours: [], journal: [], joursFaits: [], resultats: [], paquets: [] }

/** Diagnostic et examens : pas de correction avant la fin, navigation libre. */
export const estTest = (type: TypeSeance) => type === 'diagnostic' || type === 'court' || type === 'examen'
