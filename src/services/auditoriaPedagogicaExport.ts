import { jsPDF } from 'jspdf'
import * as XLSX from 'xlsx'
import type { EvidenciaPedagogica, PuntajeCoordinador } from '../types/auditoriaCoordinacion'
import type { IndicadoresAuditoriaPedagogica } from './auditoriaPedagogicaIndicadores'

export interface ResumenExportacion {
  titulo: string
  nivel: string
  anio: string
  indicadores: IndicadoresAuditoriaPedagogica
  puntajes: PuntajeCoordinador[]
  evidencias: EvidenciaPedagogica[]
}

export function exportarAuditoriaPedagogicaPDF(data: ResumenExportacion): void {
  const doc = new jsPDF({ unit: 'pt', format: 'letter' })
  const margin = 36
  let y = 42
  const line = (text: string, fontSize = 10, bold = false) => {
    doc.setFontSize(fontSize)
    doc.setFont('helvetica', bold ? 'bold' : 'normal')
    const lines = doc.splitTextToSize(text, 540)
    for (const l of lines) {
      if (y > 750) { doc.addPage(); y = 42 }
      doc.text(l, margin, y)
      y += fontSize + 4
    }
  }
  line('Auditoría de Coordinación Pedagógica', 16, true)
  line(`${data.titulo} · Nivel ${data.nivel} · Año escolar ${data.anio}`, 10)
  y += 6
  line('Promedio general', 12, true)
  line(data.indicadores.promedioGeneral == null ? 'Sin datos' : `${data.indicadores.promedioGeneral}/100`)
  line(`Documentos: ${data.indicadores.documentos} · Coordinadores con evidencias: ${data.indicadores.coordinadoresConEvidencias}`)
  line(`Docentes acompañados / total: ${data.indicadores.docentesAcompanados} / ${data.indicadores.totalDocentes}`)
  line(`Observaciones realizadas / programadas: ${data.indicadores.observacionesRealizadas} / ${data.indicadores.observacionesProgramadas}`)
  line(`Retroalimentaciones a tiempo: ${data.indicadores.retroalimentacionesATiempo} / ${data.indicadores.retroalimentacionesTotal}`)
  line(`Acuerdos: ${data.indicadores.acuerdosCumplidos} cumplidos · ${data.indicadores.acuerdosPendientes} pendientes · ${data.indicadores.acuerdosVencidos} vencidos`)
  line(`Cursos cubiertos: ${data.indicadores.cursosCubiertos} · Asignaturas cubiertas: ${data.indicadores.asignaturasCubiertas}`)
  y += 8
  line('Puntajes por coordinador', 12, true)
  for (const p of data.puntajes) {
    const dims = p.dimensiones.map((d) => `${d.dimension}: ${d.puntaje == null ? 'Sin datos' : d.puntaje}`).join(' · ')
    line(`${p.coordinadorName}: ${p.total == null ? 'Sin datos' : `${p.total}/100`} (${dims})`)
  }
  y += 8
  line('Fuentes de evidencias', 12, true)
  for (const e of data.evidencias) {
    const frags = e.fragmentos.map((f) => `Pág. ${f.pagina ?? '—'}: ${f.texto.slice(0, 160)}`).join(' | ')
    line(`${e.coordinadorName} · ${e.dimension} · ${e.categoria} · ${e.fileName} · ${e.estado}. ${frags || 'Sin fragmento textual'}`)
  }
  doc.save(`Auditoria_Coordinacion_${data.nivel}_${data.anio}.pdf`)
}

export function exportarAuditoriaPedagogicaExcel(data: ResumenExportacion): void {
  const wb = XLSX.utils.book_new()
  const indicadores = [
    ['Indicador', 'Valor'],
    ['Promedio general', data.indicadores.promedioGeneral ?? 'Sin datos'],
    ['D1 Planificación', data.indicadores.promedioPorDimension.D1 ?? 'Sin datos'],
    ['D2 Acompañamiento', data.indicadores.promedioPorDimension.D2 ?? 'Sin datos'],
    ['D3 Currículo y evaluación', data.indicadores.promedioPorDimension.D3 ?? 'Sin datos'],
    ['D4 Mejora y resultados', data.indicadores.promedioPorDimension.D4 ?? 'Sin datos'],
    ['Documentos', data.indicadores.documentos],
    ['Coordinadores con evidencias', data.indicadores.coordinadoresConEvidencias],
    ['Docentes acompañados / total', `${data.indicadores.docentesAcompanados} / ${data.indicadores.totalDocentes}`],
    ['Observaciones realizadas / programadas', `${data.indicadores.observacionesRealizadas} / ${data.indicadores.observacionesProgramadas}`],
    ['Retroalimentaciones a tiempo / total', `${data.indicadores.retroalimentacionesATiempo} / ${data.indicadores.retroalimentacionesTotal}`],
    ['Acuerdos cumplidos', data.indicadores.acuerdosCumplidos],
    ['Acuerdos pendientes', data.indicadores.acuerdosPendientes],
    ['Acuerdos vencidos', data.indicadores.acuerdosVencidos],
    ['Cursos cubiertos', data.indicadores.cursosCubiertos],
    ['Asignaturas cubiertas', data.indicadores.asignaturasCubiertas],
  ]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(indicadores), 'Indicadores')

  const puntajes = [
    ['Coordinador', 'Total /100', 'D1 /25', 'D2 /25', 'D3 /25', 'D4 /25', 'Dimensiones con datos'],
    ...data.puntajes.map((p) => [
      p.coordinadorName,
      p.total ?? 'Sin datos',
      ...p.dimensiones.map((d) => d.puntaje ?? 'Sin datos'),
      `${p.dimensionesConDatos}/4`,
    ]),
  ]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(puntajes), 'Puntajes')

  const evidencias = [
    ['Coordinador', 'Docente', 'Nivel', 'Curso', 'Asignatura', 'Modalidad', 'Categoría', 'Dimensión', 'Fase', 'Estado', 'Usa IA', 'Archivo', 'Fecha creación', 'Fecha modificación', 'Fragmentos', 'Enlace'],
    ...data.evidencias.map((e) => [
      e.coordinadorName,
      e.docenteName ?? '',
      e.nivel,
      e.course ?? '',
      e.subject ?? '',
      e.modalidad ?? '',
      e.categoria,
      e.dimension,
      e.fase,
      e.estado,
      e.usaIA ? 'Sí' : 'No',
      e.fileName,
      e.createdAt,
      e.updatedAt,
      e.fragmentos.map((f) => `Pág. ${f.pagina ?? '—'}: ${f.texto}`).join(' | '),
      e.webUrl ?? '',
    ]),
  ]
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(evidencias), 'Evidencias')
  XLSX.writeFile(wb, `Auditoria_Coordinacion_${data.nivel}_${data.anio}.xlsx`)
}
