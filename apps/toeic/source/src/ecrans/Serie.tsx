// L'écran où l'on répond : séance du jour, entraînement, diagnostic et examens.
// En entraînement, la correction arrive après chaque réponse. En test, seulement à la fin.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Barre, Bouton, Doux, Fenetre, pluriel } from '../composants/base'
import { Documents, type Trou } from '../composants/Document'
import { Correction, Enonce, QuatreChoix } from '../composants/Question'
import { allerA, basculerDrapeau, compterTemps, noterCause, repondre, terminer } from '../logique/actions'
import { trouver, type Affichee } from '../logique/catalogue'
import { SECONDES } from '../logique/composer'
import { chrono } from '../logique/dates'
import { agir, catalogueDe, useEtat } from '../logique/magasin'
import { estTest, type Etat, type Seance } from '../logique/types'

const bonnesReponses = (etat: Etat, s: Seance) => s.questions.map((id) => trouver(catalogueDe(etat), id, s)?.reponse ?? -1)
/** Ferme la séance et montre son bilan. « replace » : le bouton retour ne ramène pas à une séance finie. */
export function cloturer(s: Seance) {
  agir((e, c) => terminer(e, c, s.id, bonnesReponses(e, s), Date.now()))
  location.replace(`#/bilan/${s.id}`)
}

export function Serie({ id }: { id: string }) {
  const etat = useEtat()
  const seance = etat.enCours.find((s) => s.id === id)
  useEffect(() => { if (!seance) location.replace(etat.resultats.some((r) => r.id === id) ? `#/bilan/${id}` : '#/') }, [seance, id, etat.resultats])
  return seance ? <EnCours s={seance} etat={etat} /> : null
}

function EnCours({ s, etat }: { s: Seance; etat: Etat }) {
  const test = estTest(s.type)
  const affichees = useMemo(() => s.questions.map((x) => trouver(catalogueDe(etat), x, s)!), [s.questions, s.choixMots, s.id, etat.paquets])
  const q = affichees[s.i]!
  const reponse = s.reponses[s.i]!
  const corrige = !test && reponse !== null
  const derniere = s.i === s.questions.length - 1
  const etape = s.etapes.find((e) => s.i >= e.debut && s.i < e.fin)!
  const [fenetre, setFenetre] = useState<'plan' | 'fin' | null>(null)
  const titre = useRef<HTMLParagraphElement>(null)

  // ---------- Le temps passé sur la question ----------
  const depart = useRef(performance.now())
  const [, battre] = useState(0)
  const ecoule = () => (corrige || document.hidden ? 0 : performance.now() - depart.current)
  const releve = () => { const ms = ecoule(); depart.current = performance.now(); return ms }
  useEffect(() => {
    depart.current = performance.now()
    titre.current?.focus({ preventScroll: true })
    scrollTo(0, 0)
  }, [s.i])
  useEffect(() => {
    const visible = () => {
      // Appli cachée ou fermée : le temps déjà passé est enregistré, et l'attente ne compte pas.
      if (document.hidden) { const ms = performance.now() - depart.current; if (!corrige) agir((e) => compterTemps(e, s.id, s.i, ms)) }
      depart.current = performance.now()
    }
    document.addEventListener('visibilitychange', visible)
    return () => document.removeEventListener('visibilitychange', visible)
  }, [s.id, s.i, corrige])
  useEffect(() => {
    const t = setInterval(() => {
      battre((n) => n + 1)
      if (s.limite !== undefined && Date.now() >= s.limite) cloturer(s)
    }, 500)
    return () => clearInterval(t)
  }, [s])

  // ---------- Les actions ----------
  const choisir = (i: number) => { if (!corrige) { const ms = releve(); agir((e, c) => repondre(e, c, s.id, s.i, i, q.reponse, ms, Date.now())) } }
  const aller = (i: number) => { const ms = releve(); agir((e) => allerA(compterTemps(e, s.id, s.i, ms), s.id, i, Date.now())); setFenetre(null) }
  const suivant = () => {
    if (!derniere) aller(s.i + 1)
    else if (test) setFenetre('fin')
    else cloturer(s)
  }
  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || fenetre || !etat.profil?.raccourcis) return
      const i = 'abcd'.indexOf(e.key.toLowerCase())
      if (e.key.length === 1 && i >= 0) { choisir(i); return }
      // Entrée garde son rôle normal sur un bouton, sauf sur un choix déjà corrigé.
      const sur = document.activeElement
      const libre = !(sur instanceof HTMLButtonElement || sur instanceof HTMLAnchorElement) || sur.getAttribute('aria-disabled') === 'true'
      if (e.key === 'Enter' && libre && (corrige || (test && reponse !== null))) { e.preventDefault(); suivant() }
    }
    addEventListener('keydown', touche)
    return () => removeEventListener('keydown', touche)
  })

  const ligne = etat.journal.find((r) => r.id === `${s.id}-${s.i}`)
  const trous: Trou[] = q.part === 6 ? q.document!.questions.map((x) => {
    const place = s.questions.indexOf(x.id)
    const donnee = place >= 0 ? s.reponses[place]! : null
    // Un trou hors de la séance est déjà rempli, pour que le texte se lise normalement.
    const mot = place < 0 ? x.choix[x.reponse]! : donnee === null ? null : x.choix[test ? donnee : x.reponse]!
    return { mot, actuel: x.id === q.id }
  }) : []
  const vides = s.reponses.filter((r) => r === null).length

  return (
    <div className={q.document ? 'mx-auto max-w-6xl' : 'mx-auto max-w-2xl'}>
      <header className="mb-3">
        <div className="flex flex-wrap items-center justify-between gap-x-4">
          <a href="#/" className="inline-flex min-h-11 items-center font-semibold text-accent">← {test && s.limite ? 'Sortir (le temps continue)' : 'Mettre en pause'}</a>
          <span className="text-[.9375rem] text-doux">{etape.titre}, question {s.i + 1} sur {s.questions.length}</span>
          <Temps s={s} affichees={affichees} ecoule={ecoule()} etape={etape} />
        </div>
        <Barre part={(test ? s.questions.length - vides : s.i) / s.questions.length} />
      </header>

      <div className={q.document ? 'lg:grid lg:grid-cols-2 lg:items-start lg:gap-8' : ''}>
        {q.document && <Documents key={q.document.id} texte={q.document} trous={trous} traduisible={corrige} />}
        <div className="space-y-4 py-4 lg:py-0">
          <div ref={titre} tabIndex={-1} className="outline-none"><Enonce q={q} reponse={reponse} corrige={corrige} id="enonce" /></div>
          <div role="group" aria-labelledby="enonce"><QuatreChoix q={q} reponse={reponse} corrige={corrige} choisir={choisir} /></div>
          {/* Toujours présent : un lecteur d'écran n'annonce que ce qui change dans une zone déjà là. */}
          <div role="status">{corrige && <Correction key={q.id} q={q} juste={reponse === q.reponse} cause={ligne?.cause} noter={(c) => agir((e) => noterCause(e, `${s.id}-${s.i}`, c))} />}</div>
          {test && (
            <div className="flex gap-2">
              <Bouton className="flex-1" aria-pressed={s.drapeaux.includes(s.i)} onClick={() => agir((e) => basculerDrapeau(e, s.id, s.i, Date.now()))}>{s.drapeaux.includes(s.i) ? '⚑ Marquée à revoir' : '⚐ À revoir'}</Bouton>
              <Bouton className="flex-1" onClick={() => setFenetre('plan')}>Toutes les questions</Bouton>
            </div>
          )}
          <div className="flex gap-2">
            {test && s.i > 0 && <Bouton className="flex-1" onClick={() => aller(s.i - 1)}>Précédente</Bouton>}
            {(test || corrige) && <Bouton genre="principal" className="flex-1" onClick={suivant}>{!derniere ? 'Suivante' : test ? 'Terminer' : 'Voir mon bilan'}</Bouton>}
          </div>
        </div>
      </div>

      {fenetre === 'plan' && <Plan s={s} affichees={affichees} aller={aller} fermer={() => setFenetre(null)} finir={() => setFenetre('fin')} />}
      {fenetre === 'fin' && (
        <Fenetre titre="Terminer maintenant ?" fermer={() => setFenetre(null)}>
          <p>{vides ? `Il reste ${pluriel(vides, 'question')} sans réponse. Une erreur ne retire aucun point : réponds partout, même au hasard.` : 'Tu as répondu à toutes les questions.'}</p>
          {s.drapeaux.length > 0 && <p className="mt-2">{pluriel(s.drapeaux.length, 'question')} à revoir.</p>}
          <div className="mt-4 grid gap-2">
            {vides > 0 && <Bouton genre="principal" onClick={() => aller(s.reponses.indexOf(null))}>Aller à la première vide</Bouton>}
            <Bouton genre={vides ? 'second' : 'principal'} onClick={() => cloturer(s)}>Terminer et voir mon résultat</Bouton>
            <Bouton genre="discret" onClick={() => setFenetre(null)}>Continuer le test</Bouton>
          </div>
        </Fenetre>
      )}
    </div>
  )
}

/** Examen : temps restant et repère de la partie. Mini-série : temps conseillé restant, sans couper. */
function Temps({ s, affichees, ecoule, etape }: { s: Seance; affichees: Affichee[]; ecoule: number; etape: Seance['etapes'][number] }) {
  if (s.limite !== undefined) {
    const reste = s.limite - Date.now()
    const prevu = affichees.slice(0, etape.fin).reduce((n, q) => n + SECONDES[q.part || 5], 0) * 1000
    const repere = s.limite - s.debut - prevu
    return (
      <span className="text-right">
        <span className="font-bold tabular-nums"><span className="sr-only">Temps restant : </span>⏱ {chrono(reste)}</span>
        <span className="block text-sm text-doux">{etape.titre} : finis avant {chrono(repere)}</span>
        <span role="status" className="sr-only">{reste < 300_000 ? 'Il reste moins de 5 minutes.' : ''}</span>
      </span>
    )
  }
  if (etape.secondes === undefined) return null
  const utilise = s.ms.slice(etape.debut, etape.fin).reduce((a, b) => a + b, 0) + ecoule
  const reste = etape.secondes * 1000 - utilise
  return <span className="font-bold tabular-nums">⏱ {reste >= 0 ? chrono(reste) : 'Temps conseillé dépassé'}</span>
}

function Plan({ s, affichees, aller, fermer, finir }: { s: Seance; affichees: Affichee[]; aller: (i: number) => void; fermer: () => void; finir: () => void }) {
  return (
    <Fenetre titre="Toutes les questions" fermer={fermer}>
      <Doux>● répondue, ○ vide, ⚑ à revoir</Doux>
      {s.etapes.map((e) => (
        <section key={e.debut} className="mt-4">
          <h3 className="mb-2 font-semibold">{e.titre}</h3>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(3rem,1fr))] gap-1.5">
            {affichees.slice(e.debut, e.fin).map((_, k) => {
              const i = e.debut + k
              const faite = s.reponses[i] !== null
              const marquee = s.drapeaux.includes(i)
              return (
                <button key={i} type="button" onClick={() => aller(i)} aria-current={i === s.i ? 'step' : undefined}
                  aria-label={`Question ${i + 1}, ${faite ? 'répondue' : 'vide'}${marquee ? ', à revoir' : ''}`}
                  className={`min-h-12 rounded-lg border text-sm leading-tight ${faite ? 'border-accent bg-fond-accent' : 'border-bord bg-carte'} ${i === s.i ? 'font-bold inset-ring-2 inset-ring-accent' : ''}`}>
                  {i + 1}<span aria-hidden className="block text-xs">{faite ? '●' : '○'}{marquee ? '⚑' : ''}</span>
                </button>
              )
            })}
          </div>
        </section>
      ))}
      <div className="mt-5 grid gap-2"><Bouton onClick={finir}>Terminer le test</Bouton><Bouton genre="discret" onClick={fermer}>Fermer</Bouton></div>
    </Fenetre>
  )
}
