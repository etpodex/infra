// Les progrès : estimation du score, écart avec 800, puis précision et temps par partie et par compétence.
import { useState, type FormEvent } from 'react'
import { Barre, Bouton, Carte, CHAMP, Doux, pluriel, pourcent, SousTitre, Titre } from '../composants/base'
import { duree, enFrancais, jourDe } from '../logique/dates'
import { agir, useEtat } from '../logique/magasin'
import { estimer, parCompetence, parPart, type Mesure } from '../logique/statistiques'
import { COMPETENCES, type Competence, type Part } from '../logique/types'

const OBJECTIF = 800

export function Progres() {
  const etat = useEtat()
  const e = estimer(etat.journal)
  const listening = etat.profil!.listening
  const parts = [[5, 'Part 5'], [6, 'Part 6'], [7, 'Part 7'], [0, 'Vocabulaire']] as const
  const competences = (Object.keys(COMPETENCES) as Competence[]).map((c) => ({ c, m: parCompetence(etat.journal, c) })).filter((x) => x.m.total > 0)
    .sort((a, b) => a.m.justes / a.m.total - b.m.justes / b.m.total)
  return (
    <div className="space-y-8">
      <Titre>Progrès</Titre>
      <Carte className="space-y-3">
        <h2 className="text-lg font-bold">Reading : estimation non officielle</h2>
        {'manque' in e ? (
          <p>Pas encore assez de réponses. Il manque {(Object.entries(e.manque) as unknown as [Part, number][]).map(([p, n]) => `${pluriel(n, 'question')} de Part ${p}`).join(', ')}. Le diagnostic suffit.</p>
        ) : (
          <>
            <p className="text-3xl font-bold">{e.bas} à {e.haut} <span className="text-base font-normal text-doux">sur 495</span></p>
            <Doux>ETS ne publie pas son barème. Cette fourchette vient de tes dernières réponses à des questions que tu n'avais pas vues depuis 3 semaines. Cible : 430.</Doux>
          </>
        )}
        {etat.profil!.ancienReading && <Doux>Ton dernier score officiel saisi : {etat.profil!.ancienReading}.</Doux>}
        {listening && !('manque' in e) && <Total bas={e.bas + listening.score} haut={e.haut + listening.score} />}
      </Carte>
      <Listening />
      <section>
        <SousTitre>Par partie</SousTitre>
        <ul className="mt-3 space-y-3">{parts.map(([p, nom]) => <Ligne key={p} nom={nom} m={parPart(etat.journal, p)} />)}</ul>
      </section>
      <section>
        <SousTitre>Par compétence, de la plus fragile à la plus solide</SousTitre>
        {competences.length === 0 ? <Doux>Réponds à quelques questions pour voir ce tableau.</Doux>
          : <ul className="mt-3 space-y-3">{competences.map(({ c, m }) => <Ligne key={c} nom={COMPETENCES[c].nom} m={m} />)}</ul>}
      </section>
    </div>
  )
}

function Total({ bas, haut }: { bas: number; haut: number }) {
  const ecart = haut < OBJECTIF ? `Il manque entre ${OBJECTIF - haut} et ${OBJECTIF - bas} points pour ${OBJECTIF}.`
    : bas >= OBJECTIF ? `Au-dessus de ${OBJECTIF}, avec ${bas - OBJECTIF} points d'avance au moins.`
    : `${OBJECTIF} est dans la fourchette : il manque au plus ${OBJECTIF - bas} points.`
  return <p className="border-t border-trait pt-3"><strong>Total avec le Listening : {bas} à {haut} sur 990.</strong> {ecart}</p>
}

const Ligne = ({ nom, m }: { nom: string; m: Mesure }) => (
  <li>
    <div className="flex flex-wrap justify-between gap-x-4"><span className="font-semibold">{nom}</span>
      <span className="text-doux">{m.total ? `${pourcent(m.justes, m.total)} sur ${pluriel(m.total, 'réponse')}, ${duree(m.ms)} en moyenne` : 'Pas encore de réponse'}</span></div>
    <div className="mt-1"><Barre part={m.total ? m.justes / m.total : 0} /></div>
  </li>
)

function Listening() {
  const actuel = useEtat().profil!.listening
  const [saisie, setSaisie] = useState('')
  const [erreur, setErreur] = useState('')
  function envoyer(e: FormEvent) {
    e.preventDefault()
    const n = Number(saisie)
    if (!saisie.trim() || !Number.isInteger(n) || n < 5 || n > 495) return setErreur('Un score va de 5 à 495.')
    setErreur('')
    setSaisie('')
    agir((x) => ({ ...x, profil: { ...x.profil!, listening: { score: n, date: jourDe(Date.now()) } } }))
  }
  return (
    <form onSubmit={envoyer} noValidate>
      <SousTitre>Listening</SousTitre>
      <Doux>{actuel ? `Score saisi : ${actuel.score}, le ${enFrancais(actuel.date)}. Cible : 370.` : 'Saisis un score obtenu ailleurs pour calculer ton total. Cible : 370.'}</Doux>
      <div className="mt-2 flex items-end gap-2">
        <label className="flex-1 font-semibold">Nouveau score<input inputMode="numeric" className={CHAMP} placeholder="5 à 495" value={saisie} onChange={(e) => setSaisie(e.target.value)} /></label>
        <Bouton type="submit">Enregistrer</Bouton>
      </div>
      <p role="alert" className="mt-1 font-semibold text-alerte empty:hidden">{erreur}</p>
    </form>
  )
}
