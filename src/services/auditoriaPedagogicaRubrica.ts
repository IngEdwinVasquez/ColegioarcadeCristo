import type {
  AuditoriaCoordinacionConfig,
  DimensionClave,
  EvidenciaPedagogica,
  NivelDesempenoRubrica,
  PuntajeCoordinador,
  PuntajeDimension,
  RubricaCriterio,
  RubricaDimension,
} from '../types/auditoriaCoordinacion'

export const DIMENSIONES_PEDAGOGICAS: Array<{ clave: DimensionClave; nombre: string; descripcion: string }> = [
  { clave: 'D1', nombre: 'D1. Planificación', descripcion: 'Diagnóstico, plan de acompañamiento anual, mensual y semanal, participación en PEC, POA y Plan de Mejora.' },
  { clave: 'D2', nombre: 'D2. Acompañamiento', descripcion: 'Observaciones de clase, asesorías individuales y colectivas, retroalimentación, acuerdos y seguimiento, grupos pedagógicos.' },
  { clave: 'D3', nombre: 'D3. Currículo y evaluación', descripcion: 'Revisión de planificaciones docentes, instrumentos, registros, cuadernos y portafolios, adaptaciones curriculares.' },
  { clave: 'D4', nombre: 'D4. Mejora y resultados', descripcion: 'Planes de mejora, resultados de aprendizaje, formación docente, innovación y cumplimiento de acuerdos.' },
]

export const DIMENSION_NOMBRE: Record<DimensionClave | 'Transversal', string> = {
  D1: 'D1. Planificación',
  D2: 'D2. Acompañamiento',
  D3: 'D3. Currículo y evaluación',
  D4: 'D4. Mejora y resultados',
  Transversal: 'Área transversal (sin puntaje)',
}

export const TIPOS_TRANSVERSALES = [
  'Liderazgo y manejo de conflictos',
  'Familias y comunidad',
  'Convivencia',
  'Autoevaluación del coordinador',
] as const

export const NIVELES_DESEMPENO_DEFECTO: NivelDesempenoRubrica[] = [
  { nivel: 0, nombre: 'Sin evidencia', descriptor: 'No se presenta evidencia validada del criterio.', porcentaje: 0 },
  { nivel: 1, nombre: 'Incipiente', descriptor: 'Evidencia mínima o parcial; requiere acompañamiento cercano.', porcentaje: 25 },
  { nivel: 2, nombre: 'En desarrollo', descriptor: 'Evidencia presente con oportunidades claras de mejora.', porcentaje: 50 },
  { nivel: 3, nombre: 'Adecuado', descriptor: 'Evidencia suficiente y alineada al criterio.', porcentaje: 75 },
  { nivel: 4, nombre: 'Destacado', descriptor: 'Evidencia completa, sistemática y con impacto comprobado.', porcentaje: 100 },
]

export const RUBRICA_DEFECTO: RubricaDimension[] = [
  {
    dimension: 'D1',
    nombre: 'D1. Planificación',
    descripcion: DIMENSIONES_PEDAGOGICAS[0].descripcion,
    pesoMaximo: 25,
    criterios: [
      { id: 'd1-diagnostico', nombre: 'Diagnóstico', descripcion: 'Diagnóstico de necesidades y fortalezas del acompañamiento pedagógico.', peso: 5 },
      { id: 'd1-plan-anual', nombre: 'Plan de acompañamiento anual', descripcion: 'Plan anual con metas, docentes, cronograma y seguimiento.', peso: 5 },
      { id: 'd1-plan-mensual-semanal', nombre: 'Plan mensual y semanal', descripcion: 'Programación mensual y semanal articulada al plan anual.', peso: 5 },
      { id: 'd1-pec', nombre: 'Participación en PEC', descripcion: 'Aportes y participación en el Proyecto Educativo de Centro.', peso: 3 },
      { id: 'd1-poa', nombre: 'Participación en POA', descripcion: 'Aportes y participación en el Plan Operativo Anual.', peso: 4 },
      { id: 'd1-plan-mejora', nombre: 'Plan de Mejora', descripcion: 'Participación en el Plan de Mejora institucional.', peso: 3 },
    ],
  },
  {
    dimension: 'D2',
    nombre: 'D2. Acompañamiento',
    descripcion: DIMENSIONES_PEDAGOGICAS[1].descripcion,
    pesoMaximo: 25,
    criterios: [
      { id: 'd2-observaciones', nombre: 'Observaciones de clase', descripcion: 'Observaciones realizadas con ficha y evidencias.', peso: 7 },
      { id: 'd2-asesorias', nombre: 'Asesorías individuales y colectivas', descripcion: 'Asesorías documentadas a docentes y grupos.', peso: 5 },
      { id: 'd2-retroalimentacion', nombre: 'Retroalimentación', descripcion: 'Retroalimentación oportuna y pertinente al docente.', peso: 5 },
      { id: 'd2-acuerdos', nombre: 'Acuerdos y seguimiento', descripcion: 'Acuerdos con responsable, fecha y seguimiento.', peso: 4 },
      { id: 'd2-grupos', nombre: 'Grupos pedagógicos', descripcion: 'Participación y acompañamiento en grupos pedagógicos.', peso: 4 },
    ],
  },
  {
    dimension: 'D3',
    nombre: 'D3. Currículo y evaluación',
    descripcion: DIMENSIONES_PEDAGOGICAS[2].descripcion,
    pesoMaximo: 25,
    criterios: [
      { id: 'd3-planificaciones', nombre: 'Revisión de planificaciones', descripcion: 'Revisión y retroalimentación de planificaciones docentes.', peso: 6 },
      { id: 'd3-instrumentos', nombre: 'Revisión de instrumentos', descripcion: 'Revisión de instrumentos de evaluación.', peso: 5 },
      { id: 'd3-registros', nombre: 'Registros, cuadernos y portafolios', descripcion: 'Revisión de registros y evidencias de aprendizaje.', peso: 6 },
      { id: 'd3-adaptaciones', nombre: 'Adaptaciones curriculares', descripcion: 'Acompañamiento a adaptaciones y atención a la diversidad.', peso: 4 },
      { id: 'd3-evaluacion', nombre: 'Seguimiento curricular y evaluación', descripcion: 'Seguimiento a la evaluación de los aprendizajes.', peso: 4 },
    ],
  },
  {
    dimension: 'D4',
    nombre: 'D4. Mejora y resultados',
    descripcion: DIMENSIONES_PEDAGOGICAS[3].descripcion,
    pesoMaximo: 25,
    criterios: [
      { id: 'd4-plan-mejora', nombre: 'Planes de mejora', descripcion: 'Planes de mejora elaborados y monitoreados.', peso: 6 },
      { id: 'd4-resultados', nombre: 'Resultados de aprendizaje', descripcion: 'Análisis y uso de resultados de aprendizaje.', peso: 6 },
      { id: 'd4-formacion', nombre: 'Formación docente', descripcion: 'Acciones de formación y desarrollo profesional.', peso: 5 },
      { id: 'd4-innovacion', nombre: 'Innovación', descripcion: 'Prácticas innovadoras y uso de recursos.', peso: 4 },
      { id: 'd4-acuerdos', nombre: 'Cumplimiento de acuerdos', descripcion: 'Seguimiento al cumplimiento de acuerdos.', peso: 4 },
    ],
  },
]

export function configuracionPorDefecto(anioVigente = '2026-2027'): AuditoriaCoordinacionConfig {
  return {
    id: 'config-general',
    anioVigente,
    rubrica: RUBRICA_DEFECTO,
    nivelesDesempeno: NIVELES_DESEMPENO_DEFECTO,
    actualizadoEn: new Date().toISOString(),
  }
}

export function normalizarRubrica(config?: AuditoriaCoordinacionConfig | null): RubricaDimension[] {
  if (!config?.rubrica?.length) return RUBRICA_DEFECTO
  return config.rubrica
}

export function evidenciaValidada(e: EvidenciaPedagogica): boolean {
  return e.estado === 'Validado' && e.dimension !== 'Transversal'
}

function evidenciaFuente(e: EvidenciaPedagogica): string {
  return e.ref || e.webUrl || e.fileName || e.id
}

/** Calcula los puntajes de un coordinador usando solo evidencias validadas y la rúbrica activa. */
export function calcularPuntajesCoordinador(
  coordinadorId: string,
  coordinadorName: string,
  evidencias: EvidenciaPedagogica[],
  rubrica: RubricaDimension[],
  niveles: NivelDesempenoRubrica[] = NIVELES_DESEMPENO_DEFECTO,
): PuntajeCoordinador {
  const delCoord = evidencias.filter((e) => e.coordinadorId === coordinadorId && evidenciaValidada(e))
  const porcentajeNivel = new Map<number, number>()
  for (const n of niveles) porcentajeNivel.set(n.nivel, Math.max(0, Math.min(100, n.porcentaje)) / 100)

  const dimensiones: PuntajeDimension[] = rubrica.map((dim) => {
    const evidenciasDim = delCoord.filter((e) => e.dimension === dim.dimension)
    const criterios = dim.criterios.map((crit) => {
      const evidenciasCrit = evidenciasDim.filter((e) => e.criterioId === crit.id)
      const conNivel = evidenciasCrit
        .map((e) => ({
          evidencia: e,
          nivel: typeof e.nivelDesempeno === 'number' ? Number(e.nivelDesempeno) : undefined,
        }))
        .filter((x): x is { evidencia: EvidenciaPedagogica; nivel: number } => typeof x.nivel === 'number')
      if (!evidenciasCrit.length) {
        return { criterioId: crit.id, puntaje: 0, evidenciaIds: [], nivel: null }
      }
      const mejor = conNivel.slice().sort((a, b) => b.nivel - a.nivel)[0]
      const porcentaje = mejor ? (porcentajeNivel.get(mejor.nivel) ?? Math.max(0, Math.min(100, mejor.nivel * 25)) / 100) : 0.5
      return {
        criterioId: crit.id,
        puntaje: Number((crit.peso * porcentaje).toFixed(2)),
        evidenciaIds: evidenciasCrit.map((e) => e.id),
        nivel: mejor?.nivel ?? null,
      }
    })
    const conDatos = evidenciasDim.length > 0
    const suma = criterios.reduce((acc, c) => acc + c.puntaje, 0)
    return {
      dimension: dim.dimension,
      puntaje: conDatos ? Math.min(dim.pesoMaximo, Number(suma.toFixed(1))) : null,
      criterios,
    }
  })

  const dimensionesConDatos = dimensiones.filter((d) => d.puntaje != null).length
  const total = dimensionesConDatos === rubrica.length
    ? Number(dimensiones.reduce((acc, d) => acc + (d.puntaje ?? 0), 0).toFixed(1))
    : null

  return { coordinadorId, coordinadorName, dimensiones, total, dimensionesConDatos }
}

export function calcularPuntajesTodos(
  evidencias: EvidenciaPedagogica[],
  rubrica: RubricaDimension[],
  niveles: NivelDesempenoRubrica[] = NIVELES_DESEMPENO_DEFECTO,
): PuntajeCoordinador[] {
  const mapa = new Map<string, string>()
  for (const e of evidencias) {
    if (!e.coordinadorId) continue
    mapa.set(e.coordinadorId, e.coordinadorName || e.coordinadorId)
  }
  return [...mapa.entries()]
    .map(([id, name]) => calcularPuntajesCoordinador(id, name, evidencias, rubrica, niveles))
    .sort((a, b) => (b.total ?? -1) - (a.total ?? -1) || a.coordinadorName.localeCompare(b.coordinadorName, 'es'))
}

export function puntajeVisible(valor: number | null | undefined): string {
  return valor == null ? 'Sin datos' : `${valor}`
}

export function promedioDimension(puntajes: PuntajeCoordinador[], dimension: DimensionClave): number | null {
  const valores = puntajes.map((p) => p.dimensiones.find((d) => d.dimension === dimension)?.puntaje).filter((v): v is number => v != null)
  if (!valores.length) return null
  return Number((valores.reduce((a, b) => a + b, 0) / valores.length).toFixed(1))
}

export function promedioGeneral(puntajes: PuntajeCoordinador[]): number | null {
  const valores = puntajes.map((p) => p.total).filter((v): v is number => v != null)
  if (!valores.length) return null
  return Number((valores.reduce((a, b) => a + b, 0) / valores.length).toFixed(1))
}

export function documentosUnicosPorDimension(evidencias: EvidenciaPedagogica[]): Record<DimensionClave, number> {
  const out: Record<DimensionClave, number> = { D1: 0, D2: 0, D3: 0, D4: 0 }
  for (const dim of Object.keys(out) as DimensionClave[]) {
    const fuentes = new Set(
      evidencias
        .filter((e) => e.dimension === dim && e.estado === 'Validado')
        .map((e) => evidenciaFuente(e)),
    )
    out[dim] = fuentes.size
  }
  return out
}

export function criteriosDeDimension(rubrica: RubricaDimension[], dim: DimensionClave | 'Transversal'): RubricaCriterio[] {
  if (dim === 'Transversal') return []
  return rubrica.find((r) => r.dimension === dim)?.criterios ?? []
}
