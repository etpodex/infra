// L'accueil : un seul gros bouton, qui lance la bonne activité.
import { useState } from 'react'
import { Bouton, Carte, Doux, Fenetre, Lien, pluriel, SousTitre, Titre } from '../composants/base'
import { Version } from '../composants/Version'
import { abandonner, lancer, rappelListeningDu, replanifier } from '../logique/actions'
import { composerTest, demarrer, seanceDuJour } from '../logique/composer'
import { chrono, ecart, enFrancais, jourDe } from '../logique/dates'
import { agir, useVue } from '../logique/magasin'
import { dues } from '../logique/revisions'
import { semaine } from '../logique/statistiques'
import type { Etat } from '../logique/types'

/** Prépare une séance et l'ouvre. */
export function ouvrir(preparer: (e: Etat, c: Parameters<typeof seanceDuJour>[1]) => ReturnType<typeof seanceDuJour>) {
  let id = ''
  agir((e, c) => { const s = preparer(e, c); id = s.id; return s.questions.length ? lancer(e, s) : e })
  location.hash = `#/serie/${id}`
}
const lancerJour = (express: boolean) => ouvrir((e, c) => seanceDuJour(replanifier(e, Date.now()).etat, c, express ? 5 : e.profil!.minutes, Date.now()))

/** Ce que fait « Continuer » : reprendre ce qui est commencé, sinon le diagnostic, sinon la séance du jour. */
function prochaine(etat: Etat, maintenant: number): { texte: string; faire: () => void; commencee?: { id: string; examen: boolean; diagnostic: boolean } } {
  const examen = etat.enCours.find((s) => s.limite !== undefined)
  const s = examen ?? etat.enCours.reduce<Etat['enCours'][number] | undefined>((a, b) => (!a || b.maj > a.maj ? b : a), undefined)
  if (s) {
    const ou = `${s.titre}, question ${s.i + 1} sur ${s.questions.length}.`
    return { commencee: { id: s.id, examen: s.limite !== undefined, diagnostic: s.type === 'diagnostic' }, texte: s.limite ? `${ou} Il reste ${chrono(s.limite - maintenant)}.` : ou, faire: () => { location.hash = `#/serie/${s.id}` } }
  }
  if (etat.profil!.diagnostic === 'a-faire') {
    return { texte: 'Diagnostic : 30 questions pour trouver tes points faibles. Tu peux t\'arrêter et reprendre.', faire: () => ouvrir((e, c) => demarrer(composerTest('diagnostic', e, c, Date.now()), Date.now())) }
  }
  const n = dues(etat.revisions, jourDe(maintenant)).length
  return { texte: `Séance de ${etat.profil!.minutes} minutes : ${n ? pluriel(n, 'révision') : 'des mots nouveaux'}, ton point faible, puis une mini-série chronométrée.`, faire: () => lancerJour(false) }
}

export function Accueil() {
  const { etat, accueil } = useVue()
  const profil = etat.profil!
  const maintenant = Date.now()
  const aujourdhui = jourDe(maintenant)
  const action = prochaine(etat, maintenant)
  const jours = semaine(etat.joursFaits, maintenant)
  const faits = jours.filter((j) => j.fait).length
  const objectif = profil.jours.length
  const reste = profil.dateExamen ? ecart(aujourdhui, profil.dateExamen) : -1
  const faitAujourdhui = etat.joursFaits.includes(aujourdhui)
  const [confirmer, setConfirmer] = useState(false)
  const abandon = () => { setConfirmer(false); agir((e) => abandonner(e, action.commencee!.id)) }
  return (
    <div className="space-y-6">
      {confirmer && action.commencee && (
        <Fenetre titre="Abandonner le diagnostic ?" fermer={() => setConfirmer(false)}>
          <p>Il n'est corrigé qu'à la fin : tes réponses déjà données seront perdues.</p>
          <div className="mt-4 grid gap-2"><Bouton genre="principal" onClick={() => setConfirmer(false)}>Le garder</Bouton><Bouton onClick={abandon}>Abandonner</Bouton></div>
        </Fenetre>
      )}
      <header>
        <Titre>{faitAujourdhui ? 'Séance faite aujourd\'hui' : 'Ta séance du jour'}</Titre>
        {reste >= 0 && <Doux>{reste === 0 ? 'L\'examen est aujourd\'hui. Bon courage !' : `Examen dans ${pluriel(reste, 'jour')}, le ${enFrancais(profil.dateExamen!)}.`}</Doux>}
      </header>
      {(accueil.absence > 3 || accueil.reparties > 0) && (
        <p className="rounded-xl bg-fond-accent p-4">
          {accueil.absence > 3 && 'Content de te revoir. '}
          {accueil.reparties > 0 ? `${pluriel(accueil.reparties, 'révision')} en attente, réparties sur les prochains jours : ta séance garde la même durée.` : 'Ta séance est prête, reprends tranquillement.'}
        </p>
      )}
      <Carte>
        <p className="mb-4">{action.texte}</p>
        <Bouton genre="principal" className="min-h-16 w-full text-xl" onClick={action.faire}>Continuer</Bouton>
        {action.commencee && !action.commencee.examen && (
          <div className="mt-2 text-center"><Bouton genre="discret" onClick={() => (action.commencee!.diagnostic ? setConfirmer(true) : abandon())}>Passer à autre chose</Bouton></div>
        )}
        {!action.commencee && (
          <div className="mt-2 flex flex-wrap justify-center gap-x-4">
            <Bouton genre="discret" onClick={() => lancerJour(true)}>Je n'ai que 5 minutes</Bouton>
            {profil.diagnostic === 'a-faire' && <Bouton genre="discret" onClick={() => agir((e) => ({ ...e, profil: { ...e.profil!, diagnostic: 'passe' } }))}>Passer le diagnostic</Bouton>}
          </div>
        )}
      </Carte>
      <section>
        <SousTitre>Cette semaine</SousTitre>
        <Doux>{faits >= objectif ? `Objectif atteint : ${faits} jours sur ${objectif}.` : `${faits} sur ${pluriel(objectif, 'jour')}. Une séance de 5 minutes compte aussi.`}</Doux>
        <ol className="mt-3 grid grid-cols-7 gap-1.5">
          {jours.map(({ jour, fait }) => (
            <li key={jour} className={`rounded-lg border py-2 text-center text-sm ${fait ? 'border-accent bg-fond-accent font-semibold' : 'border-trait'} ${jour === aujourdhui ? 'inset-ring-2 inset-ring-bord' : ''}`}>
              {enFrancais(jour, { weekday: 'narrow' })}<span aria-hidden className="block">{fait ? '✓' : '·'}</span>
              <span className="sr-only">{enFrancais(jour)}{fait ? ', fait' : ''}</span>
            </li>
          ))}
        </ol>
      </section>
      {rappelListeningDu(etat, maintenant) && (
        <Carte>
          <p><strong>Et le Listening ?</strong> Il compte pour la moitié du total. Pense à en faire un peu cette semaine, ailleurs que dans cette appli.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Bouton onClick={() => agir((e) => ({ ...e, profil: { ...e.profil!, rappelListening: aujourdhui } }))}>C'est noté</Bouton>
            <Lien genre="discret" href="#/progres">Saisir un score</Lien>
          </div>
        </Carte>
      )}
      <Version />
    </div>
  )
}
