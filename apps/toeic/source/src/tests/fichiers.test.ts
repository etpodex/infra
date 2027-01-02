// Vérifie le contenu fourni, les imports et la sauvegarde. Lancé par « npm test ».
import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { lancer, repondre } from '../logique/actions'
import { creerCatalogue } from '../logique/catalogue'
import { seanceDuJour } from '../logique/composer'
import { BASE, LECONS } from '../logique/magasin'
import { SYNCHRO_VIDE, ecrire, lire } from '../logique/stockage'
import { COMPETENCES, ETAT_VIDE, type Etat, type Paquet } from '../logique/types'
import { ecrireSauvegarde, lirePaquet, lireSauvegarde, sansDoublons } from '../logique/valider'

const c = creerCatalogue(BASE)
const copie = () => structuredClone(BASE[0]!) as Paquet & { questions: NonNullable<Paquet['questions']> }

describe('contenu fourni', () => {
  it('respecte le format, sans doublon', () => {
    const vus: Paquet[] = []
    for (const p of BASE) {
      expect(lirePaquet(JSON.stringify(p))).toMatchObject({ ok: true })
      expect(sansDoublons(p, vus).doublons).toEqual([])
      vus.push(p)
    }
  })
  it('a la taille prévue et une leçon par compétence', () => {
    const n = (p: number) => [...c.questions.values()].filter((q) => q.part === p).length
    expect([n(5), n(6), n(7), c.mots.size]).toEqual([240, 32, 108, 300])
    expect(LECONS.map((l) => l.competence).sort()).toEqual(Object.keys(COMPETENCES).sort())
  })
  it('a des leçons complètes, dont aucun exemple ne reprend une question', () => {
    const questions = new Set([...c.questions.values()].map((q) => q.texte))
    for (const l of LECONS) {
      for (const t of [l.resume, ...l.comprendre, ...l.mots ?? [], ...l.methode, ...l.exemple.etapes, ...l.pieges.map((p) => p.raison), ...l.points.map((p) => p.texte)]) expect(t.split('_').length % 2, t).toBe(1)
      expect(l.comprendre.length && l.pieges.length && l.methode.length && l.points.length, l.competence).toBeGreaterThan(0)
      expect(new Set(l.exemple.choix).size, l.competence).toBe(4)
      expect(l.exemple.choix[l.exemple.reponse], l.competence).toBeDefined()
      expect(questions.has(l.exemple.texte), l.competence).toBe(false)
      for (const p of l.points) for (const e of p.exemples) expect(e.en.split('*').length % 2, e.en).toBe(1)
    }
  })
  it('donne à chaque règle de Part 5 au moins 3 exemples traduits, une phrase à retenir, et définit ses mots de grammaire', () => {
    for (const l of LECONS.filter((l) => (COMPETENCES[l.competence].parts as readonly number[]).includes(5))) {
      expect(l.mots?.length, l.competence).toBeGreaterThan(0)
      for (const m of l.mots!) expect(m, l.competence).toMatch(/« [^»]+ »/)
      for (const p of l.points) {
        expect(p.exemples.length, p.titre).toBeGreaterThanOrEqual(3)
        for (const e of p.exemples) expect(e.en.trim() && e.fr.trim(), p.titre).toBeTruthy()
        expect(p.retenir?.trim(), p.titre).toBeTruthy()
        expect(p.retenir!.split(/\s+/).length, p.titre).toBeLessThan(15)
      }
    }
  })
  it('ne reprend dans aucun exemple une question de Part 5', () => {
    const phrases = new Set<string>()
    for (const q of c.questions.values()) if (q.part === 5) for (const choix of q.choix) phrases.add(q.texte.replace('-------', choix).toLowerCase())
    for (const l of LECONS) {
      for (const p of l.points) for (const e of p.exemples) expect(phrases.has(e.en.replaceAll('*', '').toLowerCase()), e.en).toBe(false)
    }
  })
  it('varie la position de la bonne réponse', () => {
    for (const i of [0, 1, 2, 3]) expect([...c.questions.values()].filter((q) => q.reponse === i).length).toBeGreaterThan(40)
  })
})

describe('import de questions', () => {
  it('rejette les doublons, même sous un autre identifiant', () => {
    const p = copie()
    p.questions = [p.questions[0]!, { ...p.questions[1]!, id: 'autre-id', texte: p.questions[1]!.texte.toUpperCase() }, { ...p.questions[2]!, id: 'neuve', texte: 'A new ------- sentence.' }]
    const r = sansDoublons(p, BASE)
    expect(r.doublons).toEqual([p.questions[0]!.id, 'autre-id'])
    expect(r.paquet.questions!.map((q) => q.id)).toEqual(['neuve'])
  })
  it.each([
    ['pas du JSON', () => '{'],
    ['mauvaise réponse', () => { const p = copie(); p.questions[0]!.reponse = 4; return JSON.stringify(p) }],
    ['trois choix', () => { const p = copie(); p.questions[0]!.choix.pop(); return JSON.stringify(p) }],
    ['sans trou', () => { const p = copie(); p.questions[0]!.texte = 'No gap.'; return JSON.stringify(p) }],
    ['compétence inconnue', () => JSON.stringify(copie()).replace('"temps"', '"constructor"')],
    ['identifiant piégé', () => JSON.stringify(copie()).replace('p5-temps-01', '__proto__')],
    ['une liste', () => '[]'],
  ])('refuse : %s', (_, json) => { expect(lirePaquet(json())).toMatchObject({ ok: false, erreur: expect.any(String) }) })
})

describe('sauvegarde', () => {
  const T = Date.UTC(2027, 0, 4, 9)
  const debut: Etat = { ...ETAT_VIDE, profil: { minutes: 10, jours: [1, 3], diagnostic: 'passe', raccourcis: true } }
  const s = seanceDuJour(debut, c, 10, T)
  const etat = repondre(lancer(debut, s), c, s.id, 0, 0, 1, 1234, T)

  it('se restaure à l\'identique sur un autre appareil', () => {
    expect(lireSauvegarde(ecrireSauvegarde(etat, T))).toEqual({ ok: true, valeur: etat })
  })
  it('refuse un fichier abîmé ou d\'une autre sorte', () => {
    expect(lireSauvegarde(JSON.stringify(BASE[0]))).toMatchObject({ ok: false })
    const abime = JSON.parse(ecrireSauvegarde(etat, T))
    abime.donnees.enCours[0].i = 999
    expect(lireSauvegarde(JSON.stringify(abime))).toMatchObject({ ok: false })
  })
  it('se relit dans la base du navigateur, séance en cours comprise', async () => {
    const { journal, ...parties } = etat
    await ecrire(parties, journal, 'v1')
    expect(await lire()).toEqual({ etat, version: 'v1', synchro: SYNCHRO_VIDE })
    await ecrire(ETAT_VIDE, [], 'v2', true)
    expect((await lire()).etat).toMatchObject({ journal: [], enCours: [] })
  })
})
