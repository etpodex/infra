// Une leçon courte sur une compétence, puis l'exercice qui va avec.
import { Bouton, Carte, Titre } from '../composants/base'
import { LECONS } from '../logique/magasin'
import { COMPETENCES } from '../logique/types'
import { lancerLibre } from './Libre'

export function Lecon({ competence }: { competence: string }) {
  const lecon = LECONS.find((l) => l.competence === competence)
  const retour = <a href="#/libre" className="inline-flex min-h-11 items-center font-semibold text-accent">← Exercices</a>
  if (!lecon) return <>{retour}<Titre>Leçon introuvable</Titre></>
  const { nom, parts } = COMPETENCES[lecon.competence]
  const grammaire = (parts as readonly number[]).includes(5)
  return (
    <div className="space-y-4">
      {retour}
      <Titre>{nom}</Titre>
      <p className="text-lg">{lecon.resume}</p>
      {lecon.points.map((p) => (
        <Carte key={p.titre}>
          <h2 className="text-lg font-bold">{p.titre}</h2>
          <p className="mt-1">{p.texte}</p>
          {p.exemples.length > 0 && <ul className="mt-3 space-y-2">{p.exemples.map((e) => (
            <li key={e.en} className="border-l-3 border-accent pl-3"><span lang="en" className="block font-semibold">{e.en}</span><span className="text-[.9375rem] text-doux">{e.fr}</span></li>
          ))}</ul>}
        </Carte>
      ))}
      <p className="rounded-xl bg-fond-accent p-4"><strong>Astuce : </strong>{lecon.astuce}</p>
      <Bouton genre="principal" className="w-full" onClick={() => lancerLibre(grammaire ? { part: 5, competence: lecon.competence } : { part: 7, competence: lecon.competence }, nom)}>M'entraîner</Bouton>
    </div>
  )
}
