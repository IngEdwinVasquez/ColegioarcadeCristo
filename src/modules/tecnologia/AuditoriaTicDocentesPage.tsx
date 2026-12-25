import { useEffect, useRef, useState } from 'react'
import { Button, Spinner, Tab, TabList, Text } from '@fluentui/react-components'
import { ArrowSyncRegular, DocumentPdfRegular, OpenRegular } from '@fluentui/react-icons'
import { PageHeader } from '../../components/shared/PageHeader'
import { PanelDocumentosDocentes } from './PanelDocumentosDocentes'

const DASHBOARDS = {
  Inicial: '/auditoria-tic/Dashboard_Auditoria_TIC_Inicial.html',
  Primaria: '/auditoria-tic/Dashboard_Auditoria_TIC_Primaria.html',
  Secundaria: '/auditoria-tic/Dashboard_Auditoria_TIC.html',
} as const

type Nivel = keyof typeof DASHBOARDS
type Vista = 'panel' | 'documentos' | 'graficos'

const SUBTITLES: Record<Nivel, string> = {
  Inicial: 'Trabajo de los docentes de Inicial por curso: puntajes, dimensiones, evolución mensual y cobertura por área. Datos al día de hoy.',
  Primaria: 'Trabajo de los docentes de Primaria: puntajes, dimensiones, evolución mensual y cobertura por curso/asignatura. Datos al día de hoy.',
  Secundaria: 'Trabajo de los docentes TIC de Secundaria: puntajes, dimensiones, evolución mensual y cobertura por curso/asignatura. Datos al día de hoy.',
}

interface DocItem {
  nombre: string
  pdf?: string
  docx?: string
}

interface DocGroup {
  general?: DocItem
  completa?: DocItem
  docentes: DocItem[]
}

interface DocsManifest {
  informes: DocGroup
  auditorias: DocGroup
  fichas: DocGroup
}

const SECCIONES: { key: keyof DocsManifest; titulo: string; descripcion: string }[] = [
  { key: 'informes', titulo: 'Informes de análisis docente', descripcion: 'Informe general y por docente del uso de herramientas, recursos e instrumentos tecnológicos.' },
  { key: 'auditorias', titulo: 'Auditorías de integración tecnológica', descripcion: 'Auditoría general y por docente: planificación, ejecución y resultados por periodo y mes.' },
  { key: 'fichas', titulo: 'Fichas de auditoría TIC docente', descripcion: 'Instrumento de supervisión y seguimiento de las prácticas tecnológicas por docente.' },
]

function DocRow({ item, destacado }: { item: DocItem; destacado?: boolean }) {
  return (
    <div style={{ border: '1px solid var(--borde)', borderRadius: '10px', padding: '10px 12px', background: destacado ? '#F3F7FB' : 'var(--superficie)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
      <Text weight={destacado ? 'semibold' : 'regular'}>{item.nombre}</Text>
      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
        {item.pdf && <Button size="small" appearance="secondary" icon={<DocumentPdfRegular />} as="a" href={item.pdf} target="_blank" rel="noopener noreferrer">Abrir PDF</Button>}
        {item.docx && <Button size="small" appearance="subtle" icon={<OpenRegular />} as="a" href={item.docx} target="_blank" rel="noopener noreferrer">Descargar Word</Button>}
      </div>
    </div>
  )
}

/**
 * Informe de Auditoría TIC Docentes por nivel (Inicial y Secundaria).
 * Cada nivel muestra su dashboard generado a partir del análisis de su carpeta.
 */
export function AuditoriaTicDocentesPage() {
  const frameRef = useRef<HTMLIFrameElement>(null)
  const [nivel, setNivel] = useState<Nivel>('Secundaria')
  const [vista, setVista] = useState<Vista>('graficos')
  const [docs, setDocs] = useState<DocsManifest | null>(null)
  const [docsError, setDocsError] = useState(false)
  const url = DASHBOARDS[nivel]

  useEffect(() => {
    if (vista !== 'documentos' || docs) return
    let alive = true
    fetch('/auditoria-tic/documentos.json')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('No se pudo cargar la lista'))))
      .then((data) => { if (alive) setDocs(data as DocsManifest) })
      .catch(() => { if (alive) setDocsError(true) })
    return () => { alive = false }
  }, [vista, docs])

  /** Abre, dentro del panel, la ventana de «Re-analizar carpeta» para buscar información nueva. */
  const abrirReanalisis = () => {
    try {
      const doc = frameRef.current?.contentWindow?.document
      const btn = doc?.getElementById('btnRefresh') as HTMLButtonElement | null
      btn?.click()
    } catch {
      /* mismo origen: si el panel aún no carga, se ignora */
    }
  }

  return (
    <div>
      <PageHeader
        title="Auditoría TIC Docentes"
        subtitle={vista === 'graficos'
          ? 'Información real de los documentos en Documentos Docentes: dimensiones de la práctica pedagógica (Planificación, Ejecución, Instrumentos y Resultados), docentes, categorías, asignaturas, cursos y años.'
          : vista === 'documentos'
            ? 'Documentos creados a partir del análisis de la carpeta compartida de los coordinadores, donde cada docente tiene su carpeta con los documentos de enseñanza.'
            : SUBTITLES[nivel]}
        actions={vista === 'panel' ? (
          <>
            <Button appearance="secondary" icon={<ArrowSyncRegular />} onClick={abrirReanalisis}>Re-analizar carpeta</Button>
            <Button appearance="secondary" icon={<OpenRegular />} as="a" href={url} target="_blank" rel="noopener noreferrer">Abrir en pestaña completa</Button>
          </>
        ) : undefined}
      />
      <TabList selectedValue={vista} onTabSelect={(_, d) => setVista(d.value as Vista)} style={{ marginBottom: '12px' }}>
        <Tab value="graficos">Gráficos Documentos Docentes</Tab>
        <Tab value="panel">Panel de auditoría</Tab>
        <Tab value="documentos">Documentos generados</Tab>
      </TabList>

      {vista === 'graficos' ? (
        <PanelDocumentosDocentes />
      ) : vista === 'panel' ? (
        <>
          <TabList selectedValue={nivel} onTabSelect={(_, d) => setNivel(d.value as Nivel)} style={{ marginBottom: '12px' }}>
            <Tab value="Inicial">Inicial</Tab>
            <Tab value="Primaria">Primaria</Tab>
            <Tab value="Secundaria">Secundaria</Tab>
          </TabList>
          <iframe
            key={nivel}
            ref={frameRef}
            title={`Auditoría TIC Docentes · ${nivel}`}
            src={url}
            style={{ width: '100%', height: 'calc(100vh - 250px)', minHeight: '740px', border: '1px solid var(--borde)', borderRadius: '12px', background: '#fff' }}
          />
        </>
      ) : (
        <div>
          <div style={{ background: 'linear-gradient(135deg,#EAF3FB,#F6FBFE)', border: '1px solid #CFE5F3', borderRadius: '10px', padding: '10px 12px', marginBottom: '14px', fontSize: '12.5px' }}>
            <Text size={200}>
              Estos documentos fueron creados a partir del análisis de la carpeta compartida de los coordinadores (cada docente tiene una carpeta donde sube sus documentos de enseñanza). Puedes abrirlos en PDF o descargarlos en Word.
            </Text>
          </div>
          {docsError && <Text size={200} style={{ color: 'var(--error, #B42318)' }}>No se pudo cargar la lista de documentos generados.</Text>}
          {!docs && !docsError && <Spinner label="Cargando documentos generados…" />}
          {docs && SECCIONES.map((sec) => {
            const grupo = docs[sec.key]
            if (!grupo) return null
            const principal = sec.key === 'fichas' ? grupo.completa : grupo.general
            return (
              <div key={sec.key} style={{ marginBottom: '20px' }}>
                <Text weight="semibold" size={400} block>{sec.titulo}</Text>
                <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '8px' }}>{sec.descripcion}</Text>
                {principal && <DocRow item={principal} destacado />}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))', gap: '10px', marginTop: '8px' }}>
                  {(grupo.docentes ?? []).map((d) => <DocRow key={d.nombre} item={d} />)}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
