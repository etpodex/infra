// Vérifie les dates de révision, le report après une absence et le calendrier. Lancé par « npm test ».
import { describe, expect, it } from 'vitest'
import { ajouter, estJour, lundiDe, numeroDeJour } from '../logique/dates'
import { ACQUIS, apresEchec, apresReussite, dues, etaler, JALONS } from '../logique/revisions'
import type { Revision } from '../logique/types'

const J = '2027-01-04'   // un lundi
const erreur = (cle: string, du = ajouter(J, 1), etape = 0): Revision => ({ cle, etape, du, ratee: '', echecs: 1 })

describe('dates', () => {
  it('passe les mois, les années et les changements d\'heure', () => {
    expect(ajouter('2026-12-31', 1)).toBe('2027-01-01')
    expect(ajouter('2027-03-27', 2)).toBe('2027-03-29')
    expect(lundiDe('2027-01-10')).toBe(J)
    expect(numeroDeJour('2027-01-10')).toBe(7)
  })
  it('refuse une date qui n\'existe pas', () => { expect(estJour('2027-02-31')).toBe(false); expect(estJour('2028-02-29')).toBe(true) })
})

describe('répétition espacée', () => {
  it('revient à J+1, J+3, J+7, J+16 et J+35, puis devient acquise', () => {
    let r = apresEchec(undefined, 'regle:a', 'q1', J)
    const dates = [r.du]
    while (r.etape < ACQUIS) { r = apresReussite(r, r.du); if (r.etape < ACQUIS) dates.push(r.du) }
    expect(dates).toEqual(JALONS.map((n) => ajouter(J, n)))
  })
  it('repart à J+1 après un nouvel échec', () => {
    const avancee = erreur('regle:a', ajouter(J, 7), 2)
    expect(apresEchec(avancee, 'regle:a', 'q2', ajouter(J, 7))).toMatchObject({ etape: 0, du: ajouter(J, 8), echecs: 2, ratee: 'q2' })
  })
  it('ne change rien si la révision n\'est pas encore due', () => { const r = erreur('regle:a'); expect(apresReussite(r, J)).toBe(r) })
  it('se décale quand on révise en retard', () => { expect(apresReussite(erreur('regle:a'), ajouter(J, 5)).du).toBe(ajouter(J, 7)) })
})

describe('report après une absence', () => {
  const beaucoup = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`question:q${i}`, erreur(`question:q${i}`, ajouter(J, -3))]))
  it('garde le plafond pour aujourd\'hui et ne perd rien', () => {
    const r = etaler(beaucoup, J, 8, [1, 3, 5])
    expect(dues(r, J)).toHaveLength(8)
    expect(Object.keys(r)).toHaveLength(30)
    const parJour = new Map<string, number>()
    for (const x of Object.values(r)) if (x.du > J) { expect([1, 3, 5]).toContain(numeroDeJour(x.du)); parJour.set(x.du, (parJour.get(x.du) ?? 0) + 1) }
    expect([...parJour.values()]).toEqual([8, 8, 6])
  })
  it('ne touche à rien sous le plafond', () => { expect(etaler(beaucoup, J, 30, [1])).toBe(beaucoup) })
})
