import { describe, expect, it } from 'vitest'
import type { AcuerdoPedagogico, EvidenciaPedagogica, FichaObservacion, FiltrosAuditoriaPedagogica } from '../types/auditoriaCoordinacion'
import {
  calcularPuntajesCoordinador, configuracionPorDefecto, documentosUnicosPorDimension, RUBRICA_DEFECTO,
} from './auditoriaPedagogicaRubrica'
import {
  calcularIndicadores, filtrarAcuerdos, filtrarObservaciones, type AlcanceRol,
} from './auditoriaPedagogicaIndicadores'

const baseEv = (over: Partial<EvidenciaPedagogica>): EvidenciaPedagogica => ({
  id: 'ev1', anio: '2026-2027', nivel: 'Secundaria', coordinadorId: 'coord1', coordinadorName: 'Coord 1',
  categoria: 'Evidencia de acompañamiento', dimension: 'D1', fase: 'Planificación', estado: 'Validado',
  origen: 'coordinacion', fileName: 'evidencia.pdf', fragmentos: [], etiquetas: [], tecnologias: [],
  usaIA: false, modelosIA: [], agentesIA: [], createdAt: '2026-10-01T00:00:00.000Z', updatedAt: '2026-10-01T00:00:00.000Z',
  ...over,
})

describe('rúbrica pedagógica', () => {
  it('sin evidencia devuelve Sin datos en dimensión y total', () => {
    const p = calcularPuntajesCoordinador('coord1', 'Coord 1', [], RUBRICA_DEFECTO)
    expect(p.total).toBeNull()
    expect(p.dimensiones.every((d) => d.puntaje === null)).toBe(true)
    expect(p.dimensionesConDatos).toBe(0)
  })

  it('calcula dimensión sobre 25 y total solo con las cuatro dimensiones', () => {
    const ev = baseEv({ criterioId: 'd1-diagnostico', nivelDesempeno: 4 })
    const p = calcularPuntajesCoordinador('coord1', 'Coord 1', [ev], RUBRICA_DEFECTO)
    expect(p.dimensiones.find((d) => d.dimension === 'D1')?.puntaje).toBe(5)
    expect(p.total).toBeNull()
    const evs = [
      baseEv({ id: '1', dimension: 'D1', criterioId: 'd1-diagnostico', nivelDesempeno: 4 }),
      baseEv({ id: '2', dimension: 'D2', criterioId: 'd2-observaciones', nivelDesempeno: 4 }),
      baseEv({ id: '3', dimension: 'D3', criterioId: 'd3-planificaciones', nivelDesempeno: 4 }),
      baseEv({ id: '4', dimension: 'D4', criterioId: 'd4-resultados', nivelDesempeno: 4 }),
    ]
    const p2 = calcularPuntajesCoordinador('coord1', 'Coord 1', evs, RUBRICA_DEFECTO)
    expect(p2.total).toBe(24)
    expect(p2.dimensionesConDatos).toBe(4)
  })

  it('no cuenta evidencia pendiente como puntaje y agrupa un documento por dimensión', () => {
    const pendiente = baseEv({ estado: 'Pendiente', criterioId: 'd1-diagnostico', nivelDesempeno: 4 })
    const p = calcularPuntajesCoordinador('coord1', 'Coord 1', [pendiente], RUBRICA_DEFECTO)
    expect(p.dimensiones[0].puntaje).toBeNull()
    const docs = baseEv({ id: 'a', dimension: 'D1', ref: 'file-1' })
    const docsB = baseEv({ id: 'b', dimension: 'D1', ref: 'file-1' })
    expect(documentosUnicosPorDimension([docs, docsB]).D1).toBe(1)
  })

  it('configuración por defecto suma 25 por dimensión', () => {
    const cfg = configuracionPorDefecto()
    for (const dim of cfg.rubrica) expect(dim.criterios.reduce((a, c) => a + c.peso, 0)).toBe(25)
  })
})

describe('permisos y filtros', () => {
  const filtros: FiltrosAuditoriaPedagogica = { anio: '2026-2027', mes: '', periodo: '', coordinadorId: '', teacherId: '', course: '', subject: '', modalidad: '', categoria: '', dimension: '', estado: '', usoIA: '' }
  const obs: FichaObservacion[] = [
    { id: 'o1', anio: '2026-2027', nivel: 'Secundaria', fecha: '2026-10-10', coordinadorId: 'coord1', coordinadorName: 'Coord 1', teacherId: 't1', docenteName: 'Docente 1', course: '1ro', subject: 'Matemática', modalidad: 'Presencial', tema: 'Tema', observaciones: '', fortalezas: '', aspectosMejorar: '', acuerdosIds: [], evidenciasIds: [], usaIA: false, estado: 'Completado', createdAt: '', updatedAt: '' },
    { id: 'o2', anio: '2026-2027', nivel: 'Primaria', fecha: '2026-10-10', coordinadorId: 'coord2', coordinadorName: 'Coord 2', teacherId: 't2', docenteName: 'Docente 2', course: '2do', subject: 'Lengua', modalidad: 'Virtual', tema: 'Tema 2', observaciones: '', fortalezas: '', aspectosMejorar: '', acuerdosIds: [], evidenciasIds: [], usaIA: false, estado: 'Completado', createdAt: '', updatedAt: '' },
  ]

  it('coordinador ve solo su nivel y docente solo lo suyo', () => {
    const coordScope: AlcanceRol = { todo: false, nivel: 'Secundaria', roles: ['coordinacion'] }
    expect(filtrarObservaciones(obs, filtros, '2026-2027', null, coordScope, 'coord1').map((o) => o.id)).toEqual(['o1'])
    const docenteScope: AlcanceRol = { todo: false, nivel: 'Secundaria', soloDocenteId: 't1', roles: ['docente'] }
    expect(filtrarObservaciones(obs, filtros, '2026-2027', null, docenteScope, 'x').map((o) => o.id)).toEqual(['o1'])
  })

  it('marca acuerdos vencidos y calcula indicadores sin inventar valores', () => {
    const acuerdos: AcuerdoPedagogico[] = [
      { id: 'a1', anio: '2026-2027', nivel: 'Secundaria', coordinadorId: 'coord1', coordinadorName: 'Coord 1', teacherId: 't1', docenteName: 'Docente 1', descripcion: 'Acuerdo vencido', responsable: 'Docente 1', fechaLimite: '2026-01-01', estado: 'Pendiente', seguimiento: '', evidenciasIds: [], createdAt: '', updatedAt: '' },
    ]
    const scope: AlcanceRol = { todo: true, roles: ['admin'] }
    const filtered = filtrarAcuerdos(acuerdos, filtros, '2026-2027', null, scope, 'admin', '2026-12-25')
    expect(filtered[0].estado).toBe('Vencido')
    const ind = calcularIndicadores({
      evidencias: [], planes: [], observaciones: obs, retroalimentaciones: [], acuerdos: filtered,
      planesMejora: [], calendario: [], transversales: [],
    }, [], 4)
    expect(ind.promedioGeneral).toBeNull()
    expect(ind.acuerdosVencidos).toBe(1)
    expect(ind.docentesAcompanados).toBe(2)
    expect(ind.totalDocentes).toBe(4)
  })
})
