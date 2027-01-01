// L'entraînement libre : choisir une compétence, un type de texte ou un thème de vocabulaire.
import type { ReactNode } from 'react'
import { Barre, CARTE, Doux, pourcent, SousTitre, Titre } from '../composants/base'
import { seanceLibre, type Filtre } from '../logique/composer'
import { catalogueDe, useEtat } from '../logique/magasin'
import { ACQUIS, cleDuMot } from '../logique/revisions'
import { parCompetence } from '../logique/statistiques'
import { COMPETENCES, GENRES, THEMES, type Competence, type Genre, type Theme } from '../logique/types'
import { ouvrir } from './Accueil'

const Grille = ({ children }: { children: ReactNode }) => <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(min(100%,11rem),1fr))] gap-2">{children}</div>
const CASE = `${CARTE} flex flex-col gap-1 text-left hover:border-accent`
export const lancerLibre = (filtre: Filtre, titre: string) => ouvrir((e, c) => seanceLibre(e, c, filtre, titre, Date.now()))

export function Libre() {
  const etat = useEtat()
  const c = catalogueDe(etat)
  const dePart = (p: number) => (Object.keys(COMPETENCES) as Competence[]).filter((x) => (COMPETENCES[x].parts as readonly number[]).includes(p))
  const resume = (x: Competence) => { const m = parCompetence(etat.journal, x); return m.total ? `${pourcent(m.justes, m.total)} de réussite` : 'Pas encore vu' }
  const textes = [...c.textes.values()]
  const mots = [...c.mots.values()]
  return (
    <div className="space-y-8">
      <div><Titre>Exercices</Titre><Doux>À ton rythme, avec la correction après chaque réponse.</Doux></div>
      <section>
        <SousTitre>Part 5 : grammaire</SousTitre>
        <Doux>Une leçon courte, puis 10 questions au plus.</Doux>
        <Grille>{dePart(5).map((x) => <a key={x} href={`#/lecon/${x}`} className={CASE}><strong>{COMPETENCES[x].nom}</strong><Doux>{resume(x)}</Doux></a>)}</Grille>
      </section>
      <section>
        <SousTitre>Part 6 : textes à trous</SousTitre>
        <Grille>{dePart(6).map((x) => <button key={x} type="button" className={CASE} onClick={() => lancerLibre({ part: 6, competence: x }, `Part 6 : ${COMPETENCES[x].nom}`)}><strong>{COMPETENCES[x].nom}</strong><Doux>{resume(x)}</Doux></button>)}</Grille>
      </section>
      <section>
        <SousTitre>Part 7 : par type de texte</SousTitre>
        <Grille>{(Object.keys(GENRES) as Genre[]).map((g) => {
          const n = textes.filter((t) => t.part === 7 && t.genre === g).length
          return n > 0 && <button key={g} type="button" className={CASE} onClick={() => lancerLibre({ part: 7, genre: g }, `Part 7 : ${GENRES[g]}`)}><strong>{GENRES[g]}</strong><Doux>{n} textes</Doux></button>
        })}</Grille>
      </section>
      <section>
        <SousTitre>Part 7 : par type de question</SousTitre>
        <Doux>Une méthode, puis des textes entiers qui contiennent ce type de question.</Doux>
        <Grille>{dePart(7).map((x) => <a key={x} href={`#/lecon/${x}`} className={CASE}><strong>{COMPETENCES[x].nom}</strong><Doux>{resume(x)}</Doux></a>)}</Grille>
      </section>
      <section>
        <SousTitre>Vocabulaire professionnel</SousTitre>
        <Grille>{(Object.keys(THEMES) as Theme[]).map((t) => {
          const l = mots.filter((m) => m.theme === t)
          const vus = l.filter((m) => etat.revisions[cleDuMot(m.id)]).length
          const acquis = l.filter((m) => etat.revisions[cleDuMot(m.id)]?.etape === ACQUIS).length
          return <button key={t} type="button" className={CASE} onClick={() => lancerLibre({ part: 0, theme: t }, `Vocabulaire : ${THEMES[t]}`)}><strong>{THEMES[t]}</strong><Doux>{vus} vus sur {l.length}, {acquis} acquis</Doux><Barre part={vus / l.length} /></button>
        })}</Grille>
      </section>
    </div>
  )
}
