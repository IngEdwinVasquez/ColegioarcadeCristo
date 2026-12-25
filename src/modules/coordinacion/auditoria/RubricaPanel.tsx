import { useEffect, useState } from 'react'
import { Button, Input, Text } from '@fluentui/react-components'
import type { AuditoriaCoordinacionConfig, RubricaDimension } from '../../../types/auditoriaCoordinacion'
import { DIMENSION_NOMBRE } from '../../../services/auditoriaPedagogicaRubrica'

export function RubricaPanel({
  config,
  editable,
  onSave,
}: {
  config: AuditoriaCoordinacionConfig
  editable: boolean
  onSave: (rubrica: RubricaDimension[]) => Promise<void>
}) {
  const [rubrica, setRubrica] = useState<RubricaDimension[]>(config.rubrica)
  const [busy, setBusy] = useState(false)
  useEffect(() => setRubrica(config.rubrica), [config])

  const cambiarPeso = (dimIdx: number, critIdx: number, peso: number) => {
    setRubrica((prev) => prev.map((d, di) => di !== dimIdx ? d : {
      ...d,
      criterios: d.criterios.map((c, ci) => ci !== critIdx ? c : { ...c, peso }),
    }))
  }

  const guardar = async () => {
    setBusy(true)
    try { await onSave(rubrica) } finally { setBusy(false) }
  }

  return (
    <div style={{ border: '1px solid var(--borde)', borderRadius: '12px', background: 'var(--superficie)', padding: '14px', marginBottom: '14px' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
        <div>
          <Text weight="semibold" size={500} block>Rúbrica de evaluación por dimensiones</Text>
          <Text size={200} block style={{ color: 'var(--texto-suave)' }}>
            Cada dimensión vale 25 puntos (total 100). Los criterios y pesos son configurables; una dimensión sin evidencia validada muestra “Sin datos”.
          </Text>
        </div>
        {editable && <Button appearance="primary" onClick={() => void guardar()} disabled={busy}>{busy ? 'Guardando…' : 'Guardar rúbrica'}</Button>}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))', gap: '12px', marginTop: '12px' }}>
        {rubrica.map((dim, di) => (
          <div key={dim.dimension} style={{ border: '1px solid var(--borde)', borderRadius: '10px', padding: '10px' }}>
            <Text weight="semibold" block>{DIMENSION_NOMBRE[dim.dimension]} — {dim.pesoMaximo} pts</Text>
            <Text size={100} block style={{ color: 'var(--texto-suave)', marginBottom: '6px' }}>{dim.descripcion}</Text>
            {dim.criterios.map((c, ci) => (
              <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '4px 0' }}>
                <Text size={200} style={{ flex: 1 }}>{c.nombre}</Text>
                {editable ? (
                  <Input
                    type="number"
                    value={String(c.peso)}
                    onChange={(_, d) => cambiarPeso(di, ci, Number(d.value) || 0)}
                    style={{ width: '72px' }}
                    aria-label={`Peso de ${c.nombre}`}
                  />
                ) : <Text size={200}>{c.peso} pts</Text>}
              </div>
            ))}
            <Text size={100} block style={{ color: 'var(--texto-suave)', marginTop: '4px' }}>
              Suma de pesos: {dim.criterios.reduce((a, c) => a + c.peso, 0)} / {dim.pesoMaximo}
            </Text>
          </div>
        ))}
      </div>
      <Text size={200} block style={{ marginTop: '10px' }}>
        Escala: {config.nivelesDesempeno.map((n) => `${n.nivel}=${n.nombre} (${n.porcentaje}%)`).join(' · ')}
      </Text>
    </div>
  )
}
