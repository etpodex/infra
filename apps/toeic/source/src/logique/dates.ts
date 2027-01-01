// Calculs sur les jours. Les jours sont comptés en UTC pour ignorer les changements d'heure.
import type { Jour } from './types'

const JOUR_MS = 86_400_000
const enUTC = (j: Jour) => Date.parse(`${j}T00:00:00Z`)

/** Le jour affiché sur l'horloge de l'appareil à cet instant. */
export function jourDe(instant: number): Jour {
  const d = new Date(instant)
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-')
}
export const ajouter = (j: Jour, n: number): Jour => new Date(enUTC(j) + n * JOUR_MS).toISOString().slice(0, 10)
export const ecart = (de: Jour, a: Jour) => Math.round((enUTC(a) - enUTC(de)) / JOUR_MS)
/** 1 = lundi, 7 = dimanche. */
export const numeroDeJour = (j: Jour) => new Date(enUTC(j)).getUTCDay() || 7
export const lundiDe = (j: Jour) => ajouter(j, 1 - numeroDeJour(j))
export const estJour = (x: unknown): x is Jour => {
  if (typeof x !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false
  const t = enUTC(x)
  return !Number.isNaN(t) && new Date(t).toISOString().slice(0, 10) === x   // refuse le 31 février
}
export const enFrancais = (j: Jour, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long' }) =>
  new Date(enUTC(j)).toLocaleDateString('fr-FR', { ...options, timeZone: 'UTC' })
export const duree = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000))
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')}`
}
export const chrono = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
