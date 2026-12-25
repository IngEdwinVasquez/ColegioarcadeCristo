import type { Role } from './roles'
import type { TecnologiaTIC } from '../services/tecnologiaTags'

/**
 * Usuario del sistema. El `id` es el identificador de objeto (oid) de Microsoft Entra ID.
 * Los roles se administran en la lista ARC_Users (módulo "Usuarios y roles").
 */
export interface User {
  id: string
  displayName: string
  email: string
  roles: Role[]
  photoUrl?: string
  teacherId?: string
  studentId?: string
  jobTitle?: string
  updatedAt?: string
}

export interface GradeSection {
  id: string
  name: string
  level: string
  /** Nivel: Inicial | Primaria | Secundaria */
  nivel?: string
  /** Grado explícito (1ro…6to o, en Inicial, el nombre del grado: Preprimario, Kinder, …) */
  grado?: string
  /** Edad contemplada del grado (solo Inicial), p. ej. "4 años". */
  edad?: string
  /** Ciclo (solo Primaria/Secundaria): Primer ciclo | Segundo ciclo */
  ciclo?: string
  /** Seccion (A, B, ...) si se administra por separado */
  section?: string
  /** Nombre de la asignatura (sin el grado) del curso */
  asignatura?: string
  /** Imagen que representa el aula del curso (url o ruta local) */
  imageUrl?: string
  /** Id. de la imagen subida a OneDrive (para el aula del curso) */
  imageRef?: string
  /** Documento modelo (ejemplo) para planificación de clase del curso. */
  planTemplateRef?: string
  planTemplateName?: string
  /** Texto extraído del documento modelo (estructura para la IA). */
  planTemplateText?: string
  /** Equipo de Microsoft Teams vinculado al curso */
  teamId?: string
  teamUrl?: string
  /** Docente encargado (titular) del curso */
  leadTeacherId?: string
  /** Planificaciones de clase creadas para esta asignatura (con IA o manuales). */
  classPlans?: SubjectPlan[]
}

/** Planificación de clase generada para una asignatura del curso. */
export interface SubjectPlan {
  id: string
  titulo: string
  tema?: string
  /** URL del documento en OneDrive. */
  url?: string
  /** Referencia del archivo en OneDrive. */
  ref?: string
  /** HTML de la planificación (para verla y generar el PDF en la plataforma). */
  html?: string
  /** Origen de la planificación. */
  source: 'ia' | 'manual'
  fecha: string
}

export interface Subject {
  id: string
  name: string
  shortName: string
  color?: string
  icon?: string
  nivel?: string
}

export interface Teacher {
  id: string
  fullName: string
  email: string
  /** Id. de objeto (oid) de la cuenta de Entra ID vinculada (obligatorio) */
  userId?: string
  subjects: string[]
  grades: string[]
}

// ------------------------------ SIGERD (MINERD) ------------------------------

/** Fila de estudiante según el reporte del SIGERD. */
export interface SigerdStudent {
  noOrden?: string
  idEstudiante?: string
  primerApellido: string
  segundoApellido: string
  nombres: string
  nacimiento?: string
  declarado?: string
  municipio?: string
  oficialia?: string
  libro?: string
  folio?: string
  acta?: string
  anio?: string
  grado?: string
  seccion?: string
  condicion?: string
  estado?: string
  /** Nivel educativo resuelto desde el encabezado del reporte (ej. "Nivel Primario"). */
  nivel?: string
}

/** Encabezado del reporte del SIGERD (datos del centro/curso). */
export interface SigerdHeader {
  ano?: string
  direccionRegional?: string
  centroEducativo?: string
  distritoEducativo?: string
  tandaServicio?: string
  sector?: string
  grado?: string
  seccion?: string
  cantidadEstudiantes?: string
  docentes?: string
}

/** Registro de una importación de reporte SIGERD. */
export interface SigerdReport {
  id: string
  header: SigerdHeader
  /** Nivel educativo del PDF importado (Inicial, Primaria o Secundaria). */
  nivel?: string
  curso?: string
  periodId?: string
  studentsCount: number
  createdAt: string
}

export interface Student {
  id: string
  fullName: string
  /** Correo institucional del estudiante (de su cuenta de Entra ID) */
  email?: string
  /** Id. de objeto (oid) de la cuenta de Entra ID vinculada (obligatorio) */
  userId?: string
  gradeId: string
  section?: string
  parentId?: string
  parentName?: string
  parentEmail?: string
  birthDate?: string
  /** Id. de estudiante del SIGERD (MINERD) para referencia y evitar duplicados. */
  sigerdId?: string
  /** Datos completos del reporte SIGERD para este estudiante. */
  sigerd?: SigerdStudent
  /** Id. del reporte SIGERD (ARC_SigerdReports) del que proviene. */
  sigerdReportId?: string
}

export type ClassPlanStatus = 'planificada' | 'pendiente' | 'impartida' | 'cancelada'

export interface ClassPlan {
  id: string
  subjectId: string
  teacherId: string
  gradeId: string
  date: string
  period: string
  topic: string
  objective: string
  content: string
  strategy: string
  resources: string
  evaluation: string
  status: ClassPlanStatus
  classId?: string
}

export type ClassPhaseStatus = 'programada' | 'en_progreso' | 'completada' | 'cancelada'

// ------------------------------ Planificación (MINERD) ------------------------------

export type PlanTipo = 'diaria' | 'unidad'

export interface PlanContenidos {
  conceptuales: string
  procedimentales: string
  actitudinales: string
}

export interface PlanActividades {
  inicio: string
  desarrollo: string
  cierre: string
}

export interface PlanEvaluacion {
  tipo: string
  instrumento: string
  criterios: string
}

// ------------------------------ Estructura Unidad de Aprendizaje (Eduplan / MINERD) ------------------------------

export interface SecuenciaCurricular {
  /** Área/asignatura (ej. Ciencias de la Naturaleza) */
  area: string
  /** Código de la secuencia curricular (ej. SC 12) */
  codigo: string
  /** Título de la secuencia */
  titulo: string
}

export interface ActividadDidactica {
  titulo: string
  fase: 'inicio' | 'desarrollo' | 'cierre'
  descripcion: string
  /** Orientaciones para el docente */
  orientaciones: string
  /** Duración (ej. 00:45) */
  duracion: string
  /** Estrategias/técnicas aplicadas */
  estrategias: string[]
}

export interface ApoyoDiferencial {
  /** "Si observas…" */
  observacion: string
  /** "Trata de…" */
  tratamiento: string
}

export interface Anexo {
  titulo: string
  contenido: string
}

/**
 * Planificación académica (diaria o de unidad) con la estructura del diseño
 * curricular del MINERD (República Dominicana): competencias, ejes
 * transversales, contenidos, actividades e indicadores de logro.
 */
export interface DailyPlan {
  id: string
  teacherId: string
  subjectId: string
  gradeId: string
  section: string
  tipo: PlanTipo
  nivel: string
  unidad: string
  tema: string
  fecha: string
  duracion: string
  competenciasFundamentales: string[]
  competenciasEspecificas: string[]
  ejesTransversales: string[]
  contenidos: PlanContenidos
  actividades: PlanActividades
  estrategias: string[]
  recursos: string[]
  indicadoresLogro: string[]
  evaluacion: PlanEvaluacion
  generadoPorIA: boolean
  createdAt: string
  updatedAt?: string
  // --- Estructura "Unidad de Aprendizaje" (Eduplan / MINERD) ---
  /** Secuencias curriculares con las que se conecta la unidad */
  secuenciasCurriculares?: SecuenciaCurricular[]
  /** Apartado "Recuerda" (saberes previos) */
  recuerda?: string
  /** Situación de aprendizaje (contexto que motiva la unidad) */
  situacionAprendizaje?: string
  /** Materiales necesarios para las actividades */
  materiales?: string[]
  /** Recursos didácticos digitales (enlaces) */
  recursosDigitales?: string[]
  /** Secuencia didáctica desglosada por actividad */
  actividadesDetalle?: ActividadDidactica[]
  /** Apoyo diferenciado: "Si observas…, trata de…" */
  apoyos?: ApoyoDiferencial[]
  /** Anexos */
  anexos?: Anexo[]
}

/**
 * Configuración de grados y secciones del docente: la matriz grados × secciones
 * que imparte y el modo máster (sin restricción de grados, para coordinadores).
 */
export interface TeacherGradeConfig {
  id: string
  teacherId: string
  /** Matriz grados × secciones: combinaciones (curso + sección) que imparte el docente. */
  selection: Array<{ gradeId: string; section: string }>
  /** Modo máster: ignora las restricciones de grados/secciones */
  masterMode: boolean
  updatedAt?: string
}

export interface ClassPlanSection {
  objectives: string
  content: string
  activities: string
  resources: string
  cronograma: string
}

export interface ClassDuringSection {
  development: string
  participation: string
  observations: string
}

export interface ClassAfterSection {
  reflection: string
  achieved: string
  toImprove: string
  report: string
}

export interface SchoolClassRecord {
  id: string
  planId: string
  subjectId: string
  teacherId: string
  gradeId: string
  date: string
  period: string
  title: string
  status: ClassPhaseStatus
  before: ClassPlanSection
  during: ClassDuringSection
  after: ClassAfterSection
  attendanceId?: string
  /** Unidad de Aprendizaje (DailyPlan) de referencia */
  unidadId?: string
  /** Lista de estudiantes inscritos en esta clase */
  roster?: string[]
  createdAt: string
}

export type AttendanceStatus = 'presente' | 'ausente' | 'tarde' | 'justificado'

export interface AttendanceEntry {
  studentId: string
  status: AttendanceStatus
  note?: string
}

export interface AttendanceRecord {
  id: string
  classId: string
  subjectId: string
  gradeId: string
  date: string
  period: string
  entries: AttendanceEntry[]
  takenBy: string
  takenAt: string
}

/** Marca de un día sin pase de lista (feriado y/o comentario) para un aula. */
export interface AttendanceDayNote {
  id: string
  gradeId: string
  date: string
  feriado: boolean
  comentario?: string
  updatedAt: string
}

/** Estado de asistencia del personal (docentes y personal institucional). */
export type StaffAttendanceStatus = 'presente' | 'ausente' | 'ausente_evidencia'

/** Reporte de asistencia del personal (con evidencia cuando está ausente). */
export interface StaffAttendanceRecord {
  id: string
  personId: string
  personName: string
  kind: 'docente' | 'persona'
  date: string
  status: StaffAttendanceStatus
  evidenceRef?: string
  evidenceName?: string
  evidenceUrl?: string
  note?: string
  reportedBy?: string
  /** Marcado automáticamente por no reportar (día laboral transcurrido). */
  auto?: boolean
  updatedAt: string
}

export type ActivityType = 'tarea' | 'quiz' | 'proyecto' | 'evaluacion' | 'lectura' | 'foro'

export type ActivityStatus = 'borrador' | 'publicada' | 'cerrada'

export interface AttachmentRef {
  id: string
  name: string
  webUrl: string
  size?: number
}

export interface Activity {
  id: string
  subjectId: string
  teacherId: string
  gradeId: string
  title: string
  description: string
  type: ActivityType
  points: number
  publishDate: string
  dueDate: string
  status: ActivityStatus
  /** Enlaces a documentos en OneDrive (URL compartida) */
  attachments: string[]
  attachmentRefs?: AttachmentRef[]
  channelId?: string
}

export interface Grade {
  id: string
  activityId: string
  studentId: string
  score: number
  comment?: string
  gradedBy: string
  gradedAt: string
}

export type MeetingType = 'consejo' | 'junta' | 'reunion_padres' | 'capacitacion' | 'coordinacion' | 'otros'

export type MeetingStatus = 'programado' | 'realizado' | 'cancelado'

export interface MeetingAgreement {
  id: string
  description: string
  ownerId?: string
  dueDate?: string
  status: 'pendiente' | 'en_progreso' | 'completado'
}

export interface MeetingRecord {
  agenda: string
  minutes: string
  agreements: MeetingAgreement[]
  attendees: string[]
}

export interface VirtualMeeting {
  id: string
  title: string
  date: string
  startTime: string
  endTime: string
  organizerId: string
  attendees: string[]
  type: MeetingType
  platform: string
  link?: string
  /** Id. del evento de Outlook/Teams creado con Microsoft Graph */
  eventId?: string
  status: MeetingStatus
  record?: MeetingRecord
  createdAt: string
}

export interface PortalDefinition {
  id: string
  title: string
  description: string
  icon: string
  path: string
}

export interface Period {
  id: string
  name: string
  startDate: string
  endDate: string
  isActive: boolean
}

export interface Enrollment {
  id: string
  studentId: string
  gradeId: string
  subjectId?: string
  periodId: string
}

/** Auditoría de estudiantes agregados/eliminados de un curso (aula). */
export interface EnrollmentLogEntry {
  id: string
  studentId: string
  studentName: string
  gradeId: string
  curso: string
  action: 'agregado' | 'eliminado'
  /** Fecha del movimiento (ISO yyyy-mm-dd). */
  date: string
  /** Usuario que realizó la acción. */
  byUserId?: string
  byName?: string
  at: string
}

export interface TeacherAssignment {
  id: string
  teacherId: string
  gradeId: string
  subjectId: string
  periodId: string
}

/** Registro del historial de promoción de un estudiante. */
export interface PromotionRecord {
  id: string
  studentId: string
  studentName: string
  /** Curso de origen (Grado + Sección + Nivel) o vacío. */
  fromCurso: string
  /** Curso destino (Grado + Sección + Nivel) o «Egresado». */
  toCurso: string
  periodId: string
  date: string
  promotedBy?: string
}

/** Asignatura agregada a un curso (curso = Grado + Sección + Nivel) en un período. */
export interface CourseSubject {
  id: string
  /** Nombre del curso: Grado + Sección + Nivel */
  curso: string
  /** Curso (registro de Gestión académica) asociado a la asignatura */
  gradeId: string
  subject: string
  periodId: string
}

export interface AdmissionRequest {
  id: string
  estudiante: string
  grado: string
  contacto: string
  fecha: string
  estado: 'pendiente' | 'aprobada' | 'rechazada'
  observacion?: string
}

export interface RoleDefinition {
  code: string
  label: string
  description: string
  portal: string
}

export type Parentesco = 'padre' | 'madre' | 'tutor' | 'otro'

export interface StudentGuardian {
  id: string
  studentId: string
  fullName: string
  email: string
  /** Id. de objeto (oid) de la cuenta de Entra ID vinculada (obligatorio) */
  userId?: string
  phone?: string
  parentesco: Parentesco
}

export interface DocumentType {
  id: string
  name: string
  description: string
  required: boolean
  order: number
}

export interface AdmissionDocument {
  id: string
  admissionId: string
  documentTypeId: string
  fileName: string
  fileUrl?: string
  uploadedAt: string
  status: 'pendiente' | 'entregado' | 'aprobado' | 'rechazado'
  comentario?: string
}

export interface AdmissionEvaluation {
  id: string
  admissionId: string
  evaluador: string
  fecha: string
  puntuacion: number
  observaciones: string
  resultado: 'aprobado' | 'pendiente' | 'rechazado'
}

export interface ChatMessage {
  id: string
  senderId: string
  senderName: string
  senderRole: string
  receiverId: string
  receiverName: string
  content: string
  timestamp: string
  read: boolean
}

export interface Announcement {
  id: string
  titulo: string
  contenido: string
  fecha: string
  autorId?: string
  autorNombre?: string
  /** Si se envió notificación por correo a las familias */
  notificado?: boolean
}

export interface DocumentRequest {
  id: string
  tipo: string
  estudiante: string
  detalle: string
  fecha: string
  solicitante?: string
  estado: 'pendiente' | 'en_proceso' | 'entregado'
}

export interface PsychRequest {
  id: string
  tipo: string
  studentId: string
  detalle: string
  fecha: string
  solicitante?: string
  estado: 'pendiente' | 'en_atencion' | 'cerrado'
}

/**
 * Metadatos de un rol. Los seis roles del sistema (docente, estudiante, padre,
 * admin, psicologia, tecnologia) son fijos; ademas pueden crearse roles
 * personalizados (custom) que dan acceso al portal indicado en `portal`.
 */
export interface RoleMeta {
  id: string
  label?: string
  description?: string
  /** Portal al que da acceso un rol personalizado */
  portal?: string
  custom?: boolean
}

// ------------------------------ Gestion TIC (RM-009) ------------------------------

export type TicScope = 'anual' | 'mensual' | 'semanal'
export type TicStage = 'inicio' | 'desarrollo' | 'finalizacion'
export type TicStatus = 'pendiente' | 'en_progreso' | 'completada' | 'cancelada'
export type TicCategory = 'infraestructura' | 'soporte' | 'capacitacion' | 'innovacion' | 'plataforma' | 'otros'

export interface TicLogEntry {
  id: string
  date: string
  note: string
  author?: string
}

export interface TicEvidence {
  id: string
  name: string
  webUrl: string
  type: 'foto' | 'documento' | 'otro'
  uploadedAt: string
}

/** Actividad del plan de trabajo del Coordinador TIC */
export interface TicActivity {
  id: string
  title: string
  description: string
  scope: TicScope
  /** Categoría (nombre de la categoría TIC, ahora dinámica) */
  category: string
  startDate: string
  endDate: string
  stage: TicStage
  status: TicStatus
  /** % de avance 0-100 */
  progress: number
  responsible?: string
  /** Temas de planificación por mes (planificación anual): Agosto..Junio. */
  monthlyTopics?: Record<string, string>
  evidences: TicEvidence[]
  log: TicLogEntry[]
  createdAt: string
  updatedAt?: string
}

/** Categoría TIC dinámica (catálogo). */
export interface TicCategoryItem {
  id: string
  name: string
}

// ------------------------------ Planificador Dinámico (IA) ------------------------------

export type PlanAlcance = 'anual' | 'mensual' | 'semanal' | 'actividad' | 'unidad'
export type PlanEstado = 'borrador' | 'activa' | 'archivada'
export type PlanMomentoNombre = 'inicio' | 'desarrollo' | 'cierre'

/** Momento pedagógico de una planificación (Inicio / Desarrollo / Cierre). */
export interface PlanMomento {
  momento: PlanMomentoNombre
  /** Duración del momento, ej. "15 min". */
  duracion: string
  descripcion: string
  actividades: string[]
}

/**
 * Planificación generada/asistida por IA. Soporta alcance anual, mensual,
 * semanal o por actividad, con los campos pedagógicos MINERD.
 */
export interface PlanificacionDinamica {
  id: string
  teacherId: string
  alcance: PlanAlcance
  estado: PlanEstado
  nivel?: string
  gradeId: string
  subjectId: string
  tema: string
  objetivo?: string
  duracion?: string
  competencias: string[]
  indicadores: string[]
  momentos: PlanMomento[]
  recursos: string[]
  herramientasTec: string[]
  evaluacion?: string
  generadoPorIA: boolean
  createdAt: string
  updatedAt?: string
}

/** Tema/actividad de un mes dentro de la planificación anual consolidada. */
export interface AnnualPlanMonthItem {
  mes: string
  tema: string
  actividades?: string
}

/** Documento "Planificación Anual" generado con IA a partir de las planificaciones anuales. */
export interface AnnualPlanDocument {
  titulo: string
  presentacion: string
  objetivoGeneral: string
  meses: AnnualPlanMonthItem[]
  evaluacion: string
  conclusion: string
  generadoPor?: string
  createdAt: string
}

/** Horario de trabajo semanal (filas de hora × Lunes-Viernes), generado desde un PDF. */
export interface WeeklySchedule {
  id: string
  title: string
  /** Filas: cada una con rango de hora y 5 celdas (Lunes, Martes, Miércoles, Jueves, Viernes) */
  rows: Array<{ time: string; cells: string[] }>
  createdAt: string
}

// ------------------------------ Coordinación Pedagógica ------------------------------

export type CoordinationLevel = 'Inicial' | 'Primaria' | 'Secundaria'

/** Horario de clase de un docente dentro de su nivel (curso, sección y asignatura). */
export interface ClassSchedule {
  id: string
  teacherId: string
  gradeId: string
  section: string
  subjectId: string
  /** Día de la semana (Lunes, martes…) */
  day: string
  /** Hora de inicio (HH:mm) */
  startTime: string
  /** Hora de fin (HH:mm) */
  endTime: string
  createdAt: string
}

export type AccompanimentPhase = 'planificacion' | 'ejecucion' | 'evaluacion'
export type AccompanimentStatus = 'planificado' | 'realizado' | 'seguimiento'

/**
 * Acompañamiento del coordinador a un docente, tomando como base la planificación
 * y/o la clase que el docente crea e imparte. Registra observaciones, fortalezas,
 * mejoras y compromisos de seguimiento.
 */
export interface Accompaniment {
  id: string
  coordinatorId: string
  teacherId: string
  level: CoordinationLevel
  /** Planificación de referencia (ClassPlan o DailyPlan) */
  relatedPlanId?: string
  /** Clase impartida de referencia (SchoolClassRecord) */
  relatedClassId?: string
  date: string
  topic: string
  phase: AccompanimentPhase
  observations: string
  strengths: string
  improvements: string
  recommendations: string
  /** Compromiso acordado con el docente */
  agreedFollowUp?: string
  followUpDate?: string
  status: AccompanimentStatus
  createdAt: string
}

// ------------------------------ Cronograma de trabajo (Gestión TIC) ------------------------------

/** Momento del plan de una actividad (con duración y detalle). */
export interface PlanPhase {
  /** Duración del momento, ej. "10 min". */
  duracion: string
  detalle: string
}

/** Evidencia (imagen/documento) anexa al informe de una actividad. */
export interface PlanEvidence {
  id: string
  name: string
  webUrl: string
  type: 'foto' | 'documento' | 'otro'
  uploadedAt: string
}

/**
 * Informe de ejecución de una actividad: cómo se desarrolló el plan una vez
 * impartida, más los anexos con imágenes/evidencias.
 */
export interface ActivityReport {
  fecha: string
  desarrollo: string
  logros?: string
  dificultades?: string
  recomendaciones?: string
  evidencias: PlanEvidence[]
  responsable?: string
  createdAt: string
  updatedAt?: string
}

/**
 * Plan de una actividad del cronograma generado con IA. Se compone de tres
 * momentos (inicio, desarrollo, cierre) con su duración y detalle.
 */
export interface ActivityPlan {
  id: string
  /** Persona que solicitó / llenó el formulario */
  solicitante: string
  rolSolicitante?: string
  objetivo: string
  contenidos: string
  audiencia: string
  estrategia: string
  recursos: string
  evaluacion: string
  inicio: PlanPhase
  desarrollo: PlanPhase
  cierre: PlanPhase
  /** Nombres de quienes firman el plan */
  firmantes?: {
    acompanado?: string
    ofrece?: string
    directivo?: string
  }
  /** Informe de ejecución (una vez impartida la actividad) */
  informe?: ActivityReport
  generadoPor?: string
  createdAt: string
}

/**
 * Fila del cronograma mensual: una actividad (acompañamiento / capacitación)
 * del horario semanal, conservando el día y la hora planificada.
 */
export interface WorkPlanEntry {
  id: string
  /** Día de la semana (Lunes, Martes…) */
  day: string
  /** Hora planificada en el horario (columna HOR) */
  time: string
  /** Texto de la actividad (inicia con «Acompañamiento» o «Capacitación») */
  activity: string
  responsable?: string
  /** Plan de la actividad generado con IA */
  plan?: ActivityPlan
}

/**
 * Cronograma de trabajo mensual del Coordinador TIC. Se construye a partir de
 * las actividades del horario semanal que inician con «acompañamiento» o
 * «capacitación» y se agrupa por mes dentro de un período educativo.
 */
export interface WorkCronograma {
  id: string
  /** Período educativo al que pertenece (ARC_Periods) */
  periodId: string
  periodName: string
  /** Mes en formato YYYY-MM */
  month: string
  /** Etiqueta legible del mes, ej. «Septiembre 2026» */
  monthLabel: string
  title: string
  responsable?: string
  observations?: string
  entries: WorkPlanEntry[]
  createdAt: string
  updatedAt?: string
}

/** Nivel para las observaciones de planificación. */
export type PlanNivel = 'Inicial' | 'Primaria' | 'Secundaria'

/** Enlace a la carpeta compartida del coordinador de cada nivel. */
export interface PlanFolderConfig {
  id: string
  level: PlanNivel
  url: string
  coordinator?: string
}

/** Observación/evaluación de la planificación de un docente. */export interface PlanObservation {
  id: string
  level: PlanNivel
  /** Período educativo (ej. 2025-2026). */
  periodo?: string
  teacherName: string
  fileName: string
  webUrl?: string
  date: string
  tools: string[]
  resources: string[]
  score: number
  summary: string
  strengths?: string
  improvements?: string
  recommendations?: string
  analyzedAt: string
  byUserId?: string
  byName?: string
}

// ------------------------------ Corrección de exámenes con IA ------------------------------

export type ExamQuestionType = 'opcion' | 'texto'

export interface ExamQuestion {
  id: string
  numero: string
  enunciado: string
  tipo: ExamQuestionType
  opciones: string[]
  /** Respuesta correcta: letra/opción o texto. */
  respuesta: string
}

export interface ExamCorrection {
  id: string
  titulo: string
  courseId: string
  periodId?: string
  questions: ExamQuestion[]
  createdAt: string
  updatedAt?: string
}

export interface ExamAnswer {
  questionId: string
  numero: string
  respuesta: string
  correcta: boolean
  puntos: number
  razon?: string
}

export interface ExamSubmission {
  id: string
  examId: string
  courseId: string
  studentId: string
  studentName: string
  pages: number
  answers: ExamAnswer[]
  score: number
  aiScore: number
  modified: boolean
  createdAt: string
  byUserId?: string
  byName?: string
}

// ------------------------------ Personas (Coordinación / TIC / Staff) ------------------------------
export type PersonaTipo = 'coordinador' | 'tic' | 'director' | 'administrador' | 'siger' | 'apoyo' | 'psicologia' | 'pasante' | 'prometacom' | 'registros' | 'externo'

/**
 * Registro de una persona de staff de coordinación (pedagógica), tecnología (TIC),
 * dirección, administración, SIGER o personal de apoyo. El tipo determina el rol
 * de Entra ID vinculado.
 */
export interface Persona {
  id: string
  fullName: string
  email: string
  userId?: string
  tipo: PersonaTipo
  /** Nivel de coordinación (solo para tipo 'coordinador'): Inicial, Primaria o Secundaria. */
  nivel?: CoordinationLevel
  createdAt: string
}

// ------------------------------ Registro de Grado (MINERD) ------------------------------

/** Calificaciones de un estudiante en una asignatura (columnas del registro MINERD). */
export interface RegistroCalificacion {
  /** C.F. (calificación final de la asignatura, arrastrada) */
  cf?: string
  /** Calificación completiva: 50% C.F. */
  comp50?: string
  /** Calificación completiva: C.E.C. */
  compCec?: string
  /** Calificación completiva: 30% C.E.C. */
  comp30?: string
  /** Calificación completiva: C.C.F. */
  compCcf?: string
  /** Calificación extraordinaria: 30% C.F. */
  ext30?: string
  /** Calificación extraordinaria: C.EX. */
  extCex?: string
  /** Calificación extraordinaria: 70% C.EX. */
  ext70?: string
  /** Calificación extraordinaria: C.EX.F. */
  extCexf?: string
  /** Calificaciones especiales: C.F. */
  espCf?: string
  /** Calificaciones especiales: C.E. */
  espCe?: string
  /** Situación final en la asignatura: A (aprobado) / R (reprobado) */
  situacion?: string
}

export interface RegistroFamiliar {
  nombre?: string
  parentesco?: string
  telefono?: string
  ocupacion?: string
  direccion?: string
}

/** Estudiante dentro del registro de grado. Su número de orden = fila en Datos generales. */
export interface RegistroStudent {
  studentId?: string
  number: number
  apellidos: string
  nombres: string
  sexo?: string
  nacimiento?: string
  emergenciaNombre?: string
  emergenciaParentesco?: string
  emergenciaTelefono?: string
  emergenciaDireccion?: string
  familiares?: RegistroFamiliar[]
}

export interface RegistroCentro {
  nombre?: string
  codigo?: string
  direccion?: string
  correo?: string
  telefono?: string
  codigoGestion?: string
  sigerd?: string
  director?: string
  directorCorreo?: string
  directorTelefono?: string
  docenteEncargado?: string
  regional?: string
  distrito?: string
  sector?: string
  zona?: string
  jornada?: string
}

/** Periodos del registro (I, II, III, IV) con texto por periodo. */
export type RegistroPeriodos = { p1?: string; p2?: string; p3?: string; p4?: string }

/** Registro de grado de un curso en un año escolar. */
export interface GradeRegister {
  id: string
  level: string
  nivel: string
  ciclo: string
  curso: string
  gradeId: string
  periodId: string
  plantillaNombre?: string
  plantillaUrl?: string
  /** Id. de la portada (primera página del PDF) subida a OneDrive. */
  portadaRef?: string
  centro?: RegistroCentro
  estudiantes: RegistroStudent[]
  /** Asistencia y puntualidad por número de estudiante (días asistidos/ausencias/tardanzas por periodo). */
  asistencia?: Record<string, RegistroPeriodos>
  /** Especificaciones curriculares por asignatura y periodo. */
  especificaciones?: Record<string, RegistroPeriodos>
  /** Calificaciones por asignatura → número de estudiante → calificaciones. */
  calificaciones?: Record<string, Record<string, RegistroCalificacion>>
  /** Promoción de grado por asignatura → número de estudiante (A/R). */
  promocion?: Record<string, Record<string, string>>
  /** Nivel Inicial: periodo → número de estudiante → dominio → código (I/EP/L/N/E). */
  inicial?: Record<string, Record<string, Record<string, string>>>
  createdAt: string
  updatedAt: string
}

/** Registro de la distribución de la carga horaria por nivel (PDF subido a OneDrive). */
export interface CargaHorariaDia {
  dia: string
  horarios: string[]
}

export interface CargaHorariaAsignacion {
  id: string
  nivel: string
  periodoId?: string
  teacherId: string
  gradeId: string
  subjectId: string
  dias: CargaHorariaDia[]
  createdAt: string
  updatedAt: string
}

export interface CargaHorariaRegistro {
  id: string
  /** Nivel: Inicial | Primaria | Secundaria */
  nivel: string
  titulo: string
  archivoNombre?: string
  /** Id. del archivo en OneDrive. */
  archivoRef?: string
  /** Enlace compartido del PDF. */
  archivoUrl?: string
  /** Id. de la portada (primera página del PDF) en OneDrive. */
  portadaRef?: string
  periodoId?: string
  notas?: string
  /** Información generada al procesar la carga horaria (emparejamiento y asignación). */
  resultado?: CargaResultado
  createdAt: string
  updatedAt: string
}

export interface CargaResultadoItem {
  asignatura: string
  cursos: string[]
}

export interface CargaResultadoDocente {
  docente: string
  docenteNombre?: string
  grado: string
  items: CargaResultadoItem[]
}

export interface CargaResultado {
  aplicadoEn: string
  docentesEmparejados: number
  asignacionesCreadas: number
  asignacionesEliminadas: number
  cursosCreados: number
  asignaturasCreadas: number
  titularesAsignados: number
  detalle: CargaResultadoDocente[]
}

/** Registro de una asignatura eliminada de un curso (auditoría). */
export interface AsignaturaLog {
  id: string
  curso: string
  asignatura: string
  /** Acción realizada sobre la asignatura del curso. */
  action?: 'agregado' | 'eliminado'
  userId?: string
  userName: string
  fecha: string
}

/** Elemento de gestión del Departamento de Tecnología (Clubes / Infraestructura / Proyecto M365). */
export type TicGestionTipo = 'club' | 'infraestructura' | 'm365'

export interface TicGestionItem {
  id: string
  tipo: TicGestionTipo
  titulo: string
  descripcion?: string
  /** Club: nivel/grado · Infraestructura: ubicación · M365: docente/destinatario. */
  detalle?: string
  estado?: string
  fecha?: string
  createdAt: string
  updatedAt: string
}

// ------------------------------ Aula virtual por asignatura (estilo Moodle) ------------------------------

export interface CursoLabel {
  id: string
  texto: string
  imageRef?: string
  imageUrl?: string
}

export type CursoRecursoTipo = 'texto' | 'enlace' | 'documento' | 'audio' | 'imagen' | 'video'

export interface CursoRecurso {
  id: string
  tipo: CursoRecursoTipo
  titulo: string
  texto?: string
  url?: string
  /** Id. del archivo subido a OneDrive (documento, audio, imagen o video). */
  ref?: string
  nombre?: string
}

export interface CursoActividad {
  id: string
  titulo: string
  tema?: string
  instrucciones?: string
  /** Enlace del sitio web donde se realiza la actividad. */
  enlace?: string
  /** Id. del documento guía subido a OneDrive. */
  guiaRef?: string
  guiaNombre?: string
  /** Id. de la imagen relacionada con la actividad. */
  imageRef?: string
  puntos?: number
  /** Porcentaje de la calificación de la unidad si la actividad obtiene el máximo (100). */
  peso?: number
  desde?: string
  hasta?: string
}

export interface CursoEntrega {
  id: string
  actividadId: string
  studentId: string
  archivos: Array<{ name: string; url: string; ref?: string }>
  texto?: string
  calificacion?: string
  comentario?: string
  fecha: string
}

export interface CursoUnidad {
  id: string
  titulo: string
  /** Tema que se tratará en la unidad de aprendizaje. */
  tema?: string
  /** Introducción de la unidad (generada o editada). */
  introduccion?: string
  /** Indica que la unidad fue creada/actualizada con IA (cambia la acción a "Modificar"). */
  aiCreated?: boolean
  /** Id. de la imagen relacionada con el tema de la unidad. */
  imageRef?: string
  /** Planificación de la unidad generada (HTML persistido). */
  planHtml?: string
  /** Fecha en que se creó/actualizó la planificación de la unidad. */
  planFecha?: string
  /** Informe de ejecución de la planificación de la unidad. */
  informe?: string
  /** Fecha del informe de ejecución. */
  informeFecha?: string
  desde?: string
  hasta?: string
  /** Forma de calcular la calificación de la unidad: promedio o suma de las actividades. */
  modoCalculo?: 'promedio' | 'suma'
  recursos: CursoRecurso[]
  actividades: CursoActividad[]
}

export interface CoursePage {
  id: string
  gradeId: string
  section: string
  subjectId: string
  curso: string
  headerRef?: string
  headerUrl?: string
  descripcion?: string
  labels: CursoLabel[]
  /** Documentos de referencia adicionales para que la IA genere la planificación. */
  planRefDocs?: Array<{ ref: string; name: string; text?: string }>
  units: CursoUnidad[]
  entregas: CursoEntrega[]
  updatedAt: string
}

// ------------------------------ Auditoría TIC Docentes ------------------------------

export type TicNivel = 'Inicial' | 'Primaria' | 'Secundaria'

/** Configuración de la carpeta de evidencias TIC por nivel. */
export interface TicAuditoriaConfig {
  id: string
  level: TicNivel
  /** 'onedrive' = carpeta del OneDrive del usuario; 'share' = enlace compartido. */
  mode: 'onedrive' | 'share'
  /** Ruta relativa dentro de ArcaDeCristo (mode 'onedrive'). */
  path: string
  /** Enlace compartido (mode 'share'). */
  shareUrl: string
  updatedAt: string
}

/** Evidencia/documento analizado de un docente TIC. */
export interface TicAuditoriaDoc {
  id: string
  level: TicNivel
  fileId: string
  path: string
  fileName: string
  webUrl?: string
  docente: string
  /** Mes en formato YYYY-MM (vacío si no se pudo determinar). */
  mes: string
  mesLabel: string
  tipo: string
  resumen: string
  herramientas: string[]
  evidencias: string[]
  fortalezas?: string
  mejoras?: string
  puntaje: number
  source: 'ia' | 'manual'
  analizadoEn: string
  analizadoPor?: string
}

// ------------------------------ Documentos Docentes ------------------------------

/** Documento subido por un docente (repositorio compartido en SharePoint). */
export interface DocenteDocumento {
  id: string
  /** Identificador del docente dueño: teacherId (o userId si no tiene ficha). */
  ownerId: string
  ownerName: string
  /** Año educativo, p. ej. "2026-2027". */
  year: string
  /** Años educativos etiquetados en los fragmentos (documentos de análisis). */
  years?: string[]
  /** Nivel educativo: Inicial | Primaria | Secundaria. */
  nivel?: string
  /** Curso, p. ej. "1ro.A · Secundaria". */
  course: string
  /** Grados etiquetados en los fragmentos (1-6 en Secundaria). */
  grados?: number[]
  /** Asignatura del documento. */
  subject: string
  /** Categoría del documento (para el filtro de categoría). */
  categoria?: string
  /** Categorías etiquetadas en los fragmentos (incluye categorías MINERD). */
  categorias?: string[]
  /** Dimensiones de práctica pedagógica etiquetadas: Planificación, Ejecución, Instrumentos, Resultados. */
  dimensiones?: string[]
  /** Puntajes por dimensión (0-25) cuando el documento los contiene. */
  puntajesDimensiones?: { Planificación?: number; Ejecución?: number; Instrumentos?: number; Resultados?: number }
  /** Asignaturas detectadas/etiquetadas en los fragmentos del documento. */
  asignaturas?: string[]
  /** Origen: documento subido por docente o documento generado del análisis de carpetas. */
  origen?: 'docente' | 'analisis'
  fileName: string
  /** Id. del archivo en el drive del sitio de SharePoint. */
  ref: string
  webUrl: string
  size?: number
  mimeType?: string
  createdAt: string
  updatedAt: string
  /** Etiquetado de uso de tecnología: momento pedagógico, herramientas, IA, recursos y evidencias. */
  tecnologiaTic?: TecnologiaTIC
}

/** Documento oficial MINERD o aportado por docentes para la planificación. */
export interface MinerdFragmento {
  p: number
  p2: number
  a: string[]
  t: string
}

export interface MinerdDoc {
  id: string
  /** Nivel: Comunes | Inicial | Primario | Secundario */
  nivel: string
  /** Clave de la categoría según la estructura de carpetas. */
  categoria: string
  /** Asignatura (o "General" si aplica a todas). */
  asignatura: string
  title: string
  fileName: string
  ref?: string
  webUrl: string
  size?: number
  mimeType?: string
  source: 'oficial' | 'docente'
  uploadedBy?: string
  /** Áreas curriculares canónicas detectadas al analizar el documento. */
  asignaturas?: string[]
  /** Fragmentos etiquetados por asignatura (documentos subidos analizados). */
  fragmentos?: MinerdFragmento[]
  /** Firma de contenido para detectar documentos duplicados. */
  firma?: number[]
  /** Marca un documento oficial como oculto/eliminado para la plataforma. */
  hidden?: boolean
  createdAt: string
  updatedAt: string
}


export * from './auditoriaCoordinacion'
