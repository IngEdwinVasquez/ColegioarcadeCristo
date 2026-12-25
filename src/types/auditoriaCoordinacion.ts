export type NivelPedagogico = 'Inicial' | 'Primaria' | 'Secundaria'
export type ModalidadAcompanamiento = 'Presencial' | 'Virtual' | 'Híbrida'
export type FasePedagogica = 'Planificación' | 'Ejecución' | 'Resultados'
export type DimensionClave = 'D1' | 'D2' | 'D3' | 'D4'
export type TipoTransversal = 'Liderazgo y manejo de conflictos' | 'Familias y comunidad' | 'Convivencia' | 'Autoevaluación del coordinador'
export type EstadoEvidencia = 'Pendiente' | 'Validado' | 'Rechazado'
export type EstadoAcuerdo = 'Pendiente' | 'Cumplido' | 'Vencido'
export type EstadoGeneral = 'Borrador' | 'En proceso' | 'Completado' | 'Pendiente' | 'Programado' | 'Realizado' | 'Cancelado'
export type EstadoAcompanamiento = 'Programado' | 'Realizado' | 'Cancelado'

export interface NivelDesempenoRubrica {
  nivel: number
  nombre: string
  descriptor: string
  porcentaje: number
}

export interface RubricaCriterio {
  id: string
  nombre: string
  descripcion: string
  peso: number
}

export interface RubricaDimension {
  dimension: DimensionClave
  nombre: string
  descripcion: string
  pesoMaximo: number
  criterios: RubricaCriterio[]
}

export interface AuditoriaCoordinacionConfig {
  id: string
  anioVigente: string
  rubrica: RubricaDimension[]
  nivelesDesempeno: NivelDesempenoRubrica[]
  actualizadoEn: string
  actualizadoPor?: string
}

export interface FragmentoEvidenciaPedagogica {
  id: string
  texto: string
  pagina?: number
  etiquetas: string[]
  dimension?: DimensionClave | 'Transversal'
  criterioId?: string
  fechaCreacion?: string
  fechaModificacion?: string
}

export interface SugerenciaIAEvidencia {
  dimension?: DimensionClave
  criterioId?: string
  fase?: FasePedagogica
  fortalezas?: string[]
  aspectosMejorar?: string[]
  etiquetas?: string[]
  resumen?: string
  modelosIA?: string[]
  agentesIA?: string[]
  creadaEn?: string
}

export interface EvidenciaPedagogica {
  id: string
  anio: string
  nivel: NivelPedagogico
  coordinadorId: string
  coordinadorName: string
  teacherId?: string
  docenteName?: string
  course?: string
  subject?: string
  modalidad?: ModalidadAcompanamiento
  categoria: string
  dimension: DimensionClave | 'Transversal'
  criterioId?: string
  /** Nivel de desempeño validado en la rúbrica (0-4). */
  nivelDesempeno?: number
  fase: FasePedagogica
  estado: EstadoEvidencia
  origen: 'coordinacion' | 'docente' | 'documento_docente'
  fileName: string
  ref?: string
  webUrl?: string
  mimeType?: string
  size?: number
  fragmentos: FragmentoEvidenciaPedagogica[]
  etiquetas: string[]
  tecnologias: string[]
  usaIA: boolean
  modelosIA: string[]
  agentesIA: string[]
  sugerenciaIA?: SugerenciaIAEvidencia
  validadoPor?: string
  validadoEn?: string
  observacionId?: string
  createdAt: string
  updatedAt: string
}

export interface PlanAcompanamiento {
  id: string
  anio: string
  nivel: NivelPedagogico
  periodo: string
  mes: string
  semana?: string
  coordinadorId: string
  coordinadorName: string
  docenteIds: string[]
  docenteNames: string[]
  objetivos: string
  acciones: string
  fechaInicio: string
  fechaFin: string
  estado: EstadoGeneral
  evidenciasIds: string[]
  createdAt: string
  updatedAt: string
}

export interface FichaObservacion {
  id: string
  anio: string
  nivel: NivelPedagogico
  fecha: string
  coordinadorId: string
  coordinadorName: string
  teacherId: string
  docenteName: string
  course: string
  subject: string
  modalidad: ModalidadAcompanamiento
  tema: string
  planRef?: string
  observaciones: string
  fortalezas: string
  aspectosMejorar: string
  acuerdosIds: string[]
  evidenciasIds: string[]
  usaIA: boolean
  estado: EstadoGeneral
  createdAt: string
  updatedAt: string
}

export interface RegistroRetroalimentacion {
  id: string
  anio: string
  nivel: NivelPedagogico
  observacionId?: string
  coordinadorId: string
  coordinadorName: string
  teacherId: string
  docenteName: string
  fechaObservacion: string
  fechaEntrega: string
  fechaLimite: string
  aTiempo: boolean
  contenido: string
  fortalezas: string
  aspectosMejorar: string
  evidenciasIds: string[]
  createdAt: string
  updatedAt: string
}

export interface AcuerdoPedagogico {
  id: string
  anio: string
  nivel: NivelPedagogico
  observacionId?: string
  coordinadorId: string
  coordinadorName: string
  teacherId: string
  docenteName: string
  descripcion: string
  responsable: string
  fechaLimite: string
  fechaCumplimiento?: string
  estado: EstadoAcuerdo
  seguimiento: string
  evidenciasIds: string[]
  createdAt: string
  updatedAt: string
}

export interface PlanMejoraPedagogica {
  id: string
  anio: string
  nivel: NivelPedagogico
  coordinadorId: string
  coordinadorName: string
  teacherId?: string
  docenteName?: string
  diagnostico: string
  objetivos: string
  acciones: string
  responsable: string
  fechaInicio: string
  fechaFin: string
  estado: EstadoGeneral
  resultados: string
  evidenciasIds: string[]
  createdAt: string
  updatedAt: string
}

export interface AcompanamientoProgramado {
  id: string
  anio: string
  nivel: NivelPedagogico
  fecha: string
  hora: string
  coordinadorId: string
  coordinadorName: string
  teacherId: string
  docenteName: string
  course: string
  subject: string
  modalidad: ModalidadAcompanamiento
  tipo: 'Observación de clase' | 'Asesoría individual' | 'Asesoría colectiva' | 'Grupo pedagógico' | 'Seguimiento de acuerdos'
  estado: EstadoAcompanamiento
  observacionId?: string
  createdAt: string
  updatedAt: string
}

export interface RegistroTransversal {
  id: string
  anio: string
  nivel: NivelPedagogico
  coordinadorId: string
  coordinadorName: string
  teacherId?: string
  docenteName?: string
  tipo: TipoTransversal
  fecha: string
  descripcion: string
  evidenciasIds: string[]
  createdAt: string
  updatedAt: string
}

export interface FiltrosAuditoriaPedagogica {
  anio: string
  mes: string
  periodo: string
  coordinadorId: string
  teacherId: string
  course: string
  subject: string
  modalidad: string
  categoria: string
  dimension: string
  estado: string
  usoIA: string
}

export interface PuntajeDimension {
  dimension: DimensionClave
  puntaje: number | null
  criterios: Array<{ criterioId: string; puntaje: number; evidenciaIds: string[]; nivel: number | null }>
}

export interface PuntajeCoordinador {
  coordinadorId: string
  coordinadorName: string
  dimensiones: PuntajeDimension[]
  total: number | null
  dimensionesConDatos: number
}
