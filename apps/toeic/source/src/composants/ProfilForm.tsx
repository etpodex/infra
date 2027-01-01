// Le formulaire du profil, utilisé au premier lancement et dans les réglages.
import { useState, type FormEvent, type ReactNode } from 'react'
import { estJour, jourDe } from '../logique/dates'
import type { Profil } from '../logique/types'
import { Bouton, CHAMP, Choix } from './base'

const JOURS = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim']
const note = (t: string) => { const n = Number(t); return t.trim() !== '' && Number.isInteger(n) && n >= 5 && n <= 495 ? n : undefined }

export function ProfilForm({ profil, bouton, enregistrer, children }: { profil: Profil; bouton: string; enregistrer: (p: Profil) => void; children?: ReactNode }) {
  const [date, setDate] = useState(profil.dateExamen ?? '')
  const [reading, setReading] = useState(String(profil.ancienReading ?? ''))
  const [listening, setListening] = useState(String(profil.listening?.score ?? ''))
  const [minutes, setMinutes] = useState(profil.minutes)
  const [jours, setJours] = useState(profil.jours)
  const [raccourcis, setRaccourcis] = useState(profil.raccourcis)
  const [erreur, setErreur] = useState('')

  function envoyer(e: FormEvent) {
    e.preventDefault()
    if (jours.length === 0) return setErreur('Choisis au moins un jour.')
    if ((reading.trim() && !note(reading)) || (listening.trim() && !note(listening))) return setErreur('Un score va de 5 à 495. Laisse le champ vide si tu ne le connais pas.')
    if (date && !estJour(date)) return setErreur('La date de l\'examen n\'est pas valide.')
    setErreur('')
    const { dateExamen: _, ancienReading: __, listening: ancien, ...reste } = profil
    const l = note(listening)
    enregistrer({
      ...reste, minutes, jours: [...jours].sort(), raccourcis,
      ...(date ? { dateExamen: date } : {}), ...(note(reading) ? { ancienReading: note(reading) } : {}),
      ...(l ? { listening: l === ancien?.score ? ancien : { score: l, date: jourDe(Date.now()) } } : {}),
    })
  }
  return (
    <form onSubmit={envoyer} className="space-y-6" noValidate>
      <Choix nom="minutes" legende="Combien de temps par jour ?" valeurs={[[10, '10 min'], [20, '20 min'], [40, '40 min']] as const} valeur={minutes} changer={setMinutes} />
      <fieldset>
        <legend className="mb-2 font-semibold">Quels jours ? Leur nombre devient ton objectif de la semaine.</legend>
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-7">
          {JOURS.map((nom, i) => (
            <label key={nom} className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-bord bg-carte has-checked:border-accent has-checked:bg-fond-accent has-checked:font-semibold">
              <input type="checkbox" className="size-4 accent-accent" checked={jours.includes(i + 1)} onChange={() => setJours(jours.includes(i + 1) ? jours.filter((j) => j !== i + 1) : [...jours, i + 1])} />{nom}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block font-semibold">Date de l'examen <span className="font-normal text-doux">(facultatif)</span>
        <input type="date" max="2099-12-31" className={CHAMP} value={date} onChange={(e) => setDate(e.target.value)} /></label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block font-semibold">Dernier score Reading <span className="font-normal text-doux">(facultatif)</span>
          <input inputMode="numeric" className={CHAMP} placeholder="5 à 495" value={reading} onChange={(e) => setReading(e.target.value)} /></label>
        <label className="block font-semibold">Dernier score Listening <span className="font-normal text-doux">(facultatif)</span>
          <input inputMode="numeric" className={CHAMP} placeholder="5 à 495" value={listening} onChange={(e) => setListening(e.target.value)} /></label>
      </div>
      <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5 accent-accent" checked={raccourcis} onChange={(e) => setRaccourcis(e.target.checked)} />Répondre au clavier avec A, B, C, D</label>
      {children}
      <p role="alert" className="font-semibold text-alerte empty:hidden">{erreur}</p>
      <Bouton type="submit" genre="principal" className="w-full">{bouton}</Bouton>
    </form>
  )
}
