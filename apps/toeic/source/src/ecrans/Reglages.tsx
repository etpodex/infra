// Les réglages : profil, sauvegarde, contenu importé et remise à zéro.
import { useState } from 'react'
import { Bouton, Doux, Fenetre, pluriel, SousTitre, Titre } from '../composants/base'
import { Exporter, ImporterContenu, Restaurer } from '../composants/Fichiers'
import { ProfilForm } from '../composants/ProfilForm'
import { nettoyer } from '../logique/actions'
import { agir, catalogueDe, toutRemplacer, useEtat } from '../logique/magasin'
import { ETAT_VIDE } from '../logique/types'

export function Reglages() {
  const etat = useEtat()
  const [message, setMessage] = useState('')
  const [effacer, setEffacer] = useState(false)
  return (
    <div className="space-y-10">
      <Titre>Réglages</Titre>
      <div>
        <ProfilForm key={etat.journal.length === 0 ? 'vide' : 'rempli'} profil={etat.profil!} bouton="Enregistrer" enregistrer={(profil) => { agir((e) => ({ ...e, profil })); setMessage('Réglages enregistrés.') }} />
        <p role="status" className="mt-2">{message}</p>
      </div>
      <section className="space-y-3">
        <SousTitre>Changer d'appareil</SousTitre>
        <Doux>Ta progression n'existe que dans ce navigateur. Exporte-la ici, puis restaure le fichier sur l'autre appareil.</Doux>
        <Exporter />
        <Restaurer />
      </section>
      <section className="space-y-3">
        <SousTitre>Ajouter des questions</SousTitre>
        <Doux>Un fichier JSON au format décrit dans le README de l'appli. Il est vérifié avant d'être accepté.</Doux>
        <ImporterContenu />
        <ul className="divide-y divide-trait">{etat.paquets.map((p, i) => (
          <li key={i} className="flex flex-wrap items-center justify-between gap-x-4 py-1">
            <span>{p.nom} <span className="text-doux">({pluriel((p.questions?.length ?? 0) + (p.textes ?? []).reduce((n, t) => n + t.questions.length, 0), 'question')}, {pluriel(p.vocabulaire?.length ?? 0, 'mot')})</span></span>
            <Bouton genre="discret" onClick={() => agir((e) => { const suite = { ...e, paquets: e.paquets.filter((_, k) => k !== i) }; return nettoyer(suite, catalogueDe(suite)) })}>Retirer</Bouton>
          </li>
        ))}</ul>
      </section>
      <section className="space-y-3">
        <SousTitre>Tout recommencer</SousTitre>
        <Bouton genre="discret" onClick={() => setEffacer(true)}>Effacer ma progression</Bouton>
        {effacer && (
          <Fenetre titre="Tout effacer ?" fermer={() => setEffacer(false)}>
            <p>Réponses, révisions, examens, profil et questions importées seront perdus. Exporte d'abord une sauvegarde si tu hésites.</p>
            <div className="mt-4 grid gap-2"><Bouton onClick={() => { location.hash = '#/'; void toutRemplacer(ETAT_VIDE) }}>Tout effacer</Bouton><Bouton genre="principal" onClick={() => setEffacer(false)}>Annuler</Bouton></div>
          </Fenetre>
        )}
      </section>
    </div>
  )
}
