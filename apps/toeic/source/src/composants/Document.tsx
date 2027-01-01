// Affiche les documents d'un texte de lecture, avec les trous de Part 6 remplis au fur et à mesure.
import { useState, type ReactNode } from 'react'
import type { Texte } from '../logique/types'
import { CARTE } from './base'

export interface Trou { mot: string | null; actuel: boolean }

function remplir(texte: string, trous: Trou[]): ReactNode[] {
  return texte.split(/(\[\d\])/).map((morceau, i) => {
    const trou = /^\[\d\]$/.test(morceau) ? trous[Number(morceau[1]) - 1] : undefined
    if (!trou) return morceau
    return (
      <span key={i} className={`font-semibold ${trou.actuel ? 'rounded bg-fond-accent px-1 text-accent outline-2 outline-accent' : ''}`}>
        ({morceau[1]}) {trou.mot ?? <><span className="sr-only" lang="fr">trou</span><span aria-hidden>_______</span></>}
      </span>
    )
  })
}

export function Documents({ texte, trous, traduisible }: { texte: Texte; trous: Trou[]; traduisible: boolean }) {
  const [traduit, setTraduit] = useState(false)
  const [grand, setGrand] = useState(false)
  const voir = traduit && traduisible
  return (
    // Téléphone : le texte reste en haut et défile dans son cadre, la question est dessous. PC : deux colonnes.
    <div className={`sticky top-0 z-10 -mx-4 border-b border-trait bg-fond px-4 py-2 lg:static lg:mx-0 lg:border-0 lg:p-0`}>
      <div tabIndex={0} role="region" aria-label="Texte à lire"
        className={`overflow-y-auto lg:max-h-[calc(100dvh-10rem)] ${grand ? 'max-h-[78dvh]' : 'max-h-[38dvh]'}`}>
        {texte.documents.map((d, i) => (
          <article key={i} className={`${CARTE} mb-2`}>
            <h3 className="mb-2 text-sm font-semibold text-doux" lang="en">{d.type}</h3>
            <div lang={voir ? 'fr' : 'en'} className="leading-relaxed whitespace-pre-wrap">{voir ? d.traduction : texte.part === 6 ? remplir(d.texte, trous) : d.texte}</div>
          </article>
        ))}
      </div>
      <div className="flex gap-4">
        <button type="button" aria-pressed={grand} onClick={() => setGrand(!grand)} className="min-h-11 font-semibold text-accent lg:hidden">{grand ? 'Réduire le texte' : 'Agrandir le texte'}</button>
        {traduisible && <button type="button" aria-pressed={voir} onClick={() => setTraduit(!traduit)} className="min-h-11 font-semibold text-accent">{voir ? 'Voir l\'anglais' : 'Traduire le texte'}</button>}
      </div>
    </div>
  )
}
