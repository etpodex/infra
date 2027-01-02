// Vérifie la composition des séances et des examens, la reprise, la correction et le chronomètre. Lancé par « npm test ».
import { describe, expect, it } from 'vitest'
import { allerA, compterTemps, lancer, repondre, replanifier, terminer } from '../logique/actions'
import { creerCatalogue, hasard, trouver } from '../logique/catalogue'
import { composerTest, demarrer, questionPourReviser, seanceDuJour, seanceLibre } from '../logique/composer'
import { ajouter, jourDe } from '../logique/dates'
import { BASE } from '../logique/magasin'
import { estimer, versNote } from '../logique/statistiques'
import { ETAT_VIDE, type Etat, type Seance } from '../logique/types'

const c = creerCatalogue(BASE)
const T = new Date(2027, 0, 4, 9).getTime()
const JOUR = 86_400_000
const profil: Etat['profil'] = { minutes: 20, jours: [1, 2, 3, 4, 5], diagnostic: 'fait', raccourcis: true }
const depart: Etat = { ...ETAT_VIDE, profil }
const bonne = (s: Seance, i: number) => trouver(c, s.questions[i]!, s)!.reponse
const bonnes = (s: Seance) => s.questions.map((_, i) => bonne(s, i))
const partDe = (id: string) => c.questions.get(id)?.part

describe('composition', () => {
  it.each([5, 10, 20, 40] as const)('séance de %i minutes : sans doublon, avec ses étapes', (minutes) => {
    for (let n = 0; n < 20; n++) {
      const s = seanceDuJour(depart, c, minutes, T, hasard(`g${n}`))
      expect(new Set(s.questions).size).toBe(s.questions.length)
      expect(s.etapes.at(-1)).toMatchObject({ titre: 'Mini-série chronométrée', fin: s.questions.length })
      expect(s.etapes.at(-1)!.secondes).toBeGreaterThan(0)
    }
  })
  it('examen complet : 30 + 16 + 54 questions, toutes différentes', () => {
    for (let n = 0; n < 20; n++) {
      const s = composerTest('examen', depart, c, T, hasard(`e${n}`))
      expect([5, 6, 7].map((p) => s.questions.filter((q) => partDe(q) === p).length)).toEqual([30, 16, 54])
      expect(new Set(s.questions).size).toBe(100)
      const docs = s.questions.slice(46).map((q) => c.texteDe.get(q)!.documents.length)
      expect([docs.filter((d) => d === 1).length, docs.filter((d) => d > 1).length]).toEqual([29, 25])
    }
  })
  it('mode court : 45 questions ; diagnostic : 30', () => {
    for (let n = 0; n < 50; n++) {
      expect(composerTest('court', depart, c, T, hasard(`c${n}`)).questions).toHaveLength(45)
      expect(composerTest('diagnostic', depart, c, T, hasard(`d${n}`)).questions).toHaveLength(30)
    }
  })
  it('signale les questions déjà vues', () => {
    const s = demarrer(composerTest('examen', depart, c, T), T)
    expect(s.dejaVues).toBe(0)
    const apres = terminer(lancer(depart, s), c, s.id, bonnes(s), T)
    const deuxieme = demarrer(composerTest('examen', apres, c, T + JOUR), T + JOUR)
    expect(deuxieme.dejaVues).toBe(0)   // la Part 7 compte 108 questions : le deuxième examen prend les 54 autres
    const apres2 = terminer(lancer(apres, deuxieme), c, deuxieme.id, bonnes(deuxieme), T + JOUR)
    const troisieme = composerTest('examen', apres2, c, T + 2 * JOUR)
    expect(troisieme.dejaVues).toBeGreaterThanOrEqual(54)   // au troisième, toute la Part 7 est déjà vue (les Parts 5 et 6, plus grandes, en ont encore en réserve)
  })
})

describe('réponses et révisions', () => {
  const libre = seanceLibre(depart, c, { part: 5, competence: 'temps' }, 'Temps', T, hasard('x'))
  const e0 = lancer(depart, libre)
  const ratee = repondre(e0, c, libre.id, 0, (bonne(libre, 0) + 1) % 4, bonne(libre, 0), 4000, T)
  const regle = c.questions.get(libre.questions[0]!)!.regle!

  it('une erreur revient le lendemain, avec une autre phrase de la même règle', () => {
    const r = ratee.revisions[`regle:${regle}`]!
    expect(r.du).toBe(ajouter(jourDe(T), 1))
    for (let n = 0; n < 20; n++) {
      const id = questionPourReviser(r.cle, r.ratee, c, () => 0, hasard(`r${n}`))!
      expect(id).not.toBe(libre.questions[0])
      expect(c.questions.get(id)!.regle).toBe(regle)
    }
    const demain = seanceDuJour(ratee, c, 20, T + JOUR, hasard('d'))
    expect(demain.etapes[0]!.titre).toBe('Révisions')
    expect(c.questions.get(demain.questions[0]!)!.regle).toBe(regle)
  })
  it('garde la position et la réponse, et ne corrige pas deux fois', () => {
    const plusTard = allerA(ratee, libre.id, 1, T)
    expect(plusTard.enCours[0]).toMatchObject({ i: 1, ms: [4000, ...Array(libre.questions.length - 1).fill(0)] })
    expect(repondre(plusTard, c, libre.id, 0, bonne(libre, 0), bonne(libre, 0), 10, T)).toBe(plusTard)
    expect(ratee.journal).toHaveLength(1)
  })
  it('chaque règle de grammaire a au moins deux phrases', () => {
    const n = new Map<string, number>()
    for (const q of c.questions.values()) if (q.regle) n.set(q.regle, (n.get(q.regle) ?? 0) + 1)
    expect([...n].filter(([, x]) => x < 2)).toEqual([])
  })
  it('un mot garde les mêmes choix après une reprise, même si du vocabulaire est importé', () => {
    const s = seanceLibre(depart, c, { part: 0, theme: 'rh' }, 'RH', T)
    const neuf = { id: 'neuf', theme: 'rh', nature: 'nom', en: 'badge', fr: 'badge', exemple: 'A badge.' } as const
    const apresImport = creerCatalogue([...BASE, { format: 1, nom: 'x', vocabulaire: [neuf] }])
    for (const id of s.questions) expect(trouver(apresImport, id, s)).toEqual(trouver(c, id, s))
  })
})

describe('examen', () => {
  const s = demarrer(composerTest('examen', depart, c, T, hasard('ex')), T)
  const e0 = lancer(depart, s)
  it('dure 75 minutes, même si l\'appli est fermée', () => {
    expect(s.limite).toBe(T + 75 * 60_000)
    expect(repondre(e0, c, s.id, 0, 1, 0, 10, s.limite!)).toBe(e0)   // trop tard
    const fin = terminer(e0, c, s.id, bonnes(s), T + 3 * JOUR)
    expect(fin.resultats[0]!.date).toBe(s.limite)
    expect(fin.joursFaits).toEqual([jourDe(T)])
  })
  it('une réponse peut changer, et rien n\'est corrigé avant la fin', () => {
    let e = repondre(e0, c, s.id, 0, (bonne(s, 0) + 1) % 4, bonne(s, 0), 1000, T)
    e = repondre(compterTemps(e, s.id, 0, 500), c, s.id, 0, bonne(s, 0), bonne(s, 0), 1000, T)
    expect(e.journal).toHaveLength(0)
    const fin = terminer(e, c, s.id, bonnes(s), T + 1000)
    expect(fin.resultats[0]).toMatchObject({ justes: 1, ms: 2500 })
    expect(fin.journal).toHaveLength(100)
    expect(fin.enCours).toEqual([])
  })
  it('après un examen raté, les révisions du lendemain sont plafonnées', () => {
    const fin = terminer(e0, c, s.id, bonnes(s), T)
    const r = replanifier(fin, T + JOUR)
    expect(r.reparties).toBeGreaterThan(20)
    expect(seanceDuJour(r.etat, c, 20, T + JOUR).etapes[0]).toMatchObject({ titre: 'Révisions', debut: 0, fin: 15 })
  })
})

describe('estimation', () => {
  it('suit les bonnes réponses, et attend d\'en avoir assez', () => {
    expect(estimer([])).toEqual({ manque: { 5: 15, 6: 4, 7: 10 } })
    const note = (part: number) => {
      const s = demarrer(composerTest('diagnostic', depart, c, T, hasard('n')), T)
      let e = lancer(depart, s)
      s.questions.forEach((_, i) => { e = repondre(e, c, s.id, i, i % 10 < part ? bonne(s, i) : (bonne(s, i) + 1) % 4, bonne(s, i), 1, T) })
      return estimer(terminer(e, c, s.id, bonnes(s), T).journal) as { bas: number; haut: number }
    }
    const [faible, fort] = [note(4), note(9)]
    expect(faible.bas).toBeLessThan(faible.haut)
    expect(fort.bas).toBeGreaterThan(faible.bas)
    expect([versNote(0), versNote(100)]).toEqual([5, 495])
  })
})
