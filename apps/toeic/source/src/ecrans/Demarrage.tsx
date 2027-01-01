// Le premier lancement : quelques questions, puis l'accueil. Affiché tant qu'aucun profil n'existe.
import { useState } from 'react'
import { Doux, Titre } from '../composants/base'
import { ProfilForm } from '../composants/ProfilForm'
import { Restaurer } from '../composants/Fichiers'
import { jourDe } from '../logique/dates'
import { agir } from '../logique/magasin'
import type { Profil } from '../logique/types'

export function Demarrage() {
  const [depart] = useState<Profil>(() => ({ minutes: 20, jours: [1, 2, 3, 4, 5], diagnostic: 'a-faire', raccourcis: true, rappelListening: jourDe(Date.now()) }))
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <Titre>Réviser le TOEIC</Titre>
      <p>Objectif : 800 sur 990. Réponds à ces questions, et l'appli prépare chaque séance à ta place.</p>
      <ProfilForm profil={depart} bouton="C'est parti" enregistrer={(profil) => agir((e) => ({ ...e, profil }))} />
      <section className="border-t border-trait pt-4">
        <Doux className="mb-2">Tu utilises déjà l'appli sur un autre appareil ? Vérifie que Tailscale est actif ici, puis recharge la page. Tu peux aussi restaurer un fichier de sauvegarde.</Doux>
        <Restaurer />
      </section>
    </div>
  )
}
