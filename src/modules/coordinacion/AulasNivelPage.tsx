import { AulasViewManagement } from '../aulas/aulas'
import { useCoordinationLevel } from './useCoordinationLevel'

/** Aulas del nivel de coordinación (Inicial / Primaria / Secundaria). */
export function AulasNivelPage() {
  const { level, baseLevel } = useCoordinationLevel()
  const nivel = baseLevel ?? (level || 'Primaria')
  return (
    <div>
      <AulasViewManagement
        base="/coordinacion/aulas"
        scope={{ kind: 'todos', level: nivel }}
        pageTitle={`Aulas de ${nivel}`}
        subtitle={`Aulas del nivel ${nivel} con sus asignaturas y aulas de Teams.`}
      />
    </div>
  )
}
