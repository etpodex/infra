// Vérifie qu'une panne du navigateur ne fait pas perdre de progression. Lancé par « npm test ».
import { beforeEach, expect, it, vi } from 'vitest'
import type { Etat, Reponse } from '../logique/types'

const stockage = vi.hoisted(() => ({ ecrire: vi.fn(), lire: vi.fn(), lireVersion: vi.fn(), SYNCHRO_VIDE: { base: null, epoque: 0, envoi: '', retirees: [] } }))
vi.mock('../logique/stockage', () => stockage)
const { agir, charger, rafraichir } = await import('../logique/magasin')
const { ETAT_VIDE } = await import('../logique/types')

const ajouter = (id: string) => agir((e: Etat) => ({ ...e, journal: [...e.journal, { id, question: 'p5-temps-01', part: 5, competence: 'temps', juste: true, choix: 0, ms: 1, date: Date.now(), type: 'libre' } satisfies Reponse] }))
vi.stubGlobal('fetch', () => Promise.reject(new Error('pas de serveur')))
beforeEach(() => { vi.clearAllMocks(); stockage.ecrire.mockResolvedValue(undefined) })

it('n\'écrit rien tant que la progression n\'a pas pu être lue', async () => {
  stockage.lire.mockRejectedValueOnce(new Error('panne'))
  await charger()
  ajouter('avant')
  await rafraichir()
  expect(stockage.ecrire).not.toHaveBeenCalled()
})
it('réécrit tout après une écriture ratée', async () => {
  stockage.lire.mockResolvedValue({ etat: ETAT_VIDE, version: '', synchro: stockage.SYNCHRO_VIDE })
  await charger()
  stockage.ecrire.mockRejectedValueOnce(new Error('plein'))
  ajouter('a')
  ajouter('b')
  await vi.waitFor(() => expect(stockage.ecrire).toHaveBeenCalledTimes(2))
  const [, journal, , vider] = stockage.ecrire.mock.calls[1]!
  expect((journal as Reponse[]).map((r) => r.id)).toEqual(['a', 'b'])
  expect(vider).toBe(true)
})
