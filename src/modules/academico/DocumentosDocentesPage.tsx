import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, Input, Select, Spinner, Tab, TabList, Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow, Text, makeStyles, useToastController } from '@fluentui/react-components'
import { ArrowUploadRegular, DeleteRegular, EditRegular, OpenRegular, SearchRegular } from '@fluentui/react-icons'
import { PageHeader } from '../../components/shared/PageHeader'
import { ModalForm } from '../../components/shared/ModalForm'
import { FormField } from '../../components/shared/form'
import { useApp } from '../../context/useApp'
import { dataService } from '../../services/dataService'
import { useCollection } from '../../hooks/useCollection'
import { uploadDocenteFile, deleteDocenteFile, docenteFolder } from '../../services/docenteDocs'
import { dimensionesDeCategoria } from '../../services/docenteDocsTags'
import {
  MOMENTOS_TIC, USOS_HERRAMIENTA, etiquetarTecnologia, formatearHerramientasTIC,
  parseHerramientasTIC, parseListaTags, resumenTecnologiaTIC,
} from '../../services/tecnologiaTags'
import type { MomentoUsoTIC, TipoUsoHerramienta } from '../../services/tecnologiaTags'
import { ANIOS_ESCOLARES } from '../../services/anioEscolar'
import { useAnioVigente } from '../../hooks/useAnioVigente'
import { graphErrorMessage } from '../../services/graph'
import { cursoNombre, gradoDe, nivelShort } from '../../utils/academic'
import { useCoordinationLevel } from '../coordinacion/useCoordinationLevel'
import { genId } from '../../utils/helpers'
import type { DocenteDocumento } from '../../types'

const MANAGER_ROLES = ['admin', 'coordinacion', 'tecnologia']
const ALL_LEVELS = ['Inicial', 'Primaria', 'Secundaria']

const CATEGORIAS = [...new Set([
  'General',
  'Planificación',
  'Evaluación',
  'Registro',
  'Recursos',
  'Informe de análisis docente',
  'Auditoría de integración tecnológica',
  'Ficha de auditoría TIC docente',
  'Normativa y evaluación',
  'Calendario y temporalización',
  'Ejes transversales y diversidad',
  'Otros documentos oficiales',
  'Base curricular y mallas',
  'Tiempo y jornada diaria',
  'Guías de planificación didáctica',
  'Recursos y rincones',
  'Evaluación y registro',
  'Carga horaria',
  'Guías de planificación y articulación',
  'Recursos y Libro Abierto',
  'Base curricular y salidas optativas',
  'Matriz de carga horaria',
  'Recursos TIC y Libro Abierto',
  'Pruebas nacionales y diagnósticas',
])]

interface AnalisisDoc {
  id: string
  nombre: string
  docente: string
  seccion: string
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
  fragmentos?: Array<{ p: number; a: string[]; t: string }>
}

const normName = (s: string): string =>
  (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

const useStyles = makeStyles({
  filters: { display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', margin: '12px 0' },
  tableWrap: { border: '1px solid var(--borde)', borderRadius: '12px', background: 'var(--superficie)', overflow: 'hidden' },
  actions: { display: 'flex', gap: '4px', flexWrap: 'wrap' },
  hint: { background: 'linear-gradient(135deg,#EAF3FB,#F6FBFE)', border: '1px solid #CFE5F3', borderRadius: '10px', padding: '10px 12px', marginBottom: '12px', fontSize: '12.5px' },
})

/** Repositorio de documentos de los docentes (subir, ver, modificar y eliminar). */
export function DocumentosDocentesPage({ embeddedLevel }: { embeddedLevel?: 'Inicial' | 'Primaria' | 'Secundaria' } = {}) {
  const styles = useStyles()
  const toaster = useToastController()
  const { user, role, subjects, grades, periods, teachers, teacherById } = useApp()
  const docsCol = useCollection<DocenteDocumento>(dataService.getDocenteDocs, dataService.saveDocenteDoc, dataService.deleteDocenteDoc)
  const [analisisDocs, setAnalisisDocs] = useState<AnalisisDoc[]>([])

  useEffect(() => {
    let alive = true
    fetch('/auditoria-tic/documentos-etiquetados.json')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('No se pudo cargar'))))
      .then((data: { documentos?: AnalisisDoc[] }) => { if (alive) setAnalisisDocs(Array.isArray(data?.documentos) ? data.documentos : []) })
      .catch(() => { /* sin documentos generados */ })
    return () => { alive = false }
  }, [])

  const isManager = MANAGER_ROLES.includes(role ?? '')
  const allLevelsAccess = ['admin', 'tecnologia'].includes(role ?? '')
  const myId = user?.teacherId ?? user?.id ?? ''
  const fileRef = useRef<HTMLInputElement>(null)
  const coord = useCoordinationLevel()
  const [nivel, setNivel] = useState<string>(embeddedLevel ?? 'Inicial')
  const [anioVigente, cambiarAnioVigente] = useAnioVigente()

  const [fYear, setFYear] = useState(anioVigente)
  const [fCourse, setFCourse] = useState('')
  const [fSubject, setFSubject] = useState('')
  const [fOwner, setFOwner] = useState('')
  const [fCategoria, setFCategoria] = useState('')
  const [q, setQ] = useState('')

  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<DocenteDocumento | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [selYear, setSelYear] = useState('')
  const [selCourse, setSelCourse] = useState('')
  const [selSubject, setSelSubject] = useState('')
  const [selOwner, setSelOwner] = useState('')
  const [selCategoria, setSelCategoria] = useState('General')
  const [busy, setBusy] = useState(false)
  const [ticMomento, setTicMomento] = useState<MomentoUsoTIC>('No especificado')
  const [ticUnidad, setTicUnidad] = useState('')
  const [ticHerramientas, setTicHerramientas] = useState('')
  const [ticUsoHerramienta, setTicUsoHerramienta] = useState<TipoUsoHerramienta>('Usado existente')
  const [ticRecursosActividades, setTicRecursosActividades] = useState('')
  const [ticEvidencias, setTicEvidencias] = useState('')
  const [ticUsaIA, setTicUsaIA] = useState(false)
  const [ticModelosIA, setTicModelosIA] = useState('')
  const [ticAgentesIA, setTicAgentesIA] = useState('')
  const [ticRecursosFisicos, setTicRecursosFisicos] = useState('')
  const [ticRecursosVirtuales, setTicRecursosVirtuales] = useState('')

  useEffect(() => {
    setFYear(anioVigente)
  }, [anioVigente])

  const years = useMemo(() => {
    const set = new Set<string>([...ANIOS_ESCOLARES, anioVigente])
    for (const p of periods) {
      const m = (p.name ?? '').match(/(20\d{2})\s*[-–—]\s*(20\d{2})/)
      if (m) set.add(`${m[1]}-${m[2]}`)
    }
    for (const d of analisisDocs) for (const y of d.anios ?? []) { if (y) set.add(y) }
    return [...set].sort()
  }, [periods, analisisDocs, anioVigente])

  const courses = useMemo(() => {
    const set = new Set<string>()
    for (const g of grades) { const c = cursoNombre(g).trim(); if (c) set.add(c) }
    return [...set].sort((a, b) => a.localeCompare(b, 'es'))
  }, [grades])

  const subjectsList = useMemo(() => {
    const set = new Set<string>()
    for (const s of subjects) { const n = s.name?.trim(); if (n) set.add(n) }
    for (const a of analisisDocs) for (const s of a.asignaturas ?? []) { const n = s?.trim(); if (n && n !== 'General') set.add(n) }
    return [...set].sort((a, b) => a.localeCompare(b, 'es'))
  }, [subjects, analisisDocs])

  const teachersList = useMemo(() => teachers.slice().sort((a, b) => a.fullName.localeCompare(b.fullName, 'es')), [teachers])

  const docsAnalisis = useMemo<DocenteDocumento[]>(() => {
    const tokenize = (s: string) => normName(s).split(' ').filter((t) => t.length > 2)
    return analisisDocs.map((a) => {
      const at = tokenize(a.docente)
      let best: (typeof teachers)[number] | undefined
      let bestScore = 0
      if (a.docente && a.docente !== 'General') {
        for (const t of teachers) {
          const tt = new Set(tokenize(t.fullName))
          const score = at.filter((x) => tt.has(x)).length
          if (score > bestScore) { bestScore = score; best = t }
        }
      }
      const subs = (a.asignaturas ?? []).map((s) => s.trim()).filter(Boolean)
      const principal = subs.find((s) => s !== 'General') ?? 'General'
      const fileName = `${a.nombre}.pdf`
      const course = a.gradosTexto ? `${a.gradosTexto} · ${a.nivel || 'Secundaria'}` : ''
      const tecnologiaTic = etiquetarTecnologia({
        fileName,
        categoria: a.categoria,
        categorias: a.categorias ?? [],
        subject: principal,
        asignaturas: subs,
        course,
        nivel: a.nivel || 'Secundaria',
        grados: a.grados ?? [],
        dimensiones: a.dimensiones ?? [],
        year: anioVigente,
        texto: (a.fragmentos ?? []).map((f) => f.t).join(' '),
      })
      return {
        id: a.id,
        ownerId: best?.id ?? `analisis-${a.id}`,
        ownerName: best?.fullName ?? a.docente,
        year: anioVigente,
        years: [anioVigente],
        nivel: a.nivel || 'Secundaria',
        course,
        grados: a.grados ?? [],
        subject: principal,
        categoria: a.categoria,
        categorias: a.categorias ?? [],
        dimensiones: a.dimensiones ?? [],
        puntajesDimensiones: a.puntajes ?? {},
        asignaturas: subs.length ? subs : ['General'],
        origen: 'analisis' as const,
        fileName,
        ref: '',
        webUrl: a.pdf ?? a.docx ?? '',
        mimeType: 'application/pdf',
        createdAt: a.createdAt ?? '',
        updatedAt: a.updatedAt ?? '',
        tecnologiaTic,
      }
    })
  }, [analisisDocs, teachers, anioVigente])

  const courseLevel = useMemo(() => {
    const m = new Map<string, string>()
    for (const g of grades) { const c = cursoNombre(g).trim(); if (c && !m.has(c)) m.set(c, nivelShort(g.level)) }
    return m
  }, [grades])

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

  const allowedLevels = useMemo(() => {
    if (allLevelsAccess) return ALL_LEVELS
    if (role === 'coordinacion') {
      return coord.level && ALL_LEVELS.includes(coord.level) ? [coord.level] : ALL_LEVELS
    }
    if (role === 'docente') {
      const me = teachers.find((t) => t.userId === user?.id) ?? teachers.find((t) => t.id === user?.teacherId)
      const set = new Set<string>()
      for (const id of me?.grades ?? []) { const g = grades.find((x) => x.id === id); if (g) set.add(nivelShort(g.level)) }
      const list = ALL_LEVELS.filter((l) => set.has(l))
      if (list.length) return list
      return coord.level && ALL_LEVELS.includes(coord.level) ? [coord.level] : ALL_LEVELS
    }
    return ALL_LEVELS
  }, [allLevelsAccess, role, coord.level, teachers, user?.id, user?.teacherId, grades])

  useEffect(() => {
    const deseado = embeddedLevel && allowedLevels.includes(embeddedLevel) ? embeddedLevel : null
    if (deseado && deseado !== nivel) { setNivel(deseado); return }
    if (allowedLevels.length && !allowedLevels.includes(nivel)) setNivel(allowedLevels[0])
  }, [allowedLevels, nivel, embeddedLevel])

  const courseOptions = useMemo(
    () => courses.filter((c) => (courseLevel.get(c) ?? '') === nivel),
    [courses, courseLevel, nivel],
  )

  const teachersForLevel = useMemo(() => {
    if (allLevelsAccess) return teachersList
    const list = teachersList.filter((t) => (t.grades ?? []).some((id) => {
      const g = grades.find((x) => x.id === id)
      return g && nivelShort(g.level) === nivel
    }))
    return list.length ? list : teachersList
  }, [teachersList, allLevelsAccess, grades, nivel])

  const visibles = useMemo(() => {
    const base = isManager ? [...docsCol.items, ...docsAnalisis] : docsCol.items.filter((d) => d.ownerId === myId)
    return base.filter((d) => {
      const lv = d.nivel || courseLevel.get(d.course) || ''
      return !lv || lv === nivel
    })
  }, [docsCol.items, docsAnalisis, isManager, myId, courseLevel, nivel])

  const filtrados = useMemo(() => {
    const query = q.trim().toLowerCase()
    const normSubj = (s: string) => s.trim().toLowerCase()
    const selectedGrade = fCourse ? courseGrade.get(fCourse) : undefined
    return visibles
      .filter((d) => !fYear || fYear === anioVigente || d.year === fYear || (d.years ?? []).includes(fYear))
      .filter((d) => !fCourse || d.course === fCourse || (d.origen === 'analisis' && selectedGrade != null && (d.grados ?? []).includes(selectedGrade)))
      .filter((d) => !fSubject || normSubj(d.subject) === normSubj(fSubject) || (d.asignaturas ?? []).some((s) => normSubj(s) === normSubj(fSubject)))
      .filter((d) => !fCategoria || (d.categoria ?? 'General') === fCategoria || (d.categorias ?? []).includes(fCategoria))
      .filter((d) => !fOwner || d.ownerId === fOwner)
      .filter((d) => !query || `${d.fileName} ${d.ownerName} ${d.course} ${d.subject} ${d.categoria ?? ''} ${(d.categorias ?? []).join(' ')}`.toLowerCase().includes(query))
      .slice()
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
  }, [visibles, fYear, fCourse, fSubject, fCategoria, fOwner, q, courseGrade, anioVigente])

  const canEdit = (d: DocenteDocumento) => d.origen !== 'analisis' && (isManager || d.ownerId === myId)
  const puedeSubir = !!fYear && !!fCourse && !!fSubject && !!fCategoria
  const docenteActualNombre = teacherById(myId)?.fullName ?? user?.displayName ?? user?.email ?? ''

  const aplicarTagsAuto = (base: Parameters<typeof etiquetarTecnologia>[0]) => {
    const t = etiquetarTecnologia(base)
    setTicMomento(t.momento)
    setTicUnidad(t.unidad)
    setTicHerramientas(formatearHerramientasTIC(t.herramientas))
    setTicUsoHerramienta(t.herramientas[0]?.uso ?? 'Usado existente')
    setTicRecursosActividades(t.recursosActividades.join(', '))
    setTicEvidencias(t.evidencias.join(', '))
    setTicUsaIA(t.usaIA)
    setTicModelosIA(t.modelosIA.join(', '))
    setTicAgentesIA(t.agentesIA.join(', '))
    setTicRecursosFisicos(t.recursosFisicos.join(', '))
    setTicRecursosVirtuales(t.recursosVirtuales.join(', '))
  }

  const abrirNuevo = () => {
    if (!puedeSubir) {
      toaster.dispatchToast('Selecciona año educativo, curso, asignatura y categoría para subir un documento.', { intent: 'error' })
      return
    }
    setEditing(null)
    setFile(null)
    setSelYear(fYear)
    setSelCourse(fCourse)
    setSelSubject(fSubject)
    setSelCategoria(fCategoria)
    setSelOwner(isManager ? (fOwner || teachersForLevel[0]?.id || '') : myId)
    aplicarTagsAuto({
      fileName: '',
      categoria: fCategoria,
      categorias: [fCategoria],
      subject: fSubject,
      asignaturas: [fSubject],
      course: fCourse,
      nivel: courseLevel.get(fCourse) ?? nivel,
      year: fYear,
      ownerName: docenteActualNombre,
    })
    setOpen(true)
  }

  const abrirEditar = (d: DocenteDocumento) => {
    if (!canEdit(d)) return
    setEditing(d)
    setFile(null)
    setSelYear(d.year)
    setSelCourse(d.course)
    setSelSubject(d.subject)
    setSelOwner(d.ownerId)
    setSelCategoria(d.categoria ?? 'General')
    aplicarTagsAuto(d)
    setOpen(true)
  }

  const guardar = async () => {
    if (!selYear || !selCourse || !selSubject) {
      toaster.dispatchToast('Indica el año educativo, el curso y la asignatura.', { intent: 'error' })
      return
    }
    if (!editing && !file) {
      toaster.dispatchToast('Selecciona el archivo que deseas subir.', { intent: 'error' })
      return
    }
    const ownerId = isManager ? selOwner : myId
    if (!ownerId) {
      toaster.dispatchToast('No se pudo determinar el docente dueño del documento.', { intent: 'error' })
      return
    }
    const ownerName = teacherById(ownerId)?.fullName ?? (ownerId === myId ? (user?.displayName ?? '') : ownerId)
    setBusy(true)
    try {
      const now = new Date().toISOString()
      const finalFileName = file?.name ?? editing?.fileName ?? ''
      const auto = etiquetarTecnologia({
        fileName: finalFileName,
        categoria: selCategoria || 'General',
        categorias: [selCategoria || 'General'],
        subject: selSubject,
        asignaturas: [selSubject],
        course: selCourse,
        nivel: courseLevel.get(selCourse) ?? nivel,
        year: selYear,
        ownerName,
        mimeType: file?.type ?? editing?.mimeType,
      })
      const lista = (valor: string, respaldo: string[]) => {
        const parsed = parseListaTags(valor)
        return parsed.length ? parsed : respaldo
      }
      const herramientas = parseHerramientasTIC(ticHerramientas, ticUsoHerramienta)
      const tecnologiaTic = {
        momento: ticMomento !== 'No especificado' ? ticMomento : auto.momento,
        unidad: ticUnidad.trim() || auto.unidad,
        recursosActividades: lista(ticRecursosActividades, auto.recursosActividades),
        herramientas: herramientas.length ? herramientas : auto.herramientas,
        evidencias: lista(ticEvidencias, auto.evidencias),
        usaIA: ticUsaIA || auto.usaIA,
        modelosIA: lista(ticModelosIA, auto.modelosIA),
        agentesIA: lista(ticAgentesIA, auto.agentesIA),
        recursosFisicos: lista(ticRecursosFisicos, auto.recursosFisicos),
        recursosVirtuales: lista(ticRecursosVirtuales, auto.recursosVirtuales),
        etiquetadoAutomatico: false,
      }
      if (editing) {
        let ref = editing.ref
        let webUrl = editing.webUrl
        let fileName = editing.fileName
        let size = editing.size
        let mimeType = editing.mimeType
        if (file) {
          const up = await uploadDocenteFile(docenteFolder(selYear, selCourse, selSubject), file)
          if (editing.ref) { try { await deleteDocenteFile(editing.ref) } catch { /* se conserva el nuevo */ } }
          ref = up.id
          webUrl = up.webUrl
          fileName = file.name
          size = file.size
          mimeType = file.type
        }
        await docsCol.save({ ...editing, ownerId, ownerName, year: selYear, nivel: courseLevel.get(selCourse) ?? nivel, course: selCourse, subject: selSubject, categoria: selCategoria || 'General', dimensiones: dimensionesDeCategoria(selCategoria || 'General'), ref, webUrl, fileName, size, mimeType, updatedAt: now, tecnologiaTic })
        toaster.dispatchToast('Documento actualizado.', { intent: 'success' })
      } else {
        const up = await uploadDocenteFile(docenteFolder(selYear, selCourse, selSubject), file as File)
        const rec: DocenteDocumento = {
          id: genId('ddocto'),
          ownerId,
          ownerName,
          year: selYear,
          nivel: courseLevel.get(selCourse) ?? nivel,
          course: selCourse,
          subject: selSubject,
          categoria: selCategoria || 'General',
          dimensiones: dimensionesDeCategoria(selCategoria || 'General'),
          fileName: (file as File).name,
          ref: up.id,
          webUrl: up.webUrl,
          size: (file as File).size,
          mimeType: (file as File).type,
          createdAt: now,
          updatedAt: now,
          tecnologiaTic,
        }
        await docsCol.save(rec)
        toaster.dispatchToast('Documento subido.', { intent: 'success' })
      }
      setOpen(false)
    } catch (e) {
      toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const eliminar = async (d: DocenteDocumento) => {
    if (!canEdit(d)) return
    if (!window.confirm(`¿Eliminar el documento "${d.fileName}"? Se eliminará también del drive del colegio.`)) return
    try {
      if (d.ref) { try { await deleteDocenteFile(d.ref) } catch { /* si ya no existe, se elimina el registro */ } }
      await docsCol.remove(d.id)
      toaster.dispatchToast('Documento eliminado.', { intent: 'success' })
    } catch (e) {
      toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' })
    }
  }

  return (
    <div>
      {!embeddedLevel && (
        <>
          <PageHeader
            title="Documentos Docentes"
            subtitle="Repositorio compartido de documentos por nivel, año educativo, curso y asignatura. Cada nivel tiene su pestaña; docentes y coordinadores gestionan su nivel."
          />

          <TabList selectedValue={nivel} onTabSelect={(_, d) => setNivel(d.value as string)} style={{ marginBottom: '10px' }}>
            {allowedLevels.map((l) => <Tab key={l} value={l}>{l}</Tab>)}
          </TabList>
        </>
      )}

      <div className={styles.hint}>
        {isManager
          ? (allLevelsAccess
            ? 'Como parte de Dirección/Tecnología puedes ver, modificar y eliminar los documentos de todos los niveles y docentes.'
            : `Como coordinación, gestionas los documentos del nivel ${nivel} de los docentes.`)
          : `Solo puedes ver y gestionar los documentos que tú subiste en el nivel ${nivel}.`}
      </div>

      <div className={styles.filters}>
        <Select value={fYear} onChange={(_, d) => setFYear(d.value)} style={{ minWidth: '180px' }}>
          {years.map((y) => <option key={y} value={y}>{y}{y === anioVigente ? ' (Vigente)' : ''}</option>)}
        </Select>
        {isManager && (
          <>
            <Text size={200} style={{ alignSelf: 'center', color: 'var(--texto-suave)' }}>Año vigente</Text>
            <Select
              value={anioVigente}
              onChange={(_, d) => { cambiarAnioVigente(d.value); setFYear(d.value) }}
              style={{ minWidth: '150px' }}
              aria-label="Cambiar año escolar vigente"
            >
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </Select>
          </>
        )}
        <Select value={fCourse} onChange={(_, d) => setFCourse(d.value)} style={{ minWidth: '200px' }}>
          <option value="">Todos los cursos</option>
          {courseOptions.map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
        <Select value={fSubject} onChange={(_, d) => setFSubject(d.value)} style={{ minWidth: '190px' }}>
          <option value="">Todas las asignaturas</option>
          {subjectsList.map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
        <Select value={fCategoria} onChange={(_, d) => setFCategoria(d.value)} style={{ minWidth: '210px' }}>
          <option value="">Todas las categorías</option>
          {CATEGORIAS.map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
        {isManager && (
          <Select value={fOwner} onChange={(_, d) => setFOwner(d.value)} style={{ minWidth: '200px' }}>
            <option value="">Todos los docentes</option>
            {teachersForLevel.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
          </Select>
        )}
        <Input value={q} onChange={(_, d) => setQ(d.value)} placeholder="Buscar archivo, curso o asignatura…" contentBefore={<SearchRegular />} style={{ minWidth: '260px', flex: 1 }} />
        <Text size={200} style={{ color: 'var(--texto-suave)' }}>{filtrados.length} documento(s)</Text>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
        {puedeSubir ? (
          <>
            <div>
              <Text weight="semibold" size={300} block>Subir documento</Text>
              <Text size={200} style={{ color: 'var(--texto-suave)' }}>
                {fYear} · {fCourse} · {fSubject} · {fCategoria} · Docente: {isManager ? (fOwner ? (teacherById(fOwner)?.fullName ?? '') : 'seleccionar en el formulario') : docenteActualNombre}
              </Text>
            </div>
            <Button appearance="primary" icon={<ArrowUploadRegular />} onClick={abrirNuevo}>Subir documento</Button>
          </>
        ) : (
          <Text size={200} style={{ color: 'var(--texto-suave)' }}>
            Selecciona año educativo, curso, asignatura y categoría (ninguno en «Todos/Todas») para habilitar la subida de documentos.
          </Text>
        )}
      </div>

      {docsCol.loading ? (
        <Spinner label="Cargando documentos…" />
      ) : (
        <div className={styles.tableWrap}>
          <Table size="small">
            <TableHeader>
              <TableRow>
                <TableHeaderCell>Archivo</TableHeaderCell>
                <TableHeaderCell>Año</TableHeaderCell>
                <TableHeaderCell>Curso</TableHeaderCell>
                <TableHeaderCell>Asignatura</TableHeaderCell>
                <TableHeaderCell>Categoría</TableHeaderCell>
                <TableHeaderCell>Etiquetado TIC</TableHeaderCell>
                <TableHeaderCell>Docente</TableHeaderCell>
                <TableHeaderCell>Actualizado</TableHeaderCell>
                <TableHeaderCell>Acciones</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtrados.map((d) => (
                <TableRow key={d.id}>
                  <TableCell>
                    {d.webUrl
                      ? <Button size="small" appearance="subtle" icon={<OpenRegular />} as="a" href={d.webUrl} target="_blank" rel="noopener noreferrer">{d.fileName}</Button>
                      : d.fileName}
                  </TableCell>
                  <TableCell>{d.years && d.years.length > 1 ? d.years.join(' / ') : d.year}</TableCell>
                  <TableCell>{d.course || '—'}</TableCell>
                  <TableCell>{d.origen === 'analisis' && (d.asignaturas?.length ?? 0) > 0 ? d.asignaturas!.join(', ') : d.subject}</TableCell>
                  <TableCell>{[[d.categoria ?? 'General'], ...(d.categorias ?? [])].filter((v, i, a) => a.indexOf(v) === i).join(', ')}</TableCell>
                  <TableCell><Text size={200}>{resumenTecnologiaTIC(etiquetarTecnologia(d))}</Text></TableCell>
                  <TableCell>{d.ownerName}</TableCell>
                  <TableCell>{(d.updatedAt || '').slice(0, 10)}</TableCell>
                  <TableCell>
                    <div className={styles.actions}>
                      {canEdit(d) && <Button size="small" appearance="secondary" icon={<EditRegular />} onClick={() => abrirEditar(d)}>Modificar</Button>}
                      {canEdit(d) && <Button size="small" appearance="subtle" icon={<DeleteRegular />} onClick={() => void eliminar(d)}>Eliminar</Button>}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {filtrados.length === 0 && (
                <TableRow>
                  <TableCell colSpan={9}>
                    <Text size={200} style={{ color: 'var(--texto-suave)' }}>No hay documentos para mostrar. Pulsa «Subir documento» para agregar el primero.</Text>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}

      <ModalForm
        open={open}
        onOpenChange={(o) => { if (!o) setOpen(false) }}
        title={editing ? 'Modificar documento' : 'Subir documento'}
        subtitle={editing ? 'Datos del documento.' : 'El documento se guardará con el año, curso, asignatura, categoría y docente seleccionados en los filtros.'}
        width={760}
        actions={
          <>
            <Button appearance="secondary" onClick={() => setOpen(false)} disabled={busy}>Cancelar</Button>
            <Button appearance="primary" icon={busy ? <Spinner size="tiny" /> : <ArrowUploadRegular />} onClick={() => void guardar()} disabled={busy}>
              {busy ? 'Guardando…' : editing ? 'Guardar cambios' : 'Subir documento'}
            </Button>
          </>
        }
      >
        <div style={{ background: '#F3F7FB', border: '1px solid #D7E6F2', borderRadius: '8px', padding: '8px 10px', marginBottom: '10px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
          <Text size={200} style={{ color: 'var(--texto-suave)' }}>Datos del documento</Text>
          <Text weight="semibold">{selYear} · {selCourse} · {selSubject}</Text>
          <Text size={200}>Categoría: {selCategoria} · Docente: {isManager ? (teacherById(selOwner)?.fullName ?? 'Selecciona el docente dueño') : docenteActualNombre}</Text>
        </div>
        {isManager && (
          <FormField label="Docente dueño" required>
            <Select value={selOwner} onChange={(_, d) => setSelOwner(d.value)}>
              <option value="">Selecciona…</option>
              {teachersForLevel.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
            </Select>
          </FormField>
        )}
        <FormField label={editing ? 'Reemplazar archivo (opcional)' : 'Archivo'} hint="PDF, Word, PowerPoint, Excel o imagen.">
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.jpg,.jpeg,.png,.webp"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null
              setFile(f)
              if (f && !editing) {
                aplicarTagsAuto({
                  fileName: f.name,
                  mimeType: f.type,
                  categoria: selCategoria || 'General',
                  categorias: [selCategoria || 'General'],
                  subject: selSubject,
                  asignaturas: [selSubject],
                  course: selCourse,
                  nivel: courseLevel.get(selCourse) ?? nivel,
                  year: selYear,
                  ownerName: isManager ? teacherById(selOwner)?.fullName : docenteActualNombre,
                })
              }
            }}
          />
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <Button appearance="secondary" icon={<ArrowUploadRegular />} onClick={() => fileRef.current?.click()} disabled={busy}>Seleccionar archivo</Button>
            <Text size={200} style={{ color: 'var(--texto-suave)' }}>{file ? file.name : editing ? editing.fileName : 'Ningún archivo seleccionado'}</Text>
          </div>
        </FormField>
        <div style={{ background: '#F3F7FB', border: '1px solid #D7E6F2', borderRadius: '10px', padding: '10px 12px', marginTop: '8px' }}>
          <Text weight="semibold" block>Etiquetado de uso de tecnología</Text>
          <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '8px' }}>
            Se completa automáticamente con reglas según archivo, categoría, asignatura y curso. Puedes ajustar los datos para planificación, ejecución, herramientas, IA, recursos y evidencias.
          </Text>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
            <FormField label="Momento pedagógico">
              <Select value={ticMomento} onChange={(_, d) => setTicMomento(d.value as MomentoUsoTIC)}>
                {MOMENTOS_TIC.map((m) => <option key={m} value={m}>{m}</option>)}
              </Select>
            </FormField>
            <FormField label="Unidad de aprendizaje">
              <Input value={ticUnidad} onChange={(_, d) => setTicUnidad(d.value)} placeholder="Ej: Unidad 1" />
            </FormField>
            <FormField label="Herramientas / sitios" hint="Ej: PowerPoint (creado), YouTube (usado existente)">
              <Input value={ticHerramientas} onChange={(_, d) => setTicHerramientas(d.value)} />
            </FormField>
            <FormField label="Uso si no se indica">
              <Select value={ticUsoHerramienta} onChange={(_, d) => setTicUsoHerramienta(d.value as TipoUsoHerramienta)}>
                {USOS_HERRAMIENTA.map((u) => <option key={u} value={u}>{u}</option>)}
              </Select>
            </FormField>
            <FormField label="Recursos y actividades" hint="Separados por coma">
              <Input value={ticRecursosActividades} onChange={(_, d) => setTicRecursosActividades(d.value)} />
            </FormField>
            <FormField label="Evidencias de práctica">
              <Input value={ticEvidencias} onChange={(_, d) => setTicEvidencias(d.value)} />
            </FormField>
            <FormField label="¿Usó inteligencia artificial?">
              <Select value={ticUsaIA ? 'si' : 'no'} onChange={(_, d) => setTicUsaIA(d.value === 'si')}>
                <option value="no">No</option>
                <option value="si">Sí</option>
              </Select>
            </FormField>
            <FormField label="Modelos IA">
              <Input value={ticModelosIA} onChange={(_, d) => setTicModelosIA(d.value)} placeholder="Ej: ChatGPT, Gemini" />
            </FormField>
            <FormField label="Agentes inteligentes">
              <Input value={ticAgentesIA} onChange={(_, d) => setTicAgentesIA(d.value)} placeholder="Ej: Microsoft Copilot" />
            </FormField>
            <FormField label="Recursos físicos">
              <Input value={ticRecursosFisicos} onChange={(_, d) => setTicRecursosFisicos(d.value)} placeholder="Ej: proyector, pizarra" />
            </FormField>
            <FormField label="Recursos virtuales">
              <Input value={ticRecursosVirtuales} onChange={(_, d) => setTicRecursosVirtuales(d.value)} placeholder="Ej: video, Libro Abierto" />
            </FormField>
          </div>
        </div>
      </ModalForm>
    </div>
  )
}
