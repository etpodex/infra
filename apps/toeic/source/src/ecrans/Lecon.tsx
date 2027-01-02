// Le cours sur une compétence : l'idée, les règles, les pièges, la méthode, un exemple guidé, puis l'exercice.
import { useState } from 'react'
import { Bouton, Carte, Doux, SousTitre, Titre } from '../composants/base'
import { LETTRES } from '../composants/Question'
import { LECONS } from '../logique/magasin'
import { COMPETENCES, type Lecon as Cours, type Part } from '../logique/types'
import { lancerLibre } from './Libre'

/** Dans une phrase française, les mots anglais écrits _entre tirets bas_ passent en italique. */
const Texte = ({ children }: { children: string }) =>
  children.split('_').map((m, i) => (i % 2 ? <em key={i} lang="en" className="font-medium [h3_&]:font-bold">{m}</em> : m))
/** Met en gras le mot défini, écrit entre « guillemets ». */
const Definition = ({ children }: { children: string }) =>
  children.split(/(« [^»]+ »)/).map((m, i) => (i % 2 ? <strong key={i}>{m.slice(2, -2)}</strong> : <Texte key={i}>{m}</Texte>))
/** Dans un exemple anglais, met en valeur les mots écrits *entre étoiles*. */
const Marque = ({ texte }: { texte: string }) =>
  texte.split('*').map((m, i) => (i % 2 ? <strong key={i} className="text-accent underline underline-offset-4">{m}</strong> : m))

export function Lecon({ competence }: { competence: string }) {
  const lecon = LECONS.find((l) => l.competence === competence)
  const retour = <a href="#/libre" className="inline-flex min-h-11 items-center font-semibold text-accent">← Exercices</a>
  if (!lecon) return <>{retour}<Titre>Leçon introuvable</Titre></>
  const { nom, parts } = COMPETENCES[lecon.competence]
  const grammaire = (parts as readonly Part[]).includes(5)
  const langue = grammaire ? 'en' : 'fr'
  return (
    <div className="space-y-8">
      <div>{retour}<Titre>{nom}</Titre><p className="mt-2 text-lg"><Texte>{lecon.resume}</Texte></p></div>
      <section className="space-y-3">
        <SousTitre>L'idée</SousTitre>
        {lecon.comprendre.map((p) => <p key={p}><Texte>{p}</Texte></p>)}
      </section>
      {lecon.mots && (
        <details className="rounded-xl border border-trait bg-carte p-4">
          <summary className="cursor-pointer py-1 font-semibold text-accent">Un mot de grammaire t'échappe ?</summary>
          <ul className="mt-3 space-y-2">{lecon.mots.map((m) => <li key={m}><Definition>{m}</Definition></li>)}</ul>
        </details>
      )}
      <section className="space-y-3">
        <SousTitre>{grammaire ? 'Les règles' : 'Ce qu\'il faut repérer'}</SousTitre>
        {lecon.points.map((p) => (
          <Carte key={p.titre}>
            <h3 className="text-lg font-bold"><Texte>{p.titre}</Texte></h3>
            <p className="mt-1"><Texte>{p.texte}</Texte></p>
            {p.forme && <p className="mt-3 rounded-lg bg-fond-accent px-3 py-2 font-semibold"><span className="sr-only">Construction : </span>{p.forme}</p>}
            {p.retenir && <p className="mt-3 font-semibold"><span aria-hidden>★ </span>À retenir : <Texte>{p.retenir}</Texte></p>}
            <ul className="mt-3 space-y-3">{p.exemples.map((e) => (
              <li key={e.en} className="border-l-3 border-accent pl-3">
                <span lang="en" className="block"><Marque texte={e.en} /></span>
                <span className="block text-[.9375rem] text-doux">{e.fr}</span>
                {e.note && <span className="mt-0.5 block text-[.9375rem]">→ <Texte>{e.note}</Texte></span>}
              </li>
            ))}</ul>
          </Carte>
        ))}
      </section>
      <section className="space-y-3">
        <SousTitre>Les pièges</SousTitre>
        {lecon.pieges.map((p) => (
          <Carte key={p.faux}>
            <p><strong className="text-alerte">✗ À éviter : </strong><span lang={langue}><Texte>{p.faux}</Texte></span></p>
            <p className="mt-1"><strong className="text-accent">✓ Correct : </strong><span lang={langue}><Texte>{p.juste}</Texte></span></p>
            <Doux className="mt-2"><Texte>{p.raison}</Texte></Doux>
          </Carte>
        ))}
      </section>
      <section className="space-y-3">
        <SousTitre>La méthode, pas à pas</SousTitre>
        <Etapes liste={lecon.methode} />
      </section>
      <ExempleGuide key={lecon.competence} exemple={lecon.exemple} />
      <div className="grid gap-2">
        {(parts as readonly Part[]).map((part) => (
          <Bouton key={part} genre="principal" onClick={() => lancerLibre(part === 5 ? { part, competence: lecon.competence } : { part, competence: lecon.competence }, part === 6 ? `Part 6 : ${nom}` : nom)}>
            {parts.length > 1 ? `M'entraîner en Part ${part}` : 'M\'entraîner'}
          </Bouton>
        ))}
      </div>
    </div>
  )
}

const Etapes = ({ liste }: { liste: string[] }) => <ol className="list-decimal space-y-2 pl-6 marker:font-bold marker:text-accent">{liste.map((e) => <li key={e} className="pl-1"><Texte>{e}</Texte></li>)}</ol>

/** On cherche d'abord seul, puis on ouvre le raisonnement. Rien n'est compté dans les statistiques. */
function ExempleGuide({ exemple }: { exemple: Cours['exemple'] }) {
  const [ouvert, setOuvert] = useState(false)
  const anglais = (t: string) => t.split('-------').flatMap((m, i) => (i ? [<Trou key={i} />, m] : [m]))
  const langue = exemple.texte.startsWith('Que') ? 'fr' : 'en'
  return (
    <section className="space-y-3">
      <SousTitre>Un exemple guidé</SousTitre>
      <Doux>Cherche d'abord seul. Cet exemple ne compte pas dans tes résultats.</Doux>
      <Carte className="space-y-3">
        {exemple.document && <p lang="en" className="border-b border-trait pb-3 leading-relaxed whitespace-pre-wrap">{anglais(exemple.document)}</p>}
        <p lang={langue} className="font-semibold">{anglais(exemple.texte)}</p>
        <ul className="space-y-2">{exemple.choix.map((c, i) => {
          const bon = ouvert && i === exemple.reponse
          return (
            <li key={c} className={`flex gap-3 rounded-lg border px-3 py-2 ${bon ? 'border-accent bg-fond-accent font-semibold' : 'border-trait'}`}>
              <span className="font-bold text-doux">{LETTRES[i]}</span>
              <span className="flex-1"><span lang="en">{c}</span>{bon && <span className="ml-2 text-sm text-accent">✓ Bonne réponse</span>}</span>
            </li>
          )
        })}</ul>
        <Bouton className="w-full" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)}>{ouvert ? 'Cacher le raisonnement' : 'Voir le raisonnement'}</Bouton>
        {ouvert && <><Etapes liste={exemple.etapes} /><p className="whitespace-pre-wrap"><strong>Traduction : </strong>{exemple.traduction}</p></>}
      </Carte>
    </section>
  )
}
const Trou = () => <><span className="sr-only" lang="fr">trou</span><span aria-hidden>_______</span></>
