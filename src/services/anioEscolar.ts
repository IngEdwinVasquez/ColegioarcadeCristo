export const ANIOS_ESCOLARES = ['2024-2025', '2025-2026', '2026-2027', '2027-2028', '2028-2029', '2029-2030']
export const ANIO_VIGENTE_DEFAULT = '2026-2027'
export const ANIO_VIGENTE_EVENT = 'arca:anio-vigente-cambiado'
const STORAGE_KEY = 'arca_anio_vigente_v2'

export function getAnioVigente(): string {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY)
    if (value) return value
  } catch {
    /* sin almacenamiento local */
  }
  return ANIO_VIGENTE_DEFAULT
}

export function setAnioVigente(year: string): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, year)
  } catch {
    /* sin almacenamiento local */
  }
  window.dispatchEvent(new CustomEvent(ANIO_VIGENTE_EVENT, { detail: year }))
}
