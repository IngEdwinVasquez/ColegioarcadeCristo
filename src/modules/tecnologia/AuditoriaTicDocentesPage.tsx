import { useRef, useState } from 'react'
import { Button, Tab, TabList } from '@fluentui/react-components'
import { ArrowSyncRegular, OpenRegular } from '@fluentui/react-icons'
import { PageHeader } from '../../components/shared/PageHeader'
import { PanelDocumentosDocentes } from './PanelDocumentosDocentes'

const DASHBOARDS = {
  Inicial: '/auditoria-tic/Dashboard_Auditoria_TIC_Inicial.html',
  Primaria: '/auditoria-tic/Dashboard_Auditoria_TIC_Primaria.html',
  Secundaria: '/auditoria-tic/Dashboard_Auditoria_TIC.html',
} as const

type Nivel = keyof typeof DASHBOARDS
type Vista = 'graficos' | 'panel'

const NIVELES: Nivel[] = ['Inicial', 'Primaria', 'Secundaria']

const SUBTITLES: Record<Vista, string> = {
  graficos: 'Gráficos e información calculados en tiempo real desde los documentos existentes en Documentos Docentes.',
  panel: 'Gráficos originales del portal de Auditoría TIC Docentes: ranking por docente, dimensiones, evolución mensual y cobertura por curso/asignatura.',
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

/** Panel de auditoría: gráficos de Documentos Docentes y dashboard original del portal. */
export function AuditoriaTicDocentesPage() {
  const frameRef = useRef<HTMLIFrameElement>(null)
  const [nivel, setNivel] = useState<Nivel>('Secundaria')
  const [vista, setVista] = useState<Vista>('graficos')
  const url = DASHBOARDS[nivel]

  const abrirReanalisis = () => {
    try {
      const doc = frameRef.current?.contentWindow?.document
      const btn = doc?.getElementById('btnRefresh') as HTMLButtonElement | null
      btn?.click()
    } catch {
      /* mismo origen: si el panel aún no carga, se ignora */
    }
  }

  const actualizar = () => { void recargarUltimaVersion() }

  return (
    <div>
      <PageHeader
        title="Auditoría TIC Docentes"
        subtitle={vista === 'graficos' ? `${SUBTITLES.graficos} Nivel ${nivel}.` : `${SUBTITLES.panel} Nivel ${nivel}.`}
        actions={vista === 'panel' ? (
          <>
            <Button appearance="secondary" icon={<ArrowSyncRegular />} onClick={abrirReanalisis}>Re-analizar carpeta</Button>
            <Button appearance="secondary" icon={<OpenRegular />} as="a" href={url} target="_blank" rel="noopener noreferrer">Abrir en pestaña completa</Button>
          </>
        ) : (
          <Button appearance="secondary" icon={<ArrowSyncRegular />} onClick={actualizar}>Actualizar</Button>
        )}
      />
      <TabList selectedValue={vista} onTabSelect={(_, d) => setVista(d.value as Vista)} style={{ marginBottom: '12px' }}>
        <Tab value="graficos">Gráficos Documentos Docentes</Tab>
        <Tab value="panel">Panel de auditoría</Tab>
      </TabList>
      <TabList selectedValue={nivel} onTabSelect={(_, d) => setNivel(d.value as Nivel)} style={{ marginBottom: '12px' }}>
        {NIVELES.map((n) => <Tab key={n} value={n}>{n}</Tab>)}
      </TabList>
      {vista === 'graficos' ? (
        <PanelDocumentosDocentes embeddedLevel={nivel} />
      ) : (
        <iframe
          key={nivel}
          ref={frameRef}
          title={`Auditoría TIC Docentes · ${nivel}`}
          src={url}
          style={{ width: '100%', height: 'calc(100vh - 280px)', minHeight: '740px', border: '1px solid var(--borde)', borderRadius: '12px', background: '#fff' }}
        />
      )}
    </div>
  )
}
