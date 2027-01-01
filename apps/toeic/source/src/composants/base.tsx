// Les petites pièces réutilisées par tous les écrans : boutons, cartes, barres, fenêtres.
import { useEffect, useRef, type ComponentProps, type ReactNode } from 'react'

const BOUTON = 'min-h-12 rounded-xl py-2 font-semibold text-center inline-flex items-center justify-center gap-2 disabled:opacity-60'
const STYLES = {
  principal: 'px-5 bg-accent text-sur-accent',
  second: 'px-5 border border-accent text-accent',
  discret: 'text-doux underline underline-offset-4',
}
type Genre = keyof typeof STYLES
export const Bouton = ({ genre = 'second', className = '', ...p }: ComponentProps<'button'> & { genre?: Genre }) =>
  <button type="button" className={`${BOUTON} ${STYLES[genre]} ${className}`} {...p} />
export const Lien = ({ genre = 'second', className = '', ...p }: ComponentProps<'a'> & { genre?: Genre }) =>
  <a className={`${BOUTON} ${STYLES[genre]} ${className}`} {...p} />

export const CARTE = 'rounded-xl border border-trait bg-carte p-4'
export const Carte = ({ className = '', ...p }: ComponentProps<'section'>) => <section className={`${CARTE} ${className}`} {...p} />
export const Doux = ({ className = '', ...p }: ComponentProps<'p'>) => <p className={`text-doux text-[.9375rem] ${className}`} {...p} />

/** Décorative : la valeur est toujours écrite à côté, en texte. */
export const Barre = ({ part }: { part: number }) => (
  <span aria-hidden className="block h-1.5 overflow-hidden rounded-full bg-trait">
    <span className="block h-full bg-accent" style={{ width: `${Math.min(100, Math.max(0, part * 100))}%` }} />
  </span>
)

/** Titre d'écran. Il reçoit le focus à l'arrivée, pour qu'un lecteur d'écran annonce la page. */
export function Titre({ children }: { children: string }) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    document.title = `${children} - TOEIC`
    ref.current?.focus({ preventScroll: true })
    scrollTo(0, 0)
  }, [children])
  return <h1 ref={ref} tabIndex={-1} className="text-[1.75rem] leading-tight font-bold">{children}</h1>
}
export const SousTitre = ({ children }: { children: ReactNode }) => <h2 className="text-xl leading-snug font-bold">{children}</h2>

/** Fenêtre par-dessus la page. Échap la ferme. */
export function Fenetre({ titre, fermer, children }: { titre: string; fermer: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    if (!d.open) d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog ref={ref} aria-label={titre} onCancel={(e) => { e.preventDefault(); fermer() }}
      className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-trait bg-fond p-5 text-texte">
      <h2 className="mb-3 text-xl font-bold">{titre}</h2>
      {children}
    </dialog>
  )
}

/** Un choix parmi plusieurs, présenté en boutons ronds. */
export function Choix<T extends string | number>({ nom, legende, valeurs, valeur, changer }: {
  nom: string; legende: string; valeurs: readonly (readonly [T, string])[]; valeur: T | undefined; changer: (v: T) => void
}) {
  return (
    <fieldset>
      <legend className="mb-2 font-semibold">{legende}</legend>
      <div className="flex flex-wrap gap-2">
        {valeurs.map(([v, texte]) => (
          <label key={v} className="flex min-h-11 items-center gap-2 rounded-full border border-bord bg-carte px-4 has-checked:border-accent has-checked:bg-fond-accent has-checked:font-semibold">
            <input type="radio" name={nom} checked={v === valeur} onChange={() => changer(v)} className="size-4 accent-accent" />{texte}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
export const CHAMP = 'mt-1 block min-h-12 w-full rounded-xl border border-bord bg-carte px-3'
export const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`
export const pourcent = (justes: number, total: number) => (total ? `${Math.round((100 * justes) / total)} %` : '-')
