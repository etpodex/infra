// Vérifie que deux appareils se rejoignent sans rien perdre. Lancé par « npm test ».
import { describe, expect, it } from 'vitest'
import { empreinte, fusionner, type Copie } from '../logique/fusion'
import { ETAT_VIDE, type Etat, type Paquet, type Profil, type Reponse, type Revision, type Seance } from '../logique/types'

const ligne = (id: string, date = 1, plus: Partial<Reponse> = {}): Reponse => ({ id, question: 'p5-temps-01', part: 5, competence: 'temps', juste: true, choix: 0, ms: 1, date, type: 'libre', ...plus })
const seance = (id: string, maj: number, reponses: (number | null)[] = [null, null], type: Seance['type'] = 'jour'): Seance =>
  ({ id, type, titre: id, questions: ['a', 'b'], etapes: [], i: 0, reponses, ms: [0, 0], drapeaux: [], debut: 0, maj })
const rev = (etape: number, du: string, echecs = 1): Revision => ({ cle: 'regle:x', etape, du, ratee: 'q', echecs })
const profil: Profil = { minutes: 20, jours: [1], diagnostic: 'a-faire', raccourcis: true }
const e = (x: Partial<Etat>): Etat => ({ ...ETAT_VIDE, ...x })
const copie = (x: Partial<Etat>, epoque = 0, retirees: string[] = []): Copie => ({ etat: e(x), epoque, retirees })
const r = (a: Partial<Etat>, b: Partial<Etat>, base: Partial<Etat> | null = null) => fusionner(copie(a), copie(b), base && e(base)).etat

describe('première rencontre de deux appareils déjà utilisés', () => {
  it('garde les réponses, les jours et les résultats des deux', () => {
    const s = r({ journal: [ligne('a', 2)], joursFaits: ['2027-01-02'] }, { journal: [ligne('b', 1)], joursFaits: ['2027-01-01', '2027-01-02'] })
    expect(s.journal.map((x) => x.id)).toEqual(['b', 'a'])
    expect(s.joursFaits).toEqual(['2027-01-01', '2027-01-02'])
  })
  it('garde la révision la moins avancée et le diagnostic déjà fait', () => {
    const s = r({ revisions: { 'regle:x': rev(3, '2027-02-01') }, profil }, { revisions: { 'regle:x': rev(1, '2027-01-05', 4) }, profil: { ...profil, diagnostic: 'fait', minutes: 40 } })
    expect(s.revisions['regle:x']).toEqual(rev(1, '2027-01-05', 4))
    expect(s.profil).toEqual({ ...profil, diagnostic: 'fait', minutes: 40 })
  })
  it('garde une seule séance du jour, la plus récente', () => {
    expect(r({ enCours: [seance('a', 5), seance('x', 1, undefined, 'libre')] }, { enCours: [seance('b', 9)] }).enCours.map((s) => s.id).sort()).toEqual(['b', 'x'])
  })
})
describe('ensuite', () => {
  it('donne raison au seul côté qui a changé', () => {
    const base = { profil, revisions: { 'regle:x': rev(2, '2027-01-08') } }
    expect(r({ ...base, profil: { ...profil, minutes: 10 } }, { ...base, revisions: { 'regle:x': rev(3, '2027-01-17') } }, base))
      .toEqual(e({ profil: { ...profil, minutes: 10 }, revisions: { 'regle:x': rev(3, '2027-01-17') } }))
  })
  it('préfère une vraie réponse à un simple report de date', () => {
    const base = { revisions: { 'regle:x': rev(1, '2027-01-08') } }
    const s = r({ revisions: { 'regle:x': rev(1, '2027-01-12') } }, { revisions: { 'regle:x': rev(2, '2027-01-20') } }, base)
    expect(s.revisions['regle:x']).toEqual(rev(2, '2027-01-20'))
  })
  it('complète une séance avancée des deux côtés', () => {
    const [s] = r({ enCours: [seance('a', 5, [1, null])] }, { enCours: [seance('a', 9, [null, 2])] }, { enCours: [seance('a', 1)] }).enCours
    expect(s).toMatchObject({ maj: 9, reponses: [1, 2] })
  })
  it('ne rouvre pas une séance terminée ou abandonnée ailleurs', () => {
    const fini = { id: 'a', type: 'jour', titre: 'a', date: 1, questions: ['a', 'b'], reponses: [1, 1], justes: 2, ms: 0 } as const
    expect(r({ enCours: [seance('a', 1)] }, { resultats: [{ ...fini, questions: ['a', 'b'], reponses: [1, 1] }] }).enCours).toEqual([])
    expect(fusionner(copie({ enCours: [seance('a', 1)] }), copie({}, 0, ['a']), null).etat.enCours).toEqual([])
  })
  it('garde une séance absente du serveur sans trace d\'abandon', () => {
    expect(r({ enCours: [seance('a', 1)] }, {}, { enCours: [seance('a', 1)] }).enCours).toHaveLength(1)
  })
  it('garde la répartition des révisions faite sur un seul appareil', () => {
    const base = { revisions: { 'regle:x': rev(1, '2027-01-08') } }, tard = { revisions: { 'regle:x': rev(1, '2027-01-12') } }
    expect(r(tard, base, base).revisions['regle:x']!.du).toBe('2027-01-12')
    expect(r(base, tard, base).revisions['regle:x']!.du).toBe('2027-01-12')
  })
  it('choisit le même gagnant sur les deux appareils, à égalité', () => {
    const res = (reponses: (number | null)[]) => ({ resultats: [{ id: 'x', type: 'examen' as const, titre: 'x', date: 5, questions: ['a', 'b'], reponses, justes: 0, ms: 0 }] })
    const cas: [Partial<Etat>, Partial<Etat>][] = [
      [res([1, null]), res([1, 2])], [{ enCours: [seance('a', 5, [1, null])] }, { enCours: [seance('a', 5, [2, 3])] }],
      [{ journal: [ligne('a', 1, { choix: 1 })] }, { journal: [ligne('a', 1, { choix: 2 })] }], [{ revisions: { 'regle:x': rev(1, '2027-01-08') } }, { revisions: { 'regle:x': { ...rev(1, '2027-01-08'), ratee: 'autre' } } }],
    ]
    for (const [a, b] of cas) expect(empreinte(r(a, b))).toBe(empreinte(r(b, a)))
    expect(r(res([1, null]), res([1, 2])).resultats[0]!.reponses).toEqual([1, 2])
  })
  it('retire partout un paquet de questions retiré, mais jamais une réponse', () => {
    const p: Paquet = { format: 1, nom: 'p', vocabulaire: [{ id: 'm', theme: 'rh', nature: 'nom', en: 'a', fr: 'b', exemple: 'c' }] }
    const s = r({ journal: [ligne('a')] }, { paquets: [p] }, { paquets: [p], journal: [ligne('a')] })
    expect(s).toEqual(e({ journal: [ligne('a')] }))
  })
  it('propage le retrait de la cause d\'une erreur', () => {
    const avec = ligne('a', 1, { cause: 'piege' })
    expect(r({ journal: [ligne('a')] }, { journal: [avec] }, { journal: [avec] }).journal[0]!.cause).toBeUndefined()
  })
})
describe('tout effacer ou restaurer', () => {
  it('s\'applique aux appareils déjà synchronisés', () => {
    expect(fusionner(copie({ journal: [ligne('a')] }), copie({}, 7), e({ journal: [ligne('a')] }))).toEqual(copie({}, 7))
  })
  it('garde ce qui a été fait ailleurs depuis, dans les deux sens', () => {
    const avant = { journal: [ligne('vieux', 5)] }, pc = { journal: [ligne('vieux', 5), ligne('neuf', 9)], revisions: { 'question:p5-temps-01': { ...rev(0, '2027-01-02'), cle: 'question:p5-temps-01' }, 'regle:x': rev(1, '2027-01-03') } }
    for (const s of [fusionner(copie({}, 7), copie(pc), e(avant)), fusionner(copie(pc), copie({}, 7), e(avant))]) {
      expect([s.epoque, s.etat.journal.map((x) => x.id), Object.keys(s.etat.revisions)]).toEqual([7, ['neuf'], ['question:p5-temps-01']])
    }
  })
  it('garde les questions importées de la sauvegarde restaurée', () => {
    const p: Paquet = { format: 1, nom: 'p', vocabulaire: [{ id: 'm', theme: 'rh', nature: 'nom', en: 'a', fr: 'b', exemple: 'c' }] }
    expect(fusionner(copie({ paquets: [p], enCours: [seance('a', 1)] }, 7), copie({}, 0, ['a']), ETAT_VIDE)).toEqual(copie({ paquets: [p], enCours: [seance('a', 1)] }, 7))
  })
  it('ne détruit pas la progression d\'un appareil qui arrive', () => {
    expect(fusionner(copie({ journal: [ligne('a')] }), copie({}, 7), null)).toEqual(copie({ journal: [ligne('a')] }, 7))
  })
})
it('ne change rien quand tout est déjà pareil', () => {
  const x = { journal: [ligne('a')], enCours: [seance('a', 1)], profil }
  expect(empreinte(r(x, structuredClone(x), x))).toBe(empreinte(e(x)))
})
