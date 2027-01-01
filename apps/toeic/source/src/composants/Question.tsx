// Une question, ses quatre choix et, en entraînement, sa correction.
// Utilisé par l'écran de séance et par le bilan (pour relire les erreurs).
import { useState } from 'react'
import type { Affichee } from '../logique/catalogue'
import { CAUSES, type Cause } from '../logique/types'
import { CARTE } from './base'

export const LETTRES = ['A', 'B', 'C', 'D']

export function Enonce({ q, reponse, corrige, id }: { q: Affichee; reponse: number | null; corrige: boolean; id: string }) {
  if (q.part === 0) return <p id={id} className="text-xl">Que veut dire <strong lang="en">{q.texte}</strong> ?</p>
  if (q.part === 6) return <p id={id} className="font-semibold">Que faut-il mettre dans le trou ({numeroDuTrou(q)}) ?</p>
  if (q.part === 7) return <p id={id} lang="en" className="font-semibold">{q.texte}</p>
  const [avant, apres] = q.texte.split('-------')
  const mot = corrige ? q.choix[q.reponse] : reponse !== null ? q.choix[reponse] : null
  return (
    <p id={id} lang="en" className="text-xl leading-relaxed">
      {avant}{mot ? <strong className="text-accent underline underline-offset-4">{mot}</strong> : <><span className="sr-only" lang="fr">trou</span><span aria-hidden>_______</span></>}{apres}
    </p>
  )
}
export const numeroDuTrou = (q: Affichee) => q.document!.questions.findIndex((x) => x.id === q.id) + 1

/** Les quatre choix. Une fois corrigés, chacun montre pourquoi il est juste ou faux. */
export function QuatreChoix({ q, reponse, corrige, choisir }: { q: Affichee; reponse: number | null; corrige: boolean; choisir?: (i: number) => void }) {
  return (
    <div className="grid gap-2">
      {q.choix.map((choix, i) => {
        const bon = corrige && i === q.reponse
        const faux = corrige && i === reponse && !bon
        const pris = !corrige && i === reponse
        return (
          <button key={i} type="button" aria-disabled={corrige || undefined} aria-pressed={i === reponse} onClick={() => choisir?.(i)}
            // L'état se lit aussi sans la couleur : mot écrit, trait épais ou en pointillés.
            className={`flex min-h-12 w-full gap-3 rounded-xl border px-4 py-3 text-left ${bon || pris ? 'border-accent bg-fond-accent inset-ring-2 inset-ring-accent' : faux ? 'border-2 border-dashed border-alerte bg-fond-alerte' : 'border-bord bg-carte'} ${corrige ? 'cursor-default' : 'hover:border-accent'}`}>
            <span className="font-bold text-doux">{LETTRES[i]}</span>
            <span className="flex-1">
              <span lang={q.part === 0 ? 'fr' : 'en'} className={bon || pris ? 'font-semibold' : ''}>{choix}</span>
              {bon && <span className="ml-2 text-sm font-semibold text-accent">✓ Bonne réponse</span>}
              {faux && <span className="ml-2 text-sm font-semibold text-alerte">✗ Ta réponse</span>}
              {corrige && <span className="mt-1 block text-[.9375rem] text-doux">{q.explications.choix[i]}</span>}
            </span>
          </button>
        )
      })}
    </div>
  )
}

export function Correction({ q, juste, cause, noter }: { q: Affichee; juste: boolean; cause?: Cause; noter?: (c: Cause | undefined) => void }) {
  const [traduit, setTraduit] = useState(false)
  const e = q.explications
  return (
    <div className={`${CARTE} space-y-3`}>
      <p><strong>{juste ? '✓ Juste. ' : '✗ Raté. '}</strong>{e.regle}</p>
      {e.indice && <p><strong>L'indice à repérer : </strong>{e.indice}</p>}
      {q.mot && <p lang="en" className="italic">{q.mot.exemple}</p>}
      {e.traduction && (traduit
        ? <p><strong>Traduction : </strong>{e.traduction}</p>
        : <button type="button" onClick={() => setTraduit(true)} className="min-h-11 font-semibold text-accent">Voir la traduction</button>)}
      {!juste && noter && (
        <fieldset>
          <legend className="mb-2 text-[.9375rem] text-doux">Pourquoi cette erreur ? (facultatif)</legend>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(CAUSES) as Cause[]).map((c) => (
              <button key={c} type="button" aria-pressed={cause === c} onClick={() => noter(cause === c ? undefined : c)}
                className={`min-h-11 rounded-full border px-4 text-[.9375rem] ${cause === c ? 'border-accent bg-fond-accent font-semibold inset-ring-1 inset-ring-accent' : 'border-bord'}`}>
                {cause === c && '✓ '}{CAUSES[c]}
              </button>
            ))}
          </div>
        </fieldset>
      )}
    </div>
  )
}
