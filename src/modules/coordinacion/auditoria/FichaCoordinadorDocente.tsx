import { useMemo, useState } from 'react'
import { Button, Select, Text } from '@fluentui/react-components'
import { SearchRegular } from '@fluentui/react-icons'
import type { PuntajeCoordinador } from '../../../types/auditoriaCoordinacion'
import type { DatosAuditoriaPedagogica } from '../../../services/auditoriaPedagogicaIndicadores'
import { DIMENSION_NOMBRE } from '../../../services/auditoriaPedagogicaRubrica'

export function FichaCoordinadorDocente({
  datos,
  puntajes,
  onVerFuentes,
}: {
  datos: DatosAuditoriaPedagogica
  puntajes: PuntajeCoordinador[]
  onVerFuentes: (titulo: string, docsIds: string[]) => void
}) {
  const [modo, setModo] = useState<'coordinador' | 'docente'>('coordinador')
  const [seleccion, setSeleccion] = useState('')

  const coordinadores = useMemo(() => {
    const m = new Map<string, string>()
    for (const p of puntajes) m.set(p.coordinadorId, p.coordinadorName)
    for (const e of datos.evidencias) m.set(e.coordinadorId, e.coordinadorName)
    for (const o of datos.observaciones) m.set(o.coordinadorId, o.coordinadorName)
    return [...m.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'es'))
  }, [puntajes, datos.evidencias, datos.observaciones])

  const docentes = useMemo(() => {
    const m = new Map<string, string>()
    for (const o of datos.observaciones) if (o.teacherId) m.set(o.teacherId, o.docenteName)
    for (const c of datos.calendario) if (c.teacherId) m.set(c.teacherId, c.docenteName)
    for (const e of datos.evidencias) if (e.teacherId) m.set(e.teacherId, e.docenteName ?? e.teacherId)
    return [...m.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, 'es'))
  }, [datos.observaciones, datos.calendario, datos.evidencias])

  const opciones = modo === 'coordinador' ? coordinadores : docentes
  const actual = seleccion || opciones[0]?.id || ''
  const puntaje = modo === 'coordinador' ? puntajes.find((p) => p.coordinadorId === actual) : undefined
  const historial = useMemo(() => {
    if (!actual) return []
    if (modo === 'coordinador') {
      return [
        ...datos.observaciones.filter((o) => o.coordinadorId === actual).map((o) => ({ id: o.id, fecha: o.fecha, tipo: 'Observación', titulo: `${o.docenteName} · ${o.tema}`, detalle: `${o.course} · ${o.subject} · ${o.estado}` })),
        ...datos.planes.filter((p) => p.coordinadorId === actual).map((p) => ({ id: p.id, fecha: p.fechaInicio, tipo: 'Plan de acompañamiento', titulo: p.objetivos.slice(0, 90), detalle: `${p.periodo} · ${p.mes} · ${p.estado}` })),
        ...datos.evidencias.filter((e) => e.coordinadorId === actual).map((e) => ({ id: e.id, fecha: (e.updatedAt || e.createdAt).slice(0, 10), tipo: 'Evidencia', titulo: `${e.fileName} · ${e.dimension}`, detalle: `${e.categoria} · ${e.estado}` })),
        ...datos.transversales.filter((t) => t.coordinadorId === actual).map((t) => ({ id: t.id, fecha: t.fecha, tipo: 'Transversal / autoevaluación', titulo: t.tipo, detalle: t.descripcion.slice(0, 100) })),
      ].sort((a, b) => b.fecha.localeCompare(a.fecha))
    }
    return [
      ...datos.observaciones.filter((o) => o.teacherId === actual).map((o) => ({ id: o.id, fecha: o.fecha, tipo: 'Observación', titulo: o.tema, detalle: `${o.coordinadorName} · ${o.course} · ${o.subject}` })),
      ...datos.retroalimentaciones.filter((r) => r.teacherId === actual).map((r) => ({ id: r.id, fecha: r.fechaEntrega, tipo: 'Retroalimentación', titulo: r.contenido.slice(0, 90), detalle: `${r.coordinadorName} · ${r.aTiempo ? 'a tiempo' : 'fuera de tiempo'}` })),
      ...datos.acuerdos.filter((a) => a.teacherId === actual).map((a) => ({ id: a.id, fecha: a.fechaLimite, tipo: 'Acuerdo', titulo: a.descripcion.slice(0, 90), detalle: `${a.estado} · responsable: ${a.responsable}` })),
      ...datos.evidencias.filter((e) => e.teacherId === actual).map((e) => ({ id: e.id, fecha: (e.updatedAt || e.createdAt).slice(0, 10), tipo: 'Evidencia', titulo: e.fileName, detalle: `${e.dimension} · ${e.categoria}` })),
    ].sort((a, b) => b.fecha.localeCompare(a.fecha))
  }, [actual, modo, datos])

  const evidenciaIds = useMemo(() => {
    if (!actual) return []
    if (modo === 'coordinador') return datos.evidencias.filter((e) => e.coordinadorId === actual).map((e) => e.id)
    return datos.evidencias.filter((e) => e.teacherId === actual).map((e) => e.id)
  }, [actual, modo, datos.evidencias])

  const nombreActual = opciones.find((o) => o.id === actual)?.name ?? ''

  return (
    <div style={{ border: '1px solid var(--borde)', borderRadius: '12px', background: 'var(--superficie)', padding: '14px', marginBottom: '14px' }}>
      <Text weight="semibold" size={400} block>Ficha por coordinador y por docente</Text>
      <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '8px' }}>
        Selecciona un coordinador o un docente para ver su historial de acompañamiento, puntajes y fuentes de evidencia.
      </Text>
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '10px' }}>
        <Select value={modo} onChange={(_, d) => { setModo(d.value as 'coordinador' | 'docente'); setSeleccion('') }} style={{ minWidth: '160px' }}>
          <option value="coordinador">Por coordinador</option>
          <option value="docente">Por docente</option>
        </Select>
        <Select value={actual} onChange={(_, d) => setSeleccion(d.value)} style={{ minWidth: '240px' }}>
          {opciones.length === 0 && <option value="">Sin datos</option>}
          {opciones.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </Select>
        <Button size="small" appearance="secondary" icon={<SearchRegular />} onClick={() => onVerFuentes(`Ficha de ${nombreActual || 'seleccionado'}`, evidenciaIds)} disabled={!actual}>
          Ver fuentes
        </Button>
      </div>
      {modo === 'coordinador' && actual && (
        <div style={{ marginBottom: '10px' }}>
          {!puntaje ? <Text size={200}>Sin datos de puntaje para este coordinador.</Text> : (
            <>
              <Text weight="semibold" size={400} block>Puntaje total: {puntaje.total == null ? 'Sin datos' : `${puntaje.total}/100`}</Text>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '6px' }}>
                {puntaje.dimensiones.map((d) => (
                  <span key={d.dimension} style={{ background: '#F3F7FB', border: '1px solid var(--borde)', borderRadius: '8px', padding: '6px 10px', fontSize: '12px' }}>
                    <strong>{DIMENSION_NOMBRE[d.dimension]}:</strong> {d.puntaje == null ? 'Sin datos' : `${d.puntaje}/25`}
                  </span>
                ))}
              </div>
            </>
          )}
        </div>
      )}
      {historial.length === 0 ? <Text size={200} style={{ color: 'var(--texto-suave)' }}>Sin datos de historial para los filtros seleccionados.</Text> : (
        <div style={{ display: 'grid', gap: '6px' }}>
          {historial.slice(0, 12).map((h) => (
            <div key={`${h.tipo}-${h.id}`} style={{ border: '1px solid var(--borde)', borderRadius: '8px', padding: '8px 10px' }}>
              <Text size={100} block style={{ color: 'var(--texto-suave)' }}>{h.fecha || 'Sin fecha'} · {h.tipo}</Text>
              <Text size={200} weight="semibold" block>{h.titulo || 'Sin descripción'}</Text>
              <Text size={100} block style={{ color: 'var(--texto-suave)' }}>{h.detalle}</Text>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
