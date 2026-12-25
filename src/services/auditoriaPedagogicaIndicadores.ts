import type {
  AcuerdoPedagogico,
  AcompanamientoProgramado,
  EvidenciaPedagogica,
  FichaObservacion,
  FiltrosAuditoriaPedagogica,
  PlanAcompanamiento,
  PlanMejoraPedagogica,
  RegistroRetroalimentacion,
  RegistroTransversal,
} from '../types/auditoriaCoordinacion'
import type { PuntajeCoordinador } from '../types/auditoriaCoordinacion'
import { promedioDimension, promedioGeneral } from './auditoriaPedagogicaRubrica'

export interface DatosAuditoriaPedagogica {
  evidencias: EvidenciaPedagogica[]
  planes: PlanAcompanamiento[]
  observaciones: FichaObservacion[]
  retroalimentaciones: RegistroRetroalimentacion[]
  acuerdos: AcuerdoPedagogico[]
  planesMejora: PlanMejoraPedagogica[]
  calendario: AcompanamientoProgramado[]
  transversales: RegistroTransversal[]
}

export interface RangoPeriodo {
  inicio: string
  fin: string
}

export interface AlcanceRol {
  todo: boolean
  nivel?: string
  soloDocenteId?: string
  roles: string[]
}

export interface IndicadoresAuditoriaPedagogica {
  promedioGeneral: number | null
  promedioPorDimension: Record<'D1' | 'D2' | 'D3' | 'D4', number | null>
  documentos: number
  coordinadoresConEvidencias: number
  docentesAcompanados: number
  totalDocentes: number
  observacionesRealizadas: number
  observacionesProgramadas: number
  retroalimentacionesATiempo: number
  retroalimentacionesTotal: number
  acuerdosCumplidos: number
  acuerdosPendientes: number
  acuerdosVencidos: number
  cursosCubiertos: number
  asignaturasCubiertas: number
}

const norm = (s: string): string =>
  (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export function coincideAnio(anioRegistro: string | undefined, filtroAnio: string, anioVigente: string): boolean {
  if (!filtroAnio || filtroAnio === anioVigente) return true
  return anioRegistro === filtroAnio
}

export function coincideMes(fecha: string | undefined, filtroMes: string): boolean {
  if (!filtroMes) return true
  return (fecha ?? '').slice(0, 7) === filtroMes
}

export function coincidePeriodo(fecha: string | undefined, rango: RangoPeriodo | null): boolean {
  if (!rango) return true
  const f = (fecha ?? '').slice(0, 10)
  if (!f) return false
  return f >= rango.inicio.slice(0, 10) && f <= rango.fin.slice(0, 10)
}

export function dentroDeAlcance(
  registro: { nivel?: string; coordinadorId?: string; teacherId?: string; docenteName?: string },
  alcance: AlcanceRol,
  _userId: string,
): boolean {
  if (alcance.todo) return true
  if (alcance.nivel && registro.nivel && registro.nivel !== alcance.nivel) return false
  if (alcance.soloDocenteId) return registro.teacherId === alcance.soloDocenteId
  return true
}

export function filtrarEvidencias(
  list: EvidenciaPedagogica[],
  f: FiltrosAuditoriaPedagogica,
  anioVigente: string,
  rango: RangoPeriodo | null,
  alcance: AlcanceRol,
  userId: string,
): EvidenciaPedagogica[] {
  return list.filter((e) => {
    if (!coincideAnio(e.anio, f.anio, anioVigente)) return false
    if (!coincideMes(e.updatedAt || e.createdAt, f.mes)) return false
    if (!coincidePeriodo(e.updatedAt || e.createdAt, rango)) return false
    if (!dentroDeAlcance(e, alcance, userId)) return false
    if (f.coordinadorId && e.coordinadorId !== f.coordinadorId) return false
    if (f.teacherId && e.teacherId !== f.teacherId) return false
    if (f.course && e.course !== f.course) return false
    if (f.subject && e.subject !== f.subject) return false
    if (f.modalidad && e.modalidad !== f.modalidad) return false
    if (f.categoria && e.categoria !== f.categoria) return false
    if (f.dimension && e.dimension !== f.dimension) return false
    if (f.estado && e.estado !== f.estado) return false
    if (f.usoIA === 'si' && !e.usaIA) return false
    if (f.usoIA === 'no' && e.usaIA) return false
    return true
  })
}

export function filtrarObservaciones(list: FichaObservacion[], f: FiltrosAuditoriaPedagogica, anioVigente: string, rango: RangoPeriodo | null, alcance: AlcanceRol, userId: string): FichaObservacion[] {
  return list.filter((o) => {
    if (!coincideAnio(o.anio, f.anio, anioVigente)) return false
    if (!coincideMes(o.fecha, f.mes)) return false
    if (!coincidePeriodo(o.fecha, rango)) return false
    if (!dentroDeAlcance(o, alcance, userId)) return false
    if (f.coordinadorId && o.coordinadorId !== f.coordinadorId) return false
    if (f.teacherId && o.teacherId !== f.teacherId) return false
    if (f.course && o.course !== f.course) return false
    if (f.subject && o.subject !== f.subject) return false
    if (f.modalidad && o.modalidad !== f.modalidad) return false
    if (f.estado && o.estado !== f.estado) return false
    if (f.usoIA === 'si' && !o.usaIA) return false
    if (f.usoIA === 'no' && o.usaIA) return false
    return true
  })
}

export function filtrarCalendario(list: AcompanamientoProgramado[], f: FiltrosAuditoriaPedagogica, anioVigente: string, rango: RangoPeriodo | null, alcance: AlcanceRol, userId: string): AcompanamientoProgramado[] {
  return list.filter((c) => {
    if (!coincideAnio(c.anio, f.anio, anioVigente)) return false
    if (!coincideMes(c.fecha, f.mes)) return false
    if (!coincidePeriodo(c.fecha, rango)) return false
    if (!dentroDeAlcance(c, alcance, userId)) return false
    if (f.coordinadorId && c.coordinadorId !== f.coordinadorId) return false
    if (f.teacherId && c.teacherId !== f.teacherId) return false
    if (f.course && c.course !== f.course) return false
    if (f.subject && c.subject !== f.subject) return false
    if (f.modalidad && c.modalidad !== f.modalidad) return false
    if (f.estado && c.estado !== f.estado) return false
    return true
  })
}

export function filtrarAcuerdos(list: AcuerdoPedagogico[], f: FiltrosAuditoriaPedagogica, anioVigente: string, rango: RangoPeriodo | null, alcance: AlcanceRol, userId: string, hoy = new Date().toISOString().slice(0, 10)): AcuerdoPedagogico[] {
  return list.map((a) => {
    const vencido = a.estado === 'Pendiente' && !!a.fechaLimite && a.fechaLimite.slice(0, 10) < hoy
    return vencido ? { ...a, estado: 'Vencido' as const } : a
  }).filter((a) => {
    if (!coincideAnio(a.anio, f.anio, anioVigente)) return false
    if (!coincideMes(a.fechaLimite, f.mes)) return false
    if (!coincidePeriodo(a.fechaLimite, rango)) return false
    if (!dentroDeAlcance(a, alcance, userId)) return false
    if (f.coordinadorId && a.coordinadorId !== f.coordinadorId) return false
    if (f.teacherId && a.teacherId !== f.teacherId) return false
    if (f.estado && a.estado !== f.estado) return false
    return true
  })
}

export function filtrarRetroalimentaciones(list: RegistroRetroalimentacion[], f: FiltrosAuditoriaPedagogica, anioVigente: string, rango: RangoPeriodo | null, alcance: AlcanceRol, userId: string): RegistroRetroalimentacion[] {
  return list.filter((r) => {
    if (!coincideAnio(r.anio, f.anio, anioVigente)) return false
    if (!coincideMes(r.fechaEntrega, f.mes)) return false
    if (!coincidePeriodo(r.fechaEntrega, rango)) return false
    if (!dentroDeAlcance(r, alcance, userId)) return false
    if (f.coordinadorId && r.coordinadorId !== f.coordinadorId) return false
    if (f.teacherId && r.teacherId !== f.teacherId) return false
    return true
  })
}

export function filtrarPlanesMejora(list: PlanMejoraPedagogica[], f: FiltrosAuditoriaPedagogica, anioVigente: string, rango: RangoPeriodo | null, alcance: AlcanceRol, userId: string): PlanMejoraPedagogica[] {
  return list.filter((p) => {
    if (!coincideAnio(p.anio, f.anio, anioVigente)) return false
    if (!coincideMes(p.fechaFin, f.mes)) return false
    if (!coincidePeriodo(p.fechaFin, rango)) return false
    if (!dentroDeAlcance(p, alcance, userId)) return false
    if (f.coordinadorId && p.coordinadorId !== f.coordinadorId) return false
    if (f.teacherId && p.teacherId !== f.teacherId) return false
    if (f.estado && p.estado !== f.estado) return false
    return true
  })
}

export function filtrarPlanes(list: PlanAcompanamiento[], f: FiltrosAuditoriaPedagogica, anioVigente: string, rango: RangoPeriodo | null, alcance: AlcanceRol, userId: string): PlanAcompanamiento[] {
  return list.filter((p) => {
    if (!coincideAnio(p.anio, f.anio, anioVigente)) return false
    if (!coincideMes(p.fechaInicio, f.mes)) return false
    if (!coincidePeriodo(p.fechaInicio, rango)) return false
    if (!dentroDeAlcance(p, alcance, userId)) return false
    if (f.coordinadorId && p.coordinadorId !== f.coordinadorId) return false
    if (f.estado && p.estado !== f.estado) return false
    return true
  })
}

export function filtrarTransversales(list: RegistroTransversal[], f: FiltrosAuditoriaPedagogica, anioVigente: string, rango: RangoPeriodo | null, alcance: AlcanceRol, userId: string): RegistroTransversal[] {
  return list.filter((t) => {
    if (!coincideAnio(t.anio, f.anio, anioVigente)) return false
    if (!coincideMes(t.fecha, f.mes)) return false
    if (!coincidePeriodo(t.fecha, rango)) return false
    if (!dentroDeAlcance(t, alcance, userId)) return false
    if (f.coordinadorId && t.coordinadorId !== f.coordinadorId) return false
    if (f.teacherId && t.teacherId !== f.teacherId) return false
    if (f.dimension && f.dimension !== 'Transversal' && f.dimension !== 'Todas') return false
    return true
  })
}

export function filtrarDatos(
  datos: DatosAuditoriaPedagogica,
  f: FiltrosAuditoriaPedagogica,
  anioVigente: string,
  rango: RangoPeriodo | null,
  alcance: AlcanceRol,
  userId: string,
): DatosAuditoriaPedagogica {
  return {
    evidencias: filtrarEvidencias(datos.evidencias, f, anioVigente, rango, alcance, userId),
    planes: filtrarPlanes(datos.planes, f, anioVigente, rango, alcance, userId),
    observaciones: filtrarObservaciones(datos.observaciones, f, anioVigente, rango, alcance, userId),
    retroalimentaciones: filtrarRetroalimentaciones(datos.retroalimentaciones, f, anioVigente, rango, alcance, userId),
    acuerdos: filtrarAcuerdos(datos.acuerdos, f, anioVigente, rango, alcance, userId),
    planesMejora: filtrarPlanesMejora(datos.planesMejora, f, anioVigente, rango, alcance, userId),
    calendario: filtrarCalendario(datos.calendario, f, anioVigente, rango, alcance, userId),
    transversales: filtrarTransversales(datos.transversales, f, anioVigente, rango, alcance, userId),
  }
}

export function calcularIndicadores(
  datos: DatosAuditoriaPedagogica,
  puntajes: PuntajeCoordinador[],
  totalDocentes: number,
): IndicadoresAuditoriaPedagogica {
  const docentes = new Set<string>()
  for (const o of datos.observaciones) if (o.teacherId) docentes.add(o.teacherId)
  for (const p of datos.planes) for (const id of p.docenteIds) if (id) docentes.add(id)
  for (const c of datos.calendario) if (c.teacherId) docentes.add(c.teacherId)
  for (const c of datos.calendario) if (c.estado === 'Realizado' && c.teacherId) docentes.add(c.teacherId)
  const coordinadores = new Set<string>()
  for (const e of datos.evidencias) if (e.estado === 'Validado' && e.coordinadorId) coordinadores.add(e.coordinadorId)
  const acuerdosCumplidos = datos.acuerdos.filter((a) => a.estado === 'Cumplido').length
  const acuerdosPendientes = datos.acuerdos.filter((a) => a.estado === 'Pendiente').length
  const acuerdosVencidos = datos.acuerdos.filter((a) => a.estado === 'Vencido').length
  const cursos = new Set<string>()
  const asignaturas = new Set<string>()
  for (const o of datos.observaciones) {
    if (o.course) cursos.add(o.course)
    if (o.subject) asignaturas.add(o.subject)
  }
  for (const c of datos.calendario) {
    if (c.course) cursos.add(c.course)
    if (c.subject) asignaturas.add(c.subject)
  }
  for (const e of datos.evidencias) {
    if (e.course) cursos.add(e.course)
    if (e.subject) asignaturas.add(e.subject)
  }
  return {
    promedioGeneral: promedioGeneral(puntajes),
    promedioPorDimension: {
      D1: promedioDimension(puntajes, 'D1'),
      D2: promedioDimension(puntajes, 'D2'),
      D3: promedioDimension(puntajes, 'D3'),
      D4: promedioDimension(puntajes, 'D4'),
    },
    documentos: datos.evidencias.length,
    coordinadoresConEvidencias: coordinadores.size,
    docentesAcompanados: docentes.size,
    totalDocentes,
    observacionesRealizadas: datos.observaciones.length,
    observacionesProgramadas: datos.calendario.filter((c) => c.tipo === 'Observación de clase').length,
    retroalimentacionesATiempo: datos.retroalimentaciones.filter((r) => r.aTiempo).length,
    retroalimentacionesTotal: datos.retroalimentaciones.length,
    acuerdosCumplidos,
    acuerdosPendientes,
    acuerdosVencidos,
    cursosCubiertos: cursos.size,
    asignaturasCubiertas: asignaturas.size,
  }
}

export function normalizarTexto(s: string): string {
  return norm(s)
}
