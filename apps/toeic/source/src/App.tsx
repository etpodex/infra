// Choisit l'écran d'après l'adresse (après le #), et affiche le menu.
import { useSyncExternalStore } from 'react'
import { Accueil } from './ecrans/Accueil'
import { Bilan } from './ecrans/Bilan'
import { Carnet } from './ecrans/Carnet'
import { Demarrage } from './ecrans/Demarrage'
import { Examen } from './ecrans/Examen'
import { Lecon } from './ecrans/Lecon'
import { Libre } from './ecrans/Libre'
import { Progres } from './ecrans/Progres'
import { Reglages } from './ecrans/Reglages'
import { Serie } from './ecrans/Serie'
import { Bouton, Titre } from './composants/base'
import { charger, continuerSansEnregistrer, useVue } from './logique/magasin'

const MENU = [['', 'Accueil'], ['libre', 'Exercices'], ['examen', 'Examen'], ['carnet', 'Carnet'], ['progres', 'Progrès'], ['reglages', 'Réglages']] as const
const useAdresse = () => useSyncExternalStore((f) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, () => location.hash)

export function App() {
  const { etat, pret, panne, illisible } = useVue()
  const [, ecran = '', id = ''] = useAdresse().split('/')
  if (!pret) return <p className="p-6" role="status">Chargement…</p>
  if (illisible) {
    return (
      <main className="mx-auto max-w-xl space-y-4 p-4">
        <Titre>Progression illisible</Titre>
        <p>Le navigateur n'a pas donné accès à ta progression. Rien n'a été effacé. En navigation privée, c'est normal.</p>
        <Bouton genre="principal" className="w-full" onClick={() => void charger()}>Réessayer</Bouton>
        <Bouton genre="discret" className="w-full" onClick={continuerSansEnregistrer}>Continuer sans enregistrer</Bouton>
      </main>
    )
  }
  const enSerie = ecran === 'serie'
  return (
    <div className="lg:flex">
      {etat.profil && !enSerie && <Menu ecran={ecran} />}
      <main className={`mx-auto w-full flex-1 px-4 pt-[calc(1rem+env(safe-area-inset-top))] ${enSerie ? 'pb-6' : 'max-w-3xl pb-28 lg:py-8'}`}>
        {panne && <p role="alert" className="mb-4 rounded-xl border border-alerte bg-fond-alerte p-4">{panne}</p>}
        {!etat.profil ? <Demarrage />
          : enSerie ? <Serie key={id} id={id} />
          : ecran === 'bilan' ? <Bilan key={id} id={id} />
          : ecran === 'lecon' ? <Lecon competence={id} />
          : ecran === 'libre' ? <Libre />
          : ecran === 'examen' ? <Examen />
          : ecran === 'carnet' ? <Carnet />
          : ecran === 'progres' ? <Progres />
          : ecran === 'reglages' ? <Reglages />
          : <Accueil />}
      </main>
    </div>
  )
}

/** En bas sur téléphone, à gauche sur ordinateur. */
function Menu({ ecran }: { ecran: string }) {
  return (
    <nav aria-label="Menu" className="fixed inset-x-0 bottom-0 z-20 border-t border-trait bg-carte pb-[env(safe-area-inset-bottom)] lg:sticky lg:top-0 lg:h-dvh lg:w-52 lg:border-t-0 lg:border-r lg:p-4">
      <ul className="grid grid-cols-6 lg:grid-cols-1 lg:gap-1">
        {MENU.map(([adresse, nom]) => {
          const ici = ecran === adresse || (adresse === 'libre' && ecran === 'lecon')
          return (
            <li key={nom}>
              <a href={`#/${adresse}`} aria-current={ici ? 'page' : undefined}
                className={`flex min-h-14 items-center justify-center border-t-3 px-0.5 text-center text-[.6875rem] leading-tight min-[26rem]:text-xs lg:min-h-11 lg:justify-start lg:rounded-lg lg:border-t-0 lg:border-l-3 lg:px-3 lg:text-base ${ici ? 'border-accent font-bold text-accent' : 'border-transparent text-doux'}`}>{nom}</a>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
