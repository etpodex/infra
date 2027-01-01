// Le carnet d'erreurs : ce qui doit revenir, et quand.
import { Barre, CARTE, Doux, pluriel, SousTitre, Titre } from '../composants/base'
import type { Catalogue } from '../logique/catalogue'
import { ecart, enFrancais, jourDe } from '../logique/dates'
import { catalogueDe, useEtat } from '../logique/magasin'
import { ACQUIS, JALONS } from '../logique/revisions'
import { CAUSES, COMPETENCES, type Cause, type Revision } from '../logique/types'

function decrire(r: Revision, c: Catalogue): { titre: string; detail: string; anglais: boolean } {
  const id = r.cle.slice(r.cle.indexOf(':') + 1)
  const mot = r.cle.startsWith('mot:') ? c.mots.get(id) : undefined
  if (mot) return { titre: mot.en, detail: mot.fr, anglais: true }
  if (r.cle.startsWith('regle:')) {
    const q = c.questions.get(r.ratee) ?? [...c.questions.values()].find((x) => x.regle === id)
    return { titre: q ? COMPETENCES[q.competence].nom : id, detail: q?.explications.regle ?? '', anglais: false }
  }
  const q = c.questions.get(id)
  const t = c.texteDe.get(id)
  return { titre: t?.titre ?? id, detail: q ? `Part ${q.part}, ${COMPETENCES[q.competence].nom}${q.texte ? ` : ${q.texte}` : ''}` : '', anglais: false }
}

export function Carnet() {
  const etat = useEtat()
  const c = catalogueDe(etat)
  const aujourdhui = jourDe(Date.now())
  const ratees = Object.values(etat.revisions).filter((r) => r.echecs > 0)
  const actives = ratees.filter((r) => r.etape < ACQUIS).sort((a, b) => a.du.localeCompare(b.du))
  const quand = (r: Revision) => { const n = ecart(aujourdhui, r.du); return n <= 0 ? 'aujourd\'hui' : n === 1 ? 'demain' : `le ${enFrancais(r.du)}` }
  const causes = (Object.keys(CAUSES) as Cause[]).map((x) => [x, etat.journal.filter((r) => r.cause === x).length] as const).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])
  return (
    <div className="space-y-6">
      <div>
        <Titre>Carnet d'erreurs</Titre>
        <Doux>Chaque erreur revient à J+1, J+3, J+7, J+16 puis J+35. En grammaire, avec une autre phrase sur la même règle. Un nouvel échec la ramène à J+1.</Doux>
      </div>
      <p><strong>{pluriel(actives.length, 'erreur')} en cours</strong>, {ratees.length - actives.length} acquise{ratees.length - actives.length > 1 ? 's' : ''}.</p>
      {causes.length > 0 && (
        <section>
          <SousTitre>Pourquoi tu te trompes</SousTitre>
          <ul className="mt-2">{causes.map(([x, n]) => <li key={x}>{CAUSES[x]} : {n} fois</li>)}</ul>
        </section>
      )}
      {actives.length === 0 ? <p>Rien à revoir. Tes prochaines erreurs apparaîtront ici.</p> : (
        <ul className="space-y-2">{actives.map((r) => {
          const d = decrire(r, c)
          return (
            <li key={r.cle} className={`${CARTE} space-y-2`}>
              <div className="flex flex-wrap justify-between gap-x-4"><strong lang={d.anglais ? 'en' : undefined}>{d.titre}</strong><span>Revient {quand(r)}</span></div>
              <Doux>{d.detail}</Doux>
              <div className="flex items-center gap-3 text-sm text-doux"><span className="flex-1"><Barre part={r.etape / ACQUIS} /></span>J+{JALONS[r.etape]}, {pluriel(r.echecs, 'échec')}</div>
            </li>
          )
        })}</ul>
      )}
    </div>
  )
}
