// La version de l'appli, en bas de l'accueil. La compare à celle du serveur à chaque ouverture ou retour sur l'appli.
import { useEffect, useState } from 'react'
import { version } from '../../package.json'
import { Bouton } from './base'

/** Le navigateur ouvre la copie qu'il a gardée. version.json n'en fait pas partie : c'est toujours celui du serveur. */
async function versionDuServeur(): Promise<string | null> {
  try {
    return (await (await fetch('version.json', { cache: 'no-store' })).json()).version
  } catch { return null }   // pas de réseau
}

/** Attend que la nouvelle copie remplace l'ancienne, puis recharge la page. */
async function mettreAJour() {
  const copie = await navigator.serviceWorker?.getRegistration()
  if (copie) {
    const remplacee = new Promise((f) => navigator.serviceWorker.addEventListener('controllerchange', f, { once: true }))
    await copie.update().catch(() => {})
    if (copie.installing || copie.waiting) await Promise.race([remplacee, new Promise((f) => setTimeout(f, 15000))])
  }
  location.reload()
}

export function Version() {
  const [serveur, setServeur] = useState<string | null>()   // undefined : pas encore demandé. null : sans réponse
  const [enCours, setEnCours] = useState(false)
  useEffect(() => {
    const comparer = () => { if (document.visibilityState === 'visible') void versionDuServeur().then(setServeur) }
    comparer()
    document.addEventListener('visibilitychange', comparer)
    return () => document.removeEventListener('visibilitychange', comparer)
  }, [])
  const nouvelle = !!serveur && serveur !== version
  return (
    <footer className="text-center text-sm text-doux">
      <p role="status">Version {version}{nouvelle ? `. La version ${serveur} est prête.` : serveur ? ' ✓ à jour' : serveur === null ? ', serveur injoignable' : ''}</p>
      {nouvelle && <Bouton className="mt-2" disabled={enCours} onClick={() => { setEnCours(true); void mettreAJour() }}>{enCours ? 'Mise à jour…' : 'Mettre à jour'}</Bouton>}
    </footer>
  )
}
