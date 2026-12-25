import { useEffect, useState } from 'react'
import { ANIO_VIGENTE_EVENT, getAnioVigente, setAnioVigente } from '../services/anioEscolar'

export function useAnioVigente(): [string, (year: string) => void] {
  const [anio, setAnio] = useState<string>(() => getAnioVigente())

  useEffect(() => {
    const sync = () => setAnio(getAnioVigente())
    window.addEventListener(ANIO_VIGENTE_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(ANIO_VIGENTE_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  const cambiar = (year: string) => {
    setAnioVigente(year)
    setAnio(year)
  }

  return [anio, cambiar]
}
