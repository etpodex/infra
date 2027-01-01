// Le point de départ : charge la progression, puis affiche l'appli. Lancé à chaque ouverture de la page.
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { charger, rafraichir } from './logique/magasin'
import './style.css'

void charger()
void navigator.storage?.persist?.()   // demande au navigateur de ne pas effacer la progression
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void rafraichir() })
createRoot(document.getElementById('racine')!).render(<StrictMode><App /></StrictMode>)
