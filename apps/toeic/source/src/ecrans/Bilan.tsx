// Le résultat d'une séance ou d'un examen, avec chaque erreur expliquée.
import { useState } from 'react'
import { Barre, Carte, CARTE, Doux, Lien, pluriel, pourcent, SousTitre, Titre } from '../composants/base'
import { Documents } from '../composants/Document'
import { Correction, Enonce, QuatreChoix } from '../composants/Question'
import { noterCause } from '../logique/actions'
import { trouver, type Affichee } from '../logique/catalogue'
import { duree } from '../logique/dates'
import { agir, catalogueDe, useEtat } from '../logique/magasin'
import { estTest } from '../logique/types'

export function Bilan({ id }: { id: string }) {
  const etat = useEtat()
  const r = etat.resultats.find((x) => x.id === id)
  const [toutes, setToutes] = useState(false)
  if (!r) return <><Titre>Bilan introuvable</Titre><Lien className="mt-4" href="#/">Retour à l'accueil</Lien></>
  // Une question d'un contenu retiré depuis n'est plus affichable : on la saute.
  const lignes = r.questions.flatMap((x, i) => { const q = trouver(catalogueDe(etat), x, r.id); return q ? [{ q, i, reponse: r.reponses[i]! }] : [] })
  const ratees = lignes.filter((l) => l.reponse !== l.q.reponse)
  const parts = ([0, 5, 6, 7] as const).map((p) => ({ p, l: lignes.filter((x) => x.q.part === p) })).filter((x) => x.l.length > 0)
  return (
    <div className="space-y-6">
      <Titre>{r.titre}</Titre>
      <Carte className="space-y-3">
        <p className="text-3xl font-bold">{r.justes} sur {r.questions.length}</p>
        <Barre part={r.justes / r.questions.length} />
        <Doux>{pourcent(r.justes, r.questions.length)} de réussite, en {duree(r.ms)}.</Doux>
        {parts.length > 1 && <ul>{parts.map(({ p, l }) => <li key={p}>{p ? `Part ${p}` : 'Vocabulaire'} : {l.filter((x) => x.reponse === x.q.reponse).length} sur {l.length}</li>)}</ul>}
        {(r.dejaVues ?? 0) > 0 && <Doux>{pluriel(r.dejaVues!, 'question')} déjà vue{r.dejaVues! > 1 ? 's' : ''} avant ce test : le résultat est sans doute un peu trop bon.</Doux>}
        {estTest(r.type) && <Lien genre="discret" href="#/progres">Voir mon estimation de score</Lien>}
      </Carte>
      <Lien genre="principal" className="w-full" href="#/">Retour à l'accueil</Lien>
      {ratees.length > 0 ? (
        <section className="space-y-3">
          <SousTitre>{pluriel(ratees.length, 'erreur')} à comprendre</SousTitre>
          <Doux>Elles reviendront toutes seules dans tes révisions, à partir de demain.</Doux>
          {(toutes ? ratees : ratees.slice(0, 20)).map((l) => <Erreur key={l.i} {...l} idLigne={`${r.id}-${l.i}`} />)}
          {!toutes && ratees.length > 20 && <button type="button" className="min-h-11 font-semibold text-accent" onClick={() => setToutes(true)}>Voir les {ratees.length - 20} autres</button>}
        </section>
      ) : <p>Aucune erreur.</p>}
    </div>
  )
}

function Erreur({ q, i, reponse, idLigne }: { q: Affichee; i: number; reponse: number | null; idLigne: string }) {
  const cause = useEtat().journal.find((r) => r.id === idLigne)?.cause
  const [ouvert, setOuvert] = useState(false)
  const resume = q.part === 6 ? q.document!.titre : q.texte.replace('-------', '_____')
  return (
    <details className={CARTE} onToggle={(e) => setOuvert(e.currentTarget.open)}>
      <summary className="min-h-6">
        <span lang={q.part === 6 ? 'fr' : 'en'}>{resume}</span>
        <span className="block text-[.9375rem]"><strong>✓ <span lang={q.part === 0 ? 'fr' : 'en'}>{q.choix[q.reponse]}</span></strong>{reponse === null && <span className="text-doux"> (sans réponse)</span>}</span>
      </summary>
      {ouvert && (
        <div className="mt-4 space-y-4">
          {q.document && <Documents texte={q.document} traduisible trous={q.document.questions.map((x) => ({ mot: x.choix[x.reponse]!, actuel: x.id === q.id }))} />}
          <Enonce q={q} reponse={reponse} corrige id={`e-${i}`} />
          <div role="group" aria-labelledby={`e-${i}`}><QuatreChoix q={q} reponse={reponse} corrige /></div>
          <Correction q={q} juste={false} cause={cause} noter={(c) => agir((e) => noterCause(e, idLigne, c))} />
        </div>
      )}
    </details>
  )
}
