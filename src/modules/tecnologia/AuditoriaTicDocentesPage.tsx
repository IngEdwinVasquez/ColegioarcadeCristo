import { useState } from 'react'
import { Tab, TabList } from '@fluentui/react-components'
import { PageHeader } from '../../components/shared/PageHeader'
import { PanelDocumentosDocentes } from './PanelDocumentosDocentes'

const NIVELES = ['Inicial', 'Primaria', 'Secundaria'] as const
type Nivel = (typeof NIVELES)[number]

const SUBTITLES: Record<Nivel, string> = {
  Inicial: 'Gráficos e información de los documentos de los docentes de Inicial, calculados en tiempo real desde Documentos Docentes.',
  Primaria: 'Gráficos e información de los documentos de los docentes de Primaria, calculados en tiempo real desde Documentos Docentes.',
  Secundaria: 'Gráficos e información de los documentos de los docentes de Secundaria, calculados en tiempo real desde Documentos Docentes.',
}

/** Panel de auditoría: gráficos calculados a partir de los documentos existentes en Documentos Docentes. */
export function AuditoriaTicDocentesPage() {
  const [nivel, setNivel] = useState<Nivel>('Secundaria')

  return (
    <div>
      <PageHeader title="Auditoría TIC Docentes" subtitle={SUBTITLES[nivel]} />
      <TabList selectedValue={nivel} onTabSelect={(_, d) => setNivel(d.value as Nivel)} style={{ marginBottom: '12px' }}>
        {NIVELES.map((n) => <Tab key={n} value={n}>{n}</Tab>)}
      </TabList>
      <PanelDocumentosDocentes embeddedLevel={nivel} />
    </div>
  )
}
