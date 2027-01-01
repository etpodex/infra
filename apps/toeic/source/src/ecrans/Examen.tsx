// La préparation d'un examen : format, repères de temps et questions déjà vues, avant de lancer le chronomètre.
import { useState } from 'react'
import { Bouton, Carte, Choix, Doux, pluriel, pourcent, SousTitre, Titre } from '../composants/base'
import { lancer } from '../logique/actions'
import { composerTest, demarrer } from '../logique/composer'
import { agir, catalogueDe, useEtat } from '../logique/magasin'

const FORMATS = {
  examen: { resume: '100 questions en 75 minutes, comme le vrai Reading.', reperes: ['Part 5 : 30 questions en 10 minutes', 'Part 6 : 16 questions en 8 minutes', 'Part 7 : 54 questions en 55 minutes', '2 minutes de marge'] },
  court: { resume: '45 questions en 37 minutes, une durée proche de la version adaptative. Ce mode n\'imite pas son algorithme : les questions ne dépendent pas de tes réponses.', reperes: ['Part 5 : 14 questions en 5 minutes', 'Part 6 : 8 questions en 4 minutes', 'Part 7 : 23 questions en 24 minutes', '4 minutes de marge'] },
} as const

export function Examen() {
  const etat = useEtat()
  const [format, setFormat] = useState<keyof typeof FORMATS>('examen')
  const [tirages] = useState(() => { const c = catalogueDe(etat); return { examen: composerTest('examen', etat, c, Date.now()), court: composerTest('court', etat, c, Date.now() + 1) } })
  const enCours = etat.enCours.find((s) => s.limite !== undefined)
  const s = tirages[format]
  const passes = etat.resultats.filter((r) => r.type === 'examen' || r.type === 'court').toReversed()
  return (
    <div className="space-y-6">
      <Titre>Examen blanc</Titre>
      {enCours ? (
        <Carte>
          <p className="mb-4"><strong>{enCours.titre} en cours.</strong> Le temps continue de passer.</p>
          <Bouton genre="principal" className="w-full" onClick={() => { location.hash = `#/serie/${enCours.id}` }}>Reprendre</Bouton>
        </Carte>
      ) : (
        <Carte className="space-y-4">
          <Choix nom="format" legende="Format" valeurs={[['examen', 'Complet, 75 min'], ['court', 'Court, 37 min']] as const} valeur={format} changer={setFormat} />
          <p>{FORMATS[format].resume}</p>
          <ul className="list-disc pl-5">{FORMATS[format].reperes.map((r) => <li key={r}>{r}</li>)}</ul>
          <p>Aucune correction avant la fin. Tu peux revenir en arrière et marquer des questions. Si l'appli se ferme, le chronomètre continue.</p>
          {s.dejaVues! > 0 && <p className="rounded-xl border border-alerte bg-fond-alerte p-3"><strong>⚠ {pluriel(s.dejaVues!, 'question')} sur {s.questions.length} déjà vue{s.dejaVues! > 1 ? 's' : ''}.</strong> Ton résultat sera un peu trop bon. Importe de nouvelles questions depuis les réglages pour un test plus juste.</p>}
          <Bouton genre="principal" className="w-full" onClick={() => { agir((e) => lancer(e, demarrer(s, Date.now()))); location.hash = `#/serie/${s.id}` }}>Commencer, {s.questions.length} questions</Bouton>
        </Carte>
      )}
      <section>
        <SousTitre>Tes examens</SousTitre>
        {passes.length === 0 ? <Doux>Aucun pour le moment.</Doux> : (
          <ul className="mt-2 divide-y divide-trait">{passes.map((r) => (
            <li key={r.id}><a href={`#/bilan/${r.id}`} className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 py-2">
              <span>{r.titre}, {new Date(r.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })}</span><strong>{r.justes} sur {r.questions.length} ({pourcent(r.justes, r.questions.length)})</strong>
            </a></li>
          ))}</ul>
        )}
      </section>
    </div>
  )
}
