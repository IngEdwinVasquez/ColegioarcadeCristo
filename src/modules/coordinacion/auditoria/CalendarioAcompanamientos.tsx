import { useMemo } from 'react'
import { Text } from '@fluentui/react-components'
import type { AcompanamientoProgramado, FichaObservacion, NivelPedagogico } from '../../../types/auditoriaCoordinacion'

interface EventoCalendario {
  id: string
  fecha: string
  hora?: string
  titulo: string
  detalle: string
  estado: string
}

export function CalendarioAcompanamientos({
  mes,
  calendario,
  observaciones,
  nivel,
}: {
  mes: string
  calendario: AcompanamientoProgramado[]
  observaciones: FichaObservacion[]
  nivel: NivelPedagogico
}) {
  const base = mes && /^\d{4}-\d{2}$/.test(mes) ? new Date(`${mes}-01T12:00:00`) : new Date()
  const anio = base.getFullYear()
  const mesIdx = base.getMonth()
  const eventos = useMemo<EventoCalendario[]>(() => {
    const arr: EventoCalendario[] = []
    for (const c of calendario) {
      if (c.nivel !== nivel) continue
      arr.push({
        id: `cal-${c.id}`, fecha: c.fecha, hora: c.hora,
        titulo: `${c.tipo} · ${c.docenteName || 'Docente'}`,
        detalle: `${c.course || '—'} · ${c.subject || '—'} · ${c.modalidad} · ${c.coordinadorName}`,
        estado: c.estado,
      })
    }
    for (const o of observaciones) {
      if (o.nivel !== nivel) continue
      arr.push({
        id: `obs-${o.id}`, fecha: o.fecha,
        titulo: `Observación de clase · ${o.docenteName}`,
        detalle: `${o.course || '—'} · ${o.subject || '—'} · ${o.modalidad} · ${o.coordinadorName}`,
        estado: o.estado,
      })
    }
    return arr.sort((a, b) => `${a.fecha} ${a.hora ?? ''}`.localeCompare(`${b.fecha} ${b.hora ?? ''}`))
  }, [calendario, observaciones, nivel])

  const dias = useMemo(() => {
    const first = new Date(anio, mesIdx, 1)
    const start = new Date(anio, mesIdx, 1 - first.getDay())
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(start)
      d.setDate(start.getDate() + i)
      const iso = d.toISOString().slice(0, 10)
      return {
        iso,
        dia: d.getDate(),
        enMes: d.getMonth() === mesIdx,
        eventos: eventos.filter((e) => e.fecha.slice(0, 10) === iso),
      }
    })
  }, [anio, mesIdx, eventos])

  const nombreMes = base.toLocaleDateString('es-DO', { month: 'long', year: 'numeric' })

  return (
    <div style={{ border: '1px solid var(--borde)', borderRadius: '12px', background: 'var(--superficie)', padding: '14px', marginBottom: '14px' }}>
      <Text weight="semibold" size={400} block>Calendario de acompañamientos</Text>
      <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '8px' }}>
        Acompañamientos programados y observaciones realizadas en {nombreMes} ({eventos.length} evento(s) en el nivel).
      </Text>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(80px, 1fr))', gap: '4px', fontSize: '12px' }}>
        {['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'].map((d) => (
          <div key={d} style={{ fontWeight: 700, textAlign: 'center', padding: '4px', color: 'var(--texto-suave)' }}>{d}</div>
        ))}
        {dias.map((d) => (
          <div key={d.iso} style={{ minHeight: '76px', border: '1px solid var(--borde)', borderRadius: '6px', padding: '4px', background: d.enMes ? '#fff' : '#F8FAFC', opacity: d.enMes ? 1 : 0.55 }}>
            <Text size={100} block style={{ fontWeight: 600 }}>{d.dia}</Text>
            {d.eventos.slice(0, 3).map((e) => (
              <div key={e.id} title={`${e.titulo} · ${e.detalle} · ${e.estado}`} style={{ marginTop: '2px', padding: '2px 4px', borderRadius: '4px', background: e.estado === 'Realizado' ? '#E8F5EE' : e.estado === 'Cancelado' ? '#FDECEC' : '#EAF3FB', fontSize: '10px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {e.hora ? `${e.hora} ` : ''}{e.titulo}
              </div>
            ))}
            {d.eventos.length > 3 && <Text size={100} block style={{ color: 'var(--texto-suave)' }}>+{d.eventos.length - 3} más</Text>}
          </div>
        ))}
      </div>
      <Text size={100} block style={{ color: 'var(--texto-suave)', marginTop: '8px' }}>
        Leyenda: azul = programado; verde = realizado; rojo = cancelado. Pasa el cursor sobre un evento para ver docente, curso, asignatura y coordinador.
      </Text>
    </div>
  )
}
