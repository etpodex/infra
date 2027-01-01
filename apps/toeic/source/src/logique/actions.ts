// Ce qui change l'état : répondre, avancer, terminer. Fonctions pures : elles rendent un nouvel état,
// sans rien écrire ni afficher, ce qui permet de les tester avec n'importe quelle date.
import { existe, type Catalogue } from './catalogue'
import { ajouter, ecart, jourDe } from './dates'
import { QUOTAS } from './composer'
import { apresEchec, apresReussite, cleDe, cleDuMot, dues, etaler, nouveauMot } from './revisions'
import { estTest, type Cause, type Etat, type Reponse, type Resultat, type Seance } from './types'

const remplacer = (etat: Etat, s: Seance): Etat => ({ ...etat, enCours: etat.enCours.map((x) => (x.id === s.id ? s : x)) })
export const trouverSeance = (etat: Etat, id: string) => etat.enCours.find((s) => s.id === id)

/** Une séance de chaque type au plus : la nouvelle remplace l'ancienne du même type. */
export const lancer = (etat: Etat, s: Seance): Etat => ({ ...etat, enCours: [...etat.enCours.filter((x) => x.type !== s.type), s] })
export const abandonner = (etat: Etat, id: string): Etat => ({ ...etat, enCours: etat.enCours.filter((s) => s.id !== id) })

/** Met à jour les révisions et rend la ligne de journal d'une réponse. */
function corriger(etat: Etat, c: Catalogue, s: Seance, i: number, bonne: number, maintenant: number): { revisions: Etat['revisions']; ligne: Reponse } | null {
  const id = s.questions[i]!
  const choix = s.reponses[i] ?? null
  const juste = choix === bonne
  const aujourdhui = jourDe(maintenant)
  const q = c.questions.get(id)
  const mot = c.mots.get(id)
  if (!q && !mot) return null
  const cle = q ? cleDe(q) : cleDuMot(id)
  const avant = etat.revisions[cle]
  let apres = avant
  if (!juste) apres = apresEchec(avant, cle, id, aujourdhui)
  else if (!avant && mot) apres = nouveauMot(cle, id, true, aujourdhui)
  else if (avant) {
    // Part 5 : réussir la phrase déjà ratée ne prouve pas que la règle est comprise, s'il en existe une autre.
    const autrePhrase = q?.part === 5 && id === avant.ratee && [...c.questions.values()].some((x) => x.regle === q.regle && x.id !== id)
    if (!autrePhrase) apres = apresReussite(avant, aujourdhui)
  }
  return {
    revisions: apres && apres !== avant ? { ...etat.revisions, [cle]: apres } : etat.revisions,
    ligne: {
      id: `${s.id}-${i}`, question: id, part: q?.part ?? 0, competence: q?.competence ?? 'vocabulaire',
      juste, choix, ms: Math.round(s.ms[i] ?? 0), date: maintenant, type: s.type,
    },
  }
}

/** Enregistre un choix. En entraînement, il est définitif et corrigé tout de suite. En test, il reste modifiable. */
export function repondre(etat: Etat, c: Catalogue, idSeance: string, i: number, choix: number, bonne: number, ms: number, maintenant: number): Etat {
  const s = trouverSeance(etat, idSeance)
  if (!s || (s.limite !== undefined && maintenant >= s.limite)) return etat
  if (!estTest(s.type) && s.reponses[i] !== null) return etat
  const suite: Seance = { ...s, reponses: s.reponses.with(i, choix), ms: s.ms.with(i, (s.ms[i] ?? 0) + ms), maj: maintenant }
  const nouvel = remplacer(etat, suite)
  if (estTest(s.type)) return nouvel
  const r = corriger(etat, c, suite, i, bonne, maintenant)
  return r ? { ...nouvel, revisions: r.revisions, journal: [...etat.journal, r.ligne] } : nouvel
}

/** Ajoute le temps passé sur une question, sans y répondre (l'appli est fermée, ou on change de question). */
export function compterTemps(etat: Etat, idSeance: string, i: number, ms: number): Etat {
  const s = trouverSeance(etat, idSeance)
  return s && ms > 0 && i < s.ms.length ? remplacer(etat, { ...s, ms: s.ms.with(i, s.ms[i]! + ms) }) : etat
}
export function allerA(etat: Etat, idSeance: string, i: number, maintenant: number): Etat {
  const s = trouverSeance(etat, idSeance)
  return s && i >= 0 && i < s.questions.length ? remplacer(etat, { ...s, i, maj: maintenant }) : etat
}
export function basculerDrapeau(etat: Etat, idSeance: string, i: number, maintenant: number): Etat {
  const s = trouverSeance(etat, idSeance)
  return s ? remplacer(etat, { ...s, drapeaux: s.drapeaux.includes(i) ? s.drapeaux.filter((d) => d !== i) : [...s.drapeaux, i], maj: maintenant }) : etat
}
export const noterCause = (etat: Etat, idLigne: string, cause: Cause | undefined): Etat =>
  ({ ...etat, journal: etat.journal.map((r) => (r.id === idLigne ? { ...r, cause } : r)) })

/** Ferme la séance : correction des tests, résultat, et le jour compte dans la régularité. */
export function terminer(etat: Etat, c: Catalogue, idSeance: string, bonnes: number[], maintenant: number): Etat {
  const s = trouverSeance(etat, idSeance)
  if (!s) return etat
  // Un examen fini pendant que l'appli était fermée s'est terminé à l'heure limite, pas aujourd'hui.
  const quand = Math.min(maintenant, s.limite ?? maintenant)
  let suite = abandonner(etat, s.id)
  if (estTest(s.type)) {
    const lignes: Reponse[] = []
    s.questions.forEach((_, i) => {
      const r = corriger(suite, c, s, i, bonnes[i]!, quand)
      if (r) { suite = { ...suite, revisions: r.revisions }; lignes.push(r.ligne) }
    })
    suite = { ...suite, journal: [...suite.journal, ...lignes] }
  }
  const resultat: Resultat = {
    id: s.id, type: s.type, titre: s.titre, date: quand, questions: s.questions, reponses: s.reponses,
    justes: s.reponses.filter((r, i) => r === bonnes[i]).length, ms: s.ms.reduce((a, b) => a + b, 0), ...(s.dejaVues === undefined ? {} : { dejaVues: s.dejaVues }), ...(s.choixMots ? { choixMots: s.choixMots } : {}),
  }
  const jour = jourDe(quand)
  return {
    ...suite,
    resultats: [...suite.resultats, resultat],
    joursFaits: suite.joursFaits.includes(jour) ? suite.joursFaits : [...suite.joursFaits, jour],
    profil: suite.profil && s.type === 'diagnostic' ? { ...suite.profil, diagnostic: 'fait' } : suite.profil,
  }
}

/** À l'ouverture : si trop de révisions attendent, les répartir sur les prochains jours. */
export function replanifier(etat: Etat, maintenant: number): { etat: Etat; reparties: number; absence: number } {
  const aujourdhui = jourDe(maintenant)
  const derniere = etat.journal.at(-1)?.date
  const absence = derniere === undefined ? 0 : ecart(jourDe(derniere), aujourdhui)
  if (!etat.profil) return { etat, reparties: 0, absence }
  const plafond = QUOTAS[etat.profil.minutes].revisions
  const reparties = Math.max(0, dues(etat.revisions, aujourdhui).length - plafond)
  return { etat: reparties ? { ...etat, revisions: etaler(etat.revisions, aujourdhui, plafond, etat.profil.jours) } : etat, reparties, absence }
}

/** Après un import ou un retrait de contenu : enlève ce qui renvoie à une question disparue. */
export function nettoyer(etat: Etat, c: Catalogue): Etat {
  const regles = new Set([...c.questions.values()].map((q) => q.regle))
  const utile = (cle: string) => {
    const id = cle.slice(cle.indexOf(':') + 1)
    return cle.startsWith('regle:') ? regles.has(id) : existe(c, id)
  }
  return {
    ...etat,
    revisions: Object.fromEntries(Object.entries(etat.revisions).filter(([cle]) => utile(cle))),
    enCours: etat.enCours.filter((s) => s.questions.every((id) => existe(c, id))),
  }
}

/** Le rappel Listening revient une semaine après avoir été masqué. */
export const rappelListeningDu = (etat: Etat, maintenant: number) => {
  const vu = etat.profil?.rappelListening
  return vu !== undefined && ajouter(vu, 7) <= jourDe(maintenant)
}
