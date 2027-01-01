// Deux appareils et un serveur simulés, avec les vrais magasin.ts, stockage.ts et fusion.ts. Lancé par « npm test ».
import { IDBFactory } from 'fake-indexeddb'
import { beforeEach, expect, it, vi } from 'vitest'
import type { Reponse } from '../logique/types'

let fichier: string | null = null
let enPanne = false
let envois = 0
/** Appelé entre la lecture et l'écriture, pour simuler un autre appareil qui passe au même moment. */
let pendant: (() => void) | null = null
vi.stubGlobal('fetch', async (_: string, o: RequestInit = {}) => {
  if (enPanne) throw new TypeError('réseau coupé')
  if (o.method === 'PUT') { envois++; pendant?.(); pendant = null; fichier = o.body as string; return new Response(null, { status: 204 }) }
  return fichier === null ? new Response('', { status: 404 }) : new Response(fichier)
})
vi.stubGlobal('BroadcastChannel', undefined)

const bases: Record<string, IDBFactory> = {}
/** Ouvre l'appli sur un appareil : mémoire neuve, mais sa base de données est retrouvée. */
async function ouvrir(nom: string) {
  vi.stubGlobal('indexedDB', (bases[nom] ??= new IDBFactory()))
  vi.resetModules()
  const m = await import('../logique/magasin')
  await m.charger()
  await m.synchroniser()
  const lire = m.etatActuel
  return { ...m, journal: () => lire().etat.journal.map((r) => r.id), lire, repondre: (id: string) => m.agir((e) => ({ ...e, journal: [...e.journal, { id, question: 'p5-temps-01', part: 5, competence: 'temps', juste: true, choix: 0, ms: 1, date: Number(id.slice(1)), type: 'libre' } satisfies Reponse] })) }
}
const profil = { minutes: 20, jours: [1], diagnostic: 'fait', raccourcis: true } as const
beforeEach(() => { fichier = null; enPanne = false; envois = 0; pendant = null; for (const k in bases) delete bases[k] })

it('retrouve sur l\'ordinateur ce qui a été fait sur le téléphone', async () => {
  const tel = await ouvrir('tel')
  tel.agir((e) => ({ ...e, profil: { ...profil, jours: [1] } }))
  tel.repondre('r1')
  await tel.synchroniser()
  const pc = await ouvrir('pc')
  expect(pc.journal()).toEqual(['r1'])
  expect(pc.lire().etat.profil?.diagnostic).toBe('fait')
  const avant = envois
  await pc.synchroniser()
  expect(envois).toBe(avant)   // rien de neuf : rien n'est envoyé
})
it('garde les réponses données hors ligne, même après fermeture', async () => {
  const tel = await ouvrir('tel')
  tel.repondre('r1')
  await tel.synchroniser()
  enPanne = true
  tel.repondre('r2')
  await tel.synchroniser()
  expect(tel.lire().serveur.etat).toBe('injoignable')
  enPanne = false
  const pc = await ouvrir('pc')
  pc.repondre('r3')
  await pc.synchroniser()
  await new Promise((r) => setTimeout(r, 50))   // laisse finir l'écriture dans la base du téléphone
  expect((await ouvrir('tel')).journal()).toEqual(['r1', 'r2', 'r3'])
})
it('ne perd rien si deux envois se croisent', async () => {
  const tel = await ouvrir('tel')
  tel.repondre('r1')
  await tel.synchroniser()
  const ancien = fichier!
  tel.repondre('r2')
  await tel.synchroniser()
  fichier = ancien            // un autre appareil, parti de l'ancien fichier, écrase l'envoi
  await tel.synchroniser()
  expect(tel.journal()).toEqual(['r1', 'r2'])
  expect(fichier).toContain('"r2"')
})
it('garde une réponse donnée pendant la synchronisation', async () => {
  const tel = await ouvrir('tel')
  tel.repondre('r1')
  pendant = () => tel.repondre('r2')
  await tel.synchroniser()
  await tel.synchroniser()
  expect(tel.journal()).toEqual(['r1', 'r2'])
  expect(fichier).toContain('"r2"')
})
it('ne remplace jamais un fichier illisible', async () => {
  fichier = '{"type":"autre chose"}'
  const tel = await ouvrir('tel')
  tel.repondre('r1')
  await tel.synchroniser()
  expect(tel.lire().serveur.etat).toBe('illisible')
  expect([fichier, envois, tel.journal()]).toEqual(['{"type":"autre chose"}', 0, ['r1']])
})
it('renvoie tout si le serveur a perdu le fichier', async () => {
  const tel = await ouvrir('tel')
  tel.repondre('r1')
  await tel.synchroniser()
  await tel.synchroniser()
  fichier = null
  await tel.synchroniser()
  expect(tel.journal()).toEqual(['r1'])
  expect(fichier).toContain('"r1"')
})
it('efface partout, sans que l\'autre appareil ramène l\'ancienne progression', async () => {
  const tel = await ouvrir('tel')
  tel.repondre('r1')
  await tel.synchroniser()
  await ouvrir('pc')
  const { ETAT_VIDE } = await import('../logique/types')
  const tel2 = await ouvrir('tel')
  await tel2.toutRemplacer(ETAT_VIDE)
  await tel2.synchroniser()
  expect((await ouvrir('pc')).journal()).toEqual([])
  expect((await ouvrir('tel')).journal()).toEqual([])
})
it('ne rouvre pas une séance ouverte puis abandonnée entre deux lectures', async () => {
  const tel = await ouvrir('tel')
  tel.agir((e) => ({ ...e, enCours: [{ id: 's1', type: 'libre', titre: 's', questions: ['p5-temps-01'], etapes: [], i: 0, reponses: [null], ms: [0], drapeaux: [], debut: 0, maj: 1 }] }))
  await tel.synchroniser()
  tel.agir((e) => ({ ...e, enCours: [] }))
  await tel.synchroniser()
  expect(tel.lire().etat.enCours).toEqual([])
  expect(JSON.parse(fichier!).donnees.enCours).toEqual([])
})
