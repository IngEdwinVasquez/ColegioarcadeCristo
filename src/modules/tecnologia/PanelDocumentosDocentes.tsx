import { useEffect, useMemo, useState } from 'react'
import { Button, Select, Spinner, Text } from '@fluentui/react-components'
import { ArrowSyncRegular, SearchRegular } from '@fluentui/react-icons'
import { recargarUltimaVersion } from '../../utils/actualizarApp'
import { ModalForm } from '../../components/shared/ModalForm'
import {
  ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar,
  Tooltip as RTooltip, BarChart, Bar, XAxis, YAxis, CartesianGrid, LabelList, Legend,
  PieChart, Pie, Cell,
} from 'recharts'
import { useApp } from '../../context/useApp'
import { dataService } from '../../services/dataService'
import { DATA_CHANGED_EVENT, useCollection } from '../../hooks/useCollection'
import { DIMENSIONES, dimensionesDeDocumento } from '../../services/docenteDocsTags'
import { USOS_HERRAMIENTA, etiquetarTecnologia } from '../../services/tecnologiaTags'
import type { TecnologiaTIC } from '../../services/tecnologiaTags'
import { ANIOS_ESCOLARES } from '../../services/anioEscolar'
import { useAnioVigente } from '../../hooks/useAnioVigente'
import { cursoNombre, gradoDe } from '../../utils/academic'
import type { DocenteDocumento } from '../../types'

interface AnalisisDoc {
  id: string
  nombre: string
  docente: string
  categoria: string
  categorias?: string[]
  dimensiones?: string[]
  puntajes?: { Planificación?: number; Ejecución?: number; Instrumentos?: number; Resultados?: number }
  nivel: string
  asignaturas: string[]
  anios?: string[]
  grados?: number[]
  gradosTexto?: string
  pdf?: string
  docx?: string
  createdAt?: string
  updatedAt?: string
  fragmentos?: Array<{ p?: number; a?: string[]; t: string }>
}

interface DocView {
  id: string
  origen: 'docente' | 'analisis'
  docente: string
  year: string
  years: string[]
  nivel: string
  course: string
  grados: number[]
  subject: string
  asignaturas: string[]
  categoria: string
  categorias: string[]
  dimensiones: string[]
  puntajes?: AnalisisDoc['puntajes']
  fileName: string
  webUrl?: string
  fragmentos?: Array<{ p?: number; t: string }>
  createdAt?: string
  updatedAt?: string
  tecnologia: TecnologiaTIC
}

const CHART_COLOR = '#0082AD'
const CHART_GRID = '#D9E6EF'
const ALL_LEVELS = ['Inicial', 'Primaria', 'Secundaria']
const DIM_COLORS: Record<string, string> = {
  Planificación: '#0A1F2B',
  Ejecución: '#0095C8',
  Instrumentos: '#6A4C93',
  Resultados: '#1E8E3E',
}
const MONTHS_ES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic']
const PIE_COLORS = ['#0A1F2B', '#0095C8', '#6A4C93', '#1E8E3E', '#D97706', '#B42318', '#0E7C86', '#7C3AED', '#64748B', '#0891B2']
const USO_COLORS: Record<string, string> = {
  Creado: '#0A1F2B',
  Editado: '#0095C8',
  Configurado: '#6A4C93',
  'Usado existente': '#1E8E3E',
  'No especificado': '#94A3B8',
}
const MOMENTOS_ORDEN = ['Planificación', 'Ejecución', 'Planificación y Ejecución', 'No especificado'] as const
const LEYENDA_SIGLAS = [
  { sigla: 'TIC', significado: 'Tecnologías de la Información y la Comunicación.' },
  { sigla: 'IA', significado: 'Inteligencia Artificial.' },
  { sigla: 'D1', significado: 'Dimensión 1: Planificación con integración tecnológica (sobre 25).' },
  { sigla: 'D2', significado: 'Dimensión 2: Ejecución con recursos tecnológicos (sobre 25).' },
  { sigla: 'D3', significado: 'Dimensión 3: Instrumentos y evaluación (sobre 25).' },
  { sigla: 'D4', significado: 'Dimensión 4: Resultados de aprendizaje y seguimiento (sobre 25).' },
  { sigla: '/100', significado: 'Puntaje total de auditoría sobre 100.' },
  { sigla: '/25', significado: 'Puntaje por dimensión sobre 25.' },
  { sigla: 'MINERD', significado: 'Ministerio de Educación de la República Dominicana.' },
  { sigla: 'PDF', significado: 'Documento en formato portátil.' },
  { sigla: 'Fuente / fragmento', significado: 'Texto citado del documento con su ubicación (página o archivo) y fecha de creación o modificación.' },
]

function mesDeDocumento(d: { updatedAt?: string; createdAt?: string; year?: string; years?: string[] }): { key: string; label: string; orden: number } {
  const iso = d.updatedAt || d.createdAt
  if (iso) {
    const dt = new Date(iso)
    if (!Number.isNaN(dt.getTime())) {
      return {
        key: `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`,
        label: `${MONTHS_ES[dt.getMonth()]} ${dt.getFullYear()}`,
        orden: dt.getFullYear() * 12 + dt.getMonth(),
      }
    }
  }
  const y = d.year || d.years?.[0] || 'Sin fecha'
  return { key: `Y:${y}`, label: `Sin fecha (${y})`, orden: 900000 }
}

function fechaFuente(valor?: string): string {
  if (!valor) return 'Sin fecha registrada'
  const d = new Date(valor)
  if (Number.isNaN(d.getTime())) return valor
  return d.toLocaleString('es-DO', { dateStyle: 'medium', timeStyle: 'short' })
}

const normTxt = (s: string): string =>
  (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

function esDocumentoPlanificacion(d: DocView): boolean {
  const t = normTxt(`${d.categoria ?? ''} ${d.fileName}`)
  return /planificaci|guia didactica|unidad de aprendizaje|secuencia didactica|programacion de aula/.test(t)
}

function esInformeEjecucion(d: DocView): boolean {
  const t = normTxt(`${d.categoria ?? ''} ${d.fileName}`)
  return /informe|auditor|ficha|registro de clase|analisis docente|ejecuci|practica docente|implementaci/.test(t)
}

function usoTecnologiaDocumento(d: DocView): boolean {
  if (d.tecnologia.herramientas.length > 0 || d.tecnologia.recursosVirtuales.length > 0 || d.tecnologia.recursosFisicos.length > 0 || d.tecnologia.usaIA) return true
  return /tic|tecnolog|libro abierto|recurso digital/.test(normTxt(`${d.categoria ?? ''} ${d.fileName}`))
}
const chartBox = { border: '1px solid var(--borde)', borderRadius: '12px', background: 'var(--superficie)', padding: '14px' } as const
const filtersRow = { display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '14px' } as const
const tableCell = { padding: '8px 10px', borderBottom: '1px solid var(--borde)' } as const

export function PanelDocumentosDocentes({ embeddedLevel }: { embeddedLevel?: string } = {}) {
  const { grades } = useApp()
  const docsCol = useCollection<DocenteDocumento>(dataService.getDocenteDocs)
  const [anioVigente, cambiarAnioVigente] = useAnioVigente()
  const [analisis, setAnalisis] = useState<AnalisisDoc[]>([])
  const [cargandoAnalisis, setCargandoAnalisis] = useState(true)

  const [fNivel, setFNivel] = useState(embeddedLevel ?? '')
  const [fYear, setFYear] = useState(anioVigente)
  const [fCourse, setFCourse] = useState('')
  const [fSubject, setFSubject] = useState('')
  const [fCategoria, setFCategoria] = useState('')
  const [fDocente, setFDocente] = useState('')
  const [fDimension, setFDimension] = useState('')
  const [fMonth, setFMonth] = useState('')
  const [fMomento, setFMomento] = useState('')
  const [fIA, setFIA] = useState('')
  const [detalleDocente, setDetalleDocente] = useState('')
  const [fuenteModal, setFuenteModal] = useState<{ titulo: string; descripcion?: string; docs: DocView[] } | null>(null)

  useEffect(() => {
    let alive = true
    fetch('/auditoria-tic/documentos-etiquetados.json')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('No se pudo cargar'))))
      .then((data: { documentos?: AnalisisDoc[] }) => { if (alive) setAnalisis(Array.isArray(data?.documentos) ? data.documentos : []) })
      .catch(() => { if (alive) setAnalisis([]) })
      .finally(() => { if (alive) setCargandoAnalisis(false) })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    const onChange = () => { void docsCol.refresh() }
    const onVisible = () => { if (document.visibilityState === 'visible') onChange() }
    window.addEventListener(DATA_CHANGED_EVENT, onChange)
    window.addEventListener('focus', onChange)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener(DATA_CHANGED_EVENT, onChange)
      window.removeEventListener('focus', onChange)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [docsCol.refresh])

  useEffect(() => {
    if (embeddedLevel) {
      setFNivel(embeddedLevel)
      setFDocente('')
      setFCourse('')
      setFSubject('')
      setFCategoria('')
      setFDimension('')
      setFMonth('')
      setFMomento('')
      setFIA('')
      setDetalleDocente('')
    }
  }, [embeddedLevel])

  useEffect(() => {
    setFYear(anioVigente)
  }, [anioVigente])

  const courseGrade = useMemo(() => {
    const m = new Map<string, number>()
    for (const g of grades) {
      const c = cursoNombre(g).trim()
      if (!c || m.has(c)) continue
      const n = Number((gradoDe(g).match(/\d+/) ?? [])[0])
      if (n >= 1 && n <= 6) m.set(c, n)
    }
    return m
  }, [grades])

  const docs = useMemo<DocView[]>(() => {
    const subidos: DocView[] = docsCol.items.map((d) => {
      const categoria = d.categoria ?? 'General'
      const categorias = [...new Set([categoria, ...(d.categorias ?? [])])]
      return {
        id: d.id,
        origen: 'docente',
        docente: d.ownerName || d.ownerId,
        year: d.year,
        years: [d.year],
        nivel: d.nivel || 'Secundaria',
        course: d.course,
        grados: d.grados ?? [],
        subject: d.subject || 'General',
        asignaturas: d.asignaturas?.length ? d.asignaturas : [d.subject || 'General'],
        categoria,
        categorias,
        dimensiones: dimensionesDeDocumento(d),
        fileName: d.fileName,
        webUrl: d.webUrl,
        createdAt: d.createdAt,
        updatedAt: d.updatedAt,
        tecnologia: etiquetarTecnologia(d),
      }
    })
    const generados: DocView[] = analisis.map((a) => {
      const categoria = a.categoria
      const categorias = [...new Set([categoria, ...(a.categorias ?? [])])]
      const subs = (a.asignaturas ?? []).map((s) => s.trim()).filter(Boolean)
      const asignaturas = subs.length ? subs : ['General']
      const subject = subs.find((s) => s !== 'General') ?? 'General'
      const year = a.anios?.[1] ?? a.anios?.[0] ?? '2026-2027'
      const course = a.gradosTexto ? `${a.gradosTexto} · ${a.nivel || 'Secundaria'}` : ''
      const fileName = `${a.nombre}.pdf`
      const nivel = a.nivel || 'Secundaria'
      const tecnologia = etiquetarTecnologia({
        fileName,
        categoria,
        categorias,
        subject,
        asignaturas,
        course,
        nivel,
        grados: a.grados ?? [],
        dimensiones: a.dimensiones ?? [],
        year,
        texto: (a.fragmentos ?? []).map((f) => f.t).join(' '),
      })
      return {
        id: a.id,
        origen: 'analisis',
        docente: a.docente === 'General' ? 'General' : a.docente,
        year,
        years: a.anios?.length ? a.anios : ['2026-2027'],
        nivel,
        course,
        grados: a.grados ?? [],
        subject,
        asignaturas,
        categoria,
        categorias,
        dimensiones: a.dimensiones ?? [],
        puntajes: a.puntajes,
        fileName,
        webUrl: a.pdf ?? a.docx ?? '',
        fragmentos: (a.fragmentos ?? []).map((f) => ({ p: f.p, t: f.t })),
        createdAt: a.createdAt,
        updatedAt: a.updatedAt,
        tecnologia,
      }
    })
    return [...subidos, ...generados]
  }, [docsCol.items, analisis])

  const opciones = useMemo(() => {
    const baseNivel = fNivel ? docs.filter((d) => d.nivel === fNivel) : docs
    const base = fDocente ? baseNivel.filter((d) => d.docente === fDocente) : baseNivel
    const levels = new Set<string>(ALL_LEVELS)
    const years = new Set<string>([...ANIOS_ESCOLARES, anioVigente])
    const courses = new Set<string>()
    const subjects = new Set<string>()
    const cats = new Set<string>()
    const teachers = new Set<string>()
    const months = new Map<string, string>()
    for (const d of baseNivel) if (d.docente && d.docente !== 'General') teachers.add(d.docente)
    for (const d of base) {
      if (d.nivel) levels.add(d.nivel)
      for (const y of d.years) if (y) years.add(y)
      if (d.course) courses.add(d.course)
      for (const s of d.asignaturas) if (s) subjects.add(s)
      for (const c of d.categorias) if (c) cats.add(c)
      const mes = mesDeDocumento(d)
      months.set(mes.key, mes.label)
      if (d.origen === 'analisis' && d.grados.length) {
        for (const [c, n] of courseGrade) if (d.grados.includes(n)) courses.add(c)
      }
    }
    if (!fDocente) for (const c of courseGrade.keys()) courses.add(c)
    return {
      levels: [...levels].sort((a, b) => a.localeCompare(b, 'es')),
      years: [...years].sort(),
      courses: [...courses].sort((a, b) => a.localeCompare(b, 'es')),
      subjects: [...subjects].sort((a, b) => a.localeCompare(b, 'es')),
      categories: [...cats].sort((a, b) => a.localeCompare(b, 'es')),
      teachers: [...teachers].sort((a, b) => a.localeCompare(b, 'es')),
      months: [...months.entries()].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label, 'es')),
    }
  }, [docs, courseGrade, fDocente, fNivel, anioVigente])

  const filtrados = useMemo(() => {
    const norm = (s: string) => s.trim().toLowerCase()
    const selectedGrade = fCourse ? courseGrade.get(fCourse) : undefined
    return docs.filter((d) => {
      if (fNivel && d.nivel !== fNivel) return false
      if (fYear && fYear !== anioVigente && !d.years.includes(fYear) && d.year !== fYear) return false
      if (fMonth && mesDeDocumento(d).key !== fMonth) return false
      if (fCourse) {
        const byCourse = d.course === fCourse
        const byGrade = d.origen === 'analisis' && selectedGrade != null && d.grados.includes(selectedGrade)
        if (!byCourse && !byGrade) return false
      }
      if (fSubject && !d.asignaturas.some((s) => norm(s) === norm(fSubject)) && norm(d.subject) !== norm(fSubject)) return false
      if (fCategoria && !d.categorias.some((c) => norm(c) === norm(fCategoria))) return false
      if (fDocente && d.docente !== fDocente) return false
      if (fDimension && !d.dimensiones.includes(fDimension)) return false
      if (fMomento && d.tecnologia.momento !== fMomento) return false
      if (fIA === 'si' && !d.tecnologia.usaIA) return false
      if (fIA === 'no' && d.tecnologia.usaIA) return false
      return true
    })
  }, [docs, fNivel, fYear, fMonth, fCourse, fSubject, fCategoria, fDocente, fDimension, fMomento, fIA, courseGrade, anioVigente])

  const radarData = useMemo(() => {
    return DIMENSIONES.map((dim) => {
      const conPuntaje = filtrados.filter((d) => d.origen === 'analisis' && d.puntajes && typeof d.puntajes[dim] === 'number')
      const base = conPuntaje.length
        ? conPuntaje.reduce((acc, d) => acc + (d.puntajes?.[dim] ?? 0), 0) / conPuntaje.length
        : null
      const subidosEvidencia = filtrados.filter((d) => d.origen === 'docente' && d.dimensiones.includes(dim)).length
      const documentosEvidencia = filtrados.filter((d) => d.dimensiones.includes(dim)).length
      let puntaje = 0
      if (base != null) puntaje = Math.min(25, base + subidosEvidencia * 1.5)
      else puntaje = Math.min(25, documentosEvidencia * 5)
      return {
        dimension: dim,
        puntaje: Math.round(puntaje * 10) / 10,
        documentos: documentosEvidencia,
      }
    })
  }, [filtrados])

  const porDocente = useMemo(() => {
    const map = new Map<string, number>()
    for (const d of filtrados) map.set(d.docente, (map.get(d.docente) ?? 0) + 1)
    return [...map.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
  }, [filtrados])

  const porCategoria = useMemo(() => {
    const map = new Map<string, number>()
    for (const d of filtrados) for (const c of d.categorias) map.set(c, (map.get(c) ?? 0) + 1)
    return [...map.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
  }, [filtrados])

  const porAsignatura = useMemo(() => {
    const map = new Map<string, number>()
    for (const d of filtrados) for (const s of d.asignaturas) map.set(s, (map.get(s) ?? 0) + 1)
    return [...map.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
  }, [filtrados])

  const docentesUnicos = new Set(filtrados.map((d) => d.docente).filter((n) => n !== 'General')).size
  const categoriasUnicas = new Set(filtrados.flatMap((d) => d.categorias)).size

  const promedioAuditoria = useMemo(() => {
    const totals = filtrados
      .filter((d) => d.puntajes)
      .map((d) => DIMENSIONES.reduce((acc, dim) => acc + (d.puntajes?.[dim] ?? 0), 0))
    return totals.length ? Math.round(totals.reduce((a, b) => a + b, 0) / totals.length) : 0
  }, [filtrados])

  const rankingData = useMemo(() => {
    const map = new Map<string, { sums: number[]; n: number; docs: number }>()
    for (const d of filtrados) {
      if (!d.docente || d.docente === 'General') continue
      let row = map.get(d.docente)
      if (!row) {
        row = { sums: [0, 0, 0, 0], n: 0, docs: 0 }
        map.set(d.docente, row)
      }
      row.docs += 1
      if (d.puntajes) {
        DIMENSIONES.forEach((dim, i) => { row!.sums[i] += Number(d.puntajes?.[dim] ?? 0) })
        row.n += 1
      }
    }
    return [...map.entries()].map(([name, r]) => {
      const value = r.n ? Math.round(r.sums.reduce((a, b) => a + b, 0) / r.n) : r.docs
      return { name, value, conPuntaje: r.n > 0, documentos: r.docs }
    }).sort((a, b) => b.value - a.value)
  }, [filtrados])

  const monthlyData = useMemo(() => {
    type MonthRow = { name: string; orden: number; docentes: number; analisis: number }
    const map = new Map<string, MonthRow>()
    const ensure = (key: string, name: string, orden: number): MonthRow => {
      let row = map.get(key)
      if (!row) {
        row = { name, orden, docentes: 0, analisis: 0 }
        map.set(key, row)
      }
      return row
    }
    for (const d of filtrados) {
      const mes = mesDeDocumento(d)
      const row = ensure(mes.key, mes.label, mes.orden)
      if (d.origen === 'analisis') row.analisis += 1
      else row.docentes += 1
    }
    return [...map.values()].sort((a, b) => a.orden - b.orden)
  }, [filtrados])

  const docsConFecha = filtrados.filter((d) => !mesDeDocumento(d).key.startsWith('Y:')).length
  const docsSinFecha = filtrados.length - docsConFecha

  const coverageData = useMemo(() => {
    type CoverageRow = { name: string; total: number; Planificación: number; Ejecución: number; Instrumentos: number; Resultados: number }
    const usePair = !!(fDocente || fCourse || fSubject || fCategoria || fDimension)
    const map = new Map<string, CoverageRow>()
    for (const d of filtrados) {
      const name = usePair ? `${d.course || 'Sin curso'} · ${d.subject || 'Sin asignatura'}` : (d.course || 'Sin curso')
      let row = map.get(name)
      if (!row) {
        row = { name, total: 0, Planificación: 0, Ejecución: 0, Instrumentos: 0, Resultados: 0 }
        map.set(name, row)
      }
      let any = false
      for (const dim of DIMENSIONES) {
        if (d.dimensiones.includes(dim)) { row[dim] += 1; any = true }
      }
      if (any) row.total += 1
    }
    return [...map.values()].sort((a, b) => b.total - a.total).slice(0, 10)
  }, [filtrados, fDocente, fCourse, fSubject, fCategoria, fDimension])

  const evidenciasDimension = useMemo(() => {
    const counts: Record<string, number> = {}
    for (const dim of DIMENSIONES) counts[dim] = filtrados.filter((d) => d.dimensiones.includes(dim)).length
    return counts
  }, [filtrados])

  const cursosUnicos = new Set(filtrados.map((d) => d.course).filter(Boolean)).size
  const asignaturasUnicas = new Set(filtrados.flatMap((d) => d.asignaturas).filter((s) => s && s !== 'General')).size

  const docenteRows = useMemo(() => {
    interface Row {
      name: string
      nivel: string
      puntaje: number | null
      dims: number[] | null
      docs: number
      cursos: string[]
      asignaturas: string[]
      categorias: string[]
    }
    const map = new Map<string, {
      levels: Map<string, number>
      sums: number[]
      n: number
      docs: number
      cursos: Set<string>
      asignaturas: Set<string>
      categorias: Set<string>
    }>()
    for (const d of filtrados) {
      if (!d.docente || d.docente === 'General') continue
      let r = map.get(d.docente)
      if (!r) {
        r = { levels: new Map(), sums: [0, 0, 0, 0], n: 0, docs: 0, cursos: new Set(), asignaturas: new Set(), categorias: new Set() }
        map.set(d.docente, r)
      }
      r.docs += 1
      if (d.nivel) r.levels.set(d.nivel, (r.levels.get(d.nivel) ?? 0) + 1)
      if (d.course) r.cursos.add(d.course)
      for (const s of d.asignaturas) if (s && s !== 'General') r.asignaturas.add(s)
      for (const c of d.categorias) if (c) r.categorias.add(c)
      if (d.puntajes) {
        DIMENSIONES.forEach((dim, i) => { r!.sums[i] += Number(d.puntajes?.[dim] ?? 0) })
        r.n += 1
      }
    }
    return [...map.entries()].map<Row>(([name, r]) => {
      const dims = r.n ? r.sums.map((v) => Math.round((v / r.n) * 10) / 10) : null
      const puntaje = dims ? Math.round(dims.reduce((a, b) => a + b, 0)) : null
      const nivel = [...r.levels.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''
      return {
        name,
        nivel,
        puntaje,
        dims,
        docs: r.docs,
        cursos: [...r.cursos].sort((a, b) => a.localeCompare(b, 'es')),
        asignaturas: [...r.asignaturas].sort((a, b) => a.localeCompare(b, 'es')),
        categorias: [...r.categorias].sort((a, b) => a.localeCompare(b, 'es')),
      }
    }).sort((a, b) => {
      if (a.puntaje == null && b.puntaje == null) return b.docs - a.docs
      if (a.puntaje == null) return 1
      if (b.puntaje == null) return -1
      return b.puntaje - a.puntaje || b.docs - a.docs
    })
  }, [filtrados])

  const detalle = detalleDocente ? docenteRows.find((r) => r.name === detalleDocente) : undefined
  const docsDelDetalle = detalleDocente ? filtrados.filter((d) => d.docente === detalleDocente) : []

  const comparativaData = useMemo(() => [
    {
      name: 'Planificaciones',
      value: filtrados.filter(esDocumentoPlanificacion).length,
      color: '#0A1F2B',
      detalle: 'Documentos de planificación o guías de planificación.',
    },
    {
      name: 'Informes de ejecución en clases',
      value: filtrados.filter(esInformeEjecucion).length,
      color: '#0095C8',
      detalle: 'Informes, auditorías, fichas o registros de ejecución y práctica docente.',
    },
    {
      name: 'Uso de tecnologías',
      value: filtrados.filter(usoTecnologiaDocumento).length,
      color: '#1E8E3E',
      detalle: 'Documentos con herramientas, recursos virtuales o físicos, o inteligencia artificial.',
    },
  ], [filtrados])

  const docsConHerramientas = filtrados.filter((d) => d.tecnologia.herramientas.length > 0).length
  const docsConIA = filtrados.filter((d) => d.tecnologia.usaIA).length

  const herramientasTicData = useMemo(() => {
    type Row = { name: string; total: number; Creado: number; Editado: number; Configurado: number; 'Usado existente': number; 'No especificado': number }
    const map = new Map<string, Row>()
    for (const d of filtrados) {
      for (const h of d.tecnologia.herramientas) {
        let row = map.get(h.nombre)
        if (!row) {
          row = { name: h.nombre, total: 0, Creado: 0, Editado: 0, Configurado: 0, 'Usado existente': 0, 'No especificado': 0 }
          map.set(h.nombre, row)
        }
        row[h.uso] += 1
        row.total += 1
      }
    }
    return [...map.values()].sort((a, b) => b.total - a.total).slice(0, 12)
  }, [filtrados])

  const iaPorDocente = useMemo(() => {
    const map = new Map<string, number>()
    for (const d of filtrados) {
      if (!d.tecnologia.usaIA) continue
      const name = d.docente || 'Sin docente'
      map.set(name, (map.get(name) ?? 0) + 1)
    }
    return [...map.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
  }, [filtrados])

  const iaEtiquetas = useMemo(() => {
    const modelos = new Set<string>()
    const agentes = new Set<string>()
    for (const d of filtrados) {
      if (!d.tecnologia.usaIA) continue
      for (const m of d.tecnologia.modelosIA) if (m && m !== 'Modelo IA no especificado') modelos.add(m)
      for (const a of d.tecnologia.agentesIA) if (a) agentes.add(a)
    }
    return { modelos: [...modelos].sort((a, b) => a.localeCompare(b, 'es')), agentes: [...agentes].sort((a, b) => a.localeCompare(b, 'es')) }
  }, [filtrados])

  const recursosTicData = useMemo(() => {
    const map = new Map<string, { name: string; fisicos: number; virtuales: number; total: number }>()
    const add = (nombre: string, tipo: 'fisico' | 'virtual') => {
      const name = nombre.trim()
      if (!name) return
      let row = map.get(name)
      if (!row) { row = { name, fisicos: 0, virtuales: 0, total: 0 }; map.set(name, row) }
      if (tipo === 'fisico') row.fisicos += 1
      else row.virtuales += 1
      row.total += 1
    }
    for (const d of filtrados) {
      for (const r of new Set(d.tecnologia.recursosFisicos)) add(r, 'fisico')
      for (const r of new Set(d.tecnologia.recursosVirtuales)) add(r, 'virtual')
    }
    return [...map.values()].sort((a, b) => b.total - a.total).slice(0, 12)
  }, [filtrados])

  const actividadesTicData = useMemo(() => {
    const map = new Map<string, number>()
    for (const d of filtrados) for (const a of new Set(d.tecnologia.recursosActividades)) map.set(a, (map.get(a) ?? 0) + 1)
    return [...map.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 12)
  }, [filtrados])

  const evidenciasTicData = useMemo(() => {
    const map = new Map<string, number>()
    for (const d of filtrados) for (const e of new Set(d.tecnologia.evidencias)) map.set(e, (map.get(e) ?? 0) + 1)
    return [...map.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 12)
  }, [filtrados])

  const kpiCards = [
    {
      label: 'Promedio de auditoría',
      value: `${promedioAuditoria}/100`,
      sub: `${docentesUnicos} docente(s)`,
      descripcion: 'Promedio del puntaje total de auditoría (0 a 100) de los documentos con puntaje en el filtro actual.',
      docs: filtrados.filter((d) => d.puntajes),
    },
    {
      label: 'Documentos',
      value: String(filtrados.length),
      sub: 'en el filtro',
      descripcion: 'Cantidad total de documentos existentes en Documentos Docentes que cumplen los filtros seleccionados.',
      docs: filtrados,
    },
    {
      label: 'Docentes',
      value: String(docentesUnicos),
      sub: 'con documentos',
      descripcion: 'Cantidad de docentes distintos que tienen al menos un documento en el filtro actual.',
      docs: filtrados.filter((d) => d.docente && d.docente !== 'General'),
    },
    {
      label: 'Planificaciones',
      value: String(evidenciasDimension['Planificación'] ?? 0),
      sub: 'evidencias',
      descripcion: 'Documentos etiquetados con la dimensión Planificación (planificación con integración tecnológica).',
      docs: filtrados.filter((d) => d.dimensiones.includes('Planificación')),
    },
    {
      label: 'Recursos / Ejecución',
      value: String(evidenciasDimension['Ejecución'] ?? 0),
      sub: 'recursos y ejecución',
      descripcion: 'Documentos etiquetados con la dimensión Ejecución (recursos y práctica en la ejecución de clases).',
      docs: filtrados.filter((d) => d.dimensiones.includes('Ejecución')),
    },
    {
      label: 'Instrumentos',
      value: String(evidenciasDimension['Instrumentos'] ?? 0),
      sub: 'de evaluación',
      descripcion: 'Documentos etiquetados con la dimensión Instrumentos (instrumentos y evaluación de los aprendizajes).',
      docs: filtrados.filter((d) => d.dimensiones.includes('Instrumentos')),
    },
    {
      label: 'Resultados',
      value: String(evidenciasDimension['Resultados'] ?? 0),
      sub: 'evidencias',
      descripcion: 'Documentos etiquetados con la dimensión Resultados (evidencias y seguimiento de resultados).',
      docs: filtrados.filter((d) => d.dimensiones.includes('Resultados')),
    },
    {
      label: 'Cursos / asignaturas',
      value: `${cursosUnicos} / ${asignaturasUnicas}`,
      sub: 'atendidos',
      descripcion: 'Cantidad de cursos y asignaturas distintos con documentos en el filtro actual.',
      docs: filtrados,
    },
    {
      label: 'Categorías etiquetadas',
      value: String(categoriasUnicas),
      sub: 'categorías',
      descripcion: 'Cantidad de categorías distintas asignadas a los documentos del filtro actual.',
      docs: filtrados,
    },
  ]
  const botonFuentes = (titulo: string, docsFuente: DocView[], descripcion?: string) => (
    <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '4px' }}>
      <Button size="small" appearance="subtle" icon={<SearchRegular />} onClick={() => setFuenteModal({ titulo, docs: docsFuente, descripcion })}>
        Ver fuentes
      </Button>
    </div>
  )
  const fragmentosFuente = useMemo(() => {
    if (!fuenteModal) return []
    const out: Array<{ key: string; doc: DocView; ubicacion: string; carpeta: string; fecha: string; texto: string; etiquetas: string }> = []
    for (const d of fuenteModal.docs) {
      const carpeta = `Documentos Docentes / ${d.year || '—'} / ${d.course || 'Sin curso'} / ${d.subject || 'Sin asignatura'}`
      const etiquetas = [
        `Docente: ${d.docente || '—'}`,
        `Nivel: ${d.nivel || '—'}`,
        `Curso: ${d.course || '—'}`,
        `Asignatura: ${(d.asignaturas?.length ? d.asignaturas : [d.subject]).filter(Boolean).join(', ') || '—'}`,
        `Categoría: ${d.categoria || '—'}`,
        `Dimensiones: ${DIMENSIONES.filter((dim) => d.dimensiones.includes(dim)).join(', ') || '—'}`,
      ].join(' · ')
      const fecha = `Creado: ${fechaFuente(d.createdAt)} · Modificado: ${fechaFuente(d.updatedAt)}`
      if (d.origen === 'analisis' && d.fragmentos?.length) {
        d.fragmentos.forEach((f, i) => {
          out.push({
            key: `${d.id}-f-${i}`,
            doc: d,
            ubicacion: f.p != null ? `Página ${f.p} · ${d.fileName}` : `Fragmento ${i + 1} · ${d.fileName}`,
            carpeta,
            fecha,
            texto: f.t,
            etiquetas,
          })
        })
      } else {
        out.push({
          key: `${d.id}-doc`,
          doc: d,
          ubicacion: `Archivo completo · ${d.fileName}`,
          carpeta,
          fecha,
          texto: `Archivo: ${d.fileName}. Momento: ${d.tecnologia.momento}. Herramientas: ${d.tecnologia.herramientas.map((h) => `${h.nombre} (${h.uso})`).join(', ') || '—'}. Recursos y actividades: ${d.tecnologia.recursosActividades.join(', ') || '—'}. Evidencias: ${d.tecnologia.evidencias.join(', ') || '—'}.`,
          etiquetas,
        })
      }
    }
    return out
  }, [fuenteModal])

  if (docsCol.loading || cargandoAnalisis) return <Spinner label="Cargando información de Documentos Docentes." />

  return (
    <div>
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '10px' }}>
        <Text size={200} weight="semibold">Año escolar vigente:</Text>
        <Select
          value={anioVigente}
          onChange={(_, d) => { cambiarAnioVigente(d.value); setFYear(d.value) }}
          style={{ minWidth: '170px' }}
          aria-label="Cambiar año escolar vigente"
        >
          {opciones.years.map((x) => <option key={x} value={x}>{x}</option>)}
        </Select>
        <Text size={200} style={{ color: 'var(--texto-suave)' }}>Los documentos se consideran parte del año escolar vigente seleccionado.</Text>
        <Button appearance="secondary" icon={<ArrowSyncRegular />} style={{ marginLeft: 'auto' }} onClick={() => void recargarUltimaVersion()}>
          Actualizar
        </Button>
      </div>
      <div style={filtersRow}>
        <Select
          value={fDocente}
          onChange={(_, d) => {
            setFDocente(d.value)
            setFCourse('')
            setFSubject('')
            setFCategoria('')
            setFDimension('')
            setFMonth('')
            setFMomento('')
            setFIA('')
          }}
          style={{ minWidth: '220px' }}
        >
          <option value="">Todos los docentes</option>
          {opciones.teachers.map((x) => <option key={x} value={x}>{x}</option>)}
        </Select>
        <Select
          value={fNivel}
          onChange={(_, d) => {
            setFNivel(d.value)
            setFDocente('')
            setFCourse('')
            setFSubject('')
            setFCategoria('')
            setFDimension('')
            setFMonth('')
            setFMomento('')
            setFIA('')
            setDetalleDocente('')
          }}
          style={{ minWidth: '160px' }}
        >
          <option value="">Todos los niveles</option>
          {opciones.levels.map((x) => <option key={x} value={x}>{x}</option>)}
        </Select>
        <Select value={fYear} onChange={(_, d) => setFYear(d.value)} style={{ minWidth: '190px' }}>
          <option value="">Todos los años</option>
          {opciones.years.map((x) => <option key={x} value={x}>{x}{x === anioVigente ? ' (Vigente)' : ''}</option>)}
        </Select>
        <Select value={fMonth} onChange={(_, d) => setFMonth(d.value)} style={{ minWidth: '190px' }}>
          <option value="">Todos los meses</option>
          {opciones.months.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
        </Select>
        <Select value={fCourse} onChange={(_, d) => setFCourse(d.value)} style={{ minWidth: '200px' }}>
          <option value="">Todos los cursos</option>
          {opciones.courses.map((x) => <option key={x} value={x}>{x}</option>)}
        </Select>
        <Select value={fSubject} onChange={(_, d) => setFSubject(d.value)} style={{ minWidth: '190px' }}>
          <option value="">Todas las asignaturas</option>
          {opciones.subjects.map((x) => <option key={x} value={x}>{x}</option>)}
        </Select>
        <Select value={fCategoria} onChange={(_, d) => setFCategoria(d.value)} style={{ minWidth: '220px' }}>
          <option value="">Todas las categorías</option>
          {opciones.categories.map((x) => <option key={x} value={x}>{x}</option>)}
        </Select>
        <Select value={fDimension} onChange={(_, d) => setFDimension(d.value)} style={{ minWidth: '190px' }}>
          <option value="">Todas las dimensiones</option>
          {DIMENSIONES.map((x) => <option key={x} value={x}>{x}</option>)}
        </Select>
        <Select value={fMomento} onChange={(_, d) => setFMomento(d.value)} style={{ minWidth: '210px' }}>
          <option value="">Todos los momentos</option>
          {MOMENTOS_ORDEN.map((x) => <option key={x} value={x}>{x}</option>)}
        </Select>
        <Select value={fIA} onChange={(_, d) => setFIA(d.value)} style={{ minWidth: '170px' }}>
          <option value="">Con y sin IA</option>
          <option value="si">Usa IA</option>
          <option value="no">Sin IA</option>
        </Select>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(185px, 1fr))', gap: '12px', marginBottom: '14px' }}>
        {kpiCards.map((k) => (
          <div key={k.label} style={{ ...chartBox, display: 'flex', flexDirection: 'column' }}>
            <Text size={200} style={{ color: 'var(--texto-suave)' }} block>{k.label}</Text>
            <Text weight="semibold" size={600} block>{k.value}</Text>
            <Text size={100} style={{ color: 'var(--texto-suave)' }} block>{k.sub}</Text>
            <Text size={100} block style={{ color: 'var(--texto-suave)', marginTop: '4px' }}>{k.descripcion}</Text>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'auto', paddingTop: '4px' }}>
              <Button
                size="small"
                appearance="subtle"
                icon={<SearchRegular />}
                style={{ fontSize: '11px', minWidth: 0, height: '22px', padding: '0 6px' }}
                onClick={() => setFuenteModal({ titulo: `Indicador: ${k.label}`, descripcion: `Fuente del indicador. ${k.descripcion}`, docs: k.docs })}
              >
                Ver fuentes
              </Button>
            </div>
          </div>
        ))}
      </div>

      <div style={{ ...chartBox, marginBottom: '14px' }}>
        <Text weight="semibold" size={400} block>Leyenda de siglas y abreviaturas</Text>
        <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '8px' }}>
          Significado de las siglas, abreviaturas y símbolos usados en los indicadores, gráficos y tablas de este panel.
        </Text>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '6px 18px' }}>
          {LEYENDA_SIGLAS.map((item) => (
            <Text key={item.sigla} size={200} block>
              <strong>{item.sigla}:</strong> {item.significado}
            </Text>
          ))}
        </div>
      </div>

      <div style={{ ...chartBox, marginBottom: '14px', background: 'linear-gradient(135deg,#EAF3FB,#F6FBFE)' }}>
        {botonFuentes('Resumen de uso de tecnología', filtrados, 'Documentos y fragmentos usados para calcular el resumen de uso de tecnología en la práctica docente.')}
        <Text weight="semibold" size={500} block>Uso de tecnología en la práctica docente</Text>
        <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '8px' }}>
          Este bloque resume el etiquetado de los documentos de Documentos Docentes: momento pedagógico, herramientas o sitios y su uso (creado, editado, configurado o usado existente), inteligencia artificial, recursos físicos y virtuales, actividades y evidencias de implementación. La leyenda de siglas está arriba.
        </Text>
        <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap' }}>
          <div>
            <Text size={200} block>Documentos con herramientas: <strong>{docsConHerramientas}</strong></Text>
            <Text size={100} block style={{ color: 'var(--texto-suave)' }}>Documentos que mencionan al menos una herramienta o sitio.</Text>
            <Button
              size="small"
              appearance="subtle"
              icon={<SearchRegular />}
              style={{ fontSize: '11px', minWidth: 0, height: '22px', padding: '0 6px' }}
              onClick={() => setFuenteModal({ titulo: 'Documentos con herramientas', descripcion: 'Documentos y fragmentos etiquetados con al menos una herramienta o sitio.', docs: filtrados.filter((d) => d.tecnologia.herramientas.length > 0) })}
            >
              Ver fuentes
            </Button>
          </div>
          <div>
            <Text size={200} block>Documentos con IA: <strong>{docsConIA}</strong></Text>
            <Text size={100} block style={{ color: 'var(--texto-suave)' }}>Documentos que mencionan inteligencia artificial, modelos o agentes.</Text>
            <Button
              size="small"
              appearance="subtle"
              icon={<SearchRegular />}
              style={{ fontSize: '11px', minWidth: 0, height: '22px', padding: '0 6px' }}
              onClick={() => setFuenteModal({ titulo: 'Documentos con IA', descripcion: 'Documentos y fragmentos etiquetados con uso de inteligencia artificial.', docs: filtrados.filter((d) => d.tecnologia.usaIA) })}
            >
              Ver fuentes
            </Button>
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 460px), 1fr))', gap: '14px', marginBottom: '14px' }}>
        <div style={chartBox}>
          {botonFuentes('Planificaciones, ejecución en clases y uso de tecnologías', filtrados, 'Documentos y fragmentos usados para comparar planificaciones, informes de ejecución en clases y uso de tecnologías.')}
          <Text weight="semibold" size={400} block>Planificaciones, ejecución en clases y uso de tecnologías</Text>
          <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '8px' }}>
            Compara cuántos documentos son planificaciones, cuántos son informes o evidencias de ejecución en clases y cuántos evidencian uso de tecnologías. Un mismo documento puede cumplir más de una categoría.
          </Text>
          <ResponsiveContainer width="100%" height={250}>
            <BarChart data={comparativaData} layout="vertical" margin={{ top: 8, right: 40, left: 8, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID} />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
              <YAxis type="category" dataKey="name" width={205} tick={{ fontSize: 11 }} />
              <RTooltip formatter={(value) => [`${value} documento(s)`, 'Documentos']} />
              <Bar dataKey="value" radius={[0, 4, 4, 0]} maxBarSize={36}>
                {comparativaData.map((item) => <Cell key={item.name} fill={item.color} />)}
                <LabelList dataKey="value" position="right" style={{ fontSize: 12, fontWeight: 600 }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: '6px' }}>
            {comparativaData.map((item) => (
              <Text key={item.name} size={200} block>
                <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: item.color, display: 'inline-block', marginRight: '6px' }} />
                <strong>{item.value}</strong> · {item.name}: {item.detalle}
              </Text>
            ))}
          </div>
          <Text size={200} block style={{ color: 'var(--texto-suave)', marginTop: '8px' }}>
            Relación planificaciones / informes de ejecución en clases: <strong>{comparativaData[0]?.value ?? 0} : {comparativaData[1]?.value ?? 0}</strong>.
            {((comparativaData[1]?.value ?? 0) > 0)
              ? ` Hay ${Math.round(((comparativaData[0]?.value ?? 0) / (comparativaData[1]?.value ?? 1)) * 100)} planificaciones por cada 100 informes de ejecución.`
              : ' No hay informes de ejecución en los filtros seleccionados.'}
          </Text>
        </div>

        <div style={chartBox}>
          {botonFuentes('Uso de inteligencia artificial', filtrados.filter((d) => d.tecnologia.usaIA), 'Documentos y fragmentos etiquetados con uso de inteligencia artificial, modelos y agentes.')}
          <Text weight="semibold" size={400} block>Uso de inteligencia artificial</Text>
          <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '8px' }}>
            Documentos con IA: {docsConIA} de {filtrados.length}{filtrados.length ? ` (${Math.round((docsConIA / filtrados.length) * 100)}%)` : ''}. Muestra qué docentes la usan y qué modelos o agentes se identificaron.
          </Text>
          {iaPorDocente.length ? (
            <>
              <ResponsiveContainer width="100%" height={Math.max(220, iaPorDocente.length * 34)}>
                <BarChart data={iaPorDocente} layout="vertical" margin={{ top: 8, right: 36, left: 8, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="name" width={170} tick={{ fontSize: 11 }} />
                  <RTooltip formatter={(value) => [`${value} documento(s) con IA`, 'Documentos']} />
                  <Bar dataKey="value" fill="#6A4C93" radius={[0, 4, 4, 0]} maxBarSize={28}>
                    <LabelList dataKey="value" position="right" style={{ fontSize: 11 }} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
              <div style={{ marginTop: '8px' }}>
                <Text size={200} block><strong>Modelos IA:</strong> {iaEtiquetas.modelos.length ? iaEtiquetas.modelos.join(', ') : 'No especificados en los documentos'}</Text>
                <Text size={200} block><strong>Agentes inteligentes:</strong> {iaEtiquetas.agentes.length ? iaEtiquetas.agentes.join(', ') : 'No especificados en los documentos'}</Text>
                {!iaEtiquetas.modelos.length && !iaEtiquetas.agentes.length && (
                  <Text size={200} block style={{ color: 'var(--texto-suave)', marginTop: '4px' }}>
                    Los documentos mencionan IA sin detallar el modelo o agente. Puedes completarlo en Documentos Docentes → Editar → Etiquetado de uso de tecnología.
                  </Text>
                )}
              </div>
            </>
          ) : <Text size={200} style={{ color: 'var(--texto-suave)' }}>Ningún documento etiquetado usa IA en los filtros seleccionados.</Text>}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 460px), 1fr))', gap: '14px', marginBottom: '14px' }}>
        <div style={chartBox}>
          {botonFuentes('Herramientas y sitios usados', filtrados.filter((d) => d.tecnologia.herramientas.length > 0), 'Documentos y fragmentos etiquetados con herramientas o sitios y su tipo de uso.')}
          <Text weight="semibold" size={400} block>Herramientas y sitios usados</Text>
          <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '8px' }}>Herramientas o sitios identificados y cómo se usaron: creado, editado, configurado o usado existente.</Text>
          {herramientasTicData.length ? (
            <ResponsiveContainer width="100%" height={Math.max(320, herramientasTicData.length * 30)}>
              <BarChart data={herramientasTicData} layout="vertical" margin={{ top: 8, right: 24, left: 8, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" width={175} tick={{ fontSize: 11 }} />
                <RTooltip formatter={(value, name) => [`${value} documento(s)`, String(name)]} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                {USOS_HERRAMIENTA.map((uso) => <Bar key={uso} dataKey={uso} name={uso} stackId="herramientas" fill={USO_COLORS[uso]} />)}
              </BarChart>
            </ResponsiveContainer>
          ) : <Text size={200} style={{ color: 'var(--texto-suave)' }}>Sin herramientas identificadas para los filtros seleccionados.</Text>}
        </div>

        <div style={chartBox}>
          {botonFuentes('Recursos físicos y virtuales', filtrados.filter((d) => d.tecnologia.recursosFisicos.length > 0 || d.tecnologia.recursosVirtuales.length > 0), 'Documentos y fragmentos etiquetados con recursos físicos o virtuales.')}
          <Text weight="semibold" size={400} block>Recursos físicos y virtuales</Text>
          <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '8px' }}>Recursos físicos y virtuales detectados en los documentos etiquetados.</Text>
          {recursosTicData.length ? (
            <ResponsiveContainer width="100%" height={Math.max(320, recursosTicData.length * 30)}>
              <BarChart data={recursosTicData} layout="vertical" margin={{ top: 8, right: 24, left: 8, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" width={190} tick={{ fontSize: 11 }} />
                <RTooltip formatter={(value, name) => [`${value} documento(s)`, String(name)]} />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="fisicos" name="Físicos" stackId="recursos" fill="#D97706" />
                <Bar dataKey="virtuales" name="Virtuales" stackId="recursos" fill="#0E7C86" />
              </BarChart>
            </ResponsiveContainer>
          ) : <Text size={200} style={{ color: 'var(--texto-suave)' }}>Sin recursos identificados para los filtros seleccionados.</Text>}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 460px), 1fr))', gap: '14px', marginBottom: '14px' }}>
        <div style={chartBox}>
          {botonFuentes('Recursos y actividades identificadas', filtrados.filter((d) => d.tecnologia.recursosActividades.length > 0), 'Documentos y fragmentos usados para identificar recursos y actividades.')}
          <Text weight="semibold" size={400} block>Recursos y actividades identificadas</Text>
          <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '8px' }}>Actividades y recursos pedagógicos detectados en los documentos.</Text>
          {actividadesTicData.length ? (
            <ResponsiveContainer width="100%" height={Math.max(280, actividadesTicData.length * 26)}>
              <BarChart data={actividadesTicData} layout="vertical" margin={{ top: 8, right: 30, left: 8, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" width={200} tick={{ fontSize: 10 }} />
                <RTooltip formatter={(value) => [`${value} documento(s)`, 'Documentos']} />
                <Bar dataKey="value" fill="#7C3AED" radius={[0, 4, 4, 0]}>
                  <LabelList dataKey="value" position="right" style={{ fontSize: 11 }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : <Text size={200} style={{ color: 'var(--texto-suave)' }}>Sin actividades identificadas para los filtros seleccionados.</Text>}
        </div>

        <div style={chartBox}>
          {botonFuentes('Evidencias de implementación', filtrados.filter((d) => d.tecnologia.evidencias.length > 0), 'Documentos y fragmentos etiquetados con evidencias de implementación.')}
          <Text weight="semibold" size={400} block>Evidencias de implementación</Text>
          <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '8px' }}>Evidencias identificadas de cómo se pusieron en práctica las tecnologías.</Text>
          {evidenciasTicData.length ? (
            <ResponsiveContainer width="100%" height={Math.max(280, evidenciasTicData.length * 26)}>
              <BarChart data={evidenciasTicData} layout="vertical" margin={{ top: 8, right: 30, left: 8, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" width={200} tick={{ fontSize: 10 }} />
                <RTooltip formatter={(value) => [`${value} documento(s)`, 'Documentos']} />
                <Bar dataKey="value" fill="#1E8E3E" radius={[0, 4, 4, 0]}>
                  <LabelList dataKey="value" position="right" style={{ fontSize: 11 }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : <Text size={200} style={{ color: 'var(--texto-suave)' }}>Sin evidencias identificadas para los filtros seleccionados.</Text>}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 460px), 1fr))', gap: '14px', marginBottom: '14px' }}>
        <div style={chartBox}>
          {botonFuentes('Dimensiones', filtrados.filter((d) => d.dimensiones.length > 0), 'Documentos y fragmentos usados para calcular los puntajes de las dimensiones.')}
          <Text weight="semibold" size={400} block>Dimensiones</Text>
          <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '8px' }}>D1 Planificación · D2 Ejecución · D3 Instrumentos · D4 Resultados (cada una sobre 25)</Text>
          <ResponsiveContainer width="100%" height={320}>
            <RadarChart data={radarData} outerRadius="72%">
              <PolarGrid stroke={CHART_GRID} />
              <PolarAngleAxis dataKey="dimension" tick={{ fontSize: 12, fill: '#1F2937' }} />
              <PolarRadiusAxis angle={90} domain={[0, 25]} tickCount={6} tick={{ fontSize: 10, fill: '#64748B' }} />
              <Radar name="Puntaje" dataKey="puntaje" stroke={CHART_COLOR} fill={CHART_COLOR} fillOpacity={0.25} strokeWidth={2} />
              <RTooltip />
            </RadarChart>
          </ResponsiveContainer>
          <Text size={200} block style={{ color: 'var(--texto-suave)' }}>
            {radarData.map((r) => `${r.dimension}: ${r.puntaje}/25`).join(' · ')}
          </Text>
        </div>

        <div style={chartBox}>
          {botonFuentes('Documentos por docente', filtrados, 'Documentos y fragmentos usados para calcular la cantidad de documentos por docente.')}
          <Text weight="semibold" size={400} block>Documentos por docente</Text>
          <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '8px' }}>Cantidad de documentos de Documentos Docentes registrados por cada docente en el filtro actual.</Text>
          <ResponsiveContainer width="100%" height={Math.max(300, porDocente.length * 26)}>
            <BarChart data={porDocente} layout="vertical" margin={{ top: 8, right: 30, left: 8, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID} />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
              <YAxis type="category" dataKey="name" width={170} tick={{ fontSize: 11 }} />
              <RTooltip />
              <Bar dataKey="value" fill={CHART_COLOR} radius={[0, 4, 4, 0]}>
                <LabelList dataKey="value" position="right" style={{ fontSize: 11 }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 460px), 1fr))', gap: '14px', marginBottom: '14px' }}>
        <div style={chartBox}>
          {botonFuentes('Ranking por docente', filtrados.filter((d) => d.docente !== 'General'), 'Documentos y fragmentos usados para calcular el puntaje y ranking por docente.')}
          <Text weight="semibold" size={400} block>Ranking por docente</Text>
          <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '8px' }}>Puntaje total de auditoría /100 (documentos del filtro cuando no hay puntaje)</Text>
          {rankingData.length ? (
            <ResponsiveContainer width="100%" height={Math.max(300, rankingData.length * 28)}>
              <BarChart data={rankingData} layout="vertical" margin={{ top: 8, right: 36, left: 8, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID} />
                <XAxis type="number" tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" width={170} tick={{ fontSize: 11 }} />
                <RTooltip />
                <Bar dataKey="value" fill={CHART_COLOR} radius={[0, 4, 4, 0]}>
                  <LabelList dataKey="value" position="right" style={{ fontSize: 11 }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : <Text size={200} style={{ color: 'var(--texto-suave)' }}>Sin datos para los filtros seleccionados.</Text>}
        </div>
        <div style={chartBox}>
          {botonFuentes('Cobertura por curso / asignatura', filtrados, 'Documentos y fragmentos usados para calcular la cobertura por curso y asignatura.')}
          <Text weight="semibold" size={400} block>Cobertura por curso / asignatura</Text>
          <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '8px' }}>Documentos por curso y asignatura, agrupados por dimensión</Text>
          {coverageData.length ? (
            <ResponsiveContainer width="100%" height={Math.max(320, coverageData.length * 32)}>
              <BarChart data={coverageData} layout="vertical" margin={{ top: 8, right: 20, left: 8, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" width={240} tick={{ fontSize: 10 }} />
                <RTooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                {DIMENSIONES.map((dim) => <Bar key={dim} dataKey={dim} stackId="cobertura" fill={DIM_COLORS[dim]} />)}
              </BarChart>
            </ResponsiveContainer>
          ) : <Text size={200} style={{ color: 'var(--texto-suave)' }}>Sin datos para los filtros seleccionados.</Text>}
        </div>
      </div>

      <div style={{ ...chartBox, marginBottom: '14px' }}>
        {botonFuentes('Evolución por mes', filtrados, 'Documentos y fragmentos usados para calcular la evolución por mes.')}
        <Text weight="semibold" size={400} block>Evolución por mes</Text>
        <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '8px' }}>
          Cantidad de documentos de Documentos Docentes por mes de subida o actualización. Cada documento se cuenta una vez; los documentos del análisis integrado sin fecha individual se agrupan como «Sin fecha (año escolar)».
        </Text>
        <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', marginBottom: '8px' }}>
          <Text size={200}>Documentos con fecha: <strong>{docsConFecha}</strong></Text>
          <Text size={200}>Sin fecha exacta: <strong>{docsSinFecha}</strong></Text>
          <Text size={200}>Total: <strong>{filtrados.length}</strong></Text>
        </div>
        {monthlyData.length ? (
          <ResponsiveContainer width="100%" height={320}>
            <BarChart data={monthlyData} margin={{ top: 18, right: 24, left: 8, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID} vertical={false} />
              <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} />
              <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
              <RTooltip cursor={{ fill: 'rgba(0,130,173,0.06)' }} formatter={(value, name) => [`${value} documento(s)`, String(name)]} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="docentes" name="Subidos por docentes" stackId="mes" fill="#0095C8" maxBarSize={140} />
              <Bar dataKey="analisis" name="Análisis integrado (sin fecha exacta)" stackId="mes" fill="#0A1F2B" maxBarSize={140} />
            </BarChart>
          </ResponsiveContainer>
        ) : <Text size={200} style={{ color: 'var(--texto-suave)' }}>Sin datos para los filtros seleccionados.</Text>}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 460px), 1fr))', gap: '14px' }}>
        <div style={chartBox}>
          {botonFuentes('Documentos por categoría', filtrados, 'Documentos y fragmentos usados para calcular la distribución por categoría.')}
          <Text weight="semibold" size={400} block>Documentos por categoría</Text>
          <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '8px' }}>Cantidad de documentos por categoría etiquetada en el filtro actual.</Text>
          <ResponsiveContainer width="100%" height={Math.max(260, porCategoria.length * 24)}>
            <BarChart data={porCategoria} layout="vertical" margin={{ top: 8, right: 30, left: 8, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID} />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
              <YAxis type="category" dataKey="name" width={210} tick={{ fontSize: 11 }} />
              <RTooltip />
              <Bar dataKey="value" fill="#0E7C86" radius={[0, 4, 4, 0]}>
                <LabelList dataKey="value" position="right" style={{ fontSize: 11 }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div style={chartBox}>
          {botonFuentes('Documentos por asignatura', filtrados, 'Documentos y fragmentos usados para calcular la distribución por asignatura.')}
          <Text weight="semibold" size={400} block>Documentos por asignatura</Text>
          <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '8px' }}>Cantidad de documentos por asignatura etiquetada en el filtro actual.</Text>
          <ResponsiveContainer width="100%" height={Math.max(260, porAsignatura.length * 24)}>
            <BarChart data={porAsignatura} layout="vertical" margin={{ top: 8, right: 30, left: 8, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke={CHART_GRID} />
              <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
              <YAxis type="category" dataKey="name" width={190} tick={{ fontSize: 11 }} />
              <RTooltip />
              <Bar dataKey="value" fill="#7C3AED" radius={[0, 4, 4, 0]}>
                <LabelList dataKey="value" position="right" style={{ fontSize: 11 }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div style={{ ...chartBox, marginBottom: '14px' }}>
        {botonFuentes('Distribución por tipo', filtrados, 'Documentos y fragmentos usados para calcular la distribución por tipo/categoría.')}
        <Text weight="semibold" size={400} block>Distribución por tipo</Text>
        <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '8px' }}>Documentos por categoría / tipo de evidencia</Text>
        {porCategoria.length ? (
          <ResponsiveContainer width="100%" height={340}>
            <PieChart>
              <Pie data={porCategoria} dataKey="value" nameKey="name" outerRadius={110} label>
                {porCategoria.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
              </Pie>
              <RTooltip />
              <Legend wrapperStyle={{ fontSize: 12 }} />
            </PieChart>
          </ResponsiveContainer>
        ) : <Text size={200} style={{ color: 'var(--texto-suave)' }}>Sin datos para los filtros seleccionados.</Text>}
      </div>

      <div style={{ ...chartBox, marginBottom: '14px', overflowX: 'auto' }}>
        {botonFuentes('Detalle por docente', filtrados.filter((d) => d.docente !== 'General'), 'Documentos y fragmentos usados para calcular el puntaje, dimensiones y conteos de cada docente.')}
        <Text weight="semibold" size={400} block>Detalle por docente</Text>
        <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '10px' }}>
          Este cuadro informa el puntaje total por docente (/100), sus dimensiones D1 a D4 (cada una sobre 25), cantidad de documentos, cursos y asignaturas. Haz clic en un docente para ver su detalle; usa el botón «Ver fuentes» de cada fila o de este bloque para consultar los fragmentos que sustentan los datos.
        </Text>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', minWidth: '1020px' }}>
          <thead>
            <tr style={{ background: '#0A1F2B', color: '#fff', textAlign: 'left' }}>
              {['#', 'Docente', 'Puntaje /100', 'Nivel', 'D1 /25', 'D2 /25', 'D3 /25', 'D4 /25', 'Documentos', 'Cursos', 'Asignaturas', 'Fuentes'].map((h) => (
                <th key={h} style={{ padding: '8px 10px', fontWeight: 600 }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {docenteRows.map((r, i) => (
              <tr
                key={r.name}
                onClick={() => setDetalleDocente(r.name)}
                style={{ cursor: 'pointer', background: detalleDocente === r.name ? '#EAF3FB' : undefined }}
              >
                <td style={tableCell}>{i + 1}</td>
                <td style={tableCell}><strong>{r.name}</strong></td>
                <td style={tableCell}>{r.puntaje != null ? `${r.puntaje}/100` : '—'}</td>
                <td style={tableCell}>{r.nivel || '—'}</td>
                <td style={tableCell}>{r.dims ? r.dims[0] : '—'}</td>
                <td style={tableCell}>{r.dims ? r.dims[1] : '—'}</td>
                <td style={tableCell}>{r.dims ? r.dims[2] : '—'}</td>
                <td style={tableCell}>{r.dims ? r.dims[3] : '—'}</td>
                <td style={tableCell}>{r.docs}</td>
                <td style={tableCell}>{r.cursos.length}</td>
                <td style={tableCell}>{r.asignaturas.length}</td>
                <td style={tableCell}>
                  <Button
                    size="small"
                    appearance="subtle"
                    icon={<SearchRegular />}
                    style={{ fontSize: '11px', minWidth: 0, height: '22px', padding: '0 6px' }}
                    onClick={(e) => {
                      e.stopPropagation()
                      setFuenteModal({
                        titulo: `Docente: ${r.name}`,
                        descripcion: 'Documentos y fragmentos usados para calcular el puntaje, dimensiones y conteos de este docente.',
                        docs: filtrados.filter((d) => d.docente === r.name),
                      })
                    }}
                  >
                    Ver fuentes
                  </Button>
                </td>
              </tr>
            ))}
            {docenteRows.length === 0 && (
              <tr><td colSpan={12} style={{ ...tableCell, textAlign: 'center' }}>Sin docentes para los filtros seleccionados.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {detalle && (
        <div style={{ ...chartBox, marginBottom: '14px' }}>
          {botonFuentes(`Detalle de ${detalle.name}`, docsDelDetalle, 'Documentos y fragmentos usados para calcular el detalle del docente seleccionado.')}
          <Text weight="semibold" size={500} block>Detalle de {detalle.name}</Text>
          <Text size={200} block style={{ color: 'var(--texto-suave)' }}>
            Este bloque informa el puntaje total (/100), las dimensiones D1 a D4 (cada una sobre 25), cursos, asignaturas, categorías y documentos del docente seleccionado. Consulta la leyenda de siglas arriba.
          </Text>
          <Text size={200} block style={{ color: 'var(--texto-suave)' }}>
            {detalle.nivel || 'Sin nivel'} · {detalle.docs} documento(s) · {detalle.puntaje != null ? `Puntaje ${detalle.puntaje}/100` : 'Sin puntaje de auditoría'}
          </Text>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '10px', marginTop: '10px' }}>
            {DIMENSIONES.map((dim, i) => (
              <div key={dim} style={{ border: '1px solid var(--borde)', borderRadius: '10px', padding: '10px' }}>
                <Text size={200} style={{ color: 'var(--texto-suave)' }} block>{dim}</Text>
                <Text weight="semibold" block>{detalle.dims ? `${detalle.dims[i]}/25` : '—'}</Text>
              </div>
            ))}
          </div>
          <Text size={200} block style={{ marginTop: '10px' }}><strong>Cursos:</strong> {detalle.cursos.join(', ') || '—'}</Text>
          <Text size={200} block><strong>Asignaturas:</strong> {detalle.asignaturas.join(', ') || '—'}</Text>
          <Text size={200} block><strong>Categorías:</strong> {detalle.categorias.join(', ') || '—'}</Text>
          <div style={{ marginTop: '10px' }}>
            <Text size={200} weight="semibold" block>Documentos ({docsDelDetalle.length})</Text>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 280px), 1fr))', gap: '8px', marginTop: '6px' }}>
              {docsDelDetalle.slice(0, 30).map((d) => (
                <div key={d.id} style={{ border: '1px solid var(--borde)', borderRadius: '8px', padding: '8px 10px' }}>
                  <Text size={200} weight="semibold" block>{d.fileName}</Text>
                  <Text size={100} block style={{ color: 'var(--texto-suave)' }}>{d.categoria} · {d.subject} · {d.year}</Text>
                  <Button
                    size="small"
                    appearance="subtle"
                    icon={<SearchRegular />}
                    style={{ fontSize: '11px', minWidth: 0, height: '22px', padding: '0 6px', marginTop: '4px' }}
                    onClick={() => setFuenteModal({ titulo: `Documento: ${d.fileName}`, descripcion: 'Fragmentos etiquetados y datos de ubicación y fecha de este documento.', docs: [d] })}
                  >
                    Ver fuentes
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <ModalForm
        open={!!fuenteModal}
        onOpenChange={(o) => { if (!o) setFuenteModal(null) }}
        title={fuenteModal?.titulo ? `Fuentes: ${fuenteModal.titulo}` : 'Fuentes'}
        subtitle={fuenteModal ? `${fuenteModal.descripcion ?? ''} ${fuenteModal.docs.length} documento(s), ${fragmentosFuente.length} fragmento(s).` : ''}
        width={920}
        actions={<Button appearance="primary" onClick={() => setFuenteModal(null)}>Cerrar</Button>}
      >
        {fuenteModal && (
          <div style={{ maxHeight: '65vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {fragmentosFuente.length === 0 && (
              <Text size={200} style={{ color: 'var(--texto-suave)' }}>No hay fragmentos etiquetados para los filtros seleccionados.</Text>
            )}
            {fragmentosFuente.map((f, idx) => (
              <div key={f.key} style={{ border: '1px solid var(--borde)', borderRadius: '10px', padding: '10px 12px', background: 'var(--superficie)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                  <Text weight="semibold" size={200}>Fragmento #{idx + 1} · {f.ubicacion}</Text>
                  {f.doc.webUrl && (
                    <Button size="small" appearance="secondary" as="a" href={f.doc.webUrl} target="_blank" rel="noopener noreferrer">
                      Abrir documento
                    </Button>
                  )}
                </div>
                <Text size={100} block style={{ color: 'var(--texto-suave)', marginTop: '2px' }}>{f.carpeta}</Text>
                <Text size={100} block style={{ color: 'var(--texto-suave)' }}>{f.fecha}</Text>
                <Text size={100} block style={{ color: 'var(--texto-suave)', marginBottom: '6px' }}>{f.etiquetas}</Text>
                <Text size={200} block style={{ whiteSpace: 'pre-wrap' }}>{f.texto}</Text>
              </div>
            ))}
          </div>
        )}
      </ModalForm>
    </div>
  )
}
