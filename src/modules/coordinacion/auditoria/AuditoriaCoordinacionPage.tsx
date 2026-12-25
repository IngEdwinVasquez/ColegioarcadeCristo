import { useEffect, useMemo, useState } from 'react'
import { Button, Tab, TabList, Text, Select } from '@fluentui/react-components'
import { AddRegular, ArrowSyncRegular, DocumentPdfRegular, SearchRegular } from '@fluentui/react-icons'
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RTooltip, Legend, LabelList,
} from 'recharts'
import { PageHeader } from '../../../components/shared/PageHeader'
import { AuditoriaFuentesModal, type FuenteAuditoriaItem } from '../../../components/auditoria/AuditoriaFuentesModal'
import { useApp } from '../../../context/useApp'
import { useCoordinationLevel } from '../../coordinacion/useCoordinationLevel'
import { useAnioVigente } from '../../../hooks/useAnioVigente'
import { useAuditoriaCoordinacion } from '../../../hooks/useAuditoriaCoordinacion'
import { ANIOS_ESCOLARES } from '../../../services/anioEscolar'
import { recargarUltimaVersion } from '../../../utils/actualizarApp'
import { cursoNombre, nivelShort } from '../../../utils/academic'
import { genId } from '../../../utils/helpers'
import {
  DIMENSION_NOMBRE, NIVELES_DESEMPENO_DEFECTO, TIPOS_TRANSVERSALES,
  calcularPuntajesTodos, configuracionPorDefecto, normalizarRubrica,
} from '../../../services/auditoriaPedagogicaRubrica'
import {
  calcularIndicadores, filtrarDatos, type AlcanceRol, type RangoPeriodo,
} from '../../../services/auditoriaPedagogicaIndicadores'
import { etiquetarEvidenciaPedagogica } from '../../../services/auditoriaPedagogicaTags'
import { subirArchivoEvidenciaPedagogica } from '../../../services/auditoriaPedagogicaEvidencias'
import { exportarAuditoriaPedagogicaExcel, exportarAuditoriaPedagogicaPDF } from '../../../services/auditoriaPedagogicaExport'
import { RubricaPanel } from './RubricaPanel'
import { CalendarioAcompanamientos } from './CalendarioAcompanamientos'
import { FichaCoordinadorDocente } from './FichaCoordinadorDocente'
import {
  FormularioAcuerdo, FormularioCalendario, FormularioObservacion, FormularioPlan,
  FormularioPlanMejora, FormularioRetroalimentacion, FormularioTransversal, type EvidenciaMetaForm,
} from './FormulariosAuditoria'
import type {
  EvidenciaPedagogica, FiltrosAuditoriaPedagogica, NivelPedagogico,
} from '../../../types/auditoriaCoordinacion'

const NIVELES: NivelPedagogico[] = ['Inicial', 'Primaria', 'Secundaria']
const CHART_COLOR = '#0082AD'
const GRID = '#D9E6EF'
const FILTROS_INICIALES: FiltrosAuditoriaPedagogica = {
  anio: '', mes: '', periodo: '', coordinadorId: '', teacherId: '', course: '', subject: '',
  modalidad: '', categoria: '', dimension: '', estado: '', usoIA: '',
}
const CATEGORIAS_BASE = ['Plan de acompañamiento', 'Ficha de observación', 'Retroalimentación', 'Acuerdo', 'Plan de mejora', 'Evidencia de acompañamiento', ...TIPOS_TRANSVERSALES.map((t) => `Transversal: ${t}`)]
const ESTADOS_BASE = ['Borrador', 'En proceso', 'Completado', 'Pendiente', 'Programado', 'Realizado', 'Cancelado', 'Cumplido', 'Vencido', 'Sin validar', 'Pendiente de validación', 'Validado', 'Rechazado']
const LEYENDA_SIGLAS = [
  { sigla: 'MINERD', significado: 'Ministerio de Educación de la República Dominicana.' },
  { sigla: 'PEC', significado: 'Proyecto Educativo de Centro.' },
  { sigla: 'POA', significado: 'Plan Operativo Anual.' },
  { sigla: 'D1', significado: 'Dimensión 1: Planificación (sobre 25 puntos).' },
  { sigla: 'D2', significado: 'Dimensión 2: Acompañamiento (sobre 25 puntos).' },
  { sigla: 'D3', significado: 'Dimensión 3: Currículo y evaluación (sobre 25 puntos).' },
  { sigla: 'D4', significado: 'Dimensión 4: Mejora y resultados (sobre 25 puntos).' },
  { sigla: 'IA', significado: 'Inteligencia Artificial: solo sugiere etiquetas; una persona las valida.' },
  { sigla: '/100 y /25', significado: 'Puntaje total sobre 100 y puntaje de cada dimensión sobre 25.' },
  { sigla: 'Sin datos', significado: 'No existe evidencia validada suficiente; no se inventan valores.' },
  { sigla: 'Fuente / fragmento', significado: 'Texto citado con documento, página o archivo, y fecha de creación o modificación.' },
]
const chartBox = { border: '1px solid var(--borde)', borderRadius: '12px', background: 'var(--superficie)', padding: '14px' } as const
const filtersRow = { display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '12px' } as const

function fechaCorta(iso?: string): string {
  if (!iso) return 'Sin fecha'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('es-DO', { dateStyle: 'medium', timeStyle: 'short' })
}
function hoyIso(): string { return new Date().toISOString().slice(0, 10) }

export function AuditoriaCoordinacionPage() {
  const { user, role, effectiveRoles, teachers, subjects, grades, periods } = useApp()
  const coord = useCoordinationLevel()
  const [anioVigente] = useAnioVigente()
  const datos = useAuditoriaCoordinacion()

  const esAdmin = role === 'admin' || effectiveRoles.includes('admin')
  const esCoordinador = role === 'coordinacion' || effectiveRoles.includes('coordinacion')
  const esDocente = role === 'docente' || (!esAdmin && !esCoordinador && effectiveRoles.includes('docente'))

  const myTeacher = useMemo(() => teachers.find((t) => t.userId === user?.id) ?? teachers.find((t) => t.id === user?.teacherId), [teachers, user])
  const nivelDocente = useMemo<NivelPedagogico>(() => {
    const levels = (myTeacher?.grades ?? []).map((id) => grades.find((g) => g.id === id)).filter(Boolean).map((g) => nivelShort(g!.level))
    return (levels.find((l): l is NivelPedagogico => NIVELES.includes(l as NivelPedagogico)) ?? 'Secundaria')
  }, [myTeacher, grades])

  const [nivel, setNivel] = useState<NivelPedagogico>(() => (
    esAdmin ? 'Secundaria' : esCoordinador ? ((coord.baseLevel || coord.level || 'Secundaria') as NivelPedagogico) : nivelDocente
  ))
  const [filtros, setFiltros] = useState<FiltrosAuditoriaPedagogica>({ ...FILTROS_INICIALES, anio: anioVigente })
  const [fuentesOpen, setFuentesOpen] = useState<{ title: string; descripcion?: string; fuentes: FuenteAuditoriaItem[] } | null>(null)
  const [formTipo, setFormTipo] = useState<'plan' | 'obs' | 'retro' | 'acuerdo' | 'mejora' | 'transversal' | 'calendario' | null>(null)
  const [mostrarRubrica, setMostrarRubrica] = useState(false)

  useEffect(() => { setFiltros((f) => ({ ...f, anio: anioVigente })) }, [anioVigente])
  useEffect(() => {
    if (!esAdmin && esCoordinador) {
      const fijo = (coord.baseLevel || coord.level) as NivelPedagogico | ''
      if (fijo && NIVELES.includes(fijo)) setNivel(fijo)
    } else if (!esAdmin && esDocente) {
      setNivel(nivelDocente)
    }
  }, [esAdmin, esCoordinador, esDocente, coord.baseLevel, coord.level, nivelDocente])

  const config = useMemo(() => datos.configs.items[0] ?? configuracionPorDefecto(anioVigente), [datos.configs.items, anioVigente])
  const rubrica = useMemo(() => normalizarRubrica(config), [config])
  const nivelesDesempeno = config.nivelesDesempeno?.length ? config.nivelesDesempeno : NIVELES_DESEMPENO_DEFECTO

  const alcance: AlcanceRol = useMemo(() => {
    if (esAdmin) return { todo: true, roles: effectiveRoles }
    if (esCoordinador) return { todo: false, nivel: (coord.baseLevel || coord.level || nivel) as string, roles: effectiveRoles }
    return { todo: false, nivel: nivelDocente, soloDocenteId: myTeacher?.id, roles: effectiveRoles }
  }, [esAdmin, esCoordinador, esDocente, effectiveRoles, coord.baseLevel, coord.level, nivel, nivelDocente, myTeacher])

  const rangoPeriodo = useMemo<RangoPeriodo | null>(() => {
    const p = periods.find((x) => x.id === filtros.periodo)
    return p ? { inicio: p.startDate, fin: p.endDate } : null
  }, [periods, filtros.periodo])

  const filtrados = useMemo(() => filtrarDatos({
    evidencias: datos.evidencias.items,
    planes: datos.planes.items,
    observaciones: datos.observaciones.items,
    retroalimentaciones: datos.retroalimentaciones.items,
    acuerdos: datos.acuerdos.items,
    planesMejora: datos.planesMejora.items,
    calendario: datos.calendario.items,
    transversales: datos.transversales.items,
  }, { ...filtros, anio: filtros.anio || anioVigente }, anioVigente, rangoPeriodo, alcance, user?.id ?? ''), [datos, filtros, anioVigente, rangoPeriodo, alcance, user?.id])

  // Filtra además por el nivel activo de las pestañas.
  const enNivel = useMemo(() => {
    const soloNivel = <T extends { nivel?: string }>(arr: T[]) => arr.filter((x) => !x.nivel || x.nivel === nivel)
    return {
      evidencias: soloNivel(filtrados.evidencias),
      planes: soloNivel(filtrados.planes),
      observaciones: soloNivel(filtrados.observaciones),
      retroalimentaciones: soloNivel(filtrados.retroalimentaciones),
      acuerdos: soloNivel(filtrados.acuerdos),
      planesMejora: soloNivel(filtrados.planesMejora),
      calendario: soloNivel(filtrados.calendario),
      transversales: soloNivel(filtrados.transversales),
    }
  }, [filtrados, nivel])

  const teachersNivel = useMemo(() => teachers.filter((t) => {
    const levels = (t.grades ?? []).map((id) => grades.find((g) => g.id === id)).filter(Boolean).map((g) => nivelShort(g!.level))
    return levels.includes(nivel)
  }), [teachers, grades, nivel])
  const courses = useMemo(() => [...new Set(grades.filter((g) => nivelShort(g.level) === nivel).map((g) => cursoNombre(g).trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')), [grades, nivel])
  const subjectOptions = useMemo(() => [...new Set(subjects.filter((s) => !s.nivel || s.nivel === nivel).map((s) => s.name).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es')), [subjects, nivel])

  const puntajes = useMemo(() => calcularPuntajesTodos(enNivel.evidencias, rubrica, nivelesDesempeno), [enNivel.evidencias, rubrica, nivelesDesempeno])
  const indicadores = useMemo(() => calcularIndicadores(enNivel, puntajes, teachersNivel.length), [enNivel, puntajes, teachersNivel.length])

  const coordinadores = useMemo(() => {
    const m = new Map<string, string>()
    for (const e of datos.evidencias.items) m.set(e.coordinadorId, e.coordinadorName)
    for (const o of datos.observaciones.items) m.set(o.coordinadorId, o.coordinadorName)
    for (const p of datos.planes.items) m.set(p.coordinadorId, p.coordinadorName)
    if (user?.id) m.set(user.id, user.displayName)
    return [...m.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'es'))
  }, [datos, user])

  const categorias = useMemo(() => [...new Set([...CATEGORIAS_BASE, ...datos.evidencias.items.map((e) => e.categoria), ...datos.planesMejora.items.map((p) => p.estado)])].sort((a, b) => a.localeCompare(b, 'es')), [datos.evidencias.items, datos.planesMejora.items])

  const fuentesFiltradas = useMemo<FuenteAuditoriaItem[]>(() => {
    const out: FuenteAuditoriaItem[] = []
    const carpeta = (nivelX: string, anioX: string, coordinador: string) => `Auditoría Coordinación Pedagógica / ${anioX} / ${nivelX} / ${coordinador}`
    for (const e of enNivel.evidencias) {
      const etiquetas = `Coordinador: ${e.coordinadorName} · Docente: ${e.docenteName || '—'} · Dimensión: ${e.dimension} · Categoría: ${e.categoria} · Estado: ${e.estado} · IA: ${e.usaIA ? 'Sí' : 'No'}`
      const fecha = `Creado: ${fechaCorta(e.createdAt)} · Modificado: ${fechaCorta(e.updatedAt)}`
      if (e.fragmentos.length) {
        for (const f of e.fragmentos) {
          out.push({
            id: `${e.id}-${f.id}`, documento: e.fileName,
            ubicacion: f.pagina != null ? `Página ${f.pagina} · ${e.fileName}` : `Fragmento · ${e.fileName}`,
            carpeta: carpeta(e.nivel, e.anio, e.coordinadorName), fecha, etiquetas,
            texto: f.texto, webUrl: e.webUrl,
          })
        }
      } else {
        out.push({ id: e.id, documento: e.fileName, ubicacion: `Archivo completo · ${e.fileName}`, carpeta: carpeta(e.nivel, e.anio, e.coordinadorName), fecha, etiquetas, texto: `Evidencia sin fragmento textual. ${e.categoria} · ${e.dimension}`, webUrl: e.webUrl })
      }
    }
    for (const o of enNivel.observaciones) {
      out.push({
        id: `obs-${o.id}`, documento: `Ficha de observación · ${o.docenteName}`,
        ubicacion: `Registro de observación · ${o.fecha}`, carpeta: carpeta(o.nivel, o.anio, o.coordinadorName),
        fecha: `Fecha del registro: ${o.fecha} · Actualizado: ${fechaCorta(o.updatedAt)}`,
        etiquetas: `Coordinador: ${o.coordinadorName} · Docente: ${o.docenteName} · Curso: ${o.course} · Asignatura: ${o.subject} · Modalidad: ${o.modalidad}`,
        texto: `Tema: ${o.tema}. Observaciones: ${o.observaciones || '—'}. Fortalezas: ${o.fortalezas || '—'}. Aspectos por mejorar: ${o.aspectosMejorar || '—'}`,
      })
    }
    for (const a of enNivel.acuerdos) {
      out.push({
        id: `acuerdo-${a.id}`, documento: `Acuerdo · ${a.docenteName}`,
        ubicacion: `Acuerdo con fecha límite ${a.fechaLimite}`, carpeta: carpeta(a.nivel, a.anio, a.coordinadorName),
        fecha: `Creado: ${fechaCorta(a.createdAt)} · Modificado: ${fechaCorta(a.updatedAt)}`,
        etiquetas: `Responsable: ${a.responsable} · Estado: ${a.estado}`,
        texto: `${a.descripcion}. Seguimiento: ${a.seguimiento || '—'}`,
      })
    }
    for (const r of enNivel.retroalimentaciones) {
      out.push({
        id: `retro-${r.id}`, documento: `Retroalimentación · ${r.docenteName}`,
        ubicacion: `Entrega ${r.fechaEntrega}`, carpeta: carpeta(r.nivel, r.anio, r.coordinadorName),
        fecha: `Observación: ${r.fechaObservacion} · Límite: ${r.fechaLimite} · Entrega: ${r.fechaEntrega}`,
        etiquetas: `A tiempo: ${r.aTiempo ? 'Sí' : 'No'} · Coordinador: ${r.coordinadorName}`,
        texto: `${r.contenido}. Fortalezas: ${r.fortalezas || '—'}. Aspectos por mejorar: ${r.aspectosMejorar || '—'}`,
      })
    }
    return out
  }, [enNivel])

  const abrirFuentes = (titulo: string, descripcion?: string) => setFuentesOpen({ title: titulo, descripcion, fuentes: fuentesFiltradas })
  const botonFuentes = (titulo: string) => (
    <Button size="small" appearance="subtle" icon={<SearchRegular />} style={{ fontSize: '11px', minWidth: 0, height: '22px', padding: '0 6px' }} onClick={() => abrirFuentes(titulo)}>Ver fuentes</Button>
  )

  const coordinadorActualId = user?.id ?? user?.teacherId ?? ''
  const coordinadorActualName = user?.displayName ?? teachers.find((t) => t.id === user?.teacherId)?.fullName ?? 'Coordinador'
  const puedeEditar = esAdmin || esCoordinador

  const onUploadEvidencia = async (file: File, meta: EvidenciaMetaForm): Promise<string> => {
    const up = await subirArchivoEvidenciaPedagogica(filtros.anio || anioVigente, nivel, coordinadorActualName, file)
    const now = new Date().toISOString()
    const tags = etiquetarEvidenciaPedagogica(meta.descripcion, file.name)
    const id = genId('aev')
    const ev: EvidenciaPedagogica = {
      id, anio: filtros.anio || anioVigente, nivel, coordinadorId: coordinadorActualId, coordinadorName: coordinadorActualName,
      teacherId: meta.teacherId, docenteName: meta.docenteName, course: meta.course, subject: meta.subject, modalidad: meta.modalidad,
      categoria: meta.categoria, dimension: meta.dimension, criterioId: meta.criterioId, nivelDesempeno: meta.nivel, fase: meta.fase,
      estado: meta.validar ? 'Validado' : 'Pendiente', origen: 'coordinacion', fileName: up.fileName, ref: up.id, webUrl: up.webUrl,
      mimeType: up.mimeType, size: up.size,
      fragmentos: [{
        id: genId('afr'), texto: meta.descripcion || `Evidencia adjunta: ${file.name}`,
        pagina: 1, etiquetas: tags.etiquetas, dimension: meta.dimension, criterioId: meta.criterioId, fechaCreacion: now, fechaModificacion: now,
      }],
      etiquetas: tags.etiquetas, tecnologias: tags.tecnologias, usaIA: tags.usaIA, modelosIA: tags.modelosIA, agentesIA: tags.agentesIA,
      sugerenciaIA: tags.sugerenciaIA, validadoPor: meta.validar ? coordinadorActualName : undefined, validadoEn: meta.validar ? now : undefined,
      createdAt: now, updatedAt: now,
    }
    await datos.evidencias.save(ev)
    return id
  }

  const validarEvidencia = async (e: EvidenciaPedagogica) => {
    const criterios = rubrica.find((r) => r.dimension === e.dimension)?.criterios ?? []
    await datos.evidencias.save({ ...e, estado: 'Validado', criterioId: e.criterioId || criterios[0]?.id, nivelDesempeno: e.nivelDesempeno ?? 3, validadoPor: coordinadorActualName, validadoEn: new Date().toISOString(), updatedAt: new Date().toISOString() })
  }

  const guardarRubrica = async (nuevaRubrica: typeof rubrica) => {
    await datos.configs.save({ ...config, id: config.id || 'config-general', anioVigente, rubrica: nuevaRubrica, nivelesDesempeno, actualizadoEn: new Date().toISOString(), actualizadoPor: coordinadorActualName })
  }

  const mesesEvolucion = useMemo(() => {
    const fechas: string[] = [
      ...enNivel.evidencias.map((e) => (e.updatedAt || e.createdAt).slice(0, 7)),
      ...enNivel.observaciones.map((o) => o.fecha.slice(0, 7)),
      ...enNivel.retroalimentaciones.map((r) => r.fechaEntrega.slice(0, 7)),
      ...enNivel.acuerdos.map((a) => a.fechaLimite.slice(0, 7)),
    ].filter(Boolean)
    const map = new Map<string, number>()
    for (const f of fechas) map.set(f, (map.get(f) ?? 0) + 1)
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([mes, value]) => ({ name: mes, value }))
  }, [enNivel])

  const mesesDisponibles = useMemo(() => {
    const set = new Set<string>()
    const add = (v?: string) => { const m = (v ?? '').slice(0, 7); if (/^\d{4}-\d{2}$/.test(m)) set.add(m) }
    for (const e of datos.evidencias.items) add(e.updatedAt || e.createdAt)
    for (const o of datos.observaciones.items) add(o.fecha)
    for (const r of datos.retroalimentaciones.items) add(r.fechaEntrega)
    for (const a of datos.acuerdos.items) add(a.fechaLimite)
    for (const p of datos.planes.items) add(p.fechaInicio)
    for (const c of datos.calendario.items) add(c.fecha)
    return [...set].sort()
  }, [datos.evidencias.items, datos.observaciones.items, datos.retroalimentaciones.items, datos.acuerdos.items, datos.planes.items, datos.calendario.items])

  const puntajesChart = useMemo(() => puntajes.map((p) => ({
    name: p.coordinadorName,
    D1: p.dimensiones.find((d) => d.dimension === 'D1')?.puntaje ?? 0,
    D2: p.dimensiones.find((d) => d.dimension === 'D2')?.puntaje ?? 0,
    D3: p.dimensiones.find((d) => d.dimension === 'D3')?.puntaje ?? 0,
    D4: p.dimensiones.find((d) => d.dimension === 'D4')?.puntaje ?? 0,
  })), [puntajes])

  const cobertura = useMemo(() => {
    const contar = (vals: string[]) => {
      const m = new Map<string, number>()
      for (const v of vals) if (v) m.set(v, (m.get(v) ?? 0) + 1)
      return [...m.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 10)
    }
    const docs = [...enNivel.observaciones, ...enNivel.calendario]
    return {
      docentes: contar([
        ...enNivel.observaciones.map((o) => o.docenteName),
        ...enNivel.calendario.map((c) => c.docenteName),
        ...enNivel.evidencias.map((e) => e.docenteName ?? ''),
      ]),
      cursos: contar([...docs.map((d) => d.course), ...enNivel.evidencias.map((e) => e.course ?? '')]),
      asignaturas: contar([...docs.map((d) => ('subject' in d ? d.subject : '')), ...enNivel.evidencias.map((e) => e.subject ?? '')]),
    }
  }, [enNivel])

  const fortalezasData = useMemo(() => {
    const textos: string[] = []
    for (const o of enNivel.observaciones) { if (o.fortalezas) textos.push(o.fortalezas); if (o.aspectosMejorar) textos.push(`MEJORA:${o.aspectosMejorar}`) }
    for (const r of enNivel.retroalimentaciones) { if (r.fortalezas) textos.push(r.fortalezas); if (r.aspectosMejorar) textos.push(`MEJORA:${r.aspectosMejorar}`) }
    const contar = (prefijo: 'F' | 'M') => {
      const m = new Map<string, number>()
      for (const t of textos) {
        const esMejora = t.startsWith('MEJORA:')
        if ((prefijo === 'M') !== esMejora) continue
        const limpio = t.replace('MEJORA:', '')
        for (const parte of limpio.split(/[\n.;•]+/).map((s) => s.trim()).filter((s) => s.length > 4)) {
          const key = parte.slice(0, 90)
          m.set(key, (m.get(key) ?? 0) + 1)
        }
      }
      return [...m.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 8)
    }
    return { fortalezas: contar('F'), mejoras: contar('M') }
  }, [enNivel])

  const tecnologiaIA = useMemo(() => {
    const contar = (vals: string[]) => {
      const m = new Map<string, number>()
      for (const v of vals) if (v) m.set(v, (m.get(v) ?? 0) + 1)
      return [...m.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value).slice(0, 10)
    }
    const conIA = enNivel.evidencias.filter((e) => e.usaIA).length
    return {
      conIA,
      herramientas: contar(enNivel.evidencias.flatMap((e) => e.tecnologias)),
      modelos: contar(enNivel.evidencias.flatMap((e) => e.modelosIA)),
      agentes: contar(enNivel.evidencias.flatMap((e) => e.agentesIA)),
    }
  }, [enNivel])

  const kpis = [
    { label: 'Promedio general', value: indicadores.promedioGeneral == null ? 'Sin datos' : `${indicadores.promedioGeneral}/100`, desc: 'Promedio de los puntajes totales /100 de los coordinadores con las cuatro dimensiones evaluadas. Si falta evidencia, muestra “Sin datos”.', fuentes: true },
    { label: 'D1 Planificación', value: indicadores.promedioPorDimension.D1 == null ? 'Sin datos' : `${indicadores.promedioPorDimension.D1}/25`, desc: 'Promedio de la dimensión D1: diagnóstico, planes de acompañamiento, PEC, POA y Plan de Mejora.', fuentes: true },
    { label: 'D2 Acompañamiento', value: indicadores.promedioPorDimension.D2 == null ? 'Sin datos' : `${indicadores.promedioPorDimension.D2}/25`, desc: 'Promedio de la dimensión D2: observaciones de clase, asesorías, retroalimentación, acuerdos y grupos pedagógicos.', fuentes: true },
    { label: 'D3 Currículo y evaluación', value: indicadores.promedioPorDimension.D3 == null ? 'Sin datos' : `${indicadores.promedioPorDimension.D3}/25`, desc: 'Promedio de la dimensión D3: revisión de planificaciones, instrumentos, registros, portafolios y adaptaciones.', fuentes: true },
    { label: 'D4 Mejora y resultados', value: indicadores.promedioPorDimension.D4 == null ? 'Sin datos' : `${indicadores.promedioPorDimension.D4}/25`, desc: 'Promedio de la dimensión D4: planes de mejora, resultados de aprendizaje, formación, innovación y acuerdos.', fuentes: true },
    { label: 'Documentos y coordinadores', value: `${indicadores.documentos} / ${indicadores.coordinadoresConEvidencias}`, desc: 'Cantidad de evidencias/documentos en el filtro y cantidad de coordinadores con al menos una evidencia validada.', fuentes: true },
    { label: 'Docentes acompañados', value: `${indicadores.docentesAcompanados} / ${indicadores.totalDocentes}`, desc: 'Docentes con al menos una observación, plan, acompañamiento programado o evidencia, sobre el total de docentes del nivel.', fuentes: true },
    { label: 'Observaciones', value: `${indicadores.observacionesRealizadas} / ${indicadores.observacionesProgramadas}`, desc: 'Observaciones realizadas (fichas de observación) sobre acompañamientos programados en el calendario.', fuentes: true },
    { label: 'Retroalimentaciones a tiempo', value: `${indicadores.retroalimentacionesATiempo} / ${indicadores.retroalimentacionesTotal}`, desc: 'Retroalimentaciones entregadas en la fecha límite o antes, sobre el total de retroalimentaciones.', fuentes: true },
    { label: 'Acuerdos', value: `${indicadores.acuerdosCumplidos} cumplidos · ${indicadores.acuerdosPendientes} pendientes · ${indicadores.acuerdosVencidos} vencidos`, desc: 'Acuerdos según estado; los pendientes con fecha límite anterior a hoy se muestran como vencidos.', fuentes: true },
    { label: 'Cobertura', value: `${indicadores.cursosCubiertos} cursos · ${indicadores.asignaturasCubiertas} asignaturas`, desc: 'Cursos y asignaturas distintos con evidencia de acompañamiento en el filtro actual.', fuentes: true },
  ]

  const exportData = () => ({
    titulo: 'Auditoría de Coordinación Pedagógica', nivel, anio: filtros.anio || anioVigente,
    indicadores, puntajes, evidencias: enNivel.evidencias,
  })

  if (datos.loading) return <div style={{ padding: '30px' }}><Text>Cargando datos de Auditoría de Coordinación Pedagógica…</Text></div>

  return (
    <div>
      <PageHeader
        title="Auditoría de Coordinación Pedagógica"
        subtitle="Seguimiento a la labor de los coordinadores pedagógicos y al acompañamiento a los docentes, según el Compendio de Estándares del MINERD (2016)."
        actions={
          <>
            {puedeEditar && <Button appearance="primary" icon={<AddRegular />} onClick={() => setFormTipo('plan')}>Plan de acompañamiento</Button>}
            {puedeEditar && <Button appearance="secondary" icon={<AddRegular />} onClick={() => setFormTipo('obs')}>Ficha de observación</Button>}
            {puedeEditar && <Button appearance="secondary" icon={<AddRegular />} onClick={() => setFormTipo('retro')}>Retroalimentación</Button>}
            {puedeEditar && <Button appearance="secondary" icon={<AddRegular />} onClick={() => setFormTipo('acuerdo')}>Acuerdo</Button>}
            {puedeEditar && <Button appearance="secondary" icon={<AddRegular />} onClick={() => setFormTipo('mejora')}>Plan de mejora</Button>}
            {puedeEditar && <Button appearance="secondary" icon={<AddRegular />} onClick={() => setFormTipo('transversal')}>Transversal</Button>}
            {puedeEditar && <Button appearance="secondary" icon={<AddRegular />} onClick={() => setFormTipo('calendario')}>Programar acompañamiento</Button>}
            <Button appearance="secondary" icon={<DocumentPdfRegular />} onClick={() => exportarAuditoriaPedagogicaPDF(exportData())}>Exportar PDF</Button>
            <Button appearance="secondary" onClick={() => exportarAuditoriaPedagogicaExcel(exportData())}>Exportar Excel</Button>
            <Button appearance="secondary" icon={<ArrowSyncRegular />} onClick={() => void recargarUltimaVersion()}>Actualizar</Button>
          </>
        }
      />
      {datos.error && <Text block style={{ color: 'var(--error, #B42318)', marginBottom: '8px' }}>No se pudieron cargar algunas listas: {datos.error}</Text>}

      <TabList selectedValue={nivel} onTabSelect={(_, d) => { const n = d.value as NivelPedagogico; if (esAdmin || (esCoordinador && n === nivel) || (esDocente && n === nivelDocente)) setNivel(n) }} style={{ marginBottom: '10px' }}>
        {NIVELES.map((n) => <Tab key={n} value={n} disabled={!esAdmin && n !== (esCoordinador ? nivel : nivelDocente)}>{n}</Tab>)}
      </TabList>

      <div style={filtersRow}>
        <Select value={filtros.anio} onChange={(_, d) => setFiltros({ ...filtros, anio: d.value })} style={{ minWidth: '160px' }} aria-label="Año escolar">
          {[...new Set([anioVigente, ...ANIOS_ESCOLARES])].sort().map((a) => <option key={a} value={a}>{a}{a === anioVigente ? ' (Vigente)' : ''}</option>)}
        </Select>
        <Select value={filtros.mes} onChange={(_, d) => setFiltros({ ...filtros, mes: d.value })} style={{ minWidth: '160px' }} aria-label="Mes">
          <option value="">Todos los meses</option>
          {mesesDisponibles.map((m) => <option key={m} value={m}>{m}</option>)}
        </Select>
        <Select value={filtros.periodo} onChange={(_, d) => setFiltros({ ...filtros, periodo: d.value })} style={{ minWidth: '170px' }} aria-label="Período">
          <option value="">Todos los períodos</option>
          {periods.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </Select>
        <Select value={filtros.coordinadorId} onChange={(_, d) => setFiltros({ ...filtros, coordinadorId: d.value })} style={{ minWidth: '190px' }} aria-label="Coordinador">
          <option value="">Todos los coordinadores</option>
          {coordinadores.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <Select value={filtros.teacherId} onChange={(_, d) => setFiltros({ ...filtros, teacherId: d.value })} style={{ minWidth: '190px' }} aria-label="Docente">
          <option value="">Todos los docentes</option>
          {teachersNivel.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
        </Select>
        <Select value={filtros.course} onChange={(_, d) => setFiltros({ ...filtros, course: d.value })} style={{ minWidth: '170px' }} aria-label="Curso">
          <option value="">Todos los cursos</option>
          {courses.map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
        <Select value={filtros.subject} onChange={(_, d) => setFiltros({ ...filtros, subject: d.value })} style={{ minWidth: '170px' }} aria-label="Asignatura">
          <option value="">Todas las asignaturas</option>
          {subjectOptions.map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
        <Select value={filtros.modalidad} onChange={(_, d) => setFiltros({ ...filtros, modalidad: d.value })} style={{ minWidth: '150px' }} aria-label="Modalidad">
          <option value="">Todas las modalidades</option>
          {(['Presencial', 'Virtual', 'Híbrida'] as const).map((m) => <option key={m} value={m}>{m}</option>)}
        </Select>
        <Select value={filtros.categoria} onChange={(_, d) => setFiltros({ ...filtros, categoria: d.value })} style={{ minWidth: '210px' }} aria-label="Categoría">
          <option value="">Todas las categorías</option>
          {categorias.map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
        <Select value={filtros.dimension} onChange={(_, d) => setFiltros({ ...filtros, dimension: d.value })} style={{ minWidth: '200px' }} aria-label="Dimensión">
          <option value="">Todas las dimensiones</option>
          {(['D1', 'D2', 'D3', 'D4'] as const).map((d) => <option key={d} value={d}>{DIMENSION_NOMBRE[d]}</option>)}
          <option value="Transversal">Área transversal (sin puntaje)</option>
        </Select>
        <Select value={filtros.estado} onChange={(_, d) => setFiltros({ ...filtros, estado: d.value })} style={{ minWidth: '170px' }} aria-label="Estado">
          <option value="">Todos los estados</option>
          {ESTADOS_BASE.map((e) => <option key={e} value={e}>{e}</option>)}
        </Select>
        <Select value={filtros.usoIA} onChange={(_, d) => setFiltros({ ...filtros, usoIA: d.value })} style={{ minWidth: '155px' }} aria-label="Uso de IA">
          <option value="">Con y sin IA</option>
          <option value="si">Con IA</option>
          <option value="no">Sin IA</option>
        </Select>
      </div>

      <div style={{ ...chartBox, marginBottom: '14px' }}>
        <Text weight="semibold" size={400} block>Leyenda de siglas y abreviaturas</Text>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '4px 16px', marginTop: '6px' }}>
          {LEYENDA_SIGLAS.map((l) => <Text key={l.sigla} size={200} block><strong>{l.sigla}:</strong> {l.significado}</Text>)}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px', marginBottom: '14px' }}>
        {kpis.map((k) => (
          <div key={k.label} style={{ ...chartBox, display: 'flex', flexDirection: 'column' }}>
            <Text size={200} block style={{ color: 'var(--texto-suave)' }}>{k.label}</Text>
            <Text weight="semibold" size={500} block>{k.value}</Text>
            <Text size={100} block style={{ color: 'var(--texto-suave)', marginTop: '4px' }}>{k.desc}</Text>
            <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'flex-end' }}>{botonFuentes(`Indicador: ${k.label}`)}</div>
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 460px), 1fr))', gap: '14px', marginBottom: '14px' }}>
        <div style={chartBox}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
            <Text weight="semibold" size={400} block>Evolución mensual</Text>
            {botonFuentes('Evolución mensual')}
          </div>
          <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '8px' }}>Cantidad de evidencias, observaciones, retroalimentaciones y acuerdos registrados por mes.</Text>
          {mesesEvolucion.length ? (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={mesesEvolucion} margin={{ top: 8, right: 20, left: 8, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <RTooltip formatter={(v) => [`${v} registro(s)`, 'Registros']} />
                <Bar dataKey="value" fill={CHART_COLOR} radius={[4, 4, 0, 0]} maxBarSize={50}><LabelList dataKey="value" position="top" style={{ fontSize: 11 }} /></Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : <Text size={200} style={{ color: 'var(--texto-suave)' }}>Sin datos: no hay registros con fecha para los filtros seleccionados.</Text>}
        </div>

        <div style={chartBox}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
            <Text weight="semibold" size={400} block>Puntaje por dimensión y coordinador</Text>
            {botonFuentes('Puntaje por dimensión y coordinador')}
          </div>
          <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '8px' }}>Puntajes sobre 25 por dimensión (D1–D4); un puntaje vacío se muestra como “Sin datos”.</Text>
          {puntajesChart.length ? (
            <ResponsiveContainer width="100%" height={Math.max(280, puntajesChart.length * 42)}>
              <BarChart data={puntajesChart} layout="vertical" margin={{ top: 8, right: 20, left: 8, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
                <XAxis type="number" domain={[0, 25]} tick={{ fontSize: 11 }} />
                <YAxis type="category" dataKey="name" width={160} tick={{ fontSize: 11 }} />
                <RTooltip /><Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="D1" name="D1 Planificación" stackId="p" fill="#0A1F2B" />
                <Bar dataKey="D2" name="D2 Acompañamiento" stackId="p" fill="#0095C8" />
                <Bar dataKey="D3" name="D3 Currículo y evaluación" stackId="p" fill="#6A4C93" />
                <Bar dataKey="D4" name="D4 Mejora y resultados" stackId="p" fill="#1E8E3E" />
              </BarChart>
            </ResponsiveContainer>
          ) : <Text size={200} style={{ color: 'var(--texto-suave)' }}>Sin datos: no hay puntajes válidos para los filtros seleccionados.</Text>}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 310px), 1fr))', gap: '14px', marginBottom: '14px' }}>
        {([['Docentes', cobertura.docentes, '#0E7C86'], ['Cursos', cobertura.cursos, '#0095C8'], ['Asignaturas', cobertura.asignaturas, '#7C3AED']] as const).map(([titulo, data, color]) => (
          <div key={titulo} style={chartBox}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '6px' }}>
              <Text weight="semibold" size={300} block>Cobertura por {titulo.toLowerCase()}</Text>
              {botonFuentes(`Cobertura por ${titulo.toLowerCase()}`)}
            </div>
            <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '6px' }}>Acompañamientos y evidencias registrados por {titulo.toLowerCase()}.</Text>
            {data.length ? (
              <ResponsiveContainer width="100%" height={Math.max(220, data.length * 28)}>
                <BarChart data={data} layout="vertical" margin={{ top: 6, right: 28, left: 8, bottom: 6 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={GRID} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 10 }} />
                  <YAxis type="category" dataKey="name" width={150} tick={{ fontSize: 10 }} />
                  <RTooltip /><Bar dataKey="value" fill={color} radius={[0, 4, 4, 0]} maxBarSize={26}><LabelList dataKey="value" position="right" style={{ fontSize: 10 }} /></Bar>
                </BarChart>
              </ResponsiveContainer>
            ) : <Text size={200} style={{ color: 'var(--texto-suave)' }}>Sin datos.</Text>}
          </div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 460px), 1fr))', gap: '14px', marginBottom: '14px' }}>
        <div style={chartBox}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><Text weight="semibold" size={400} block>Fortalezas más frecuentes</Text>{botonFuentes('Fortalezas')}</div>
          <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '8px' }}>Fortalezas registradas en observaciones y retroalimentaciones.</Text>
          {fortalezasData.fortalezas.length ? (
            <ResponsiveContainer width="100%" height={Math.max(240, fortalezasData.fortalezas.length * 30)}>
              <BarChart data={fortalezasData.fortalezas} layout="vertical" margin={{ top: 6, right: 30, left: 8, bottom: 6 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={GRID} /><XAxis type="number" allowDecimals={false} tick={{ fontSize: 10 }} /><YAxis type="category" dataKey="name" width={230} tick={{ fontSize: 10 }} /><RTooltip /><Bar dataKey="value" fill="#1E8E3E" radius={[0, 4, 4, 0]}><LabelList dataKey="value" position="right" style={{ fontSize: 10 }} /></Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : <Text size={200} style={{ color: 'var(--texto-suave)' }}>Sin datos registrados.</Text>}
        </div>
        <div style={chartBox}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><Text weight="semibold" size={400} block>Aspectos por mejorar más frecuentes</Text>{botonFuentes('Aspectos por mejorar')}</div>
          <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '8px' }}>Aspectos por mejorar registrados en observaciones y retroalimentaciones.</Text>
          {fortalezasData.mejoras.length ? (
            <ResponsiveContainer width="100%" height={Math.max(240, fortalezasData.mejoras.length * 30)}>
              <BarChart data={fortalezasData.mejoras} layout="vertical" margin={{ top: 6, right: 30, left: 8, bottom: 6 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={GRID} /><XAxis type="number" allowDecimals={false} tick={{ fontSize: 10 }} /><YAxis type="category" dataKey="name" width={230} tick={{ fontSize: 10 }} /><RTooltip /><Bar dataKey="value" fill="#D97706" radius={[0, 4, 4, 0]}><LabelList dataKey="value" position="right" style={{ fontSize: 10 }} /></Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : <Text size={200} style={{ color: 'var(--texto-suave)' }}>Sin datos registrados.</Text>}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 460px), 1fr))', gap: '14px', marginBottom: '14px' }}>
        <div style={chartBox}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><Text weight="semibold" size={400} block>Uso de tecnología e IA en el acompañamiento</Text>{botonFuentes('Uso de tecnología e IA')}</div>
          <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '8px' }}>Evidencias con herramientas, modelos IA y agentes inteligentes. La IA solo sugiere etiquetas; las personas validan.</Text>
          <Text size={200} block>Evidencias con IA: <strong>{tecnologiaIA.conIA}</strong></Text>
          {tecnologiaIA.herramientas.length ? (
            <ResponsiveContainer width="100%" height={Math.max(160, tecnologiaIA.herramientas.length * 26)}>
              <BarChart data={tecnologiaIA.herramientas} layout="vertical" margin={{ top: 6, right: 24, left: 8, bottom: 6 }}><CartesianGrid strokeDasharray="3 3" stroke={GRID} /><XAxis type="number" allowDecimals={false} tick={{ fontSize: 10 }} /><YAxis type="category" dataKey="name" width={150} tick={{ fontSize: 10 }} /><RTooltip /><Bar dataKey="value" fill="#0095C8" radius={[0, 4, 4, 0]}><LabelList dataKey="value" position="right" style={{ fontSize: 10 }} /></Bar></BarChart>
            </ResponsiveContainer>
          ) : <Text size={200} style={{ color: 'var(--texto-suave)' }}>Sin herramientas identificadas en evidencias.</Text>}
        </div>
        <div style={chartBox}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><Text weight="semibold" size={400} block>Modelos y agentes de IA identificados</Text>{botonFuentes('Modelos y agentes de IA')}</div>
          <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '8px' }}>Modelos IA: {tecnologiaIA.modelos.map((m) => m.name).join(', ') || 'Sin especificar'} · Agentes: {tecnologiaIA.agentes.map((a) => a.name).join(', ') || 'Sin especificar'}</Text>
          {[...tecnologiaIA.modelos.map((m) => ({ ...m, tipo: 'Modelo IA' })), ...tecnologiaIA.agentes.map((a) => ({ ...a, tipo: 'Agente IA' }))].length ? (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={[...tecnologiaIA.modelos, ...tecnologiaIA.agentes]} layout="vertical" margin={{ top: 6, right: 24, left: 8, bottom: 6 }}><CartesianGrid strokeDasharray="3 3" stroke={GRID} /><XAxis type="number" allowDecimals={false} tick={{ fontSize: 10 }} /><YAxis type="category" dataKey="name" width={150} tick={{ fontSize: 10 }} /><RTooltip /><Bar dataKey="value" fill="#6A4C93" radius={[0, 4, 4, 0]}><LabelList dataKey="value" position="right" style={{ fontSize: 10 }} /></Bar></BarChart>
            </ResponsiveContainer>
          ) : <Text size={200} style={{ color: 'var(--texto-suave)' }}>Sin modelos ni agentes especificados.</Text>}
        </div>
      </div>

      <CalendarioAcompanamientos mes={filtros.mes || hoyIso().slice(0, 7)} calendario={enNivel.calendario} observaciones={enNivel.observaciones} nivel={nivel} />

      <FichaCoordinadorDocente datos={enNivel} puntajes={puntajes} onVerFuentes={(titulo) => abrirFuentes(titulo)} />

      <div style={{ ...chartBox, marginBottom: '14px', overflowX: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
          <Text weight="semibold" size={400} block>Evidencias y fuentes</Text>
          {botonFuentes('Evidencias y fuentes')}
        </div>
        <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '8px' }}>Documentos y fragmentos etiquetados. Un documento cuenta una sola vez por dimensión y solo si tiene evidencia validada de ella. “Sin datos” significa que no hay evidencia validada.</Text>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', minWidth: '900px' }}>
          <thead><tr style={{ background: '#0A1F2B', color: '#fff', textAlign: 'left' }}>{['Fecha', 'Coordinador', 'Docente', 'Dimensión', 'Criterio', 'Fase', 'Categoría', 'Archivo', 'Estado', 'IA', 'Acciones'].map((h) => <th key={h} style={{ padding: '7px 8px' }}>{h}</th>)}</tr></thead>
          <tbody>
            {enNivel.evidencias.map((e) => (
              <tr key={e.id} style={{ borderBottom: '1px solid var(--borde)' }}>
                <td style={{ padding: '6px 8px' }}>{(e.updatedAt || e.createdAt).slice(0, 10)}</td>
                <td style={{ padding: '6px 8px' }}>{e.coordinadorName}</td>
                <td style={{ padding: '6px 8px' }}>{e.docenteName ?? '—'}</td>
                <td style={{ padding: '6px 8px' }}>{e.dimension === 'Transversal' ? 'Transversal' : DIMENSION_NOMBRE[e.dimension]}</td>
                <td style={{ padding: '6px 8px' }}>{rubrica.find((r) => r.dimension === e.dimension)?.criterios.find((c) => c.id === e.criterioId)?.nombre ?? '—'}</td>
                <td style={{ padding: '6px 8px' }}>{e.fase}</td>
                <td style={{ padding: '6px 8px' }}>{e.categoria}</td>
                <td style={{ padding: '6px 8px' }}>{e.webUrl ? <a href={e.webUrl} target="_blank" rel="noopener noreferrer">{e.fileName}</a> : e.fileName}</td>
                <td style={{ padding: '6px 8px' }}>{e.estado}</td>
                <td style={{ padding: '6px 8px' }}>{e.usaIA ? 'Sí' : 'No'}</td>
                <td style={{ padding: '6px 8px' }}>
                  {puedeEditar && e.estado !== 'Validado' && <Button size="small" appearance="secondary" onClick={() => void validarEvidencia(e)}>Validar</Button>}
                  <Button size="small" appearance="subtle" icon={<SearchRegular />} onClick={() => setFuentesOpen({ title: `Evidencia: ${e.fileName}`, descripcion: 'Fragmentos y datos de esta evidencia.', fuentes: fuentesFiltradas.filter((f) => f.id.startsWith(e.id)) })}>Ver fuentes</Button>
                  {puedeEditar && <Button size="small" appearance="subtle" onClick={() => void datos.evidencias.remove(e.id)}>Eliminar</Button>}
                </td>
              </tr>
            ))}
            {enNivel.evidencias.length === 0 && <tr><td colSpan={11} style={{ padding: '10px', textAlign: 'center' }}>Sin datos de evidencias para los filtros seleccionados.</td></tr>}
          </tbody>
        </table>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 460px), 1fr))', gap: '14px', marginBottom: '14px' }}>
        <div style={{ ...chartBox, overflowX: 'auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><Text weight="semibold" size={400} block>Observaciones de clase</Text>{botonFuentes('Observaciones de clase')}</div>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', minWidth: '480px' }}>
            <thead><tr style={{ background: '#0A1F2B', color: '#fff', textAlign: 'left' }}>{['Fecha', 'Docente', 'Curso', 'Asignatura', 'Tema', 'Estado', 'Fuentes'].map((h) => <th key={h} style={{ padding: '6px' }}>{h}</th>)}</tr></thead>
            <tbody>
              {enNivel.observaciones.map((o) => <tr key={o.id} style={{ borderBottom: '1px solid var(--borde)' }}><td style={{ padding: '5px 6px' }}>{o.fecha}</td><td style={{ padding: '5px 6px' }}>{o.docenteName}</td><td style={{ padding: '5px 6px' }}>{o.course}</td><td style={{ padding: '5px 6px' }}>{o.subject}</td><td style={{ padding: '5px 6px' }}>{o.tema}</td><td style={{ padding: '5px 6px' }}>{o.estado}</td><td style={{ padding: '5px 6px' }}><Button size="small" appearance="subtle" icon={<SearchRegular />} onClick={() => setFuentesOpen({ title: `Observación: ${o.docenteName}`, descripcion: 'Fuentes de la ficha de observación.', fuentes: fuentesFiltradas.filter((f) => f.id === `obs-${o.id}`) })}>Ver fuentes</Button></td></tr>)}
              {enNivel.observaciones.length === 0 && <tr><td colSpan={7} style={{ padding: '10px', textAlign: 'center' }}>Sin datos.</td></tr>}
            </tbody>
          </table>
        </div>
        <div style={{ ...chartBox, overflowX: 'auto' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><Text weight="semibold" size={400} block>Acuerdos y seguimiento</Text>{botonFuentes('Acuerdos y seguimiento')}</div>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', minWidth: '480px' }}>
            <thead><tr style={{ background: '#0A1F2B', color: '#fff', textAlign: 'left' }}>{['Docente', 'Acuerdo', 'Responsable', 'Límite', 'Estado', 'Fuentes'].map((h) => <th key={h} style={{ padding: '6px' }}>{h}</th>)}</tr></thead>
            <tbody>
              {enNivel.acuerdos.map((a) => <tr key={a.id} style={{ borderBottom: '1px solid var(--borde)' }}><td style={{ padding: '5px 6px' }}>{a.docenteName}</td><td style={{ padding: '5px 6px' }}>{a.descripcion}</td><td style={{ padding: '5px 6px' }}>{a.responsable}</td><td style={{ padding: '5px 6px' }}>{a.fechaLimite}</td><td style={{ padding: '5px 6px' }}>{a.estado}</td><td style={{ padding: '5px 6px' }}><Button size="small" appearance="subtle" icon={<SearchRegular />} onClick={() => setFuentesOpen({ title: `Acuerdo: ${a.docenteName}`, descripcion: 'Fuentes del acuerdo.', fuentes: fuentesFiltradas.filter((f) => f.id === `acuerdo-${a.id}`) })}>Ver fuentes</Button></td></tr>)}
              {enNivel.acuerdos.length === 0 && <tr><td colSpan={6} style={{ padding: '10px', textAlign: 'center' }}>Sin datos.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '10px' }}>
        <Text size={200} style={{ color: 'var(--texto-suave)' }}>Rúbrica configurable y áreas transversales sin puntaje. Los registros transversales se muestran aparte y no afectan los 100 puntos.</Text>
        <Button appearance="secondary" onClick={() => setMostrarRubrica((v) => !v)}>{mostrarRubrica ? 'Ocultar rúbrica' : 'Ver rúbrica'}</Button>
      </div>
      {mostrarRubrica && <RubricaPanel config={{ ...config, rubrica }} editable={esAdmin} onSave={guardarRubrica} />}

      {enNivel.transversales.length > 0 && (
        <div style={{ ...chartBox, marginBottom: '14px' }}>
          <Text weight="semibold" size={400} block>Áreas transversales y autoevaluación (sin puntaje)</Text>
          {enNivel.transversales.map((t) => <Text key={t.id} size={200} block style={{ marginTop: '4px' }}>{t.fecha} · {t.tipo} · {t.coordinadorName}: {t.descripcion}</Text>)}
        </div>
      )}

      <AuditoriaFuentesModal open={!!fuentesOpen} onClose={() => setFuentesOpen(null)} title={fuentesOpen?.title ?? 'Fuentes'} descripcion={fuentesOpen?.descripcion} fuentes={fuentesOpen?.fuentes ?? []} />

      <FormularioPlan open={formTipo === 'plan'} anio={filtros.anio || anioVigente} nivel={nivel} coordinadorId={coordinadorActualId} coordinadorName={coordinadorActualName} teachers={teachersNivel} courses={courses} subjects={subjectOptions} rubrica={rubrica} onClose={() => { setFormTipo(null); void datos.refresh() }} onUpload={onUploadEvidencia} />
      <FormularioObservacion open={formTipo === 'obs'} anio={filtros.anio || anioVigente} nivel={nivel} coordinadorId={coordinadorActualId} coordinadorName={coordinadorActualName} teachers={teachersNivel} courses={courses} subjects={subjectOptions} rubrica={rubrica} onClose={() => { setFormTipo(null); void datos.refresh() }} onUpload={onUploadEvidencia} />
      <FormularioRetroalimentacion open={formTipo === 'retro'} anio={filtros.anio || anioVigente} nivel={nivel} coordinadorId={coordinadorActualId} coordinadorName={coordinadorActualName} teachers={teachersNivel} courses={courses} subjects={subjectOptions} rubrica={rubrica} observaciones={enNivel.observaciones} onClose={() => { setFormTipo(null); void datos.refresh() }} onUpload={onUploadEvidencia} />
      <FormularioAcuerdo open={formTipo === 'acuerdo'} anio={filtros.anio || anioVigente} nivel={nivel} coordinadorId={coordinadorActualId} coordinadorName={coordinadorActualName} teachers={teachersNivel} courses={courses} subjects={subjectOptions} rubrica={rubrica} onClose={() => { setFormTipo(null); void datos.refresh() }} onUpload={onUploadEvidencia} />
      <FormularioPlanMejora open={formTipo === 'mejora'} anio={filtros.anio || anioVigente} nivel={nivel} coordinadorId={coordinadorActualId} coordinadorName={coordinadorActualName} teachers={teachersNivel} courses={courses} subjects={subjectOptions} rubrica={rubrica} onClose={() => { setFormTipo(null); void datos.refresh() }} onUpload={onUploadEvidencia} />
      <FormularioTransversal open={formTipo === 'transversal'} anio={filtros.anio || anioVigente} nivel={nivel} coordinadorId={coordinadorActualId} coordinadorName={coordinadorActualName} teachers={teachersNivel} courses={courses} subjects={subjectOptions} rubrica={rubrica} onClose={() => { setFormTipo(null); void datos.refresh() }} onUpload={onUploadEvidencia} />
      <FormularioCalendario open={formTipo === 'calendario'} anio={filtros.anio || anioVigente} nivel={nivel} coordinadorId={coordinadorActualId} coordinadorName={coordinadorActualName} teachers={teachersNivel} courses={courses} subjects={subjectOptions} rubrica={rubrica} onClose={() => { setFormTipo(null); void datos.refresh() }} />
    </div>
  )
}
