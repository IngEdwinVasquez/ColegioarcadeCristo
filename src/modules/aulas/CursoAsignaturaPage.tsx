import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Button, Card, Input, Select, Spinner, Tab, TabList, Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow, Text, Textarea, Tooltip, useToastController, makeStyles } from '@fluentui/react-components'
import { AddRegular, DeleteRegular, ImageRegular, ArrowUploadRegular, SaveRegular, BookOpenRegular, SparkleRegular, ArrowDownloadRegular, ArrowRightRegular, EditRegular, ChevronDownRegular, ChevronRightRegular } from '@fluentui/react-icons'
import { PageHeader } from '../../components/shared/PageHeader'
import { ModalForm } from '../../components/shared/ModalForm'
import { FormField, FieldRow } from '../../components/shared/form'
import { useApp } from '../../context/useApp'
import { dataService } from '../../services/dataService'
import { useCollection } from '../../hooks/useCollection'
import { uploadFile, uploadAndShare, downloadFileAsDataUrl, getFileDownloadUrl, listFilesInFolder } from '../../services/onedrive'
import { extractPdfText } from '../../services/pdf'
import { htmlToPdfBlob, downloadPlanPdf } from '../../services/planPdf'
import { aiChat, isAiConfigured, parseAiJson } from '../../services/ai'
import { calificarEntregaActividad } from '../../services/activityAi'
import { graphErrorMessage } from '../../services/graph'
import { genId, todayIso } from '../../utils/helpers'
import { cursoNombre, asignaturaDe, nivelShort } from '../../utils/academic'
import { useAnioVigente } from '../../hooks/useAnioVigente'
import { buscarFragmentosPlanCurso, construirTextoFuentes, type FragmentoPlanFuente } from '../../services/planCursoIa'
import type { CoursePage, CursoActividad, CursoEntrega, CursoLabel, CursoRecurso, CursoRecursoTipo, CursoUnidad, Enrollment, GradeRegister, GradeSection, PlanificacionDinamica, SubjectPlan, TeacherAssignment } from '../../types'
import { ModalCrearIA } from '../planificador/ModalCrearIA'
import { planificadorService } from '../planificador/planificadorService'

const RECURSO_TIPOS: Array<{ value: CursoRecursoTipo; label: string }> = [
  { value: 'texto', label: 'Texto / página' },
  { value: 'enlace', label: 'Enlace (sitio web)' },
  { value: 'documento', label: 'Documento' },
  { value: 'audio', label: 'Audio' },
  { value: 'imagen', label: 'Imagen' },
  { value: 'video', label: 'Video' },
]
const TIPOS_ARCHIVO: CursoRecursoTipo[] = ['documento', 'audio', 'imagen', 'video']

/** Busca el archivo de una planificación antigua por su nombre en la carpeta. */
async function resolverRefPlan(titulo: string): Promise<string | null> {
  try {
    const base = titulo.replace(/[^\w.-]+/g, '_').toLowerCase()
    const files = await listFilesInFolder('Planificaciones')
    const f = files.find((x) => x.name.toLowerCase() === `${base}.html`) ?? files.find((x) => x.name.toLowerCase().replace(/\.[^.]+$/, '') === base)
    return f?.id ?? null
  } catch {
    return null
  }
}

const fileCache = new Map<string, string>()
const escapeHtml = (s: string): string => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] ?? c))

/** Convierte la respuesta en texto estructurado de la IA en HTML legible para la vista previa. */
function textoPlanAHtml(texto: string): string {
  const inline = (s: string) => escapeHtml(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
  const out: string[] = []
  let inList = false
  const closeList = () => { if (inList) { out.push('</ul>'); inList = false } }
  for (const raw of texto.replace(/\r/g, '').split('\n')) {
    const line = raw.trim()
    if (!line) { closeList(); continue }
    const mdHeading = line.match(/^(#{1,3})\s+(.*)$/)
    if (mdHeading) {
      closeList()
      const level = Math.min(3, mdHeading[1].length) + 1
      out.push(`<h${level}>${inline(mdHeading[2])}</h${level}>`)
      continue
    }
    const esTitulo = line.length < 150 && /^(?:\d+(?:\.\d+)*[.)]\s*|[IVX]+[.)]\s*)?(?:Per[ií]odo\s+[IVX0-9]+|Presentaci[oó]n|Descripci[oó]n|Competencias|Prop[oó]sito|Contenidos|Estrategias|Recursos|Evaluaci[oó]n|Referencias|Bibliograf[ií]a|Mejoras?|Fortalezas|Diagn[oó]stico)/i.test(line)
    if (esTitulo) { closeList(); out.push(`<h3>${inline(line)}</h3>`); continue }
    if (/^[-*•]\s+/.test(line)) {
      if (!inList) { out.push('<ul>'); inList = true }
      out.push(`<li>${inline(line.replace(/^[-*•]\s+/, ''))}</li>`)
      continue
    }
    closeList()
    out.push(`<p>${inline(line)}</p>`)
  }
  closeList()
  return out.join('\n')
}

function planFallbackHtml(params: {
  asignatura: string
  curso: string
  anio: string
  periodo: string
  regInfo: string
  espInfo: string
  modeloNombre?: string
  minerd: FragmentoPlanFuente[]
  docentes: FragmentoPlanFuente[]
}): string {
  const minerdLista = params.minerd.slice(0, 12)
  const docentesLista = params.docentes.slice(0, 12)
  const extractosMinerd = minerdLista.map((f) => `<li><strong>${escapeHtml(f.documento)}</strong> (${escapeHtml(f.ubicacion)}): ${escapeHtml(f.texto.slice(0, 240))}</li>`).join('')
  const extractosDocentes = docentesLista.map((f) => `<li><strong>${escapeHtml(f.documento)}</strong> (${escapeHtml(f.ubicacion)}): ${escapeHtml(f.texto.slice(0, 240))}</li>`).join('')
  const periodos = ['Período I', 'Período II', 'Período III', 'Período IV']
  const filas = periodos.map((p) => `<tr><td>${p}</td><td>Competencias específicas de ${escapeHtml(params.asignatura)} para ${escapeHtml(p)} según el Diseño Curricular MINERD.</td><td>Indicadores de logro de ${escapeHtml(params.asignatura)} para ${escapeHtml(p)}.</td><td>Contenidos claves de ${escapeHtml(params.asignatura)} correspondientes a ${escapeHtml(p)}.</td></tr>`).join('')
  return `<h1>Planificación general del curso · ${escapeHtml(params.asignatura)}</h1>
<p><strong>Curso:</strong> ${escapeHtml(params.curso)} · <strong>Año escolar:</strong> ${escapeHtml(params.anio)} · <strong>Período:</strong> ${escapeHtml(params.periodo)}</p>
${params.modeloNombre ? `<p><strong>Planificación Modelo de referencia:</strong> ${escapeHtml(params.modeloNombre)}</p>` : '<p><strong>Diseño:</strong> estructura y apartados conforme a los estándares del Diseño Curricular MINERD.</p>'}
<h2>1. Presentación</h2>
<p>La presente planificación general del curso de <strong>${escapeHtml(params.asignatura)}</strong> para <strong>${escapeHtml(params.curso)}</strong> organiza el proceso de enseñanza-aprendizaje durante el año escolar <strong>${escapeHtml(params.anio)}</strong>, articulando competencias fundamentales, competencias específicas, indicadores de logro, contenidos, estrategias, recursos y evaluación de acuerdo con el Currículo Nacional.</p>
<h2>2. Competencias fundamentales</h2>
<ul><li>Competencia Comunicativa</li><li>Competencia de Pensamiento Lógico, Creativo y Crítico</li><li>Competencia de Resolución de Problemas</li><li>Competencia Científica y Tecnológica</li><li>Competencia Ética y Ciudadana</li><li>Competencia de Desarrollo Personal y Espiritual</li><li>Competencia Ambiental y de la Salud</li></ul>
<h2>3. Propósito general del área</h2>
<p>Desarrollar en los estudiantes de ${escapeHtml(params.curso)} las competencias necesarias para comprender, aplicar y valorar los aprendizajes de ${escapeHtml(params.asignatura)}, integrando los referentes curriculares del MINERD y las mejoras derivadas del acompañamiento pedagógico.</p>
<h2>4. Especificación curricular aplicada por período</h2>
<p>${escapeHtml(params.regInfo)}</p>
${params.espInfo ? `<p><strong>Especificaciones del registro de grado:</strong></p><p>${escapeHtml(params.espInfo)}</p>` : ''}
<table style="width:100%;border-collapse:collapse" border="1"><thead><tr><th>Período</th><th>Competencias Específicas (CE)</th><th>Indicadores de Logro (IL)</th><th>Contenidos Claves</th></tr></thead><tbody>${filas}</tbody></table>
<h2>5. Contenidos por período</h2>
<ul><li><strong>Conceptuales:</strong> conceptos, principios y hechos fundamentales de ${escapeHtml(params.asignatura)} organizados por período.</li><li><strong>Procedimentales:</strong> procedimientos, técnicas y estrategias para aplicar los aprendizajes en situaciones reales.</li><li><strong>Actitudinales:</strong> valores, actitudes y disposiciones para la convivencia y la participación responsable.</li></ul>
<h2>6. Estrategias y técnicas de enseñanza-aprendizaje</h2>
<ul><li>Aprendizaje basado en proyectos y resolución de problemas del entorno.</li><li>Indagación, trabajo colaborativo, debates y exposiciones.</li><li>Uso de recursos digitales, lectura crítica y retroalimentación continua.</li></ul>
<h2>7. Recursos y materiales</h2>
<ul><li>Recursos del entorno, materiales impresos y recursos digitales.</li><li>Libro Abierto del MINERD, videos, organizadores gráficos y recursos TIC.</li></ul>
<h2>8. Evaluación</h2>
<ul><li>Evaluación diagnóstica, formativa y sumativa.</li><li>Técnicas e instrumentos: observación, rúbricas, listas de cotejo, portafolio y pruebas escritas.</li><li>Criterios de evaluación alineados a los indicadores de logro.</li></ul>
<h2>9. Mejoras sugeridas a partir del histórico (Documentos Docentes)</h2>
<ul>${extractosDocentes || `<li>Reforzar la planificación por período, la retroalimentación oportuna y el uso de evidencias de aprendizaje.</li>`}</ul>
<h2>10. Referencias y base normativa MINERD</h2>
<ul>${extractosMinerd || `<li>Diseño Curricular del Nivel ${escapeHtml(params.curso)} - MINERD.</li>`}</ul>`
}
function RefImage({ fileRef, style, className, alt }: { fileRef?: string; style?: React.CSSProperties; className?: string; alt?: string }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    if (!fileRef) { setSrc(''); return }
    const cached = fileCache.get(fileRef)
    if (cached) { setSrc(cached); return }
    let alive = true
    downloadFileAsDataUrl(fileRef).then((d) => { fileCache.set(fileRef, d); if (alive) setSrc(d) }).catch(() => { /* sin imagen */ })
    return () => { alive = false }
  }, [fileRef])
  if (!src) return <div className={className} style={{ ...style, background: 'linear-gradient(135deg,#0082AD,#0A1F2B)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><BookOpenRegular /></div>
  return <img className={className} src={src} alt={alt ?? ''} style={style} />
}

const useStyles = makeStyles({
  card: { padding: '16px', display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '16px' },
  actions: { display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' },
  head: { width: '100%', height: '180px', objectFit: 'cover', borderRadius: '12px', display: 'block' },
  label: { border: '1px solid var(--borde)', borderRadius: '10px', padding: '12px' },
  unit: { border: '1px solid var(--borde)', borderRadius: '12px', padding: '14px', marginBottom: '14px' },
  unitImgWrap: { position: 'relative', borderRadius: '12px', overflow: 'hidden' },
  unitImg: { width: '100%', height: '170px', objectFit: 'cover', display: 'block' },
  imgBtn: { position: 'absolute', top: '8px', right: '8px' },
  actThumb: { width: '100%', maxHeight: '150px', objectFit: 'cover', borderRadius: '10px', display: 'block', marginTop: '6px' },
})

/**
 * Aula virtual de una asignatura (estilo Moodle): encabezado, etiquetas, unidades de
 * aprendizaje con recursos y actividades, entregas con calificación y registro de calificaciones.
 */
export function CursoAsignaturaPage() {
  const styles = useStyles()
  const toaster = useToastController()
  const params = useParams()
  const { user, gradeById, subjectById, students, students: allStudents, grades, periods, teacherById, refreshCatalogs } = useApp()
  const pagesCol = useCollection<CoursePage>(dataService.getCoursePages, dataService.saveCoursePage, dataService.deleteCoursePage)
  const enrollmentsCol = useCollection<Enrollment>(dataService.getEnrollments)
  const registrosCol = useCollection<GradeRegister>(dataService.getGradeRegisters)
  const gradesCol = useCollection<GradeSection>(dataService.getGrades, dataService.saveGrade)
  const assignmentsCol = useCollection<TeacherAssignment>(dataService.getTeacherAssignments)
  const [planOpen, setPlanOpen] = useState(false)
  const [planIaOpen, setPlanIaOpen] = useState(false)
  const [planBusy, setPlanBusy] = useState(false)
  const [planDoc, setPlanDoc] = useState<{ url: string; modulo: string } | null>(null)
  const [planEditId, setPlanEditId] = useState<string | null>(null)
  const [planEditUrl, setPlanEditUrl] = useState<string | null>(null)
  const [planEditing, setPlanEditing] = useState(false)
  const [planPreview, setPlanPreview] = useState('')
  const [planPreviewUrl, setPlanPreviewUrl] = useState('')
  const [planesUnidad, setPlanesUnidad] = useState<Record<string, string>>({})
  const [planUnidadId, setPlanUnidadId] = useState<string | null>(null)
  const [informeUnidad, setInformeUnidad] = useState<{ unidadId: string; texto: string } | null>(null)
  const [datosUnidad, setDatosUnidad] = useState<{ unidadId: string; tema: string; descripcion: string } | null>(null)
  const [unidadBusy, setUnidadBusy] = useState(false)
  const [unidadesBusy, setUnidadesBusy] = useState(false)
  const [corrigiendoAct, setCorrigiendoAct] = useState<string | null>(null)
  const [refDocsBusy, setRefDocsBusy] = useState(false)
  const refDocsInput = useRef<HTMLInputElement>(null)
  const [planForm, setPlanForm] = useState({ periodo: 'Año escolar completo (Períodos I, II, III y IV)', observaciones: '' })
  const [anioVigente] = useAnioVigente()
  const [planIaWorkflowOpen, setPlanIaWorkflowOpen] = useState(false)
  const [planIaBusqueda, setPlanIaBusqueda] = useState(false)
  const [planIaFuentes, setPlanIaFuentes] = useState<FragmentoPlanFuente[]>([])
  const [planIaMantener, setPlanIaMantener] = useState<Record<string, boolean>>({})
  const [planIaPrompt, setPlanIaPrompt] = useState('')
  const [planIaMostrarFuentes, setPlanIaMostrarFuentes] = useState(true)
  const [planIaEditando, setPlanIaEditando] = useState(false)
  const [planIaError, setPlanIaError] = useState('')
  const [subiendoPlanCurso, setSubiendoPlanCurso] = useState(false)
  const [subiendoPlanModelo, setSubiendoPlanModelo] = useState(false)
  const planCursoInputRef = useRef<HTMLInputElement>(null)
  const planModeloInputRef = useRef<HTMLInputElement>(null)

  const gradeId = params.gradeId ?? ''
  const section = decodeURIComponent(params.section ?? '')
  const subjectId = params.subjectId ?? ''
  const pageId = `${subjectId}|${gradeId}|${section}`

  const [draft, setDraft] = useState<CoursePage | null>(null)
  const [tab, setTab] = useState('curso')
  const [busy, setBusy] = useState(false)
  const [filtroEstudiante, setFiltroEstudiante] = useState('')
  const [colapsadas, setColapsadas] = useState<Record<string, boolean>>({})
  const headerRef = useRef<HTMLInputElement>(null)
  const labelImgRef = useRef<HTMLInputElement>(null)
  const recursoFileRef = useRef<HTMLInputElement>(null)
  const entregaFileRef = useRef<HTMLInputElement>(null)
  const guiaActFileRef = useRef<HTMLInputElement>(null)
  const unidadImgRef = useRef<HTMLInputElement>(null)
  const actImgRef = useRef<HTMLInputElement>(null)
  const [unidadImgTarget, setUnidadImgTarget] = useState<string | null>(null)
  const studentFileRef = useRef<HTMLInputElement>(null)
  const [studentActividad, setStudentActividad] = useState<string | null>(null)
  const loadedRef = useRef(false)
  const savedRef = useRef('')
  const [nuevoLabel, setNuevoLabel] = useState<CursoLabel | null>(null)
  const [nuevoRecurso, setNuevoRecurso] = useState<{ unidadId: string; recurso: CursoRecurso } | null>(null)
  const [nuevaActividad, setNuevaActividad] = useState<{ unidadId: string; act: CursoActividad } | null>(null)
  const [actividadVista, setActividadVista] = useState<{ unidad: CursoUnidad; actividad: CursoActividad } | null>(null)
  const [entregaTarget, setEntregaTarget] = useState<{ unidadId: string; actividadId: string } | null>(null)
  const [entregaEstudiante, setEntregaEstudiante] = useState('')

  const grade = gradeById(gradeId)
  const subject = subjectById(subjectId)
  const gradeRec: GradeSection | undefined = grade
  const allGrades = gradesCol.items.length ? gradesCol.items : grades
  const subjectRecord = allGrades.find((g) => g.id === gradeId) ?? gradeRec
  const planesClase = subjectRecord?.classPlans ?? []

  // Crear/cargar la página del curso (solo una vez).
  useEffect(() => {
    if (pagesCol.loading || loadedRef.current) return
    loadedRef.current = true
    const existing = pagesCol.items.find((p) => p.id === pageId)
    if (existing) { setDraft(existing); savedRef.current = JSON.stringify({ ...existing, updatedAt: '' }); return }
    const nuevo: CoursePage = {
      id: pageId,
      gradeId,
      section,
      subjectId,
      curso: gradeRec ? cursoNombre(gradeRec) : `${section}`,
      labels: [],
      units: [],
      entregas: [],
      updatedAt: new Date().toISOString(),
    }
    savedRef.current = JSON.stringify({ ...nuevo, updatedAt: '' })
    setDraft(nuevo)
    void pagesCol.save(nuevo)
  }, [pagesCol.loading, pagesCol.items, pageId, gradeId, section, subjectId, gradeRec])

  const estudiantesCurso = useMemo(() => {
    const ids = new Set(enrollmentsCol.items.filter((e) => e.gradeId === gradeId).map((e) => e.studentId))
    const list = allStudents.filter((s) => s.gradeId === gradeId || ids.has(s.id))
    return list.sort((a, b) => a.fullName.localeCompare(b.fullName))
  }, [allStudents, enrollmentsCol.items, gradeId])

  const activePeriod = periods.find((p) => p.isActive) ?? periods[0]
  const asignacionesMateria = assignmentsCol.items.filter(
    (a) => a.gradeId === gradeId && a.subjectId === subjectId && (!activePeriod || a.periodId === activePeriod.id || !a.periodId),
  )
  const docentesAsignados = [...new Set(asignacionesMateria.map((a) => a.teacherId))]
    .map((id) => teacherById(id)?.fullName ?? '')
    .filter(Boolean)
  const esGestor = user?.roles.some((r) => ['admin', 'tecnologia', 'coordinacion'].includes(r)) ?? false
  const esDocente = user?.roles.includes('docente') ?? false
  const teacherId = user?.teacherId ?? ''
  const asignadoDocente = !!teacherId && asignacionesMateria.some((a) => a.teacherId === teacherId)
  const esTitularCurso = !!teacherId && !!draft && allGrades.some((g) => g.leadTeacherId === teacherId && cursoNombre(g) === draft.curso)
  const editable = esGestor || (esDocente && (asignadoDocente || esTitularCurso))
  const docenteTitular = esTitularCurso ? (teacherById(teacherId)?.fullName ?? user?.displayName ?? '') : ''
  const docentesMostrar = docentesAsignados.length ? docentesAsignados : (docenteTitular ? [docenteTitular] : [])
  const studentId = user?.studentId ?? ''
  const isStudent = !!studentId && !editable

  // Autoguardado: persiste los cambios (recursos, actividades, etiquetas, etc.) poco después de editarlos.
  useEffect(() => {
    if (!draft || !editable || !loadedRef.current) return
    const key = JSON.stringify({ ...draft, updatedAt: '' })
    if (key === savedRef.current) return
    const t = setTimeout(() => {
      savedRef.current = key
      void pagesCol.save({ ...draft, updatedAt: new Date().toISOString() })
    }, 1200)
    return () => clearTimeout(t)
  }, [draft, editable, pagesCol])

  const guardar = async () => {
    if (!draft) return
    setBusy(true)
    try {
      const next = { ...draft, updatedAt: new Date().toISOString() }
      await pagesCol.save(next)
      savedRef.current = JSON.stringify({ ...next, updatedAt: '' })
      setDraft(next)
      toaster.dispatchToast('Aula virtual guardada.', { intent: 'success' })
    } catch (e) {
      toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const subirHeader = async (file: File | undefined) => {
    if (!file || !draft) return
    setBusy(true)
    try {
      const ref = await uploadFile('AulasVirtuales/Portadas', file.name, file)
      try { fileCache.set(ref.id, await downloadFileAsDataUrl(ref.id)) } catch { /* se resolverá al mostrar */ }
      setDraft({ ...draft, headerRef: ref.id })
      toaster.dispatchToast('Imagen de encabezado subida. Recuerda guardar.', { intent: 'success' })
    } catch (e) {
      toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' })
    } finally {
      setBusy(false)
      if (headerRef.current) headerRef.current.value = ''
    }
  }

  const subirLabelImg = async (file: File | undefined) => {
    if (!file || !nuevoLabel) return
    setBusy(true)
    try {
      const ref = await uploadFile('AulasVirtuales/Etiquetas', file.name, file)
      setNuevoLabel({ ...nuevoLabel, imageRef: ref.id })
    } catch (e) { toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' }) } finally { setBusy(false); if (labelImgRef.current) labelImgRef.current.value = '' }
  }

  const subirRecurso = async (file: File | undefined) => {
    if (!file || !nuevoRecurso) return
    setBusy(true)
    try {
      const ref = await uploadFile('AulasVirtuales/Recursos', file.name, file)
      setNuevoRecurso({ ...nuevoRecurso, recurso: { ...nuevoRecurso.recurso, ref: ref.id, nombre: file.name } })
    } catch (e) { toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' }) } finally { setBusy(false); if (recursoFileRef.current) recursoFileRef.current.value = '' }
  }

  /** Sube la imagen del tema de una unidad de aprendizaje. */
  const subirImagenUnidad = async (file: File | undefined) => {
    if (!file || !unidadImgTarget) return
    const uid = unidadImgTarget
    setBusy(true)
    try {
      const ref = await uploadFile('AulasVirtuales/Unidades', file.name, file)
      fileCache.set(ref.id, await downloadFileAsDataUrl(ref.id).catch(() => ''))
      setUnidad(uid, { imageRef: ref.id })
      toaster.dispatchToast('Imagen de la unidad subida. Recuerda guardar.', { intent: 'success' })
    } catch (e) { toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' }) } finally { setBusy(false); if (unidadImgRef.current) unidadImgRef.current.value = ''; setUnidadImgTarget(null) }
  }

  /** Sube la imagen relacionada con la actividad que se está creando/editando. */
  const subirImagenActividad = async (file: File | undefined) => {
    if (!file || !nuevaActividad) return
    setBusy(true)
    try {
      const ref = await uploadFile('AulasVirtuales/Actividades', file.name, file)
      fileCache.set(ref.id, await downloadFileAsDataUrl(ref.id).catch(() => ''))
      setNuevaActividad({ ...nuevaActividad, act: { ...nuevaActividad.act, imageRef: ref.id } })
    } catch (e) { toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' }) } finally { setBusy(false); if (actImgRef.current) actImgRef.current.value = '' }
  }

  /** Sube el documento guía de la actividad que se está creando/editando. */
  const subirGuia = async (file: File | undefined) => {
    if (!file || !nuevaActividad) return
    setBusy(true)
    try {
      const ref = await uploadFile('AulasVirtuales/Guias', file.name, file)
      setNuevaActividad({ ...nuevaActividad, act: { ...nuevaActividad.act, guiaRef: ref.id, guiaNombre: file.name } })
    } catch (e) { toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' }) } finally { setBusy(false); if (guiaActFileRef.current) guiaActFileRef.current.value = '' }
  }

  const subirEntrega = async (file: File | undefined) => {
    if (!file || !draft || !entregaTarget || !entregaEstudiante) return
    setBusy(true)
    try {
      const ref = await uploadAndShare('AulasVirtuales/Entregas', file)
      const entrega: CursoEntrega = {
        id: genId('ent'),
        actividadId: entregaTarget.actividadId,
        studentId: entregaEstudiante,
        archivos: [{ name: file.name, url: ref.webUrl, ref: ref.id }],
        fecha: new Date().toISOString(),
      }
      setDraft({ ...draft, entregas: [...draft.entregas, entrega] })
      toaster.dispatchToast('Entrega registrada. Recuerda guardar.', { intent: 'success' })
      setEntregaTarget(null)
    } catch (e) { toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' }) } finally { setBusy(false); if (entregaFileRef.current) entregaFileRef.current.value = '' }
  }

  /** El estudiante entrega su propia actividad (se asigna automáticamente a su cuenta). */
  const subirEntregaEstudiante = async (file: File | undefined, actividadId: string) => {
    if (!file || !draft || !studentId) return
    setBusy(true)
    try {
      const ref = await uploadAndShare('AulasVirtuales/Entregas', file)
      const entrega: CursoEntrega = {
        id: genId('ent'),
        actividadId,
        studentId,
        archivos: [{ name: file.name, url: ref.webUrl, ref: ref.id }],
        fecha: new Date().toISOString(),
      }
      const next = { ...draft, entregas: [...draft.entregas, entrega] }
      setDraft(next)
      savedRef.current = JSON.stringify({ ...next, updatedAt: '' })
      await pagesCol.save(next)
      toaster.dispatchToast('Actividad entregada.', { intent: 'success' })
    } catch (e) {
      toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' })
    } finally {
      setBusy(false)
      if (studentFileRef.current) studentFileRef.current.value = ''
    }
  }

  const addLabel = () => {
    if (!draft || !nuevoLabel?.texto.trim()) return
    setDraft({ ...draft, labels: [...draft.labels, { ...nuevoLabel, id: genId('lbl') }] })
    setNuevoLabel(null)
  }
  const addUnidad = () => {
    if (!draft) return
    const u: CursoUnidad = { id: genId('uni'), titulo: `Unidad ${draft.units.length + 1}`, recursos: [], actividades: [] }
    setDraft({ ...draft, units: [...draft.units, u] })
  }
  const setUnidad = (uid: string, patch: Partial<CursoUnidad>) => {
    if (!draft) return
    setDraft({ ...draft, units: draft.units.map((u) => (u.id === uid ? { ...u, ...patch } : u)) })
  }
  const delUnidad = (uid: string) => draft && setDraft({ ...draft, units: draft.units.filter((u) => u.id !== uid) })

  const registrarInformeUnidad = async (uid: string, texto: string) => {
    if (!draft) return
    setBusy(true)
    try {
      const next = {
        ...draft,
        updatedAt: new Date().toISOString(),
        units: draft.units.map((u) => (u.id === uid ? { ...u, informe: texto, informeFecha: todayIso() } : u)),
      }
      await pagesCol.save(next)
      savedRef.current = JSON.stringify({ ...next, updatedAt: '' })
      setDraft(next)
      toaster.dispatchToast('Informe de ejecución guardado.', { intent: 'success' })
    } catch (e) {
      toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' })
    } finally {
      setBusy(false)
    }
  }

  /** Genera automáticamente las unidades de aprendizaje (con actividades) desde la planificación del curso. */
  const generarUnidadesDesdePlan = async () => {
    if (!draft) return
    const planHtml = planesClase[0]?.html ?? ''
    if (!planHtml) { toaster.dispatchToast('Primero crea la planificación del curso.', { intent: 'error' }); return }
    const planTexto = planHtml.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').slice(0, 7000)
    const asignatura = subject?.name ?? 'Asignatura'
    const registro = registrosCol.items.find((r) => r.curso === draft.curso)
    const esp = registro?.especificaciones?.[asignatura] ?? {}
    const espTexto = [esp.p1, esp.p2, esp.p3, esp.p4].filter(Boolean).join(' | ').slice(0, 2000)
    setUnidadesBusy(true)
    try {
      const prompt = `Eres diseñador curricular del MINERD. A partir de la PLANIFICACIÓN GENERAL del curso de "${asignatura}" (${draft.curso}), crea las UNIDADES DE APRENDIZAJE del período. Devuelve SOLO JSON válido:
{"unidades":[{"titulo":"Unidad 1: ...","tema":"...","introduccion":"2-3 frases","desde":"YYYY-MM-DD","hasta":"YYYY-MM-DD","actividades":[{"titulo":"...","instrucciones":"...","puntos":10}]}]}
Reglas: entre 4 y 8 unidades; 2 a 4 actividades por unidad; coherentes con contenidos y competencias.
Planificación:\n${planTexto}${espTexto ? `\nEspecificaciones curriculares: ${espTexto}` : ''}`
      const raw = await aiChat([
        { role: 'system', content: 'Diseñador curricular MINERD. Devuelve JSON.' },
        { role: 'user', content: prompt },
      ], { jsonMode: true, temperature: 0.4, maxTokens: 3000 })
      const parsed = parseAiJson<{ unidades: Array<Record<string, unknown>> }>(raw)
      if (!parsed?.unidades?.length) throw new Error('La IA no devolvió unidades. Intenta de nuevo.')
      const nuevas: CursoUnidad[] = parsed.unidades.map((u, i) => {
        const acts = Array.isArray(u.actividades) ? (u.actividades as Array<Record<string, unknown>>) : []
        return {
          id: genId('uni'),
          titulo: typeof u.titulo === 'string' && u.titulo ? u.titulo : `Unidad ${i + 1}`,
          tema: typeof u.tema === 'string' ? u.tema : undefined,
          introduccion: typeof u.introduccion === 'string' ? u.introduccion : undefined,
          aiCreated: true,
          desde: typeof u.desde === 'string' ? u.desde : undefined,
          hasta: typeof u.hasta === 'string' ? u.hasta : undefined,
          recursos: [],
          actividades: acts.map((a) => ({
            id: genId('act'),
            titulo: typeof a.titulo === 'string' && a.titulo ? a.titulo : 'Actividad',
            instrucciones: typeof a.instrucciones === 'string' ? a.instrucciones : undefined,
            puntos: typeof a.puntos === 'number' ? a.puntos : 10,
          })),
        }
      })
      const next = { ...draft, updatedAt: new Date().toISOString(), units: [...draft.units, ...nuevas] }
      await pagesCol.save(next)
      savedRef.current = JSON.stringify({ ...next, updatedAt: '' })
      setDraft(next)
      toaster.dispatchToast(`${nuevas.length} unidad(es) generadas. Puedes editarlas o eliminarlas.`, { intent: 'success' })
    } catch (e) {
      toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' })
    } finally {
      setUnidadesBusy(false)
    }
  }

  const subirRefDocs = async (files: FileList | null) => {
    if (!files || !draft) return
    setRefDocsBusy(true)
    try {
      const docs = [...(draft.planRefDocs ?? [])]
      for (const file of Array.from(files)) {
        let text = ''
        if (/\.pdf$/i.test(file.name) || /pdf/i.test(file.type)) {
          try { text = (await extractPdfText(file)).slice(0, 12000) } catch { /* sin texto */ }
        }
        const ref = await uploadAndShare('Planificaciones/Referencias', file)
        docs.push({ ref: ref.id, name: file.name, text })
      }
      const next = { ...draft, planRefDocs: docs, updatedAt: new Date().toISOString() }
      await pagesCol.save(next)
      setDraft(next)
      toaster.dispatchToast('Documentos de referencia guardados. La IA los usará al generar la planificación.', { intent: 'success' })
    } catch (e) {
      toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' })
    } finally {
      setRefDocsBusy(false)
    }
  }

  const addRecurso = () => {
    if (!draft || !nuevoRecurso) return
    const u = draft.units.find((x) => x.id === nuevoRecurso.unidadId)
    if (!u) return
    const existe = u.recursos.some((r) => r.id === nuevoRecurso.recurso.id)
    const recursos = existe
      ? u.recursos.map((r) => (r.id === nuevoRecurso.recurso.id ? nuevoRecurso.recurso : r))
      : [...u.recursos, { ...nuevoRecurso.recurso, id: genId('rec') }]
    setUnidad(u.id, { recursos })
    setNuevoRecurso(null)
  }

  /** Abre un recurso: enlace en el navegador, o archivo desde OneDrive. */
  const abrirRecurso = async (r: CursoRecurso) => {
    try {
      if (r.tipo === 'enlace' && r.url) {
        const bad = /ejemplo|example\.|dominio/i.test(r.url)
        window.open(bad ? `https://www.google.com/search?q=${encodeURIComponent(r.titulo || '')}` : r.url, '_blank')
        return
      }
      if (r.ref) { const url = await getFileDownloadUrl(r.ref); window.open(url, '_blank'); return }
      if (r.url) { window.open(r.url, '_blank'); return }
      const q = encodeURIComponent(r.titulo || 'recurso')
      window.open(r.tipo === 'video' ? `https://www.youtube.com/results?search_query=${q}` : `https://www.google.com/search?q=${q}`, '_blank')
    } catch (error) {
      toaster.dispatchToast(graphErrorMessage(error), { intent: 'error' })
    }
  }
  /** Abre el documento guía de una actividad. */
  const abrirGuia = async (ref: string) => {
    try { const url = await getFileDownloadUrl(ref); window.open(url, '_blank') }
    catch (error) { toaster.dispatchToast(graphErrorMessage(error), { intent: 'error' }) }
  }

  const addActividad = () => {
    if (!draft || !nuevaActividad || !nuevaActividad.act.titulo.trim()) return
    const u = draft.units.find((x) => x.id === nuevaActividad.unidadId)
    if (!u) return
    const act = nuevaActividad.act
    const existe = u.actividades.some((x) => x.id === act.id)
    const actividades = existe
      ? u.actividades.map((x) => (x.id === act.id ? act : x))
      : [...u.actividades, { ...act, id: genId('act') }]
    setUnidad(u.id, { actividades })
    setNuevaActividad(null)
  }

  const setEntregaCal = (id: string, patch: Partial<CursoEntrega>) => draft && setDraft({ ...draft, entregas: draft.entregas.map((e) => (e.id === id ? { ...e, ...patch } : e)) })

  const corregirActividadIA = async (act: CursoActividad) => {
    if (!draft || !editable) return
    const entregas = draft.entregas.filter((e) => e.actividadId === act.id)
    if (!entregas.length) { toaster.dispatchToast('No hay entregas registradas para esta actividad.', { intent: 'error' }); return }
    const pendientes = entregas.filter((e) => !String(e.calificacion ?? '').trim())
    if (!pendientes.length) { toaster.dispatchToast('Todas las entregas de esta actividad ya están calificadas.', { intent: 'success' }); return }
    setCorrigiendoAct(act.id)
    let next = draft
    let ok = 0
    let errores = 0
    let ultimoError = ''
    for (const e of pendientes) {
      try {
        const alumno = estudiantesCurso.find((s) => s.id === e.studentId)?.fullName ?? allStudents.find((s) => s.id === e.studentId)?.fullName ?? e.studentId
        const res = await calificarEntregaActividad(act, e, alumno)
        next = {
          ...next,
          entregas: next.entregas.map((x) => (x.id === e.id ? { ...x, calificacion: String(res.calificacion), comentario: res.comentario || x.comentario } : x)),
        }
        setDraft(next)
        ok++
      } catch (err) {
        errores++
        ultimoError = err instanceof Error ? err.message : 'Error al calificar la entrega.'
      }
    }
    if (ok > 0) {
      try {
        const saved = { ...next, updatedAt: new Date().toISOString() }
        await pagesCol.save(saved)
        savedRef.current = JSON.stringify({ ...saved, updatedAt: '' })
        setDraft(saved)
      } catch (e) {
        toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' })
      }
    }
    if (ok > 0) {
      toaster.dispatchToast(`Corrección con IA: ${ok} entrega(s) calificada(s)${errores ? `; ${errores} con error: ${ultimoError}` : ''}.`, { intent: errores ? 'warning' : 'success' })
    } else {
      toaster.dispatchToast(`No se pudo calificar ninguna entrega: ${ultimoError}`, { intent: 'error' })
    }
    setCorrigiendoAct(null)
  }

  const entregaDe = (actividadId: string, studentId: string) => draft?.entregas.find((e) => e.actividadId === actividadId && e.studentId === studentId)
  const estudiantesVista = filtroEstudiante ? estudiantesCurso.filter((s) => s.id === filtroEstudiante) : estudiantesCurso

  if (pagesCol.loading || assignmentsCol.loading || !draft) return <Spinner label="Cargando aula virtual…" />

  const courseRecs = grades.filter((g) => cursoNombre(g) === draft.curso)
  const subjectName = subject?.name ?? (gradeRec ? asignaturaDe(gradeRec) : 'Asignatura')

  const calcularNotaUnidad = (u: CursoUnidad, studentId: string): number | null => {
    const filas: { nota: number; peso: number | null }[] = []
    for (const a of u.actividades) {
      const e = entregaDe(a.id, studentId)
      const raw = String(e?.calificacion ?? '').replace(',', '.').trim()
      if (!raw) continue
      const n = Number(raw)
      if (!Number.isFinite(n)) continue
      filas.push({ nota: Math.max(0, Math.min(100, n)), peso: a.peso != null && a.peso > 0 ? a.peso : null })
    }
    if (!filas.length) return null
    const conPeso = filas.filter((f) => f.peso != null)
    let total = 0
    if (u.modoCalculo === 'suma') {
      total = conPeso.length
        ? filas.reduce((acc, f) => acc + (f.peso != null ? (f.nota / 100) * f.peso : 0), 0)
        : filas.reduce((acc, f) => acc + f.nota, 0)
    } else if (conPeso.length) {
      const sumaPesos = conPeso.reduce((acc, f) => acc + (f.peso ?? 0), 0)
      const ponderado = filas.reduce((acc, f) => acc + (f.peso != null ? f.nota * f.peso : 0), 0)
      total = sumaPesos > 0 ? ponderado / sumaPesos : filas.reduce((acc, f) => acc + f.nota, 0) / filas.length
    } else {
      total = filas.reduce((acc, f) => acc + f.nota, 0) / filas.length
    }
    return Math.round(Math.max(0, Math.min(100, total)) * 100) / 100
  }

  /** Abre el formulario de planificación, precargando la planificación existente si la hay. */
  const abrirPlanClase = () => {
    const existente = planesClase[0]
    const legacy = !!existente?.url && /\.html?(\?|$)/i.test(existente.url) && !existente.html
    setPlanDoc(null)
    setPlanEditId(existente?.id ?? null)
    setPlanEditUrl(legacy ? null : (existente?.url ?? null))
    setPlanEditing(!!existente)
    setPlanPreview(existente?.html ?? '')
    setPlanPreviewUrl('')
    if (legacy && existente?.ref) void migrarPlanLegacy(existente)
    else if (!existente?.html && existente?.ref) downloadFileAsDataUrl(existente.ref).then(setPlanPreviewUrl).catch(() => { /* sin vista previa */ })
    setPlanOpen(true)
  }

  /** Descarga el PDF de la planificación del curso de la asignatura. */
  const descargarPlanCurso = async () => {
    const p = planesClase[0]
    if (!p) return
    try {
      if (p.html) { await downloadPlanPdf(p.html, p.titulo); return }
      const refId = p.ref ?? await resolverRefPlan(p.titulo)
      if (!refId) { if (p.url) window.open(p.url, '_blank'); return }
      const dataUrl = await downloadFileAsDataUrl(refId)
      await downloadPlanPdf(await (await fetch(dataUrl)).text(), p.titulo)
    } catch (error) {
      toaster.dispatchToast(graphErrorMessage(error), { intent: 'error' })
    }
  }

  /** Convierte una planificación antigua (HTML) a PDF y actualiza el registro. */
  const migrarPlanLegacy = async (p: SubjectPlan) => {
    setPlanBusy(true)
    try {
      const refId = p.ref ?? await resolverRefPlan(p.titulo)
      if (!refId) { toaster.dispatchToast('No se encontró el archivo anterior. Pulsa Regenerar con IA.', { intent: 'error' }); return }
      const dataUrl = await downloadFileAsDataUrl(refId)
      const text = await (await fetch(dataUrl)).text()
      if (!text.trim().startsWith('<')) return
      const file = new File([await htmlToPdfBlob(text, p.titulo)], `${p.titulo.replace(/[^\w.-]+/g, '_')}.pdf`, { type: 'application/pdf' })
      const ref2 = await uploadAndShare('Planificaciones', file)
      if (subjectRecord) {
        const plans = (subjectRecord.classPlans ?? []).map((x) => (x.id === p.id ? { ...x, url: ref2.webUrl, ref: ref2.id, html: text } : x))
        await dataService.saveGrade({ ...subjectRecord, classPlans: plans })
        await gradesCol.refresh()
      }
      setPlanPreview(text)
      setPlanEditUrl(ref2.webUrl)
      setPlanDoc({ url: ref2.webUrl, modulo: 'Planificación actualizada al nuevo formato (PDF).' })
    } catch {
      toaster.dispatchToast('No se pudo convertir la planificación anterior. Pulsa Regenerar con IA.', { intent: 'error' })
    } finally {
      setPlanBusy(false)
    }
  }

  /** Genera la planificación general del curso (asignatura) a partir del Registro de Grado. */
  const generarPlanCurso = async (opts?: { fragmentos?: FragmentoPlanFuente[]; promptExtra?: string }) => {
    if (!draft) return
    setPlanBusy(true)
    try {
      const registro = registrosCol.items.find((r) => r.curso === draft.curso)
      const asignatura = subject?.name ?? 'Asignatura'
      const esp = registro?.especificaciones?.[asignatura] ?? {}
      const modelo = courseRecs.find((g) => g.planTemplateName)
      const template = (modelo?.planTemplateText ?? courseRecs[0]?.planTemplateText ?? '').slice(0, 5000)
      const fuentesSeleccionadas = opts?.fragmentos ?? []
      const fuentesMinerd = fuentesSeleccionadas.filter((f) => f.origen === 'Documentos MINERD')
      const fuentesDocentes = fuentesSeleccionadas.filter((f) => f.origen === 'Documentos Docentes')
      const fuentesMinerdTexto = fuentesMinerd.length ? construirTextoFuentes(fuentesMinerd, 9000) : ''
      const fuentesDocentesTexto = fuentesDocentes.length ? construirTextoFuentes(fuentesDocentes, 7000) : ''
      const promptExtra = (opts?.promptExtra ?? '').trim()
      const centro = registro?.centro
      const regInfo = [
        centro?.nombre ? `Centro: ${centro.nombre}` : '',
        centro?.regional ? `Regional: ${centro.regional}` : '',
        centro?.distrito ? `Distrito: ${centro.distrito}` : '',
        registro?.nivel ? `Nivel: ${registro.nivel}` : '',
        registro?.ciclo ? `Ciclo: ${registro.ciclo}` : '',
        `Curso: ${draft.curso}`,
        `Asignatura: ${asignatura}`,
        registro ? `Estudiantes: ${registro.estudiantes.length}` : '',
      ].filter(Boolean).join(' | ')
      const espInfo = [
        esp.p1 ? `Período I: ${esp.p1}` : '',
        esp.p2 ? `Período II: ${esp.p2}` : '',
        esp.p3 ? `Período III: ${esp.p3}` : '',
        esp.p4 ? `Período IV: ${esp.p4}` : '',
      ].filter(Boolean).join('\n') || '(La sección de especificaciones curriculares del registro de grado está vacía; complétala según el Diseño Curricular MINERD del grado y la asignatura.)'
      const prompt = `Eres un docente de República Dominicana (MINERD). Redacta la PLANIFICACIÓN GENERAL DEL CURSO de la asignatura "${asignatura}" para el curso ${draft.curso}, correspondiente a ${planForm.periodo}. Es la planificación de TODO EL CURSO (del período académico completo), NO de una clase.
${planForm.observaciones ? `Indicaciones del docente: ${planForm.observaciones}` : ''}

Debe contener, en este orden, los siguientes apartados:
1. Encabezado: centro educativo, regional, distrito, nivel, ciclo, grado/curso, asignatura, docente y período académico.
2. Presentación / descripción de la asignatura.
3. Competencias Fundamentales que se desarrollan.
4. Propósito general del área/grado en esta asignatura.
5. ESPECIFICACIÓN CURRICULAR APLICADA POR PERÍODO: una TABLA en texto estructurado (columnas separadas por |) con encabezados "Período", "Competencias Específicas (CE)", "Indicadores de Logro (IL)" y "Contenidos Claves", con una fila por período (Período I, II, III y IV).
6. Contenidos por período (conceptuales, procedimentales y actitudinales).
7. Estrategias y técnicas de enseñanza-aprendizaje.
8. Recursos y materiales.
9. Evaluación (técnicas e instrumentos, criterios).
10. Bibliografía / referencias.

Información del Registro de Grado (úsala como base principal, especialmente las especificaciones curriculares de "${asignatura}"):
${regInfo}
Especificaciones curriculares registradas por período:
${espInfo}
${template ? `Estructura de referencia (documento modelo del curso):\n"""${template}"""` : 'No existe una planificación Modelo subida para este curso. Crea la planificación con el diseño y la estructura que mejor se ajusten a los estándares del MINERD para esta asignatura y nivel, siguiendo el Diseño Curricular y los apartados indicados.'}
${(draft.planRefDocs ?? []).length ? `Documentos de referencia proporcionados por el docente (úsalos como contenido base):\n${(draft.planRefDocs ?? []).map((d) => `- ${d.name}: ${(d.text ?? '').slice(0, 3000)}`).join('\n')}` : ''}
${fuentesMinerdTexto ? `FRAGMENTOS DE DOCUMENTOS MINERD (fuente normativa y curricular prioritaria para la planificación de "${asignatura}", curso ${draft.curso}, año escolar ${anioVigente}; intégralos como base principal y cita su procedencia):\n"""${fuentesMinerdTexto}"""` : ''}
${fuentesDocentesTexto ? `FRAGMENTOS DE DOCUMENTOS DOCENTES (información histórica de lo realizado hasta el momento en esta asignatura/curso; úsalos como base de reflexión para identificar fortalezas, debilidades y sugerir mejoras concretas que deben quedar incorporadas en esta nueva planificación):\n"""${fuentesDocentesTexto}"""` : ''}
${promptExtra ? `PROMPT / INDICACIONES ADICIONALES DEL DOCENTE (prioritarias, aplícalas): ${promptExtra}` : ''}
${modelo?.planTemplateName ? `Usa el documento modelo "${modelo.planTemplateName}" como referencia de diseño y estructura.` : ''}
Si falta información, complétala según el Diseño Curricular del MINERD para ese grado y asignatura, integrándola coherentemente con lo registrado. Devuelve ÚNICAMENTE el documento en texto estructurado con títulos numerados, tablas con columnas separadas por | y listas con guiones. No uses HTML ni markdown.`
      setPlanIaError('')
      const compactPrompt = `Redacta la planificación general del curso de "${asignatura}" para ${draft.curso}, año escolar ${anioVigente}, en texto estructurado con estas secciones: presentación, competencias, tabla por período, contenidos, estrategias, evaluación y referencias.
${promptExtra ? `Indicaciones del docente: ${promptExtra}` : ''}
${modelo?.planTemplateName ? `Usa como referencia de diseño el documento modelo "${modelo.planTemplateName}".` : 'No hay planificación Modelo: usa el diseño y estructura que mejor se ajusten a los estándares del MINERD para esta asignatura y nivel.'}
${fuentesMinerdTexto ? `Base normativa/curricular MINERD:\n"""${fuentesMinerdTexto.slice(0, 3500)}"""` : ''}
${fuentesDocentesTexto ? `Histórico de Documentos Docentes para reflexionar y proponer mejoras:\n"""${fuentesDocentesTexto.slice(0, 2200)}"""` : ''}
Devuelve solo el documento en texto estructurado, sin HTML ni markdown.`
      const simplePrompt = `Redacta una planificación general del curso de ${asignatura} para ${draft.curso} con estas secciones: presentación, competencias, tabla por período, contenidos, estrategias, evaluación y referencias. Incluye mejoras sugeridas a partir del histórico de Documentos Docentes. Devuelve solo texto estructurado.`
      const pedirIA = async (userPrompt: string, maxTokens: number) => aiChat([
        { role: 'system', content: 'Asistente curricular MINERD. Devuelve únicamente el documento en texto estructurado, sin HTML ni markdown.' },
        { role: 'user', content: userPrompt },
      ], { temperature: 0.3, maxTokens })
      let primerError: unknown = null
      const esperar = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
      const intentar = async (textoPrompt: string, maxTokens: number, veces: number): Promise<string> => {
        for (let i = 0; i < veces; i++) {
          try {
            const r = await pedirIA(textoPrompt, maxTokens)
            if (r && r.trim()) return r.trim()
          } catch (e) {
            if (!primerError) primerError = e
          }
          if (i < veces - 1) await esperar(900 + i * 700)
        }
        return ''
      }
      let respuesta = await intentar(prompt, 2500, 3)
      if (!respuesta) respuesta = await intentar(compactPrompt, 2000, 4)
      if (!respuesta) respuesta = await intentar(simplePrompt, 1800, 4)
      if (!respuesta) {
        const secciones = [
          `Redacta para la planificación general del curso de ${asignatura} (${draft.curso}, ${anioVigente}) las secciones: 1. Presentación, 2. Competencias fundamentales y 3. Propósito general. Devuelve texto estructurado, sin HTML ni markdown.${promptExtra ? ` Indicaciones: ${promptExtra}` : ''}${fuentesMinerdTexto ? ` Contexto MINERD: ${fuentesMinerdTexto.slice(0, 1300)}` : ''}`,
          `Redacta la especificación curricular por períodos (Período I, II, III y IV) para la asignatura ${asignatura} de ${draft.curso}: una tabla en texto con columnas Período | Competencias Específicas | Indicadores de Logro | Contenidos Claves.${espInfo ? ` Especificaciones del registro: ${espInfo.slice(0, 700)}` : ''}${fuentesMinerdTexto ? ` Contexto MINERD: ${fuentesMinerdTexto.slice(0, 1000)}` : ''}`,
          `Redacta las secciones de contenidos por período, estrategias de enseñanza-aprendizaje, recursos, evaluación y referencias para la planificación general de ${asignatura} en ${draft.curso}. Incluye mejoras sugeridas a partir del histórico: ${fuentesDocentesTexto.slice(0, 1200)}. Devuelve texto estructurado, sin HTML ni markdown.`,
        ]
        const partes: string[] = []
        for (const sp of secciones) {
          const t = await intentar(sp, 1600, 4)
          if (t) partes.push(t)
        }
        if (partes.length >= 2) respuesta = partes.join('\n\n')
      }
      if (!respuesta && primerError && !isAiConfigured()) throw primerError
      let limpioBase = ''
      if (respuesta.trim()) {
        const sinCercas = respuesta.replace(/```html?/gi, '').replace(/```/g, '').trim()
        limpioBase = /<h[1-3][\s>]|<table[\s>]|<p[\s>]/i.test(sinCercas) ? sinCercas : textoPlanAHtml(sinCercas)
      } else {
        limpioBase = planFallbackHtml({
          asignatura, curso: draft.curso, anio: anioVigente, periodo: planForm.periodo,
          regInfo, espInfo, modeloNombre: modelo?.planTemplateName,
          minerd: fuentesMinerd, docentes: fuentesDocentes,
        })
      }
      const fuentesHtml = fuentesSeleccionadas.length
        ? `<h2>Fuentes consultadas</h2><ul>${fuentesSeleccionadas.map((f) => `<li>${escapeHtml(f.origen)} · ${escapeHtml(f.documento)} · ${escapeHtml(f.ubicacion)} · ${escapeHtml(f.etiquetas)}</li>`).join('')}</ul>`
        : ''
      const limpio = fuentesHtml ? `${limpioBase}${fuentesHtml}` : limpioBase
      const titulo = `Planificación del curso · ${asignatura}`
      let planUrl = ''
      let planRef = ''
      try {
        const file = new File([await htmlToPdfBlob(limpio, titulo)], `${`Planificacion_${asignatura}_${draft.curso}`.replace(/[^\w.-]+/g, '_')}.pdf`, { type: 'application/pdf' })
        const ref = await uploadAndShare('Planificaciones', file)
        planUrl = ref.webUrl
        planRef = ref.id
      } catch {
        /* Si falla la subida del PDF, la planificación se conserva y se muestra en HTML. */
      }
      const planRec: SubjectPlan = {
        id: planEditId ?? genId('plan'),
        titulo,
        url: planUrl,
        ref: planRef,
        html: limpio,
        source: 'ia',
        fecha: new Date().toISOString(),
      }
      if (subjectRecord) {
        const previos = subjectRecord.classPlans ?? []
        await dataService.saveGrade({ ...subjectRecord, classPlans: [planRec, ...previos.filter((p) => p.id !== planRec.id)] })
        await gradesCol.refresh()
      }
      setPlanEditId(planRec.id)
      setPlanEditUrl(planUrl)
      setPlanEditing(true)
      setPlanPreview(limpio)
      setPlanPreviewUrl('')
      setPlanDoc({ url: planUrl, modulo: planUrl ? 'Planificación del curso guardada.' : 'Planificación generada y guardada en la plataforma (sin PDF en OneDrive).' })
      toaster.dispatchToast('Planificación del curso generada. Ya está disponible para ver y descargar.', { intent: 'success' })
    } catch (error) {
      const msg = error instanceof Error ? error.message : graphErrorMessage(error)
      setPlanIaError(msg)
      toaster.dispatchToast(msg, { intent: 'error' })
    } finally {
      setPlanBusy(false)
    }
  }

  /** Elimina la planificación del curso de esta asignatura. */
  const eliminarPlanCurso = async () => {
    if (!subjectRecord) return
    setPlanBusy(true)
    try {
      await dataService.saveGrade({ ...subjectRecord, classPlans: [] })
      await gradesCol.refresh()
      setPlanPreview('')
      setPlanPreviewUrl('')
      setPlanEditId(null)
      setPlanEditUrl(null)
      setPlanEditing(false)
      setPlanDoc(null)
      setPlanOpen(false)
      toaster.dispatchToast('Planificación del curso eliminada.', { intent: 'success' })
    } catch (error) {
      toaster.dispatchToast(graphErrorMessage(error), { intent: 'error' })
    } finally {
      setPlanBusy(false)
    }
  }


  /** Valida los datos necesarios (tema, descripción, registro de grado y modelo). */
  /** Sube la planificación del curso elaborada por el docente. */
  const subirPlanificacionCurso = async (file: File) => {
    if (!subjectRecord) return
    setSubiendoPlanCurso(true)
    try {
      let html = ''
      if (/\.html?$/i.test(file.name) || /html/i.test(file.type)) html = await file.text()
      else if (/\.txt$/i.test(file.name) || /text\/plain/i.test(file.type)) html = `<pre style="white-space:pre-wrap">${escapeHtml(await file.text())}</pre>`
      const ref = await uploadAndShare('Planificaciones', file)
      const rec: SubjectPlan = {
        id: genId('plan'),
        titulo: `Planificación del curso · ${subjectName}`,
        tema: 'Planificación subida por el docente',
        url: ref.webUrl,
        ref: ref.id,
        html,
        source: 'manual',
        fecha: new Date().toISOString(),
      }
      const previos = subjectRecord.classPlans ?? []
      await dataService.saveGrade({ ...subjectRecord, classPlans: [rec, ...previos.filter((p) => p.id !== rec.id)] })
      await gradesCol.refresh()
      setPlanEditId(rec.id)
      setPlanEditUrl(ref.webUrl)
      setPlanEditing(true)
      setPlanPreview(html)
      setPlanPreviewUrl('')
      if (!html) {
        try { setPlanPreviewUrl(await downloadFileAsDataUrl(ref.id)) } catch { /* se abrirá desde OneDrive */ }
      }
      setPlanDoc({ url: ref.webUrl, modulo: 'Planificación del curso subida por el docente.' })
      setPlanOpen(true)
      toaster.dispatchToast('Planificación del curso subida correctamente.', { intent: 'success' })
    } catch (error) {
      toaster.dispatchToast(graphErrorMessage(error), { intent: 'error' })
    } finally {
      setSubiendoPlanCurso(false)
    }
  }

  /** Sube el documento modelo de planificación para que la IA respete su diseño. */
  const subirPlanificacionModelo = async (file: File) => {
    if (!subjectRecord) return
    setSubiendoPlanModelo(true)
    try {
      let texto = ''
      if (/\.pdf$/i.test(file.name) || /pdf/i.test(file.type)) {
        try { texto = (await extractPdfText(file)).slice(0, 18000) } catch { /* sin texto extraíble */ }
      } else if (/\.(txt|html?|csv|md)$/i.test(file.name) || /text\//i.test(file.type)) {
        texto = (await file.text()).slice(0, 18000)
      }
      const ref = await uploadAndShare('Planificaciones/Modelos', file)
      const records = courseRecs.length ? courseRecs : [subjectRecord]
      for (const g of records) {
        await dataService.saveGrade({ ...g, planTemplateRef: ref.id, planTemplateName: file.name, planTemplateText: texto || g.planTemplateText })
      }
      await gradesCol.refresh()
      await refreshCatalogs()
      toaster.dispatchToast(`Planificación modelo "${file.name}" guardada. La IA la usará como referencia de diseño.`, { intent: 'success' })
    } catch (error) {
      toaster.dispatchToast(graphErrorMessage(error), { intent: 'error' })
    } finally {
      setSubiendoPlanModelo(false)
    }
  }

  /** Busca fragmentos en Documentos MINERD y Documentos Docentes y abre el flujo de planificación con IA. */
  const abrirPlanIAWorkflow = async () => {
    if (!draft) return
    const existente = planesClase[0]
    setPlanEditId(existente?.id ?? null)
    setPlanEditUrl(existente?.url ?? null)
    setPlanEditing(!!existente)
    setPlanPreview(existente?.html ?? '')
    setPlanPreviewUrl('')
    setPlanIaEditando(false)
    setPlanIaPrompt('')
    setPlanIaFuentes([])
    setPlanIaMantener({})
    setPlanIaMostrarFuentes(true)
    setPlanIaWorkflowOpen(true)
    setPlanIaBusqueda(true)
    if (existente && !existente.html && existente.ref) {
      downloadFileAsDataUrl(existente.ref).then(setPlanPreviewUrl).catch(() => { /* sin vista previa */ })
    }
    try {
      const nivel = nivelShort(grade?.level ?? '')
      const frags = await buscarFragmentosPlanCurso({ asignatura: subjectName, curso: draft.curso, nivel, anio: anioVigente })
      setPlanIaFuentes(frags)
      setPlanIaMantener(Object.fromEntries(frags.map((f) => [f.id, true])))
      if (!frags.length) toaster.dispatchToast('No se encontraron fragmentos relacionados en Documentos MINERD ni en Documentos Docentes para este curso, asignatura y año.', { intent: 'warning' })
    } catch (error) {
      toaster.dispatchToast(graphErrorMessage(error), { intent: 'error' })
    } finally {
      setPlanIaBusqueda(false)
    }
  }

  const guardarEdicionPlanHtml = async () => {
    if (!subjectRecord || !planPreview.trim()) return
    setPlanBusy(true)
    try {
      const titulo = planesClase[0]?.titulo ?? `Planificación del curso · ${subjectName}`
      const file = new File([await htmlToPdfBlob(planPreview, titulo)], `${`Planificacion_${subjectName}_${draft?.curso ?? ''}`.replace(/[^\w.-]+/g, '_')}.pdf`, { type: 'application/pdf' })
      const ref = await uploadAndShare('Planificaciones', file)
      const rec: SubjectPlan = {
        id: planEditId ?? planesClase[0]?.id ?? genId('plan'),
        titulo,
        url: ref.webUrl,
        ref: ref.id,
        html: planPreview,
        source: planesClase[0]?.source ?? 'ia',
        fecha: new Date().toISOString(),
      }
      const previos = subjectRecord.classPlans ?? []
      await dataService.saveGrade({ ...subjectRecord, classPlans: [rec, ...previos.filter((p) => p.id !== rec.id)] })
      await gradesCol.refresh()
      setPlanEditId(rec.id)
      setPlanEditUrl(ref.webUrl)
      setPlanIaEditando(false)
      setPlanDoc({ url: ref.webUrl, modulo: 'Planificación editada y guardada.' })
      toaster.dispatchToast('Cambios de la planificación guardados.', { intent: 'success' })
    } catch (error) {
      toaster.dispatchToast(graphErrorMessage(error), { intent: 'error' })
    } finally {
      setPlanBusy(false)
    }
  }

  const requisitosUnidad = (u: CursoUnidad): string[] => {
    const faltan: string[] = []
    if (!u.tema?.trim()) faltan.push('el tema de la unidad')
    if (!draft?.descripcion?.trim()) faltan.push('la descripción del curso')
    if (!registrosCol.items.some((r) => r.curso === draft?.curso)) faltan.push('el registro de grado del curso')
    if (!courseRecs.some((g) => g.planTemplateName)) faltan.push('el documento modelo de planificación del curso')
    return faltan
  }

  /** Abre el formulario para completar los datos necesarios antes de generar la planificación. */
  const abrirPlanUnidad = (u: CursoUnidad) => {
    if (!draft) return
    setDatosUnidad({ unidadId: u.id, tema: u.tema ?? '', descripcion: draft.descripcion ?? '' })
  }

  /** Genera la planificación de la unidad (Inicio, Desarrollo con recursos/evaluación/reflexión, Cierre). */
  const generarPlanificacion = async (u: CursoUnidad, tema: string, descripcion: string) => {
    if (!draft) return
    setUnidadBusy(true)
    try {
      const reg = registrosCol.items.find((r) => r.curso === draft.curso)
      const modelo = courseRecs.find((g) => g.planTemplateName)
      const template = (modelo?.planTemplateText ?? '').slice(0, 12000)
      const regInfo = `Centro: ${reg?.centro?.nombre ?? ''} | Nivel: ${reg?.nivel} | Curso: ${reg?.curso} | Estudiantes: ${reg?.estudiantes.length}`
      const esp = reg?.especificaciones?.[subjectName]
      const areas = esp ? [esp.p1, esp.p2, esp.p3, esp.p4].filter(Boolean).join(' | ') : ''
      const areasInfo = `Áreas/especificaciones de ${subjectName} en el registro de grado: ${areas || '(sin registrar)'}`
      const planCurso = (planesClase[0]?.html ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 6000)
      const prompt = `Eres un docente de República Dominicana (MINERD). Redacta la PLANIFICACIÓN DE LA UNIDAD DE APRENDIZAJE en HTML.
- Unidad: ${u.titulo}
- Tema de la unidad: ${tema}
- Curso: ${draft.curso}
- Asignatura: ${subjectName}
- Descripción del curso: ${descripcion}
- Registro de grado: ${regInfo}
- ${areasInfo}
${planCurso ? `- PLANIFICACIÓN GENERAL DEL CURSO (usa sus competencias específicas, indicadores de logro y contenidos claves): """${planCurso}"""` : ''}
Usa la información de la asignatura ${subjectName} del registro de grado y la planificación general del curso como referencia.
Estructura obligatoria con estos encabezados: <h2>Inicio</h2>, <h2>Desarrollo</h2> y <h2>Cierre</h2>. Dentro de Desarrollo incluye obligatoriamente las subsecciones <h3>Recursos</h3>, <h3>Evaluación</h3> y <h3>Reflexión</h3>.
Usa como modelo la estructura del siguiente documento:
"""${template}"""
Basa el contenido en el tema de la unidad. Devuelve ÚNICAMENTE el HTML del documento.`
      const html = (await aiChat([
        { role: 'system', content: 'Asistente de planificación docente MINERD. Devuelve HTML.' },
        { role: 'user', content: prompt },
      ], { temperature: 0.4, maxTokens: 3200 })).replace(/```html?/gi, '').replace(/```/g, '').trim()
      if (!html) throw new Error('La IA no devolvió contenido. Revisa la configuración de IA.')
      setPlanesUnidad((p) => ({ ...p, [u.id]: html }))
      setUnidad(u.id, { planHtml: html, planFecha: todayIso() })
      setPlanUnidadId(u.id)
      toaster.dispatchToast('Planificación de la unidad generada.', { intent: 'success' })
    } catch (error) {
      toaster.dispatchToast(graphErrorMessage(error), { intent: 'error' })
    } finally {
      setUnidadBusy(false)
    }
  }

  /** Descarga/Imprime como PDF el HTML generado. */
  const descargarPdf = (html: string, titulo: string) => {
    const win = window.open('', '_blank')
    if (!win) { toaster.dispatchToast('Permite las ventanas emergentes para descargar el PDF.', { intent: 'error' }); return }
    win.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${titulo}</title><style>body{font-family:Segoe UI,Arial,sans-serif;padding:28px;color:#161616;line-height:1.5} h1,h2,h3{color:#0A1F2B} h2{margin-top:22px;border-bottom:1px solid #ccc} h3{margin-top:14px}</style></head><body>${html}</body></html>`)
    win.document.close()
    win.focus()
    setTimeout(() => win.print(), 400)
  }

  /** Crea con IA la unidad completa: introducción, recursos variados y al menos una actividad. */
  const crearUnidadIA = async (u: CursoUnidad) => {
    if (!draft) return
    const faltan = requisitosUnidad(u)
    if (faltan.length) { toaster.dispatchToast(`Antes de crear la unidad, completa: ${faltan.join(', ')}.`, { intent: 'error' }); return }
    setUnidadBusy(true)
    try {
      const reg = registrosCol.items.find((r) => r.curso === draft.curso)
      const planCurso = (planesClase[0]?.html ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 6000)
      const prompt = `Genera en JSON la estructura de la unidad de aprendizaje "${u.titulo}" (tema: ${u.tema}) para el curso ${draft.curso} (${draft.descripcion}). Nivel/contexto: ${reg?.nivel ?? ''}.
${planCurso ? `Basa la unidad en la PLANIFICACIÓN GENERAL DEL CURSO de la asignatura (competencias específicas, indicadores de logro y contenidos claves): """${planCurso}"""` : '(Aún no hay planificación general del curso registrada para esta asignatura.)'}
Devuelve EXACTAMENTE este JSON:
{"introduccion":"texto de introducción a la unidad","recursos":[{"tipo":"texto|enlace|documento|audio|imagen|video","titulo":"...","texto":"...","url":"..."}],"actividades":[{"titulo":"...","tema":"...","instrucciones":"..."}]}
Incluye una introducción, al menos 3 recursos variando el tipo según la necesidad de aprendizaje, y al menos 1 actividad. NO inventes dominios ni enlaces ficticios; para los recursos de tipo "enlace" usa una búsqueda real, por ejemplo "https://www.google.com/search?q=<consulta>" o "https://www.youtube.com/results?search_query=<consulta>". Responde SOLO el JSON.`
      const res = await aiChat([
        { role: 'system', content: 'Asistente educativo MINERD. Responde solo JSON válido.' },
        { role: 'user', content: prompt },
      ], { temperature: 0.5, jsonMode: true, maxTokens: 3000 })
      const json = res.match(/\{[\s\S]*\}/)?.[0] ?? res
      const parsed = JSON.parse(json) as { introduccion?: string; recursos?: Array<Partial<CursoRecurso>>; actividades?: Array<Partial<CursoActividad>> }
      const recursos: CursoRecurso[] = (parsed.recursos ?? []).map((r) => {
        const tipo = (r.tipo as CursoRecursoTipo) ?? 'texto'
        let url = r.url
        if (tipo !== 'texto' && (!url || /ejemplo|example\.|dominio|\.edu\//i.test(url))) {
          const q = encodeURIComponent(`${r.titulo ?? ''} ${u.tema ?? ''}`.trim())
          url = tipo === 'video' ? `https://www.youtube.com/results?search_query=${q}` : `https://www.google.com/search?q=${q}`
        }
        return { id: genId('rec'), tipo, titulo: r.titulo ?? 'Recurso', texto: r.texto, url }
      })
      const actividades: CursoActividad[] = (parsed.actividades ?? []).map((a) => ({ id: genId('act'), titulo: a.titulo ?? 'Actividad', tema: a.tema, instrucciones: a.instrucciones }))
      setUnidad(u.id, { introduccion: parsed.introduccion ?? u.introduccion, recursos, actividades, aiCreated: true })
      toaster.dispatchToast('Unidad creada con IA. Puedes editar recursos y actividades.', { intent: 'success' })
      setPlanUnidadId(null)
    } catch (error) {
      toaster.dispatchToast(graphErrorMessage(error), { intent: 'error' })
    } finally {
      setUnidadBusy(false)
    }
  }

  return (
    <div>
      <PageHeader
        title={subjectName}
        subtitle={`Aula virtual · ${draft.curso} · Docente: ${docentesMostrar.length ? docentesMostrar.join(', ') : 'Sin docente asignado'} · recursos, actividades, entregas y calificaciones.`}
        actions={editable ? (
          <Button appearance="primary" icon={busy ? <Spinner size="tiny" /> : <SaveRegular />} disabled={busy} onClick={() => void guardar()}>Guardar</Button>
        ) : undefined}
      />

      {planesClase.length > 0 && (
        <Card style={{ marginBottom: '14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <Text weight="semibold" size={400}>Planificación del curso</Text>
          <Text size={200} style={{ color: 'var(--texto-suave)' }}>
            La planificación del curso de <strong>{subjectName}</strong> fue realizada. Puedes verla y descargarla{editable ? ', editarla o eliminarla' : ''}.
          </Text>
          <div className={styles.actions}>
            <Button appearance="primary" icon={<BookOpenRegular />} onClick={abrirPlanClase}>Ver planificación</Button>
            <Button appearance="secondary" icon={<ArrowDownloadRegular />} onClick={() => void descargarPlanCurso()}>Descargar PDF</Button>
            {editable && <Button appearance="secondary" icon={<EditRegular />} onClick={abrirPlanClase}>Editar / Regenerar</Button>}
            {editable && <Button appearance="subtle" icon={<DeleteRegular />} disabled={planBusy} onClick={() => void eliminarPlanCurso()}>Eliminar planificación</Button>}
          </div>
        </Card>
      )}

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap', marginBottom: '14px' }}>
        <TabList selectedValue={tab} onTabSelect={(_, d) => setTab(String(d.value))} style={{ marginBottom: 0 }}>
          <Tab value="curso">Contenido del curso</Tab>
          {!isStudent && <Tab value="calificaciones">Registro de calificaciones</Tab>}
        </TabList>
        {editable && (
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
            <input
              ref={planCursoInputRef}
              type="file"
              accept=".pdf,.doc,.docx,.html,.htm,.txt,.jpg,.jpeg,.png"
              style={{ display: 'none' }}
              onChange={(e) => { const f = e.target.files?.[0] ?? null; e.target.value = ''; if (f) void subirPlanificacionCurso(f) }}
            />
            <Button appearance="secondary" icon={subiendoPlanCurso ? <Spinner size="tiny" /> : <ArrowUploadRegular />} disabled={subiendoPlanCurso} onClick={() => planCursoInputRef.current?.click()}>
              {subiendoPlanCurso ? 'Subiendo…' : 'Subir planificación del curso'}
            </Button>
            <input
              ref={planModeloInputRef}
              type="file"
              accept=".pdf,.doc,.docx,.html,.htm,.txt,.jpg,.jpeg,.png"
              style={{ display: 'none' }}
              onChange={(e) => { const f = e.target.files?.[0] ?? null; e.target.value = ''; if (f) void subirPlanificacionModelo(f) }}
            />
            <Button appearance="secondary" icon={subiendoPlanModelo ? <Spinner size="tiny" /> : <ArrowUploadRegular />} disabled={subiendoPlanModelo} onClick={() => planModeloInputRef.current?.click()}>
              {subiendoPlanModelo ? 'Subiendo…' : 'Subir planificación Modelo'}
            </Button>
            <Button appearance="primary" icon={<SparkleRegular />} disabled={planIaBusqueda || planBusy} onClick={() => void abrirPlanIAWorkflow()}>
              Planificación del curso con IA
            </Button>
          </div>
        )}
      </div>

      {tab === 'curso' && (
        <>
          <Card className={styles.card}>
            <div className={styles.actions}>
              <input ref={headerRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => void subirHeader(e.target.files?.[0])} />
              {editable && <Button icon={<ImageRegular />} onClick={() => headerRef.current?.click()} disabled={busy}>Imagen de encabezado</Button>}
            </div>
            <RefImage fileRef={draft.headerRef} style={{ width: '100%', height: '180px', objectFit: 'cover', borderRadius: '12px' }} alt={draft.curso} />
            <FormField label="Descripción del curso">
              <Textarea value={draft.descripcion ?? ''} disabled={!editable} resize="vertical" onChange={(_, d) => setDraft({ ...draft, descripcion: d.value })} />
            </FormField>
          </Card>

          {/* Etiquetas */}
          <Card className={styles.card}>
            <Text weight="semibold" size={500}>Etiquetas del curso</Text>
            {draft.labels.length === 0 && (
              <Text size={200} style={{ color: 'var(--texto-suave)' }}>Agrega etiquetas con texto e imágenes para dar formato y contenido visual al curso (como en Moodle).</Text>
            )}
            {draft.labels.map((l) => (
              <div key={l.id} style={{ border: '1px solid var(--borde)', borderRadius: '12px', overflow: 'hidden' }}>
                {(l.imageRef || l.imageUrl) && (
                  l.imageUrl
                    ? <img src={l.imageUrl} alt="" style={{ width: '100%', maxHeight: '300px', objectFit: 'cover', display: 'block' }} />
                    : <RefImage fileRef={l.imageRef} style={{ width: '100%', maxHeight: '300px', objectFit: 'cover', display: 'block' }} />
                )}
                <div style={{ padding: '16px 18px' }}>
                  <Text size={400} block style={{ whiteSpace: 'pre-wrap', lineHeight: 1.6, textAlign: (l.imageRef || l.imageUrl) ? 'center' : 'left' }}>{l.texto}</Text>
                  {editable && <div className={styles.actions} style={{ marginTop: '10px' }}><Button size="small" appearance="subtle" icon={<DeleteRegular />} onClick={() => setDraft({ ...draft, labels: draft.labels.filter((x) => x.id !== l.id) })}>Eliminar</Button></div>}
                </div>
              </div>
            ))}
            {editable && (nuevoLabel ? (
              <div style={{ border: '1px dashed var(--borde)', borderRadius: '12px', padding: '14px' }}>
                <FormField label="Texto de la etiqueta"><Textarea value={nuevoLabel.texto} resize="vertical" onChange={(_, d) => setNuevoLabel({ ...nuevoLabel, texto: d.value })} /></FormField>
                <FieldRow>
                  <FormField label="Imagen (opcional)">
                    <div className={styles.actions}>
                      <input ref={labelImgRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => void subirLabelImg(e.target.files?.[0])} />
                      <Button size="small" icon={<ImageRegular />} onClick={() => labelImgRef.current?.click()}>Subir imagen</Button>
                      {nuevoLabel.imageRef && <Text size={200}>Imagen cargada</Text>}
                    </div>
                  </FormField>
                  <FormField label="o URL de la imagen"><Input value={nuevoLabel.imageUrl ?? ''} onChange={(_, d) => setNuevoLabel({ ...nuevoLabel, imageUrl: d.value })} /></FormField>
                </FieldRow>
                <div className={styles.actions} style={{ marginTop: '8px' }}>
                  <Button size="small" appearance="primary" onClick={addLabel}>Agregar etiqueta</Button>
                  <Button size="small" appearance="secondary" onClick={() => setNuevoLabel(null)}>Cancelar</Button>
                </div>
              </div>
            ) : <Button icon={<AddRegular />} onClick={() => setNuevoLabel({ id: '', texto: '' })}>Agregar etiqueta</Button>)}
          </Card>

          {/* Unidades */}
          <div className={styles.actions} style={{ marginBottom: '10px' }}>
            {editable && <Button appearance="secondary" icon={<AddRegular />} onClick={addUnidad}>Agregar unidad de aprendizaje</Button>}
            {editable && <Button appearance="secondary" icon={unidadesBusy ? <Spinner size="tiny" /> : <SparkleRegular />} disabled={unidadesBusy || planesClase.length === 0} onClick={() => void generarUnidadesDesdePlan()}>{unidadesBusy ? 'Generando unidades…' : 'Generar unidades con IA'}</Button>}
            <Text size={200} style={{ color: 'var(--texto-suave)' }}>{draft.units.length} unidad(es)</Text>
          </div>

          {draft.units.map((u) => (
            <Card key={u.id} className={styles.card}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <Button size="small" appearance="subtle" icon={colapsadas[u.id] ? <ChevronRightRegular /> : <ChevronDownRegular />} onClick={() => setColapsadas((c) => ({ ...c, [u.id]: !c[u.id] }))} aria-label="Expandir o contraer unidad" />
                <Text weight="semibold" size={400} style={{ flex: 1, cursor: 'pointer' }} onClick={() => setColapsadas((c) => ({ ...c, [u.id]: !c[u.id] }))}>{u.titulo || `Unidad ${draft.units.indexOf(u) + 1}`}</Text>
                <Text size={200} style={{ color: 'var(--texto-suave)' }}>{u.recursos.length} recursos · {u.actividades.length} actividades</Text>
              </div>
              {!colapsadas[u.id] && (
              <>
              {(editable || u.imageRef) && (
                <div className={styles.unitImgWrap}>
                  <RefImage fileRef={u.imageRef} className={styles.unitImg} alt={u.tema || u.titulo} />
                  {editable && (
                    <Button className={styles.imgBtn} size="small" appearance="secondary" icon={<ImageRegular />} onClick={() => { setUnidadImgTarget(u.id); unidadImgRef.current?.click() }} disabled={busy}>
                      {u.imageRef ? 'Cambiar imagen del tema' : 'Subir imagen del tema'}
                    </Button>
                  )}
                </div>
              )}
              <FieldRow>
                <FormField label="Unidad"><Input value={u.titulo} disabled={!editable} onChange={(_, d) => setUnidad(u.id, { titulo: d.value })} /></FormField>
                <FormField label="Desde"><Input type="date" value={u.desde ?? ''} disabled={!editable} onChange={(_, d) => setUnidad(u.id, { desde: d.value })} /></FormField>
                <FormField label="Hasta"><Input type="date" value={u.hasta ?? ''} disabled={!editable} onChange={(_, d) => setUnidad(u.id, { hasta: d.value })} /></FormField>
                {editable && <Button appearance="subtle" icon={<DeleteRegular />} onClick={() => delUnidad(u.id)}>Eliminar unidad</Button>}
              </FieldRow>

              <FieldRow>
                <FormField label="Tema de la unidad" hint="Tema que se tratará en esta unidad de aprendizaje.">
                  <Input value={u.tema ?? ''} disabled={!editable} onChange={(_, d) => setUnidad(u.id, { tema: d.value })} />
                </FormField>
              </FieldRow>
              {editable && (
                <div className={styles.actions}>
                  <Button appearance="secondary" icon={unidadBusy ? <Spinner size="tiny" /> : <SparkleRegular />} disabled={unidadBusy} onClick={() => abrirPlanUnidad(u)}>
                    {(planesUnidad[u.id] || u.planHtml) ? 'Regenerar planificación de unidad con IA' : 'Crear planificación de unidad con IA'}
                  </Button>
                  {(planesUnidad[u.id] || u.planHtml) && (
                    <Button appearance="secondary" icon={<BookOpenRegular />} onClick={() => setPlanUnidadId(u.id)}>Ver planificación</Button>
                  )}
                  <Button appearance="primary" icon={unidadBusy ? <Spinner size="tiny" /> : <SparkleRegular />} disabled={unidadBusy || !planesUnidad[u.id]} onClick={() => void crearUnidadIA(u)}>
                    {u.aiCreated ? 'Modificar unidad de aprendizaje con IA' : 'Crear unidad con IA'}
                  </Button>
                  <Button appearance="secondary" icon={<EditRegular />} onClick={() => setInformeUnidad({ unidadId: u.id, texto: u.informe ?? '' })}>
                    {u.informe ? 'Ver / editar informe' : 'Registrar informe'}
                  </Button>
                </div>
              )}
              {u.planFecha && <Text size={200} block style={{ color: 'var(--texto-suave)' }}>Planificación: {u.planFecha}{u.informeFecha ? ` · Informe de ejecución: ${u.informeFecha}` : ' · sin informe de ejecución'}</Text>}
              {u.introduccion !== undefined && (
                <FormField label="Introducción de la unidad">
                  <Textarea value={u.introduccion} disabled={!editable} resize="vertical" onChange={(_, d) => setUnidad(u.id, { introduccion: d.value })} />
                </FormField>
              )}

              <Text weight="semibold" size={300}>Recursos ({u.recursos.length})</Text>
              {u.recursos.map((r) => (
                <div key={r.id} className={styles.label}>
                  <Text size={200} weight="semibold">{r.tipo.toUpperCase()} · {r.titulo}</Text>
                  {r.tipo === 'texto' && <Text size={300} block style={{ whiteSpace: 'pre-wrap' }}>{r.texto}</Text>}
                  {r.tipo === 'enlace' && r.url && <a href={r.url} target="_blank" rel="noopener noreferrer">{r.url}</a>}
                  {TIPOS_ARCHIVO.includes(r.tipo) && r.ref && <RefImage fileRef={r.tipo === 'imagen' ? r.ref : undefined} className={r.tipo === 'imagen' ? styles.actThumb : undefined} alt={r.titulo} />}
                  {TIPOS_ARCHIVO.includes(r.tipo) && <Text size={200} block>{r.nombre ?? 'Archivo'}</Text>}
                  <div className={styles.actions} style={{ marginTop: '6px' }}>
                    <Button size="small" appearance="secondary" icon={<ArrowRightRegular />} onClick={() => void abrirRecurso(r)}>Abrir</Button>
                    {editable && <Button size="small" appearance="secondary" icon={<EditRegular />} onClick={() => setNuevoRecurso({ unidadId: u.id, recurso: r })}>Modificar</Button>}
                    {editable && <Button size="small" appearance="subtle" icon={<DeleteRegular />} onClick={() => setUnidad(u.id, { recursos: u.recursos.filter((x) => x.id !== r.id) })}>Eliminar</Button>}
                  </div>
                </div>
              ))}
              {editable && (nuevoRecurso?.unidadId === u.id ? (
                <Card style={{ padding: '12px' }}>
                  <FieldRow>
                    <FormField label="Tipo">
                      <Select value={nuevoRecurso.recurso.tipo} onChange={(_, d) => setNuevoRecurso({ ...nuevoRecurso, recurso: { ...nuevoRecurso.recurso, tipo: d.value as CursoRecursoTipo } })}>
                        {RECURSO_TIPOS.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                      </Select>
                    </FormField>
                    <FormField label="Título"><Input value={nuevoRecurso.recurso.titulo} onChange={(_, d) => setNuevoRecurso({ ...nuevoRecurso, recurso: { ...nuevoRecurso.recurso, titulo: d.value } })} /></FormField>
                  </FieldRow>
                  {nuevoRecurso.recurso.tipo === 'texto' && <FormField label="Texto"><Textarea value={nuevoRecurso.recurso.texto ?? ''} onChange={(_, d) => setNuevoRecurso({ ...nuevoRecurso, recurso: { ...nuevoRecurso.recurso, texto: d.value } })} /></FormField>}
                  {nuevoRecurso.recurso.tipo === 'enlace' && <FormField label="URL"><Input value={nuevoRecurso.recurso.url ?? ''} onChange={(_, d) => setNuevoRecurso({ ...nuevoRecurso, recurso: { ...nuevoRecurso.recurso, url: d.value } })} /></FormField>}
                  {TIPOS_ARCHIVO.includes(nuevoRecurso.recurso.tipo) && (
                    <FormField label="Archivo">
                      <div className={styles.actions}>
                        <input ref={recursoFileRef} type="file" style={{ display: 'none' }} onChange={(e) => void subirRecurso(e.target.files?.[0])} />
                        <Button size="small" icon={<ArrowUploadRegular />} onClick={() => recursoFileRef.current?.click()}>Subir archivo</Button>
                        {nuevoRecurso.recurso.nombre && <Text size={200}>{nuevoRecurso.recurso.nombre}</Text>}
                      </div>
                    </FormField>
                  )}
                  <div className={styles.actions}>
                    <Button appearance="primary" onClick={addRecurso}>Agregar recurso</Button>
                    <Button appearance="secondary" onClick={() => setNuevoRecurso(null)}>Cancelar</Button>
                  </div>
                </Card>
              ) : <Button icon={<AddRegular />} onClick={() => setNuevoRecurso({ unidadId: u.id, recurso: { id: '', tipo: 'texto', titulo: '' } })}>Agregar recurso</Button>)}

              <Text weight="semibold" size={300}>Actividades ({u.actividades.length})</Text>
              {u.actividades.map((a) => (
                <div key={a.id} className={styles.label}>
                  <Text weight="semibold" size={300}>{a.titulo}</Text>
                  {a.imageRef && <RefImage fileRef={a.imageRef} className={styles.actThumb} alt={a.titulo} />}
                  {a.tema && <Text size={200} block><strong>Tema:</strong> {a.tema}</Text>}
                  {a.instrucciones && <Text size={200} block style={{ whiteSpace: 'pre-wrap' }}><strong>Instrucciones:</strong> {a.instrucciones}</Text>}
                  {a.hasta && <Text size={200} block><strong>Entrega hasta:</strong> {a.hasta}</Text>}
                  {a.peso != null && <Text size={200} block><strong>Peso en la unidad:</strong> {a.peso}%</Text>}
                  {(a.enlace || a.guiaRef) && (
                    <div className={styles.actions} style={{ marginTop: '6px' }}>
                      {a.enlace && <Button size="small" appearance="secondary" icon={<ArrowRightRegular />} onClick={() => window.open(a.enlace, '_blank')}>Abrir enlace de la actividad</Button>}
                      {a.guiaRef && <Button size="small" appearance="secondary" icon={<ArrowRightRegular />} onClick={() => void abrirGuia(a.guiaRef!)}>Ver documento guía{a.guiaNombre ? `: ${a.guiaNombre}` : ''}</Button>}
                    </div>
                  )}
                  <div className={styles.actions} style={{ marginTop: '6px' }}>
                    {editable && <Button size="small" appearance="secondary" onClick={() => { setEntregaTarget({ unidadId: u.id, actividadId: a.id }); setEntregaEstudiante(estudiantesCurso[0]?.id ?? '') }}>Subir entrega</Button>}
                    {editable && <Button size="small" appearance="secondary" icon={<EditRegular />} onClick={() => setNuevaActividad({ unidadId: u.id, act: a })}>Editar actividad</Button>}
                    {editable && <Button size="small" appearance="subtle" icon={<DeleteRegular />} onClick={() => setUnidad(u.id, { actividades: u.actividades.filter((x) => x.id !== a.id) })}>Eliminar actividad</Button>}
                    {isStudent && <Button size="small" appearance="primary" icon={busy ? <Spinner size="tiny" /> : <ArrowUploadRegular />} disabled={busy} onClick={() => { setStudentActividad(a.id); studentFileRef.current?.click() }}>Subir y entregar actividad</Button>}
                  </div>
                  {/* Entregas y calificación */}
                  {isStudent ? (
                    draft.entregas.filter((e) => e.actividadId === a.id && e.studentId === studentId).map((e) => (
                      <div key={e.id} style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px dashed var(--borde)' }}>
                        <Text size={200} block><strong>Mi entrega:</strong> {e.archivos.map((f) => f.name).join(', ')}</Text>
                        <Text size={200} block><strong>Nota:</strong> {e.calificacion || 'pendiente'}{e.comentario ? ` · ${e.comentario}` : ''}</Text>
                      </div>
                    ))
                  ) : (
                    draft.entregas.filter((e) => e.actividadId === a.id).map((e) => (
                      <div key={e.id} style={{ marginTop: '8px', paddingTop: '8px', borderTop: '1px dashed var(--borde)' }}>
                        <Text size={200} block><strong>{students.find((s) => s.id === e.studentId)?.fullName ?? '—'}</strong> · {e.archivos.map((f) => f.name).join(', ')}</Text>
                        <div className={styles.actions} style={{ marginTop: '4px' }}>
                          <Input placeholder="Calificación" value={e.calificacion ?? ''} disabled={!editable} onChange={(_, d) => setEntregaCal(e.id, { calificacion: d.value })} style={{ maxWidth: '120px' }} />
                          <Input placeholder="Comentario" value={e.comentario ?? ''} disabled={!editable} onChange={(_, d) => setEntregaCal(e.id, { comentario: d.value })} />
                          {editable && <Button size="small" appearance="subtle" icon={<DeleteRegular />} onClick={() => setDraft({ ...draft, entregas: draft.entregas.filter((x) => x.id !== e.id) })}>Eliminar</Button>}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              ))}
              {editable && (nuevaActividad?.unidadId === u.id ? (
                <Card style={{ padding: '12px' }}>
                  <FormField label="Título de la actividad" required><Input value={nuevaActividad.act.titulo} onChange={(_, d) => setNuevaActividad({ ...nuevaActividad, act: { ...nuevaActividad.act, titulo: d.value } })} /></FormField>
                  <FormField label="Tema de la actividad"><Input value={nuevaActividad.act.tema ?? ''} onChange={(_, d) => setNuevaActividad({ ...nuevaActividad, act: { ...nuevaActividad.act, tema: d.value } })} /></FormField>
                  <FormField label="Instrucciones de la actividad"><Textarea value={nuevaActividad.act.instrucciones ?? ''} onChange={(_, d) => setNuevaActividad({ ...nuevaActividad, act: { ...nuevaActividad.act, instrucciones: d.value } })} /></FormField>
                  <FormField label="Enlace del sitio web de la actividad" hint="Dirección web donde el estudiante realiza la actividad."><Input value={nuevaActividad.act.enlace ?? ''} placeholder="https://…" onChange={(_, d) => setNuevaActividad({ ...nuevaActividad, act: { ...nuevaActividad.act, enlace: d.value } })} /></FormField>
                  <FormField label="Documento guía de la actividad" hint="Material de apoyo para realizar la actividad.">
                    <div className={styles.actions}>
                      <input ref={guiaActFileRef} type="file" style={{ display: 'none' }} onChange={(e) => void subirGuia(e.target.files?.[0])} />
                      <Button size="small" icon={<ArrowUploadRegular />} onClick={() => guiaActFileRef.current?.click()}>Subir documento guía</Button>
                      {nuevaActividad.act.guiaNombre && <Text size={200}>{nuevaActividad.act.guiaNombre}</Text>}
                    </div>
                  </FormField>
                  <FormField label="Imagen de la actividad" hint="Imagen relacionada con la actividad.">
                    <div className={styles.actions}>
                      <input ref={actImgRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => void subirImagenActividad(e.target.files?.[0])} />
                      <Button size="small" icon={<ImageRegular />} onClick={() => actImgRef.current?.click()} disabled={busy}>Subir imagen</Button>
                      {nuevaActividad.act.imageRef && <Text size={200}>Imagen cargada</Text>}
                    </div>
                  </FormField>
                  <FieldRow>
                    <FormField label="Puntos"><Input value={String(nuevaActividad.act.puntos ?? '')} onChange={(_, d) => setNuevaActividad({ ...nuevaActividad, act: { ...nuevaActividad.act, puntos: Number(d.value) || undefined } })} /></FormField>
                    <FormField label="Porcentaje de la unidad (%)" hint="Aporte máximo a la calificación de la unidad si obtiene 100.">
                      <Input type="number" min={0} max={100} value={String(nuevaActividad.act.peso ?? '')} onChange={(_, d) => setNuevaActividad({ ...nuevaActividad, act: { ...nuevaActividad.act, peso: d.value === '' ? undefined : Math.max(0, Math.min(100, Number(d.value) || 0)) } })} />
                    </FormField>
                    <FormField label="Entrega hasta"><Input type="date" value={nuevaActividad.act.hasta ?? ''} onChange={(_, d) => setNuevaActividad({ ...nuevaActividad, act: { ...nuevaActividad.act, hasta: d.value } })} /></FormField>
                  </FieldRow>
                  <div className={styles.actions}>
                    <Button appearance="primary" onClick={addActividad}>{nuevaActividad.act.id ? 'Guardar actividad' : 'Agregar actividad'}</Button>
                    <Button appearance="secondary" onClick={() => setNuevaActividad(null)}>Cancelar</Button>
                  </div>
                </Card>
              ) : <Button icon={<AddRegular />} onClick={() => setNuevaActividad({ unidadId: u.id, act: { id: '', titulo: '' } })}>Asignar actividad</Button>)}
              </>
              )}
            </Card>
          ))}
          <input ref={studentFileRef} type="file" style={{ display: 'none' }} onChange={(e) => { const id = studentActividad; if (id) void subirEntregaEstudiante(e.target.files?.[0], id) }} />
          <input ref={unidadImgRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => void subirImagenUnidad(e.target.files?.[0])} />
        </>
      )}

      {!isStudent && tab === 'calificaciones' && (
        <Card className={styles.card}>
          <div className={styles.actions}>
            <Text weight="semibold" size={400}>Registro de calificaciones</Text>
            <Select value={filtroEstudiante} onChange={(_, d) => setFiltroEstudiante(d.value)} style={{ maxWidth: '320px' }}>
              <option value="">Todos los estudiantes</option>
              {estudiantesCurso.map((s) => <option key={s.id} value={s.id}>{s.fullName}</option>)}
            </Select>
          </div>
          {draft.units.length === 0 ? (
            <Text size={200} style={{ color: 'var(--texto-suave)' }}>Agrega una unidad de aprendizaje y sus actividades para ver el registro de calificaciones.</Text>
          ) : draft.units.map((u) => (
            <div key={u.id} style={{ marginTop: '14px' }}>
              <div className={styles.actions} style={{ justifyContent: 'space-between' }}>
                <div>
                  <Text weight="semibold" size={300}>{u.titulo}</Text>
                  <Text size={200} block style={{ color: 'var(--texto-suave)' }}>
                    Peso total de actividades: {u.actividades.reduce((acc, a) => acc + (a.peso ?? 0), 0)}%
                  </Text>
                </div>
                <Select
                  value={u.modoCalculo ?? 'promedio'}
                  onChange={(_, d) => setUnidad(u.id, { modoCalculo: d.value as 'promedio' | 'suma' })}
                  style={{ maxWidth: '280px' }}
                >
                  <option value="promedio">Calificación de la unidad: Promedio</option>
                  <option value="suma">Calificación de la unidad: Suma</option>
                </Select>
              </div>
              <div style={{ overflowX: 'auto', marginTop: '8px' }}>
                <Table size="small">
                  <TableHeader>
                    <TableRow>
                      <TableHeaderCell>Estudiante</TableHeaderCell>
                      {u.actividades.map((a) => (
                        <TableHeaderCell key={a.id}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            <span
                              role="button"
                              tabIndex={0}
                              title="Ver actividad"
                              onClick={() => setActividadVista({ unidad: u, actividad: a })}
                              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setActividadVista({ unidad: u, actividad: a }) } }}
                              style={{ cursor: 'pointer', textDecoration: 'underline', textUnderlineOffset: '2px' }}
                            >
                              {a.titulo}{a.peso != null ? ` (${a.peso}%)` : ''}
                            </span>
                            {editable && (
                              <Tooltip content="Corregir entregas de esta actividad con IA" relationship="label" withArrow>
                                <Button
                                  size="small"
                                  appearance="subtle"
                                  icon={corrigiendoAct === a.id ? <Spinner size="tiny" /> : <SparkleRegular />}
                                  disabled={corrigiendoAct === a.id}
                                  title="Corregir entregas de esta actividad con IA"
                                  aria-label="Corregir entregas de esta actividad con IA"
                                  style={{ minWidth: 0, padding: '2px' }}
                                  onClick={() => void corregirActividadIA(a)}
                                />
                              </Tooltip>
                            )}
                          </span>
                        </TableHeaderCell>
                      ))}
                      <TableHeaderCell>{u.modoCalculo === 'suma' ? 'Suma de la unidad' : 'Promedio de la unidad'}</TableHeaderCell>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {estudiantesVista.map((s) => {
                      const notaUnidad = calcularNotaUnidad(u, s.id)
                      return (
                        <TableRow key={s.id}>
                          <TableCell><Text weight="semibold">{s.fullName}</Text></TableCell>
                          {u.actividades.map((a) => {
                            const e = entregaDe(a.id, s.id)
                            return (
                              <TableCell key={a.id}>
                                <Input
                                  style={{ width: '90px' }}
                                  value={e?.calificacion ?? ''}
                                  disabled={!editable || !e}
                                  title={e ? 'Calificación' : 'Sin entrega'}
                                  onChange={(_, d) => { if (e) setEntregaCal(e.id, { calificacion: d.value }) }}
                                />
                              </TableCell>
                            )
                          })}
                          <TableCell>
                            <Text weight="semibold">{notaUnidad == null ? '—' : notaUnidad}</Text>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            </div>
          ))}
          <Text size={200} style={{ color: 'var(--texto-suave)' }}>
            Las columnas son las actividades de cada unidad y cada fila un estudiante. La calificación de la actividad se edita cuando hay entrega registrada; la columna final calcula el promedio o la suma de la unidad según lo elija el profesor, entre 0 y 100.
          </Text>
        </Card>
      )}

      <ModalForm
        open={planOpen}
        onOpenChange={(o) => { if (!o) setPlanOpen(false) }}
        title={planEditing ? 'Planificación del curso' : 'Crear planificación del curso'}
        subtitle="La IA la construye a partir del Registro de Grado (especificaciones curriculares) e incluye la ESPECIFICACIÓN CURRICULAR APLICADA POR PERÍODO (CE, Indicadores de Logro y Contenidos Claves)."
        width={820}
        actions={
          <>
            <Button appearance="secondary" onClick={() => setPlanOpen(false)} disabled={planBusy}>Cerrar</Button>
            {editable && planesClase.length > 0 && <Button appearance="subtle" icon={<DeleteRegular />} disabled={planBusy} onClick={() => void eliminarPlanCurso()}>Eliminar</Button>}
            {planPreview && <Button appearance="secondary" icon={<ArrowDownloadRegular />} disabled={planBusy} onClick={() => void downloadPlanPdf(planPreview, `Planificación del curso · ${subjectName}`)}>Descargar PDF</Button>}
            {planEditUrl && <Button appearance="secondary" as="a" href={planEditUrl} target="_blank" rel="noopener noreferrer" disabled={planBusy}>Abrir en OneDrive</Button>}
            {editable && <Button appearance="primary" icon={planBusy ? <Spinner size="tiny" /> : <SparkleRegular />} disabled={planBusy} onClick={() => void generarPlanCurso()}>
              {planBusy ? 'Generando…' : planesClase.length ? 'Regenerar con IA' : 'Crear planificación con IA'}
            </Button>}
          </>
        }
      >
        {editable && planesClase.length === 0 && (
          <>
            <FormField label="Período académico">
              <Input value={planForm.periodo} onChange={(_, d) => setPlanForm({ ...planForm, periodo: d.value })} />
            </FormField>
            <FormField label="Indicaciones para la IA (opcional)">
              <Textarea value={planForm.observaciones} resize="vertical" onChange={(_, d) => setPlanForm({ ...planForm, observaciones: d.value })} />
            </FormField>
          </>
        )}
        {editable && (
          <FormField label="Documentos de referencia (opcional)" hint="PDF que la IA usará como contenido base junto con el Registro de Grado y el documento modelo.">
            <input ref={refDocsInput} type="file" accept="application/pdf,image/*" multiple style={{ display: 'none' }} onChange={(e) => { void subirRefDocs(e.target.files); e.target.value = '' }} />
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <Button appearance="secondary" icon={refDocsBusy ? <Spinner size="tiny" /> : <ArrowUploadRegular />} disabled={refDocsBusy} onClick={() => refDocsInput.current?.click()}>
                Subir documentos de referencia
              </Button>
              <Text size={200} style={{ color: 'var(--texto-suave)' }}>{(draft?.planRefDocs ?? []).length} documento(s)</Text>
            </div>
            {(draft?.planRefDocs ?? []).length > 0 && (
              <div style={{ marginTop: '6px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
                {(draft?.planRefDocs ?? []).map((d) => <Text key={d.ref} size={200}>• {d.name}</Text>)}
              </div>
            )}
          </FormField>
        )}
        {(planPreview || planPreviewUrl) && (
          <div>
            <Text weight="semibold" size={300} block style={{ marginBottom: '6px' }}>Planificación del curso</Text>
            {planPreviewUrl
              ? <iframe title="Planificación" sandbox="" src={planPreviewUrl} style={{ width: '100%', height: '420px', border: '1px solid var(--borde)', borderRadius: '10px', background: '#fff' }} />
              : <iframe title="Planificación" sandbox="" srcDoc={planPreview} style={{ width: '100%', height: '420px', border: '1px solid var(--borde)', borderRadius: '10px', background: '#fff' }} />}
          </div>
        )}
        {planesClase.length > 0 && <Text size={200} block style={{ color: 'var(--texto-suave)' }}>La planificación del curso fue realizada. Puedes descargarla, editarla (regenerarla) o eliminarla.</Text>}
        {planDoc && <Text size={200} block style={{ color: 'var(--texto-suave)' }}>{planDoc.modulo}</Text>}
      </ModalForm>

      <ModalForm
        open={planIaWorkflowOpen}
        onOpenChange={(o) => { if (!o) { setPlanIaWorkflowOpen(false); setPlanIaEditando(false) } }}
        title="Planificación del curso con IA"
        subtitle={`${subjectName} · ${draft.curso} · Año escolar ${anioVigente} · Fuentes: Documentos MINERD y Documentos Docentes.`}
        width={960}
        actions={
          <>
            <Button appearance="secondary" onClick={() => { setPlanIaWorkflowOpen(false); setPlanIaEditando(false) }} disabled={planBusy}>Cerrar</Button>
            {planPreview && <Button appearance="secondary" icon={<ArrowDownloadRegular />} disabled={planBusy} onClick={() => void downloadPlanPdf(planPreview, `Planificación del curso · ${subjectName}`)}>Descargar PDF</Button>}
            {planPreview && <Button appearance="secondary" onClick={() => setPlanIaEditando((v) => !v)} disabled={planBusy}>{planIaEditando ? 'Ver documento' : 'Editar planificación'}</Button>}
            {planIaEditando && <Button appearance="secondary" icon={<SaveRegular />} onClick={() => void guardarEdicionPlanHtml()} disabled={planBusy}>{planBusy ? 'Guardando…' : 'Guardar edición'}</Button>}
            {planesClase.length > 0 && <Button appearance="subtle" icon={<DeleteRegular />} onClick={() => void eliminarPlanCurso()} disabled={planBusy}>Eliminar planificación</Button>}
          </>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{ background: '#F3F7FB', border: '1px solid var(--borde)', borderRadius: '10px', padding: '10px 12px' }}>
            <Text size={200} block>
              Se buscaron fragmentos en <strong>Documentos MINERD</strong> y <strong>Documentos Docentes</strong> de todas las categorías relacionados con <strong>{subjectName}</strong>, curso <strong>{draft.curso}</strong>, año <strong>{anioVigente}</strong>. Los fragmentos de <strong>Documentos MINERD</strong> son la base normativa y curricular para la planificación; los de <strong>Documentos Docentes</strong> aportan información histórica de lo realizado hasta el momento como base de reflexión para que la IA sugiera mejoras. Si no existe planificación Modelo, la IA usará el diseño que mejor se ajuste a los estándares del MINERD.
            </Text>
            {planIaBusqueda ? <Spinner size="small" label="Buscando fragmentos…" /> : <Text size={200} block>Fragmentos encontrados: <strong>{planIaFuentes.length}</strong> · Seleccionados: <strong>{planIaFuentes.filter((f) => planIaMantener[f.id] !== false).length}</strong></Text>}
          </div>

          {planIaError && (
            <div style={{ background: '#FDF1F0', border: '1px solid #F1BDB8', borderRadius: '8px', padding: '10px 12px' }}>
              <Text weight="semibold" size={200} block style={{ color: '#B42318' }}>No se pudo generar la planificación</Text>
              <Text size={200} block style={{ color: '#B42318' }}>{planIaError}</Text>
              <Text size={100} block style={{ color: '#B42318', marginTop: '4px' }}>Puedes intentarlo de nuevo con “Rehacer planificación con IA”, reducir los fragmentos seleccionados o ajustar el prompt.</Text>
            </div>
          )}

          {planPreview || planPreviewUrl ? (
            <div>
              <Text weight="semibold" size={400} block>Planificación del curso generada</Text>
              <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '6px' }}>Haz clic en el documento para verlo; usa los botones para editarlo, descargarlo o eliminarlo.</Text>
              {planIaEditando ? (
                <Textarea value={planPreview} onChange={(_, d) => setPlanPreview(d.value)} rows={18} style={{ width: '100%', fontFamily: 'monospace', fontSize: '12px' }} />
              ) : planPreviewUrl ? (
                <iframe title="Planificación del curso" sandbox="" src={planPreviewUrl} style={{ width: '100%', height: '360px', border: '1px solid var(--borde)', borderRadius: '10px', background: '#fff' }} />
              ) : (
                <div onClick={() => { setPlanIaWorkflowOpen(false); abrirPlanClase() }} style={{ cursor: 'pointer', border: '1px solid var(--borde)', borderRadius: '10px', overflow: 'hidden' }} title="Clic para ver la planificación">
                  <iframe title="Planificación del curso" sandbox="" srcDoc={planPreview} style={{ width: '100%', height: '340px', border: 0, background: '#fff', pointerEvents: 'none' }} />
                </div>
              )}
              <Text size={100} block style={{ color: 'var(--texto-suave)', marginTop: '4px' }}>{planIaEditando ? 'Edita el HTML del documento y pulsa “Guardar edición”.' : 'Haz clic en el documento para abrir la vista de planificación.'}</Text>
            </div>
          ) : (
            <Text size={200} style={{ color: 'var(--texto-suave)' }}>Aún no hay una planificación creada para esta asignatura. Selecciona los fragmentos, escribe un prompt si lo deseas y pulsa “Crear planificación con IA”.</Text>
          )}

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              <Button size="small" appearance="secondary" onClick={() => setPlanIaMostrarFuentes((v) => !v)}>{planIaMostrarFuentes ? 'Ocultar fragmentos' : `Ver fragmentos (${planIaFuentes.length})`}</Button>
              {planIaMostrarFuentes && planIaFuentes.length > 0 && (
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  <Button size="small" appearance="subtle" onClick={() => setPlanIaMantener(Object.fromEntries(planIaFuentes.map((f) => [f.id, true])))}>Seleccionar todos</Button>
                  <Button size="small" appearance="subtle" onClick={() => setPlanIaMantener(Object.fromEntries(planIaFuentes.map((f) => [f.id, false])))}>Desestimar todos</Button>
                </div>
              )}
            </div>
            {planIaMostrarFuentes && (
              planIaBusqueda ? <Spinner label="Buscando fragmentos en Documentos MINERD y Documentos Docentes…" /> :
              planIaFuentes.length === 0 ? <Text size={200} block style={{ color: 'var(--texto-suave)', marginTop: '6px' }}>No se encontraron fragmentos para este curso y asignatura en el año vigente.</Text> : (
                <div style={{ maxHeight: '300px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
                  {planIaFuentes.map((f) => (
                    <label key={f.id} style={{ display: 'flex', gap: '8px', alignItems: 'flex-start', border: '1px solid var(--borde)', borderRadius: '8px', padding: '8px 10px', background: planIaMantener[f.id] !== false ? '#F3FBF6' : '#F8FAFC', cursor: 'pointer' }}>
                      <input type="checkbox" checked={planIaMantener[f.id] !== false} onChange={(e) => setPlanIaMantener((m) => ({ ...m, [f.id]: e.target.checked }))} style={{ marginTop: '3px' }} />
                      <div style={{ minWidth: 0 }}>
                        <Text size={200} weight="semibold" block>{f.origen} · {f.documento} · {f.ubicacion}</Text>
                        <Text size={100} block style={{ color: 'var(--texto-suave)' }}>{f.fecha} · {f.etiquetas}</Text>
                        <Text size={200} block style={{ marginTop: '4px' }}>{f.texto.slice(0, 420)}{f.texto.length > 420 ? '…' : ''}</Text>
                      </div>
                    </label>
                  ))}
                </div>
              )
            )}
          </div>

          <FormField label="Prompt / indicaciones para la IA (opcional)" hint="Indica ajustes, enfoque, énfasis o cambios que deseas al crear o rehacer la planificación.">
            <Textarea value={planIaPrompt} onChange={(_, d) => setPlanIaPrompt(d.value)} rows={3} placeholder="Ej.: enfatiza competencias específicas del período II, incluye evaluación diagnóstica y actividades con recursos del entorno." />
          </FormField>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', flexWrap: 'wrap' }}>
            <Button
              appearance="primary"
              icon={planBusy ? <Spinner size="tiny" /> : <SparkleRegular />}
              disabled={planBusy || planIaBusqueda}
              onClick={() => {
                const seleccionados = planIaFuentes.filter((f) => planIaMantener[f.id] !== false)
                if (planIaFuentes.length > 0 && seleccionados.length === 0) {
                  toaster.dispatchToast('Selecciona al menos un fragmento para basar la planificación.', { intent: 'error' })
                  return
                }
                void generarPlanCurso({ fragmentos: seleccionados, promptExtra: planIaPrompt })
              }}
            >
              {planBusy ? 'Generando planificación…' : (planPreview || planesClase.length ? 'Rehacer planificación con IA' : 'Crear planificación con IA')}
            </Button>
          </div>
        </div>
      </ModalForm>

      <ModalForm
        open={!!datosUnidad}
        onOpenChange={(o) => { if (!o) setDatosUnidad(null) }}
        title="Datos para la planificación de la unidad"
        subtitle="Completa la información necesaria. La IA usará el tema, la descripción, el registro de grado y el documento modelo del curso."
        width={640}
        actions={
          <>
            <Button appearance="secondary" onClick={() => setDatosUnidad(null)} disabled={unidadBusy}>Cancelar</Button>
            <Button
              appearance="primary"
              icon={unidadBusy ? <Spinner size="tiny" /> : <SparkleRegular />}
              disabled={unidadBusy}
              onClick={() => {
                if (!datosUnidad || !draft) return
                const u = draft.units.find((x) => x.id === datosUnidad.unidadId)
                if (!u) return
                const tema = datosUnidad.tema.trim()
                if (!tema) { toaster.dispatchToast('Indica el tema de la unidad.', { intent: 'error' }); return }
                const faltan: string[] = []
                if (!registrosCol.items.some((r) => r.curso === draft.curso)) faltan.push('el registro de grado')
                if (!courseRecs.some((g) => g.planTemplateName)) faltan.push('el documento modelo de planificación')
                if (faltan.length) { toaster.dispatchToast(`Falta subir ${faltan.join(' y ')} del curso.`, { intent: 'error' }); return }
                setUnidad(u.id, { tema })
                setDraft({ ...draft, descripcion: datosUnidad.descripcion })
                setDatosUnidad(null)
                void generarPlanificacion({ ...u, tema }, tema, datosUnidad.descripcion)
              }}
            >
              {unidadBusy ? 'Generando…' : 'Generar planificación'}
            </Button>
          </>
        }
      >
        {datosUnidad && (
          <>
            <FormField label="Tema de la unidad" required>
              <Input value={datosUnidad.tema} onChange={(_, d) => setDatosUnidad({ ...datosUnidad, tema: d.value })} />
            </FormField>
            <FormField label="Descripción del curso">
              <Textarea value={datosUnidad.descripcion} resize="vertical" onChange={(_, d) => setDatosUnidad({ ...datosUnidad, descripcion: d.value })} />
            </FormField>
            {(() => {
              const faltan: string[] = []
              if (!registrosCol.items.some((r) => r.curso === draft.curso)) faltan.push('el registro de grado')
              if (!courseRecs.some((g) => g.planTemplateName)) faltan.push('el documento modelo de planificación')
              return faltan.length ? (
                <div style={{ background: '#FDE7E9', border: '1px solid #B42318', borderRadius: '8px', padding: '10px 12px' }}>
                  <Text weight="semibold" size={300} block style={{ color: '#B42318' }}>Falta información para generar</Text>
                  <Text size={200} block style={{ color: '#B42318' }}>
                    Sube {faltan.join(' y ')} del curso (en el aula del curso, antes de abrir la asignatura) para poder generar la planificación.
                  </Text>
                </div>
              ) : null
            })()}
          </>
        )}
      </ModalForm>

      <ModalForm
        open={!!planUnidadId}
        onOpenChange={(o) => { if (!o) setPlanUnidadId(null) }}
        title="Planificación de la unidad de aprendizaje"
        subtitle="Inicio · Desarrollo (Recursos, Evaluación, Reflexión) · Cierre."
        width={900}
        actions={
          <>
            <Button appearance="secondary" onClick={() => setPlanUnidadId(null)} disabled={unidadBusy}>Cerrar</Button>
            <Button
              appearance="secondary"
              icon={<ArrowDownloadRegular />}
              onClick={() => {
                const el = document.getElementById('plan-unidad-html')
                const u = draft.units.find((x) => x.id === planUnidadId)
                if (el) descargarPdf(el.innerHTML, u?.titulo ?? 'Unidad de aprendizaje')
              }}
            >
              Descargar PDF
            </Button>
            <Button
              appearance="primary"
              icon={unidadBusy ? <Spinner size="tiny" /> : <SparkleRegular />}
              disabled={unidadBusy || !planUnidadId || !(planesUnidad[planUnidadId] || draft.units.find((x) => x.id === planUnidadId)?.planHtml)}
              onClick={() => { const u = draft.units.find((x) => x.id === planUnidadId); if (u) void crearUnidadIA(u) }}
            >
              {unidadBusy ? 'Creando…' : 'Crear unidad con IA'}
            </Button>
          </>
        }
      >
        <div id="plan-unidad-html" style={{ maxHeight: '60vh', overflow: 'auto', border: '1px solid var(--borde)', borderRadius: '8px', padding: '16px' }} dangerouslySetInnerHTML={{ __html: (planUnidadId && (planesUnidad[planUnidadId] || draft.units.find((x) => x.id === planUnidadId)?.planHtml)) || '<p>Sin contenido.</p>' }} />
      </ModalForm>

      <ModalForm
        open={!!entregaTarget}
        onOpenChange={(o) => { if (!o) setEntregaTarget(null) }}
        title="Registrar entrega de la actividad"
        subtitle="Selecciona el estudiante y el archivo entregado."
        width={560}
        actions={<Button appearance="secondary" onClick={() => setEntregaTarget(null)} disabled={busy}>Cerrar</Button>}
      >
        <input ref={entregaFileRef} type="file" style={{ display: 'none' }} onChange={(e) => void subirEntrega(e.target.files?.[0])} />
        <FormField label="Estudiante" required>
          <Select value={entregaEstudiante} onChange={(_, d) => setEntregaEstudiante(d.value)}>
            <option value="">— Selecciona un estudiante —</option>
            {estudiantesCurso.map((s) => <option key={s.id} value={s.id}>{s.fullName}</option>)}
          </Select>
        </FormField>
        <Button appearance="primary" icon={busy ? <Spinner size="tiny" /> : <ArrowUploadRegular />} disabled={busy || !entregaEstudiante} onClick={() => entregaFileRef.current?.click()}>
          {busy ? 'Subiendo…' : 'Seleccionar archivo y registrar'}
        </Button>
      </ModalForm>

      <ModalForm
        open={!!informeUnidad}
        onOpenChange={(o) => { if (!o) setInformeUnidad(null) }}
        title="Informe de ejecución de la unidad"
        subtitle="Describe cómo se desarrolló la unidad y el nivel de cumplimiento de la planificación."
        width={720}
        actions={
          <>
            <Button appearance="secondary" onClick={() => setInformeUnidad(null)} disabled={busy}>Cerrar</Button>
            <Button
              appearance="primary"
              icon={<SaveRegular />}
              disabled={busy || !informeUnidad}
              onClick={() => {
                const target = informeUnidad
                if (!target) return
                setInformeUnidad(null)
                void registrarInformeUnidad(target.unidadId, target.texto)
              }}
            >
              Guardar informe
            </Button>
          </>
        }
      >
        <FormField label="Informe de ejecución">
          <Textarea
            value={informeUnidad?.texto ?? ''}
            resize="vertical"
            rows={10}
            placeholder="¿Se cumplió lo planificado? Actividades realizadas, ajustes, evidencias, porcentaje de avance…"
            onChange={(_, d) => setInformeUnidad((s) => (s ? { ...s, texto: d.value } : s))}
          />
        </FormField>
        {informeUnidad && (() => {
          const u = draft?.units.find((x) => x.id === informeUnidad.unidadId)
          return u?.informeFecha ? <Text size={200} block style={{ color: 'var(--texto-suave)' }}>Último informe: {u.informeFecha}</Text> : null
        })()}
      </ModalForm>

      <ModalForm
        open={!!actividadVista}
        onOpenChange={(o) => { if (!o) setActividadVista(null) }}
        title={actividadVista?.actividad.titulo ?? 'Actividad'}
        subtitle={actividadVista ? `${actividadVista.unidad.titulo}${actividadVista.actividad.peso != null ? ` · ${actividadVista.actividad.peso}% de la unidad` : ''}` : ''}
        width={700}
        actions={<Button appearance="secondary" onClick={() => setActividadVista(null)}>Cerrar</Button>}
      >
        {actividadVista && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {actividadVista.actividad.imageRef && <RefImage fileRef={actividadVista.actividad.imageRef} style={{ maxWidth: '100%', maxHeight: '260px', objectFit: 'contain', borderRadius: '10px' }} alt={actividadVista.actividad.titulo} />}
            {actividadVista.actividad.tema && <Text size={200} block><strong>Tema:</strong> {actividadVista.actividad.tema}</Text>}
            {actividadVista.actividad.instrucciones && <Text size={300} block style={{ whiteSpace: 'pre-wrap' }}>{actividadVista.actividad.instrucciones}</Text>}
            {actividadVista.actividad.puntos != null && <Text size={200} block><strong>Puntos:</strong> {actividadVista.actividad.puntos}</Text>}
            {actividadVista.actividad.desde && <Text size={200} block><strong>Desde:</strong> {actividadVista.actividad.desde}</Text>}
            {actividadVista.actividad.hasta && <Text size={200} block><strong>Entrega hasta:</strong> {actividadVista.actividad.hasta}</Text>}
            {(actividadVista.actividad.enlace || actividadVista.actividad.guiaRef) && (
              <div className={styles.actions}>
                {actividadVista.actividad.enlace && <Button size="small" appearance="secondary" icon={<ArrowRightRegular />} onClick={() => window.open(actividadVista.actividad.enlace, '_blank')}>Abrir enlace de la actividad</Button>}
                {actividadVista.actividad.guiaRef && <Button size="small" appearance="secondary" icon={<ArrowRightRegular />} onClick={() => void abrirGuia(actividadVista.actividad.guiaRef!)}>Ver documento guía{actividadVista.actividad.guiaNombre ? `: ${actividadVista.actividad.guiaNombre}` : ''}</Button>}
              </div>
            )}
            {!actividadVista.actividad.tema && !actividadVista.actividad.instrucciones && !actividadVista.actividad.enlace && !actividadVista.actividad.guiaRef && !actividadVista.actividad.imageRef && (
              <Text size={200} style={{ color: 'var(--texto-suave)' }}>Esta actividad no tiene detalles adicionales.</Text>
            )}
          </div>
        )}
      </ModalForm>

      <ModalCrearIA
        open={planIaOpen}
        onOpenChange={setPlanIaOpen}
        mode="subject"
        grades={[{ id: gradeId, name: draft.curso }]}
        subjects={[{ id: subjectId, name: subjectName }]}
        assignments={[{ gradeId, subjectId }]}
        teacherId={user?.teacherId ?? user?.id ?? ''}
        onGenerated={async (plan: PlanificacionDinamica) => {
          await planificadorService.save(plan)
          toaster.dispatchToast('Planificación generada y guardada en el Planificador IA.', { intent: 'success' })
          setPlanIaOpen(false)
        }}
        onError={(m) => toaster.dispatchToast(m, { intent: 'error' })}
      />
    </div>
  )
}
