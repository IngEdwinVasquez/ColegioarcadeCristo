import { Button, Text } from '@fluentui/react-components'
import { ModalForm } from '../shared/ModalForm'

export interface FuenteAuditoriaItem {
  id: string
  documento: string
  ubicacion: string
  carpeta: string
  fecha: string
  etiquetas: string
  texto: string
  webUrl?: string
}

interface Props {
  open: boolean
  onClose: () => void
  title: string
  descripcion?: string
  fuentes: FuenteAuditoriaItem[]
}

export function AuditoriaFuentesModal({ open, onClose, title, descripcion, fuentes }: Props) {
  return (
    <ModalForm
      open={open}
      onOpenChange={(o) => { if (!o) onClose() }}
      title={`Fuentes: ${title}`}
      subtitle={`${descripcion ?? ''} ${fuentes.length} fragmento(s) citado(s).`}
      width={920}
      actions={<Button appearance="primary" onClick={onClose}>Cerrar</Button>}
    >
      <div style={{ maxHeight: '65vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {fuentes.length === 0 && (
          <Text size={200} style={{ color: 'var(--texto-suave)' }}>Sin datos: no hay fuentes registradas para los filtros seleccionados.</Text>
        )}
        {fuentes.map((f, idx) => (
          <div key={f.id} style={{ border: '1px solid var(--borde)', borderRadius: '10px', padding: '10px 12px', background: 'var(--superficie)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              <Text weight="semibold" size={200}>Fragmento #{idx + 1} · {f.ubicacion}</Text>
              {f.webUrl && <Button size="small" appearance="secondary" as="a" href={f.webUrl} target="_blank" rel="noopener noreferrer">Abrir documento</Button>}
            </div>
            <Text size={100} block style={{ color: 'var(--texto-suave)', marginTop: '2px' }}>{f.documento} · {f.carpeta}</Text>
            <Text size={100} block style={{ color: 'var(--texto-suave)' }}>{f.fecha}</Text>
            <Text size={100} block style={{ color: 'var(--texto-suave)', marginBottom: '6px' }}>{f.etiquetas}</Text>
            <Text size={200} block style={{ whiteSpace: 'pre-wrap' }}>{f.texto}</Text>
          </div>
        ))}
      </div>
    </ModalForm>
  )
}
