// Deux appareils et un serveur simulés, avec les vrais magasin.ts, stockage.ts et fusion.ts. Lancé par « npm test ».
import { IDBFactory } from 'fake-indexeddb'
import { beforeEach, expect, it, vi } from 'vitest'
import type { Reponse } from '../logique/types'

let fichier: string | null = null
let enPanne = false
let envois = 0
let refus = false
let lectures = 0
/** Appelé entre la lecture et l'écriture, pour simuler un autre appareil qui passe au même moment. */
let pendant: (() => void) | null = null
vi.stubGlobal('fetch', async (_: string, o: RequestInit = {}) => {
  if (enPanne) throw new TypeError('réseau coupé')
  if (o.method === 'PUT') { envois++; if (refus) return new Response('', { status: 500 }); pendant?.(); pendant = null; fichier = o.body as string; return new Response(null, { status: 204 }) }
  lectures++
  return fichier === null ? new Response('', { status: 404 }) : new Response(fichier)
})
/** Deux fenêtres ne se parlent que dans le test qui le demande. */
class Canal {
  static ouverts: Canal[] | null = null
  onmessage: (() => void) | null = null
  constructor() { Canal.ouverts?.push(this) }
  postMessage() { for (const c of Canal.ouverts ?? []) if (c !== this) setTimeout(() => c.onmessage?.()) }
}
vi.stubGlobal('BroadcastChannel', Canal)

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
beforeEach(() => { fichier = null; enPanne = refus = false; envois = lectures = 0; Canal.ouverts = null; pendant = null; for (const k in bases) delete bases[k] })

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
it('ne tourne pas en rond avec deux fenêtres ouvertes, même si le serveur refuse', async () => {
  Canal.ouverts = []
  const a = await ouvrir('pc')
  await ouvrir('pc')
  refus = true
  a.repondre('r1')
  await a.synchroniser()
  const avant = lectures
  await new Promise((r) => setTimeout(r, 300))
  expect(lectures - avant).toBeLessThan(4)
})
it('garde un examen en cours si un envoi périmé écrase le fichier', async () => {
  const tel = await ouvrir('tel')
  tel.repondre('r1')
  await tel.synchroniser()
  const ancien = fichier!
  const examen = { id: 'x1', type: 'examen', titre: 's', questions: ['p5-temps-01'], etapes: [], i: 0, reponses: [2], ms: [0], drapeaux: [], debut: 0, maj: 1 } as const
  tel.agir((e) => ({ ...e, enCours: [{ ...examen, questions: [...examen.questions], etapes: [], reponses: [2], ms: [0], drapeaux: [] }] }))
  await tel.synchroniser()
  await tel.synchroniser()
  fichier = ancien
  await tel.synchroniser()
  expect(tel.lire().etat.enCours).toHaveLength(1)
  expect(JSON.parse(fichier).donnees.enCours).toHaveLength(1)
})
it('garde la répartition après une absence', async () => {
  const tel = await ouvrir('tel')
  const mots = tel.catalogueDe(tel.lire().etat).mots
  const revisions = Object.fromEntries([...mots.keys()].slice(0, 100).map((id) => [`mot:${id}`, { cle: `mot:${id}`, etape: 0, du: '2026-01-01', ratee: id, echecs: 1 }]))
  tel.agir((e) => ({ ...e, profil: { ...profil, jours: [1, 2, 3, 4, 5, 6, 7] }, revisions }))
  await tel.synchroniser()
  await new Promise((r) => setTimeout(r, 50))
  const plus = await ouvrir('tel')
  await plus.synchroniser()
  const dues = Object.values(plus.lire().etat.revisions).filter((r) => r.du === '2026-01-01').length
  expect(dues).toBeGreaterThan(0)
  expect(dues).toBeLessThan(40)
})
it('laisse retirer un drapeau « à revoir »', async () => {
  const { basculerDrapeau } = await import('../logique/actions')
  const tel = await ouvrir('tel')
  tel.agir((e) => ({ ...e, enCours: [{ id: 'x1', type: 'examen', titre: 's', questions: ['p5-temps-01'], etapes: [], i: 0, reponses: [null], ms: [0], drapeaux: [], debut: 0, maj: 1 }] }))
  for (const [maintenant, attendu] of [[2, [0]], [3, []]] as const) {
    tel.agir((e) => basculerDrapeau(e, 'x1', 0, maintenant))
    await tel.synchroniser()
    await tel.synchroniser()
    expect(tel.lire().etat.enCours[0]!.drapeaux).toEqual(attendu)
  }
})
