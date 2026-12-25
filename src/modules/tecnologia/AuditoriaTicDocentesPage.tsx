import { useState } from 'react'
import { Button, Tab, TabList } from '@fluentui/react-components'
import { ArrowSyncRegular } from '@fluentui/react-icons'
import { PageHeader } from '../../components/shared/PageHeader'
import { PanelDocumentosDocentes } from './PanelDocumentosDocentes'

const NIVELES = ['Inicial', 'Primaria', 'Secundaria'] as const
type Nivel = (typeof NIVELES)[number]

const SUBTITLES: Record<Nivel, string> = {
  Inicial: 'Ranking, dimensiones, evolución mensual, cobertura y detalle por docente de Inicial, calculados con los documentos existentes en Documentos Docentes.',
  Primaria: 'Ranking, dimensiones, evolución mensual, cobertura y detalle por docente de Primaria, calculados con los documentos existentes en Documentos Docentes.',
  Secundaria: 'Ranking, dimensiones, evolución mensual, cobertura y detalle por docente de Secundaria, calculados con los documentos existentes en Documentos Docentes.',
}

async function recargarUltimaVersion(): Promise<void> {
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations()
      await Promise.all(regs.map((r) => r.unregister()))
    }
    if ('caches' in window) {
      const keys = await window.caches.keys()
      await Promise.all(keys.map((k) => window.caches.delete(k)))
    }
  } catch {
    /* sin service worker o sin caché */
  }
  const url = `${window.location.pathname}?v=${Date.now()}${window.location.hash}`
  window.location.replace(url)
}

/** Panel de auditoría con todos los gráficos y el diseño original, usando los datos de Documentos Docentes. */
export function AuditoriaTicDocentesPage() {
  const [nivel, setNivel] = useState<Nivel>('Secundaria')

  return (
    <div>
      <PageHeader
        title="Auditoría TIC Docentes"
        subtitle={SUBTITLES[nivel]}
        actions={<Button appearance="secondary" icon={<ArrowSyncRegular />} onClick={() => void recargarUltimaVersion()}>Actualizar</Button>}
      />
      <TabList selectedValue={nivel} onTabSelect={(_, d) => setNivel(d.value as Nivel)} style={{ marginBottom: '12px' }}>
        {NIVELES.map((n) => <Tab key={n} value={n}>{n}</Tab>)}
      </TabList>
      <PanelDocumentosDocentes embeddedLevel={nivel} />
    </div>
  )
}
