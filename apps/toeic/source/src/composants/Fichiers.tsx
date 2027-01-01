// Import et export de fichiers : sauvegarde de la progression et nouveaux contenus.
import { useRef, useState, type ReactNode } from 'react'
import { jourDe } from '../logique/dates'
import { agir, BASE, toutRemplacer, useEtat } from '../logique/magasin'
import { ecrireSauvegarde, lirePaquet, lireSauvegarde, sansDoublons, TAILLE_MAX } from '../logique/valider'
import type { Etat } from '../logique/types'
import { Bouton, Fenetre, pluriel } from './base'

function BoutonFichier({ children, lire }: { children: ReactNode; lire: (json: string) => void | Promise<void> }) {
  const champ = useRef<HTMLInputElement>(null)
  return (
    <>
      <Bouton onClick={() => champ.current!.click()}>{children}</Bouton>
      <input ref={champ} type="file" accept=".json,application/json" hidden onChange={async (e) => {
        const f = e.target.files?.[0]
        e.target.value = ''   // permet de choisir deux fois le même fichier
        if (f) await lire(f.size > TAILLE_MAX ? '' : await f.text())
      }} />
    </>
  )
}
const Message = ({ children }: { children: string }) => <p role="status" className="mt-2 empty:hidden">{children}</p>

export function Exporter() {
  const etat = useEtat()
  return (
    <Bouton onClick={() => {
      const url = URL.createObjectURL(new Blob([ecrireSauvegarde(etat, Date.now())], { type: 'application/json' }))
      const a = document.createElement('a')
      a.href = url
      a.download = `toeic-sauvegarde-${jourDe(Date.now())}.json`
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    }}>Exporter ma sauvegarde</Bouton>
  )
}

export function Restaurer() {
  const actuel = useEtat()
  const [message, setMessage] = useState('')
  const [lue, setLue] = useState<Etat | null>(null)
  async function appliquer(etat: Etat) {
    setLue(null)
    await toutRemplacer(etat)
    setMessage(`Sauvegarde restaurée : ${pluriel(etat.journal.length, 'réponse')}.`)
  }
  return (
    <div>
      <BoutonFichier lire={(json) => {
        const v = lireSauvegarde(json)
        if (!v.ok) return setMessage(`Restauration refusée. ${v.erreur}`)
        setMessage('')
        // Rien à perdre : pas de question inutile.
        if (actuel.journal.length + actuel.enCours.length + actuel.paquets.length === 0) return appliquer(v.valeur)
        setLue(v.valeur)
      }}>Restaurer une sauvegarde</BoutonFichier>
      <Message>{message}</Message>
      {lue && (
        <Fenetre titre="Remplacer ta progression ?" fermer={() => setLue(null)}>
          <p>La sauvegarde contient {pluriel(lue.journal.length, 'réponse')}. Elle remplacera les {actuel.journal.length} actuelles, sur tous tes appareils.</p>
          <div className="mt-4 grid gap-2"><Bouton genre="principal" onClick={() => appliquer(lue)}>Remplacer</Bouton><Bouton genre="discret" onClick={() => setLue(null)}>Annuler</Bouton></div>
        </Fenetre>
      )}
    </div>
  )
}

export function ImporterContenu() {
  const etat = useEtat()
  const [message, setMessage] = useState('')
  return (
    <div>
      <BoutonFichier lire={(json) => {
        const v = lirePaquet(json)
        if (!v.ok) return setMessage(`Import refusé. ${v.erreur}`)
        const { paquet, doublons } = sansDoublons(v.valeur, [...BASE, ...etat.paquets])
        const textes = paquet.textes!
        const n = paquet.questions!.length + textes.reduce((t, x) => t + x.questions.length, 0)
        const mots = paquet.vocabulaire!.length
        const rejet = doublons.length ? ` Doublons rejetés : ${doublons.slice(0, 10).join(', ')}${doublons.length > 10 ? `, et ${doublons.length - 10} autres` : ''}.` : ''
        if (n + mots === 0) return setMessage(`Rien à ajouter.${rejet}`)
        agir((e) => ({ ...e, paquets: [...e.paquets, paquet] }))
        setMessage(`Ajouté : ${pluriel(n, 'question')} et ${pluriel(mots, 'mot')}.${rejet}`)
      }}>Importer des questions</BoutonFichier>
      <Message>{message}</Message>
    </div>
  )
}
