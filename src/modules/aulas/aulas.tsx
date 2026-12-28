import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Button, Card, Dialog, DialogActions, DialogBody, DialogContent, DialogSurface, DialogTitle,
  Input, Select, Spinner, Tab, TabList, Text, Textarea, useToastController, makeStyles, tokens,
  Badge, Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow,
} from '@fluentui/react-components'
import {
  VideoRegular, ArrowRightRegular, ImageRegular, AddRegular, DeleteRegular, BookOpenRegular, ArrowUploadRegular, SparkleRegular, ArrowDownloadRegular, CheckmarkCircleRegular, EditRegular, PeopleTeamRegular, CalendarTodayRegular,
} from '@fluentui/react-icons'
import { PageHeader } from '../../components/shared/PageHeader'
import { EmptyStateView } from '../../components/shared/EmptyStateView'
import { ModalForm } from '../../components/shared/ModalForm'
import { FormField, FieldRow } from '../../components/shared/form'
import { useApp } from '../../context/useApp'
import { dataService } from '../../services/dataService'
import { normalizarCursos } from '../../services/courseNormalize'
import { PaseListaModal } from './PaseListaModal'
import { HistorialAsistenciaModal } from './HistorialAsistenciaModal'
import { NuevoEstudianteModal } from '../administrativo/NuevoEstudianteModal'
import { DocumentosMinerdPage } from '../academico/DocumentosMinerdPage'
import { DocumentosDocentesPage } from '../academico/DocumentosDocentesPage'
import { CargaHorariaPage } from '../administrativo/CargaHorariaPage'
import { useCollection } from '../../hooks/useCollection'
import { cursoNombre, nivelShort, ordenarCursos, asignaturaDe, isRealSubject, gradoDe, seccionDe, esGradoValido, GRADOS, SECCIONES, INICIAL_GRADOS, cicloFromGrade } from '../../utils/academic'
import { createClassTeam, listTenantTeams, resolveTeamUrl } from '../../services/teamsEdu'
import { graphErrorMessage } from '../../services/graph'
import { uploadFile, uploadAndShare, downloadFileAsDataUrl, listFilesInFolder } from '../../services/onedrive'
import { renderPdfFirstPageToBlob, extractPdfText } from '../../services/pdf'
import { htmlToPdfBlob, downloadPlanPdf } from '../../services/planPdf'
import { aiChat } from '../../services/ai'
import { genId } from '../../utils/helpers'
import type { AsignaturaLog, Enrollment, EnrollmentLogEntry, GradeRegister, GradeSection, RegistroStudent, SubjectPlan, TeacherAssignment } from '../../types'

export const AULA_IMAGENES = [
  '/aulas/aula1.svg', '/aulas/aula2.svg', '/aulas/aula3.svg',
  '/aulas/aula4.svg', '/aulas/aula5.svg', '/aulas/aula6.svg',
]

export interface Aula {
  curso: string
  level: string
  nivel: string
  grado: string
  section: string
  imageUrl?: string
  imageRef?: string
  records: GradeSection[]
}

const hash = (s: string) => [...s].reduce((acc, c) => (acc * 31 + c.charCodeAt(0)) >>> 0, 7)
export const aulaImage = (aula: Aula) => aula.imageUrl || AULA_IMAGENES[hash(aula.curso) % AULA_IMAGENES.length]

// Caché en memoria: id de imagen en OneDrive → data URL (para renderizar en <img>).
const imgCache = new Map<string, string>()

/** Componente que resuelve y muestra la imagen del aula (subida o preset). */
export function AulaImg({ aula, className, style, alt }: { aula: Aula; className?: string; style?: CSSProperties; alt?: string }) {
  const [src, setSrc] = useState<string>(() => aula.imageUrl || (aula.imageRef ? imgCache.get(aula.imageRef) : '') || aulaImage(aula))
  useEffect(() => {
    if (aula.imageUrl) { setSrc(aula.imageUrl); return }
    const ref = aula.imageRef
    if (!ref) { setSrc(aulaImage(aula)); return }
    const cached = imgCache.get(ref)
    if (cached) { setSrc(cached); return }
    let alive = true
    downloadFileAsDataUrl(ref).then((data) => { imgCache.set(ref, data); if (alive) setSrc(data) }).catch(() => { if (alive) setSrc(aulaImage(aula)) })
    return () => { alive = false }
  }, [aula])
  return <img className={className} style={style} src={src} alt={alt ?? aula.curso} />
}

/** Agrupa los registros de Gestión académica en aulas (un aula por curso). */
export function aulasFromGrades(grades: GradeSection[]): Aula[] {
  const map = new Map<string, Aula>()
  for (const g of grades) {
    if (!isRealSubject(asignaturaDe(g))) continue
    if (!esGradoValido(g)) continue
    const curso = cursoNombre(g)
    if (!curso) continue
    let a = map.get(curso)
    if (!a) {
      a = { curso, level: g.level, nivel: nivelShort(g.level), grado: gradoDe(g), section: seccionDe(g), records: [], imageUrl: undefined }
      map.set(curso, a)
    }
    a.records.push(g)
    if (!a.imageUrl && g.imageUrl) a.imageUrl = g.imageUrl
    if (!a.imageRef && g.imageRef) a.imageRef = g.imageRef
  }
  return ordenarCursos([...map.values()].map((a) => a.records[0])).map((g) => map.get(cursoNombre(g))!).filter(Boolean)
}

/** Id del catálogo de asignaturas correspondiente a un registro del curso. */
export const subjectIdOf = (record: GradeSection, subjects: { id: string; name: string }[]): string => {
  const name = asignaturaDe(record).trim().toLowerCase()
  return subjects.find((s) => s.name.trim().toLowerCase() === name)?.id ?? asignaturaDe(record)
}

/** Busca el archivo de una planificación antigua por su nombre en la carpeta. */
async function resolverRefPlan(titulo: string): Promise<string | null> {
  try {
    const base = titulo.replace(/[^\w.-]+/g, '_').toLowerCase()
    const files = await listFilesInFolder('Planificaciones')
    const f = files.find((x) => x.name.toLowerCase() === `${base}.html`) ?? files.find((x) => x.name.toLowerCase().replace(/\.[^.]+$/, '') === base)
    return f?.id ?? null
  } catch {
    return null
  }
}

/** Guarda la imagen en todos los registros del curso (url o referencia de OneDrive). */
async function guardarImagenCurso(records: GradeSection[], patch: { imageUrl?: string; imageRef?: string }) {
  for (const r of records) {
    const next: GradeSection = { ...r, ...patch }
    if (patch.imageUrl) next.imageRef = undefined
    if (patch.imageRef) next.imageUrl = undefined
    await dataService.saveGrade(next)
  }
}

const PREVIEW_STYLE: CSSProperties = { width: '100%', height: '360px', border: '1px solid var(--borde)', borderRadius: '10px', background: '#fff' }

/** Palabras y artefactos que se ignoran al comparar nombres de asignaturas. */
const STOP_ASIGNATURA = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'y', 'e', 'o', 'u', 'sec', 'seccion', 'grado', 'nivel', 'evangelico', 'evangelica', 'integral', 'religiosa', 'humana', 'para', 'con', 'en', 'al', 'on', 'b', 'basica'])

/** Equivalencias entre nombres que designan la misma asignatura. */
const SINONIMOS_ASIGNATURA: Record<string, string> = {
  english: 'ingles',
  ingles: 'ingles',
  'educacion artistica': 'educacion artistica',
  'artistica': 'educacion artistica',
}

/** Normaliza el nombre de una asignatura para detectar duplicados aunque cambien mayúsculas, acentos o palabras sobrantes. */
export function normAsignatura(nombre: string): string {
  const limpio = (nombre ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
  const tokens = limpio.split(/\s+/).filter((t) => t.length > 1 && !STOP_ASIGNATURA.has(t))
  const base = tokens.join(' ')
  return SINONIMOS_ASIGNATURA[base] ?? base
}

const useStyles = makeStyles({
  grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))', gap: '18px' },
  card: { padding: 0, overflow: 'hidden', cursor: 'pointer', display: 'flex', flexDirection: 'column', transition: 'transform .2s ease, box-shadow .2s ease', ':hover': { transform: 'translateY(-4px)', boxShadow: '0 12px 28px rgba(0,130,173,0.18)' } },
  img: { width: '100%', height: '140px', objectFit: 'cover', display: 'block', background: tokens.colorNeutralBackground3 },
  body: { padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '8px' },
  imgWrap: { position: 'relative' },
  imgBtn: { position: 'absolute', top: '8px', right: '8px' },
  chips: { display: 'flex', gap: '6px', flexWrap: 'wrap' },
  chip: { padding: '3px 10px', borderRadius: '999px', background: 'rgba(0,130,173,0.10)', color: '#0082AD', fontSize: '12px', fontWeight: 600 },
  link: { display: 'flex', alignItems: 'center', gap: '6px', color: '#0082AD', fontWeight: 700, fontSize: '13px' },
  subjGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 260px), 1fr))', gap: '14px' },
  subjCard: { padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' },
  actions: { display: 'flex', gap: '8px', flexWrap: 'wrap' },
  preset: { border: '2px solid transparent', borderRadius: '10px', padding: 0, cursor: 'pointer', overflow: 'hidden', background: 'none' },
})

/** Selector de imagen del aula (presets + URL). */
function AulaImagenModal({ aula, open, onClose, onSaved }: { aula: Aula | null; open: boolean; onClose: () => void; onSaved: () => void }) {
  const styles = useStyles()
  const toaster = useToastController()
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  if (!aula) return null
  const aplicar = async (patch: { imageUrl?: string; imageRef?: string }, mensaje: string) => {
    setBusy(true)
    try {
      await guardarImagenCurso(aula.records, patch)
      onSaved()
      toaster.dispatchToast(mensaje, { intent: 'success' })
      onClose()
    } catch (e) {
      toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' })
    } finally {
      setBusy(false)
    }
  }
  const subir = async (file: File | undefined) => {
    if (!file) return
    setBusy(true)
    try {
      const ref = await uploadFile('Aulas', file.name, file)
      try { imgCache.set(ref.id, await downloadFileAsDataUrl(ref.id)) } catch { /* se resolverá al mostrar */ }
      await guardarImagenCurso(aula.records, { imageRef: ref.id })
      onSaved()
      toaster.dispatchToast('Imagen subida y asignada al aula.', { intent: 'success' })
      onClose()
    } catch (e) {
      toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' })
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }
  return (
    <Dialog open={open} onOpenChange={(_, d) => { if (!d.open) onClose() }}>
      <DialogSurface style={{ maxWidth: 720 }}>
        <DialogBody>
          <DialogTitle>Imagen del aula · {aula.curso}</DialogTitle>
          <DialogContent>
            <div style={{ marginBottom: '14px', display: 'flex', gap: '14px', alignItems: 'center', flexWrap: 'wrap' }}>
              <AulaImg aula={aula} style={{ width: '150px', height: '84px', objectFit: 'cover', borderRadius: '10px' }} />
              <div>
                <input ref={fileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={(e) => void subir(e.target.files?.[0])} />
                <Button appearance="primary" icon={busy ? <Spinner size="tiny" /> : <ArrowUploadRegular />} disabled={busy} onClick={() => fileRef.current?.click()}>
                  {busy ? 'Subiendo…' : 'Subir imagen desde mi equipo'}
                </Button>
                <Text size={200} block style={{ color: 'var(--texto-suave)', marginTop: '6px' }}>Se guarda en OneDrive (carpeta «Aulas»).</Text>
              </div>
            </div>
            <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '8px' }}>O elige una imagen predeterminada:</Text>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', marginBottom: '16px' }}>
              {AULA_IMAGENES.map((src) => (
                <button key={src} className={styles.preset} onClick={() => void aplicar({ imageUrl: src }, 'Imagen del aula actualizada.')} disabled={busy} title="Usar esta imagen">
                  <img src={src} alt="Imagen de aula" style={{ width: '100%', height: '92px', objectFit: 'cover', display: 'block' }} />
                </button>
              ))}
            </div>
            <FormField label="O pega la URL de una imagen">
              <div style={{ display: 'flex', gap: '8px' }}>
                <input className="dx-input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…/imagen.jpg" style={{ flex: 1, padding: '8px 10px', borderRadius: '6px', border: '1px solid var(--borde)' }} />
                <Button appearance="primary" disabled={!url.trim() || busy} onClick={() => void aplicar({ imageUrl: url.trim() }, 'Imagen del aula actualizada.')}>Usar</Button>
              </div>
            </FormField>
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" onClick={onClose} disabled={busy}>Cerrar</Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  )
}

/** Relaciona una asignatura con un aula de Teams existente. */
function TeamModal({ record, open, onClose, onSaved }: { record: GradeSection | null; open: boolean; onClose: () => void; onSaved: () => void }) {
  const toaster = useToastController()
  const [teams, setTeams] = useState<Array<{ id: string; displayName: string }> | null>(null)
  const [teamId, setTeamId] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!open) { setTeams(null); setTeamId(''); return }
    let alive = true
    void (async () => {
      setBusy(true)
      try {
        const list = await listTenantTeams()
        if (alive) setTeams(list)
      } catch (e) {
        if (alive) toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' })
      } finally {
        if (alive) setBusy(false)
      }
    })()
    return () => { alive = false }
  }, [open, toaster])
  if (!record) return null
  const guardar = async () => {
    const team = teams?.find((t) => t.id === teamId)
    if (!team) return
    setBusy(true)
    try {
      const webUrl = await resolveTeamUrl(team.id)
      await dataService.saveGrade({ ...record, teamId: team.id, teamUrl: webUrl })
      onSaved()
      toaster.dispatchToast('Asignatura relacionada con el aula de Teams.', { intent: 'success' })
      onClose()
    } catch (e) {
      toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' })
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog open={open} onOpenChange={(_, d) => { if (!d.open) onClose() }}>
      <DialogSurface style={{ maxWidth: 560 }}>
        <DialogBody>
          <DialogTitle>Relacionar con un aula de Teams · {asignaturaDe(record)}</DialogTitle>
          <DialogContent>
            {busy && !teams ? <Spinner label="Buscando aulas de Teams…" /> : (
              <FormField label="Aula de Teams">
                <Select value={teamId} onChange={(_, d) => setTeamId(d.value)}>
                  <option value="">— Selecciona un aula —</option>
                  {(teams ?? []).map((t) => <option key={t.id} value={t.id}>{t.displayName}</option>)}
                </Select>
              </FormField>
            )}
          </DialogContent>
          <DialogActions>
            <Button appearance="secondary" onClick={onClose} disabled={busy}>Cancelar</Button>
            <Button appearance="primary" disabled={!teamId || busy} onClick={() => void guardar()}>Relacionar</Button>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  )
}

/** Panel de asignaturas de un aula, con acceso y gestión del aula de Teams. */
export function AulaSubjectsPanel({ subjects, canManage, onOpenSubject, onPlanificarIA, onPlanificacionAnual, onChanged, puedePaseAsignatura, onPaseAsignatura, docenteDe }: {
  subjects: GradeSection[]
  canManage: boolean
  onOpenSubject?: (g: GradeSection) => void
  onPlanificarIA?: (g: GradeSection) => void
  onPlanificacionAnual?: () => void
  onChanged: () => void
  puedePaseAsignatura?: (g: GradeSection) => boolean
  onPaseAsignatura?: (g: GradeSection) => void
  docenteDe?: (g: GradeSection) => string
}) {
  const styles = useStyles()
  const toaster = useToastController()
  const { user, subjects: catsSubjects, refreshCatalogs } = useApp()
  const [teamRecord, setTeamRecord] = useState<GradeSection | null>(null)
  const [teamOpen, setTeamOpen] = useState(false)
  const [creando, setCreando] = useState<string | null>(null)
  const [delOpen, setDelOpen] = useState(false)
  const [logOpen, setLogOpen] = useState(false)
  const [logItems, setLogItems] = useState<AsignaturaLog[]>([])
  const [eliminando, setEliminando] = useState(false)
  const [editAsig, setEditAsig] = useState<GradeSection | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [editForm, setEditForm] = useState({ name: '', shortName: '', color: '#0082AD' })
  const [savingEdit, setSavingEdit] = useState(false)

  const quitar = async (g: GradeSection) => {
    try {
      await dataService.saveGrade({ ...g, teamId: undefined, teamUrl: undefined })
      onChanged()
      toaster.dispatchToast('Relación con Teams eliminada.', { intent: 'success' })
    } catch (e) {
      toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' })
    }
  }
  const crear = async (g: GradeSection) => {
    setCreando(g.id)
    try {
      const team = await createClassTeam(g)
      await dataService.saveGrade({ ...g, teamId: team.teamId, teamUrl: team.webUrl })
      onChanged()
      toaster.dispatchToast('Aula de Teams creada y relacionada.', { intent: 'success' })
    } catch (e) {
      toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' })
    } finally {
      setCreando(null)
    }
  }

  const asignaturasCurso = [...new Set(subjects.map((g) => asignaturaDe(g).trim()))].sort((a, b) => a.localeCompare(b))

  /** Elimina una asignatura del curso (auditando quién la eliminó). */
  const eliminarAsignatura = async (asig: string) => {
    if (!window.confirm(`¿Eliminar la asignatura "${asig}" de este curso?`)) return
    setEliminando(true)
    try {
      const records = subjects.filter((g) => asignaturaDe(g).trim() === asig)
      for (const g of records) await dataService.deleteGrade(g.id)
      await dataService.saveAsignaturaLog({
        id: genId('alg'),
        curso: subjects[0] ? cursoNombre(subjects[0]) : '',
        asignatura: asig,
        action: 'eliminado',
        userId: user?.id,
        userName: user?.displayName ?? user?.email ?? '—',
        fecha: new Date().toISOString(),
      })
      await refreshCatalogs()
      onChanged()
      toaster.dispatchToast(`Asignatura "${asig}" eliminada.`, { intent: 'success' })
    } catch (e) {
      toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' })
    } finally {
      setEliminando(false)
    }
  }

  const abrirLog = async () => {
    try {
      const items = await dataService.getAsignaturaLog()
      setLogItems([...items].sort((a, b) => (a.fecha < b.fecha ? 1 : -1)))
    } catch (e) {
      setLogItems([])
      toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' })
    }
    setLogOpen(true)
  }

  /** Abre la edición de la asignatura (nombre, nombre corto y color). */
  const abrirEditar = (g: GradeSection) => {
    const nombre = asignaturaDe(g).trim()
    const cat = catsSubjects.find((s) => normAsignatura(s.name) === normAsignatura(nombre))
    setEditForm({ name: cat?.name ?? nombre, shortName: cat?.shortName ?? '', color: cat?.color ?? '#0082AD' })
    setEditAsig(g)
    setEditOpen(true)
  }

  /** Guarda los cambios de la asignatura; si cambia el nombre, se aplica a todos los cursos. */
  const guardarEditar = async () => {
    const oldName = editAsig ? asignaturaDe(editAsig).trim() : ''
    const name = editForm.name.trim()
    if (!name) { toaster.dispatchToast('Escribe el nombre de la asignatura.', { intent: 'error' }); return }
    setSavingEdit(true)
    try {
      const cat = catsSubjects.find((s) => normAsignatura(s.name) === normAsignatura(oldName))
      const shortName = editForm.shortName.trim() || name.slice(0, 14)
      if (cat) await dataService.saveSubject({ ...cat, name, shortName, color: editForm.color })
      else await dataService.saveSubject({ id: genId('sub'), name, shortName, color: editForm.color })

      if (name !== oldName) {
        const fresh = await dataService.getGrades()
        const records = fresh.filter((r) => normAsignatura(asignaturaDe(r)) === normAsignatura(oldName))
        for (const r of records) await dataService.saveGrade({ ...r, asignatura: name })
        await dataService.saveAsignaturaLog({
          id: genId('alg'),
          curso: subjects[0] ? cursoNombre(subjects[0]) : '',
          asignatura: name,
          action: 'agregado',
          userId: user?.id,
          userName: user?.displayName ?? user?.email ?? '—',
          fecha: new Date().toISOString(),
        })
      }
      await Promise.all([refreshCatalogs(), Promise.resolve(onChanged())])
      toaster.dispatchToast('Asignatura actualizada.', { intent: 'success' })
      setEditOpen(false)
    } catch (e) {
      toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' })
    } finally {
      setSavingEdit(false)
    }
  }

  return (
    <>
      {canManage && (
        <div className={styles.actions} style={{ marginBottom: '10px' }}>
          {onPlanificacionAnual && <Button appearance="primary" icon={<CalendarTodayRegular />} onClick={onPlanificacionAnual}>Planificación Anual</Button>}
          <Button appearance="secondary" icon={<DeleteRegular />} onClick={() => setDelOpen(true)}>Eliminar asignatura del curso</Button>
          <Button appearance="subtle" icon={<BookOpenRegular />} onClick={() => void abrirLog()}>Movimiento de asignaturas</Button>
          <Text size={200} style={{ color: 'var(--texto-suave)' }}>{subjects.length} asignatura(s)</Text>
        </div>
      )}
      <div className={styles.subjGrid}>
        {subjects.map((g) => (
          <Card key={g.id} className={styles.subjCard}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span style={{ width: '38px', height: '38px', borderRadius: '10px', background: 'linear-gradient(135deg,#0082AD,#2AA9D8)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><BookOpenRegular /></span>
              <Text weight="semibold" size={400}>{asignaturaDe(g)}</Text>
            </div>
            {docenteDe && (
              <Text size={200} style={{ color: 'var(--texto-suave)' }}>
                Docente: {docenteDe(g) || 'Sin asignar'}
              </Text>
            )}
            <div className={styles.actions}>
              {g.teamUrl ? (
                <>
                  <Button size="small" appearance="primary" icon={<VideoRegular />} as="a" href={g.teamUrl} target="_blank" rel="noopener noreferrer">Abrir Teams</Button>
                  {canManage && <Button size="small" appearance="secondary" icon={<DeleteRegular />} onClick={() => void quitar(g)}>Quitar relación</Button>}
                </>
              ) : canManage ? (
                <>
                  <Button size="small" appearance="secondary" icon={<AddRegular />} onClick={() => { setTeamRecord(g); setTeamOpen(true) }}>Relacionar Teams</Button>
                  <Button size="small" appearance="secondary" icon={<VideoRegular />} disabled={creando === g.id} onClick={() => void crear(g)}>
                    {creando === g.id ? 'Creando…' : 'Crear en Teams'}
                  </Button>
                </>
              ) : (
                <Text size={200} style={{ color: 'var(--texto-suave)' }}>Sin aula de Teams relacionada.</Text>
              )}
              {onPlanificarIA && <Button size="small" appearance="secondary" icon={<SparkleRegular />} onClick={() => onPlanificarIA(g)} title={g.classPlans?.length ? 'Planificación del curso creada. Ver, editar o regenerar.' : 'Crear la planificación del curso de esta asignatura'}>{g.classPlans?.length ? 'Ver planificación del curso' : 'Planificación del curso'}</Button>}
              {onOpenSubject && <Button size="small" appearance="outline" icon={<ArrowRightRegular />} onClick={() => onOpenSubject(g)}>Abrir</Button>}
              {onPaseAsignatura && (!puedePaseAsignatura || puedePaseAsignatura(g)) && <Button size="small" appearance="secondary" icon={<CheckmarkCircleRegular />} onClick={() => onPaseAsignatura(g)}>Pase de lista</Button>}
              {canManage && <Button size="small" appearance="secondary" icon={<EditRegular />} onClick={() => abrirEditar(g)}>Editar</Button>}
              {canManage && <Button size="small" appearance="subtle" icon={eliminando ? <Spinner size="tiny" /> : <DeleteRegular />} disabled={eliminando} onClick={() => void eliminarAsignatura(asignaturaDe(g))}>Eliminar</Button>}
            </div>
          </Card>
        ))}
      </div>
      <TeamModal record={teamRecord} open={teamOpen} onClose={() => setTeamOpen(false)} onSaved={onChanged} />

      <ModalForm
        open={editOpen}
        onOpenChange={(o) => { if (!o) setEditOpen(false) }}
        title="Editar asignatura"
        subtitle="Los cambios se aplican a todos los cursos que usan esta asignatura."
        width={520}
        actions={
          <>
            <Button appearance="secondary" onClick={() => setEditOpen(false)} disabled={savingEdit}>Cancelar</Button>
            <Button appearance="primary" icon={savingEdit ? <Spinner size="tiny" /> : <EditRegular />} disabled={savingEdit} onClick={() => void guardarEditar()}>
              {savingEdit ? 'Guardando…' : 'Guardar'}
            </Button>
          </>
        }
      >
        <FormField label="Nombre de la asignatura" required>
          <Input value={editForm.name} onChange={(_, d) => setEditForm({ ...editForm, name: d.value })} />
        </FormField>
        <FieldRow>
          <FormField label="Nombre corto">
            <Input value={editForm.shortName} onChange={(_, d) => setEditForm({ ...editForm, shortName: d.value })} />
          </FormField>
          <FormField label="Color">
            <input type="color" value={editForm.color} onChange={(e) => setEditForm({ ...editForm, color: e.target.value })} style={{ width: '56px', height: '32px', border: '1px solid var(--borde)', borderRadius: '6px', background: 'transparent' }} />
          </FormField>
        </FieldRow>
      </ModalForm>

      <ModalForm
        open={delOpen}
        onOpenChange={(o) => { if (!o) setDelOpen(false) }}
        title="Eliminar asignatura del curso"
        subtitle="Selecciona la asignatura que deseas quitar de este curso."
        width={520}
        actions={<Button appearance="secondary" onClick={() => setDelOpen(false)}>Cerrar</Button>}
      >
        {asignaturasCurso.length === 0 ? (
          <Text size={200} style={{ color: 'var(--texto-suave)' }}>Este curso no tiene asignaturas.</Text>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {asignaturasCurso.map((a) => (
              <div key={a} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', border: '1px solid var(--borde)', borderRadius: '8px', padding: '8px 12px' }}>
                <Text weight="semibold">{a}</Text>
                <Button size="small" appearance="subtle" icon={eliminando ? <Spinner size="tiny" /> : <DeleteRegular />} disabled={eliminando} onClick={() => void eliminarAsignatura(a)}>
                  Eliminar
                </Button>
              </div>
            ))}
          </div>
        )}
      </ModalForm>

      <ModalForm
        open={logOpen}
        onOpenChange={(o) => { if (!o) setLogOpen(false) }}
        title="Movimiento de asignaturas"
        subtitle="Historial de asignaturas agregadas y eliminadas de los cursos, con fecha y usuario."
        width={640}
        actions={<Button appearance="secondary" onClick={() => setLogOpen(false)}>Cerrar</Button>}
      >
        {logItems.length === 0 ? (
          <Text size={200} style={{ color: 'var(--texto-suave)' }}>No hay movimientos de asignaturas registrados.</Text>
        ) : (
          <div style={{ maxHeight: '420px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {logItems.map((l) => (
              <div key={l.id} style={{ border: '1px solid var(--borde)', borderRadius: '8px', padding: '8px 12px' }}>
                <Text size={200} block>
                  <Badge appearance="filled" color={l.action === 'agregado' ? 'success' : 'danger'} style={{ marginRight: '6px' }}>
                    {l.action === 'agregado' ? 'Agregada' : 'Eliminada'}
                  </Badge>
                  <strong>{l.asignatura}</strong> — {l.curso}
                </Text>
                <Text size={200} block style={{ color: 'var(--texto-suave)' }}>{l.action === 'agregado' ? 'Agregada' : 'Eliminada'} por: {l.userName} · {l.fecha.slice(0, 10)}</Text>
              </div>
            ))}
          </div>
        )}
      </ModalForm>
    </>
  )
}

/** Normaliza el nivel a Inicial | Primaria | Secundaria. */
const normNivel = (v?: string): string => {
  const s = (v ?? '').toLowerCase()
  if (s.includes('inicial')) return 'Inicial'
  if (s.includes('primar')) return 'Primaria'
  if (s.includes('secund')) return 'Secundaria'
  return ''
}

export type AulaScope =
  | { kind: 'todos'; level?: string }
  | { kind: 'docente'; teacherId: string }
  | { kind: 'estudiante'; studentId: string }

type VistaAulas = 'aulas' | 'documentos' | 'docentes' | 'carga'

/**
 * Vista de aulas (un aula por curso) con imagen y sus asignaturas.
 * - `todos`: todas las aulas (opcionalmente filtradas por nivel).
 * - `docente`: solo las aulas/asignaturas asignadas al docente.
 * - `estudiante`: solo las aulas de los cursos en que está matriculado.
 */
export function AulasView({ scope, subtitle, pageTitle = 'Aulas', onOpenSubject, onPlanificacionAnual, documentosMinerd = false, cargaHoraria = false }: {
  scope: AulaScope
  subtitle?: string
  pageTitle?: string
  onOpenSubject?: (g: GradeSection) => void
  onPlanificacionAnual?: () => void
  documentosMinerd?: boolean
  cargaHoraria?: boolean
}) {
  const styles = useStyles()
  const toaster = useToastController()
  const location = useLocation()
  const qs = useMemo(() => new URLSearchParams(location.search), [location.search])
  const puedeDocumentos = documentosMinerd && scope.kind !== 'estudiante'
  const puedeCarga = cargaHoraria && scope.kind !== 'estudiante'
  const [vistaAulas, setVistaAulas] = useState<VistaAulas>(() => {
    const v = qs.get('vista')
    if (puedeDocumentos && (v === 'documentos' || v === 'docentes')) return v
    if (puedeCarga && v === 'carga') return 'carga'
    return 'aulas'
  })
  const { user, grades, subjects, studentById, gradeById, students, periods, teacherById, teachers, refreshCatalogs } = useApp()
  const gradesCol = useCollection<GradeSection>(dataService.getGrades, dataService.saveGrade)
  const assignmentsCol = useCollection<TeacherAssignment>(dataService.getTeacherAssignments)
  const enrollmentsCol = useCollection<Enrollment>(dataService.getEnrollments)
  const enrollmentLogCol = useCollection<EnrollmentLogEntry>(dataService.getEnrollmentLog, dataService.saveEnrollmentLog)
  const registrosCol = useCollection<GradeRegister>(dataService.getGradeRegisters, dataService.saveGradeRegister)
  const [selected, setSelected] = useState<string | null>(null)
  const [imgAula, setImgAula] = useState<Aula | null>(null)
  const [subiendoReg, setSubiendoReg] = useState(false)
  const regRef = useRef<HTMLInputElement>(null)
  const [subiendoPlan, setSubiendoPlan] = useState(false)
  const planRef = useRef<HTMLInputElement>(null)
  const [planOpen, setPlanOpen] = useState(false)
  const [planBusy, setPlanBusy] = useState(false)
  const [planResult, setPlanResult] = useState<string | null>(null)
  const [planEditId, setPlanEditId] = useState<string | null>(null)
  const [planEditUrl, setPlanEditUrl] = useState<string | null>(null)
  const [planEditing, setPlanEditing] = useState(false)
  const [planPreview, setPlanPreview] = useState('')
  const [planPreviewUrl, setPlanPreviewUrl] = useState('')
  const [planForm, setPlanForm] = useState({ asignatura: '', periodo: 'Año escolar completo (Períodos I, II, III y IV)', observaciones: '' })

  const notas: GradeSection[] = gradesCol.items.length ? gradesCol.items : grades

  const aulas = useMemo(() => {
    const todas = aulasFromGrades(notas)
    if (scope.kind === 'todos') return scope.level ? todas.filter((a) => normNivel(a.level) === scope.level || normNivel(a.nivel) === scope.level) : todas
    if (scope.kind === 'docente') {
      const ids = new Set(assignmentsCol.items.filter((a) => a.teacherId === scope.teacherId).map((a) => a.gradeId))
      return todas
        .map((a) => {
          const esTitular = a.records.some((r) => r.leadTeacherId === scope.teacherId)
          if (esTitular) return a
          return { ...a, records: a.records.filter((r) => ids.has(r.id)) }
        })
        .filter((a) => a.records.length > 0)
    }
    const cursos = new Set<string>()
    const st = studentById(scope.studentId)
    if (st?.gradeId) { const g = gradeById(st.gradeId) ?? notas.find((x) => x.id === st.gradeId); if (g) cursos.add(cursoNombre(g)) }
    for (const e of enrollmentsCol.items.filter((e) => e.studentId === scope.studentId)) {
      const g = gradeById(e.gradeId) ?? notas.find((x) => x.id === e.gradeId)
      if (g) cursos.add(cursoNombre(g))
    }
    return todas.filter((a) => cursos.has(a.curso))
  }, [notas, scope, assignmentsCol.items, enrollmentsCol.items, studentById, gradeById])

  const { subjectsPorNivel, cursosPorNivel, asignaturasPorCurso } = useMemo(() => {
    const cursos: Record<string, string[]> = { Inicial: [], Primario: [], Secundario: [] }
    const asigNivel: Record<string, string[]> = { Inicial: [], Primario: [], Secundario: [] }
    const asigCurso: Record<string, string[]> = {}
    const lvKey = (a: Aula): 'Inicial' | 'Primario' | 'Secundario' | '' => {
      const lv = normNivel(a.level || a.nivel)
      return lv === 'Primaria' ? 'Primario' : lv === 'Secundaria' ? 'Secundario' : lv === 'Inicial' ? 'Inicial' : ''
    }
    const canonAsignatura = (raw: string): string => {
      const limpio = (raw ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()
      if (/^(asignaturas?|areas?)\s+generales?$/.test(limpio) || /^(general|generales)$/.test(limpio)) return 'Asignatura General'
      return (raw ?? '').trim()
    }
    const esGenerica = (name: string) => canonAsignatura(name) === 'Asignatura General'
    const nombreMateria = (subjectId: string): string => {
      const s = subjects.find((x) => x.id === subjectId) ?? subjects.find((x) => normAsignatura(x.name) === normAsignatura(subjectId))
      return s?.name ?? subjectId
    }
    const agregarUnico = (arr: string[], raw: string) => {
      const name = canonAsignatura(raw)
      if (!name) return
      const key = normAsignatura(name)
      if (!arr.some((x) => normAsignatura(x) === key)) arr.push(name)
    }
    for (const a of aulas) {
      const key = lvKey(a)
      if (!key) continue
      if (!cursos[key].includes(a.curso)) cursos[key].push(a.curso)
      const propias: string[] = []
      for (const g of a.records) agregarUnico(propias, asignaturaDe(g))
      const gradeIds = new Set(a.records.map((g) => g.id))
      for (const asg of assignmentsCol.items) {
        if (!gradeIds.has(asg.gradeId)) continue
        agregarUnico(propias, nombreMateria(asg.subjectId))
      }
      const reales = propias.filter((n) => !esGenerica(n))
      const finales: string[] = [...reales]
      if (!reales.length) {
        // Cursos de Inicial u otros que usan "Asignatura General": mostrar las áreas/materias del catálogo del nivel.
        const nivelAula = lvKey(a)
        for (const s of subjects) {
          const n = s.name?.trim()
          if (!n || esGenerica(n)) continue
          if (s.nivel) {
            const ns = normNivel(s.nivel)
            if (ns && (ns === 'Primaria' ? 'Primario' : ns === 'Secundaria' ? 'Secundario' : 'Inicial') !== nivelAula) continue
          }
          agregarUnico(finales, n)
        }
      }
      if (propias.some(esGenerica)) agregarUnico(finales, 'Asignatura General')
      asigCurso[a.curso] = finales.sort((x, y) => x.localeCompare(y, 'es'))
      for (const s of finales) agregarUnico(asigNivel[key], s)
    }
    for (const k of Object.keys(cursos)) cursos[k].sort((a, b) => a.localeCompare(b, 'es'))
    for (const k of Object.keys(asigNivel)) asigNivel[k].sort((a, b) => a.localeCompare(b, 'es'))
    return { subjectsPorNivel: asigNivel, cursosPorNivel: cursos, asignaturasPorCurso: asigCurso }
  }, [aulas, assignmentsCol.items, subjects])

  const canManage = scope.kind !== 'estudiante'
  const [normalizando, setNormalizando] = useState(false)
  const [guiaBusy, setGuiaBusy] = useState(false)
  const [guiaOpen, setGuiaOpen] = useState(false)
  const [guiaSel, setGuiaSel] = useState('')
  const [addStudentOpen, setAddStudentOpen] = useState(false)
  const [addStudentQuery, setAddStudentQuery] = useState('')
  const [nuevoEstOpen, setNuevoEstOpen] = useState(false)
  const [logOpen, setLogOpen] = useState(false)
  const [agregando, setAgregando] = useState<string | null>(null)
  const [paseOpen, setPaseOpen] = useState(false)
  const [histOpen, setHistOpen] = useState(false)
  const [paseAsigOpen, setPaseAsigOpen] = useState(false)
  const [paseAsig, setPaseAsig] = useState<GradeSection | null>(null)
  const [nuevoCursoOpen, setNuevoCursoOpen] = useState(false)
  const [nuevoCurso, setNuevoCurso] = useState({ nivel: 'Nivel Primario', grado: '', seccion: 'A' })

  /** Normaliza cursos/aulas (elimina inválidos con nombre de asignatura y duplicados). */
  const normalizarEnAulas = async () => {
    if (!window.confirm('Normalizar cursos: eliminar cursos sin grado o con nombre de asignatura y duplicados (mismo curso + asignatura).')) return
    setNormalizando(true)
    try {
      const r = await normalizarCursos(gradesCol.items.length ? gradesCol.items : grades)
      await Promise.all([gradesCol.refresh(), refreshCatalogs()])
      toaster.dispatchToast(`Cursos normalizados: ${r.duplicados} duplicado(s) y ${r.invalidos} inválido(s) eliminados.`, { intent: 'success' })
    } catch (e) {
      toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' })
    } finally {
      setNormalizando(false)
    }
  }

  /** Crea un curso/aula respetando la estructura Grado.Sección.Nivel. */
  const crearCursoAula = async () => {
    const esInicial = nivelShort(nuevoCurso.nivel) === 'Inicial'
    if (!nuevoCurso.grado) { toaster.dispatchToast('Selecciona el grado.', { intent: 'error' }); return }
    const nombre = esInicial ? `${nuevoCurso.grado}.${nuevoCurso.seccion}` : `${nuevoCurso.grado}.${nuevoCurso.seccion}`
    const nuevo: GradeSection = {
      id: genId('g'),
      name: nombre,
      grado: nuevoCurso.grado,
      section: nuevoCurso.seccion,
      level: nuevoCurso.nivel,
      nivel: nivelShort(nuevoCurso.nivel),
      ciclo: esInicial ? undefined : cicloFromGrade(nuevoCurso.nivel, nuevoCurso.grado),
      asignatura: 'Asignaturas Generales',
    }
    try {
      await gradesCol.save(nuevo)
      await Promise.all([gradesCol.refresh(), refreshCatalogs()])
      setNuevoCursoOpen(false)
      setNuevoCurso({ nivel: 'Nivel Primario', grado: '', seccion: 'A' })
      toaster.dispatchToast(`Curso "${cursoNombre(nuevo)}" creado.`, { intent: 'success' })
    } catch (e) {
      toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' })
    }
  }
  const seleccion = aulas.find((a) => a.curso === selected) ?? null

  /** Asigna (o cambia) el Maestro Guía del curso, guardándolo en sus registros. */
  const asignarMaestroGuia = async (teacherId: string) => {
    if (!seleccion) return
    setGuiaBusy(true)
    try {
      for (const r of seleccion.records) {
        await gradesCol.save({ ...r, leadTeacherId: teacherId || undefined })
      }
      await Promise.all([gradesCol.refresh(), refreshCatalogs()])
      toaster.dispatchToast(teacherId ? 'Docente asignado al aula.' : 'Docente retirado del aula.', { intent: 'success' })
    } catch (e) {
      toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' })
    } finally {
      setGuiaBusy(false)
    }
  }

  /** Docente encargado (Maestro Guía) del curso. */
  const maestroGuia = seleccion ? teacherById(seleccion.records.find((r) => r.leadTeacherId)?.leadTeacherId) : undefined

  /** Registra en el historial de estudiantes un movimiento (agregado/eliminado) con fecha y usuario. */
  const registrarMovimiento = async (studentId: string, action: 'agregado' | 'eliminado') => {
    if (!seleccion) return
    const nombre = students.find((s) => s.id === studentId)?.fullName ?? studentId
    await dataService.saveEnrollmentLog({
      id: genId('enrlog'),
      studentId,
      studentName: nombre,
      gradeId: seleccion.records[0]?.id ?? '',
      curso: seleccion.curso,
      action,
      date: new Date().toISOString().slice(0, 10),
      byUserId: user?.id,
      byName: user?.displayName,
      at: new Date().toISOString(),
    })
    await enrollmentLogCol.refresh()
  }

  /** Agrega un estudiante al curso (matrícula) para que aparezca en el pase de lista. */
  const agregarAlCurso = async (studentId: string) => {
    if (!seleccion) return
    const gradeId = seleccion.records[0].id
    const ya = enrollmentsCol.items.some((e) => e.studentId === studentId && e.gradeId === gradeId)
    if (!ya) await dataService.saveEnrollment({ id: genId('enr'), studentId, gradeId, periodId: activePeriodId })
    await Promise.all([enrollmentsCol.refresh(), refreshCatalogs()])
    await registrarMovimiento(studentId, 'agregado')
  }

  /** Quita un estudiante del curso (matrícula y asignación de grado). */
  const quitarDelCurso = async (studentId: string) => {
    if (!seleccion) return
    const ids = new Set(seleccion.records.map((r) => r.id))
    for (const e of enrollmentsCol.items.filter((x) => x.studentId === studentId && ids.has(x.gradeId))) {
      await dataService.deleteEnrollment(e.id)
    }
    const st = students.find((s) => s.id === studentId)
    if (st && ids.has(st.gradeId)) await dataService.saveStudent({ ...st, gradeId: '' })
    await Promise.all([enrollmentsCol.refresh(), refreshCatalogs()])
    await registrarMovimiento(studentId, 'eliminado')
  }

  /** Agrega un estudiante desde el modal y refresca. */
  const agregarDesdeModal = async (studentId: string) => {
    setAgregando(studentId)
    try {
      await agregarAlCurso(studentId)
      toaster.dispatchToast('Estudiante agregado al aula.', { intent: 'success' })
    } catch (e) {
      toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' })
    } finally {
      setAgregando(null)
    }
  }

  /** Nombre del Maestro Guía de un aula (para mostrarlo en la tarjeta). */
  const maestroGuiaDe = (a: Aula) => teacherById(a.records.find((r) => r.leadTeacherId)?.leadTeacherId)?.fullName ?? ''

  /** Estudiantes matriculados en el aula. */
  const estudiantesAula = useMemo(() => {
    if (!seleccion) return []
    const ids = new Set(seleccion.records.map((r) => r.id))
    const enrolled = new Set(enrollmentsCol.items.filter((e) => ids.has(e.gradeId)).map((e) => e.studentId))
    return students
      .filter((s) => ids.has(s.gradeId) || enrolled.has(s.id))
      .map((s) => ({ id: s.id, fullName: s.fullName }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName))
  }, [seleccion, students, enrollmentsCol.items])

  /** Estudiantes que NO están en el aula (para agregarlos), filtrados por búsqueda. */
  const disponiblesAula = useMemo(() => {
    const enAula = new Set(estudiantesAula.map((e) => e.id))
    const q = addStudentQuery.trim().toLowerCase()
    return students
      .filter((s) => !enAula.has(s.id) && (!q || s.fullName.toLowerCase().includes(q)))
      .map((s) => ({ id: s.id, fullName: s.fullName, gradeId: s.gradeId }))
      .sort((a, b) => a.fullName.localeCompare(b.fullName))
  }, [students, estudiantesAula, addStudentQuery])

  /** Movimientos de estudiantes del aula (agregados/eliminados), más recientes primero. */
  const movimientosAula = useMemo(
    () => enrollmentLogCol.items.filter((l) => l.curso === seleccion?.curso).sort((a, b) => b.at.localeCompare(a.at)),
    [enrollmentLogCol.items, seleccion],
  )

  const activePeriodId = periods.find((p) => p.isActive)?.id ?? periods[0]?.id ?? ''

  const registroDe = (curso?: string) => (curso ? registrosCol.items.find((r) => r.curso === curso) : undefined)

  /** Sube el PDF del registro de grado del aula y lo crea en la plataforma. */
  const subirRegistro = async (file: File | undefined) => {
    if (!file || !seleccion) return
    setSubiendoReg(true)
    try {
      const activePeriod = periods.find((p) => p.isActive)?.id ?? periods[0]?.id ?? ''
      const gradeIds = new Set(seleccion.records.map((r) => r.id))
      const enrolledIds = new Set(enrollmentsCol.items.filter((e) => gradeIds.has(e.gradeId)).map((e) => e.studentId))
      const roster = students.filter((s) => gradeIds.has(s.gradeId) || enrolledIds.has(s.id))
      const existing = registroDe(seleccion.curso)
      const estudiantes: RegistroStudent[] = roster.map((s, i) => ({
        studentId: s.id,
        number: i + 1,
        apellidos: s.fullName.split(' ').slice(1).join(' ') || s.fullName,
        nombres: s.fullName.split(' ')[0] ?? '',
        nacimiento: s.birthDate,
      }))
      let portadaRef: string | undefined
      try {
        const blob = await renderPdfFirstPageToBlob(file)
        if (blob) portadaRef = (await uploadFile('Registro de Grado/Portadas', `${seleccion.curso.replace(/[^\w.-]+/g, '_')}.jpg`, blob)).id
      } catch { /* sin portada */ }
      let plantillaUrl: string | undefined
      try { plantillaUrl = (await uploadAndShare('Registro de Grado', file)).webUrl } catch { /* sin plantilla */ }
      const reg: GradeRegister = {
        id: existing?.id ?? genId('rg'),
        level: seleccion.level,
        nivel: seleccion.nivel,
        ciclo: seleccion.records[0]?.ciclo ?? '',
        curso: seleccion.curso,
        gradeId: seleccion.records[0]?.id ?? '',
        periodId: activePeriod,
        plantillaNombre: file.name,
        plantillaUrl,
        portadaRef: portadaRef ?? existing?.portadaRef,
        centro: existing?.centro ?? {},
        estudiantes: estudiantes.length ? estudiantes : (existing?.estudiantes ?? []),
        asistencia: existing?.asistencia ?? {},
        especificaciones: existing?.especificaciones ?? {},
        calificaciones: existing?.calificaciones ?? {},
        promocion: existing?.promocion ?? {},
        inicial: existing?.inicial,
        createdAt: existing?.createdAt ?? new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
      await registrosCol.save(reg)
      toaster.dispatchToast(existing ? 'Registro de grado actualizado.' : 'Registro de grado creado.', { intent: 'success' })
    } catch (error) {
      toaster.dispatchToast(graphErrorMessage(error), { intent: 'error' })
    } finally {
      setSubiendoReg(false)
      if (regRef.current) regRef.current.value = ''
    }
  }

  /** Sube el documento modelo (ejemplo) para planificación de clase del curso. */
  const subirPlantillaPlan = async (file: File | undefined) => {
    if (!file || !seleccion) return
    setSubiendoPlan(true)
    try {
      const ref = await uploadFile('Planificaciones/Modelos', file.name, file)
      let texto = ''
      if (file.name.toLowerCase().endsWith('.pdf') || file.type === 'application/pdf') {
        try { texto = (await extractPdfText(file)).replace(/\s+/g, ' ').trim().slice(0, 15000) } catch { /* sin texto extraíble */ }
      }
      for (const g of seleccion.records) {
        await dataService.saveGrade({ ...g, planTemplateRef: ref.id, planTemplateName: file.name, planTemplateText: texto || g.planTemplateText })
      }
      await gradesCol.refresh()
      toaster.dispatchToast('Documento ejemplo de planificación guardado.', { intent: 'success' })
    } catch (error) {
      toaster.dispatchToast(graphErrorMessage(error), { intent: 'error' })
    } finally {
      setSubiendoPlan(false)
      if (planRef.current) planRef.current.value = ''
    }
  }

  // Habilitado cuando el curso tiene registro de grado cargado.
  const registroCurso = seleccion ? registrosCol.items.find((r) => r.curso === seleccion.curso) : undefined
  const puedePlanificarIA = !!registroCurso

  /** Crea la planificación general del curso (asignatura) con IA a partir del Registro de Grado. */
  const planificarIA = async () => {
    if (!seleccion || !registroCurso) return
    const asignatura = planForm.asignatura || asignaturaDe(seleccion.records[0])
    const subjRecord = seleccion.records.find((r) => asignaturaDe(r) === asignatura)
    setPlanBusy(true)
    try {
      const reg = registroCurso
      const esp = reg.especificaciones?.[asignatura] ?? {}
      const centro = reg.centro
      const regInfo = [
        centro?.nombre ? `Centro: ${centro.nombre}` : '',
        centro?.regional ? `Regional: ${centro.regional}` : '',
        centro?.distrito ? `Distrito: ${centro.distrito}` : '',
        reg.nivel ? `Nivel: ${reg.nivel}` : '',
        reg.ciclo ? `Ciclo: ${reg.ciclo}` : '',
        `Curso: ${seleccion.curso}`,
        `Asignatura: ${asignatura}`,
        `Estudiantes: ${reg.estudiantes.length}`,
      ].filter(Boolean).join(' | ')
      const espInfo = [
        esp.p1 ? `Período I: ${esp.p1}` : '',
        esp.p2 ? `Período II: ${esp.p2}` : '',
        esp.p3 ? `Período III: ${esp.p3}` : '',
        esp.p4 ? `Período IV: ${esp.p4}` : '',
      ].filter(Boolean).join('\n') || '(La sección de especificaciones curriculares del registro de grado está vacía; complétala según el Diseño Curricular MINERD del grado y la asignatura.)'
      const modelo = seleccion.records.find((r) => r.planTemplateName)
      const template = (modelo?.planTemplateText ?? '').slice(0, 8000)
      const editando = planEditing && !!planPreview
      const indicacion = planForm.observaciones.trim()
      const encabezado = editando
        ? `Eres un docente de República Dominicana (MINERD). ACTUALIZA la PLANIFICACIÓN GENERAL DEL CURSO de la asignatura "${asignatura}" para el curso ${seleccion.curso}, correspondiente a ${planForm.periodo}. Es la planificación de TODO EL CURSO (del período académico completo), NO de una clase. Aplica ÚNICAMENTE las modificaciones solicitadas por el docente y conserva el resto del contenido, la estructura y el formato. Devuelve la planificación COMPLETA actualizada en HTML.`
        : `Eres un docente de República Dominicana (MINERD). Redacta la PLANIFICACIÓN GENERAL DEL CURSO de la asignatura "${asignatura}" para el curso ${seleccion.curso}, correspondiente a ${planForm.periodo}. Es la planificación de TODO EL CURSO (del período académico completo), NO de una clase.`
      const prompt = `${encabezado}
${indicacion ? `${editando ? 'Instrucción de modificación del docente' : 'Indicaciones del docente'}: ${indicacion}` : ''}
${editando ? `\nDocumento ACTUAL de la planificación (HTML) que debes modificar (aplica solo los cambios pedidos y devuélvelo completo):\n"""${planPreview.slice(0, 12000)}"""\n` : ''}

Debe contener, en este orden, los siguientes apartados:
1. Encabezado: centro educativo, regional, distrito, nivel, ciclo, grado/curso, asignatura, docente y período académico.
2. Presentación / descripción de la asignatura.
3. Competencias Fundamentales que se desarrollan.
4. Propósito general del área/grado en esta asignatura.
5. ESPECIFICACIÓN CURRICULAR APLICADA POR PERÍODO: una TABLA HTML (<table>) con encabezados "Período", "Competencias Específicas (CE)", "Indicadores de Logro (IL)" y "Contenidos Claves", con una fila por período (Período I, II, III y IV).
6. Contenidos por período (conceptuales, procedimentales y actitudinales).
7. Estrategias y técnicas de enseñanza-aprendizaje.
8. Recursos y materiales.
9. Evaluación (técnicas e instrumentos, criterios).
10. Bibliografía / referencias.

Información del Registro de Grado (úsala como base principal, especialmente las especificaciones curriculares de "${asignatura}"):
${regInfo}
Especificaciones curriculares registradas por período:
${espInfo}
${template ? `Estructura de referencia (documento modelo del curso):\n"""${template}"""` : ''}
Si falta información, complétala según el Diseño Curricular del MINERD para ese grado y asignatura, integrándola coherentemente con lo registrado. Devuelve ÚNICAMENTE el HTML completo del documento (usa <h1>, <h2>, <h3>, <p>, <ul>/<li> y <table>).`
      const html = (await aiChat([
        { role: 'system', content: 'Asistente curricular MINERD. Devuelve HTML completo.' },
        { role: 'user', content: prompt },
      ], { temperature: 0.35, maxTokens: 4000 })).replace(/```html?/gi, '').replace(/```/g, '').trim()
      if (!html) throw new Error('La IA no devolvió contenido. Revisa la configuración de IA.')
      const titulo = `Planificación del curso · ${asignatura}`
      const file = new File([await htmlToPdfBlob(html, titulo)], `${`Planificacion_${asignatura}_${seleccion.curso}`.replace(/[^\w.-]+/g, '_')}.pdf`, { type: 'application/pdf' })
      const ref = await uploadAndShare('Planificaciones', file)
      const planRec: SubjectPlan = {
        id: planEditId ?? genId('plan'),
        titulo,
        url: ref.webUrl,
        ref: ref.id,
        html,
        source: 'ia',
        fecha: new Date().toISOString(),
      }
      const base = subjRecord ?? seleccion.records[0]
      const previos = base.classPlans ?? []
      await dataService.saveGrade({ ...base, classPlans: [planRec, ...previos.filter((p) => p.id !== planRec.id)] })
      setPlanEditId(planRec.id)
      setPlanEditUrl(ref.webUrl)
      setPlanEditing(true)
      setPlanPreview(html)
      setPlanPreviewUrl('')
      await gradesCol.refresh()
      setPlanResult('Planificación del curso guardada. Ya está disponible para ver y descargar.')
      toaster.dispatchToast('Planificación del curso generada.', { intent: 'success' })
    } catch (error) {
      toaster.dispatchToast(graphErrorMessage(error), { intent: 'error' })
    } finally {
      setPlanBusy(false)
    }
  }

  /** Abre el formulario de planificación con los datos disponibles en la plataforma. */
  const abrirPlanIA = (subject?: GradeSection) => {
    if (!seleccion) return
    if (!registroCurso) {
      toaster.dispatchToast('Sube el registro de grado del curso para generar la planificación del curso.', { intent: 'error' })
      return
    }
    const asignatura = subject ? asignaturaDe(subject) : asignaturaDe(seleccion.records[0])
    const record = subject ?? seleccion.records.find((r) => asignaturaDe(r) === asignatura)
    const existente = (record?.classPlans ?? [])[0]
    setPlanForm({ asignatura, periodo: 'Año escolar completo (Períodos I, II, III y IV)', observaciones: '' })
    const legacy = !!existente?.url && /\.html?(\?|$)/i.test(existente.url) && !existente.html
    setPlanEditId(existente?.id ?? null)
    setPlanEditUrl(legacy ? null : (existente?.url ?? null))
    setPlanEditing(!!existente)
    setPlanPreview(existente?.html ?? '')
    setPlanPreviewUrl('')
    setPlanResult(existente
      ? legacy
        ? 'Actualizando la planificación al formato PDF…'
        : 'Esta asignatura ya tiene una planificación. Puedes verla, descargarla o regenerarla.'
      : null)
    if (legacy && existente?.ref) void migrarPlanLegacy(existente)
    else if (!existente?.html && existente?.ref) downloadFileAsDataUrl(existente.ref).then(setPlanPreviewUrl).catch(() => { /* sin vista previa */ })
    setPlanOpen(true)
  }

  /** Convierte una planificación antigua (HTML) a PDF y actualiza el registro. */
  const migrarPlanLegacy = async (p: SubjectPlan) => {
    setPlanBusy(true)
    try {
      const refId = p.ref ?? await resolverRefPlan(p.titulo)
      if (!refId) { setPlanResult('No se encontró el archivo anterior. Pulsa Regenerar con IA.'); return }
      const dataUrl = await downloadFileAsDataUrl(refId)
      const text = await (await fetch(dataUrl)).text()
      if (!text.trim().startsWith('<')) return
      const file = new File([await htmlToPdfBlob(text, p.titulo)], `${p.titulo.replace(/[^\w.-]+/g, '_')}.pdf`, { type: 'application/pdf' })
      const ref2 = await uploadAndShare('Planificaciones', file)
      const record = seleccion?.records.find((r) => (r.classPlans ?? []).some((x) => x.id === p.id))
      if (record) {
        const plans = (record.classPlans ?? []).map((x) => (x.id === p.id ? { ...x, url: ref2.webUrl, ref: ref2.id, html: text } : x))
        await dataService.saveGrade({ ...record, classPlans: plans })
        await gradesCol.refresh()
      }
      setPlanPreview(text)
      setPlanEditUrl(ref2.webUrl)
      setPlanResult('Planificación actualizada al nuevo formato (PDF).')
    } catch {
      setPlanResult('No se pudo convertir la planificación anterior. Pulsa Regenerar con IA.')
    } finally {
      setPlanBusy(false)
    }
  }

  /** Pestañas de nivel: el coordinador solo ve su nivel; el docente/estudiante solo los niveles de sus aulas. */
  const ORDEN_NIVEL = ['Inicial', 'Primaria', 'Secundaria']
  const nivelDeAula = (a: Aula) => nivelShort(a.level || a.nivel || '')
  const allowedLevels = useMemo(() => {
    if (scope.kind === 'todos') {
      if (scope.level) return [nivelShort(scope.level)]
      return ORDEN_NIVEL
    }
    const set = new Set(aulas.map(nivelDeAula).filter(Boolean))
    return ORDEN_NIVEL.filter((l) => set.has(l))
  }, [scope, aulas])
  const [tabNivel, setTabNivel] = useState(() => {
    const p = qs.get('nivel')
    return p === 'Primario' ? 'Primaria' : p === 'Secundario' ? 'Secundaria' : (p === 'Inicial' || p === 'Primaria' || p === 'Secundaria') ? p : ''
  })
  useEffect(() => {
    if (allowedLevels.length && !allowedLevels.includes(tabNivel)) setTabNivel(allowedLevels[0])
  }, [allowedLevels, tabNivel])
  useEffect(() => {
    const n = qs.get('nivel')
    const tab = n === 'Primario' ? 'Primaria' : n === 'Secundario' ? 'Secundaria' : (n === 'Inicial' || n === 'Primaria' || n === 'Secundaria') ? n : ''
    if (tab) setTabNivel(tab)
    const v = qs.get('vista')
    if (puedeDocumentos && (v === 'documentos' || v === 'docentes')) setVistaAulas(v)
    else if (puedeCarga && v === 'carga') setVistaAulas('carga')
  }, [qs, puedeDocumentos, puedeCarga])
  const nivelActivo = allowedLevels.includes(tabNivel) ? tabNivel : (allowedLevels[0] ?? '')
  const docNivelActivo: 'Inicial' | 'Primario' | 'Secundario' = nivelActivo === 'Primaria' ? 'Primario' : nivelActivo === 'Secundaria' ? 'Secundario' : 'Inicial'
  const nivelDocenteActivo: 'Inicial' | 'Primaria' | 'Secundaria' = nivelActivo === 'Primaria' ? 'Primaria' : nivelActivo === 'Secundaria' ? 'Secundaria' : 'Inicial'
  const aulasTab = useMemo(() => aulas.filter((a) => nivelDeAula(a) === nivelActivo), [aulas, nivelActivo])

  const docenteDeAsignatura = (g: GradeSection): string => {
    const sid = subjectIdOf(g, subjects)
    const activas = assignmentsCol.items.filter((a) => a.gradeId === g.id && a.subjectId === sid)
    const nombres = [...new Set(activas.map((a) => a.teacherId))].map((id) => teacherById(id)?.fullName ?? '').filter(Boolean)
    if (nombres.length) return nombres.join(', ')
    const lead = g.leadTeacherId ? teacherById(g.leadTeacherId)?.fullName : ''
    return lead ?? ''
  }

  return (
    <div>
      <PageHeader
        title={pageTitle}
        subtitle={subtitle ?? 'Aulas del colegio. Entre a un aula para ver y gestionar sus asignaturas.'}
        actions={
          scope.kind === 'todos' && vistaAulas === 'aulas' ? (
            <Button appearance="secondary" icon={normalizando ? <Spinner size="tiny" /> : <DeleteRegular />} disabled={normalizando} onClick={() => void normalizarEnAulas()}>
              {normalizando ? 'Normalizando…' : 'Normalizar cursos'}
            </Button>
          ) : undefined
        }
      />
      {allowedLevels.length > 0 && (
        <TabList selectedValue={nivelActivo} onTabSelect={(_, d) => setTabNivel(d.value as string)} style={{ marginBottom: '14px' }}>
          {allowedLevels.map((l) => <Tab key={l} value={l}>{l}</Tab>)}
        </TabList>
      )}
      {(puedeDocumentos || puedeCarga) && allowedLevels.length > 0 && (
        <TabList selectedValue={vistaAulas} onTabSelect={(_, d) => setVistaAulas(d.value as VistaAulas)} style={{ marginBottom: '14px' }}>
          <Tab value="aulas">Aulas</Tab>
          {puedeDocumentos && <Tab value="documentos">Documentos MINERD</Tab>}
          {puedeDocumentos && <Tab value="docentes">Documentos Docentes</Tab>}
          {puedeCarga && <Tab value="carga">Carga horaria</Tab>}
        </TabList>
      )}
      {puedeDocumentos && vistaAulas === 'documentos' ? (
        <DocumentosMinerdPage
          embeddedLevel={docNivelActivo}
          subjectsByLevel={subjectsPorNivel}
          coursesByLevel={cursosPorNivel}
          subjectsByCourse={asignaturasPorCurso}
        />
      ) : puedeDocumentos && vistaAulas === 'docentes' ? (
        <DocumentosDocentesPage embeddedLevel={nivelDocenteActivo} />
      ) : puedeCarga && vistaAulas === 'carga' ? (
        <CargaHorariaPage
          embeddedLevel={nivelDocenteActivo}
          onChanged={() => { void gradesCol.refresh(); void assignmentsCol.refresh() }}
        />
      ) : aulasTab.length === 0 ? (
        <EmptyStateView title="Sin aulas" message={allowedLevels.length ? `No hay aulas en el nivel ${nivelActivo}.` : 'No hay aulas disponibles para este usuario.'} icon={<VideoRegular />} />
      ) : (
        <div className={styles.grid}>
          {aulasTab.map((a) => (
            <Card key={a.curso} className={styles.card} onClick={() => setSelected(a.curso)}>
              <div className={styles.imgWrap}>
                <AulaImg aula={a} className={styles.img} />
                {canManage && (
                  <Button className={styles.imgBtn} size="small" appearance="secondary" icon={<ImageRegular />} onClick={(e) => { e.stopPropagation(); setImgAula(a) }} aria-label="Cambiar imagen" />
                )}
              </div>
              <div className={styles.body}>
                <Text weight="semibold" size={400}>{a.curso}</Text>
                <div className={styles.chips}>
                  <span className={styles.chip}>{a.nivel}</span>
                  <span className={styles.chip}>{a.records.length} asignatura(s)</span>
                </div>
                <Text size={200} block style={{ color: 'var(--texto-suave)' }}>Maestro Guía: {maestroGuiaDe(a) || '—'}</Text>
                <span className={styles.link}>Abrir aula <ArrowRightRegular /></span>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={!!seleccion} onOpenChange={(_, d) => { if (!d.open) setSelected(null) }}>
        <DialogSurface style={{ maxWidth: 960 }}>
          <DialogBody>
            <DialogTitle>Aula · {seleccion?.curso ?? ''}</DialogTitle>
            <DialogContent>
              {seleccion && (
                <>
                  <div style={{ display: 'flex', gap: '16px', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap' }}>
                    <AulaImg aula={seleccion} style={{ width: '180px', height: '100px', objectFit: 'cover', borderRadius: '12px' }} />
                    <div>
                      <Text weight="semibold" size={500} block>{seleccion.curso}</Text>
                      <Text size={200} style={{ color: 'var(--texto-suave)' }}>{seleccion.nivel} · {seleccion.records.length} asignatura(s)</Text>
                      <Text size={200} block style={{ marginTop: '4px' }}>
                        <strong>Maestro Guía:</strong> {maestroGuia?.fullName ?? '—'}
                        {canManage && (
                          <Button
                            size="small"
                            appearance="subtle"
                            icon={<EditRegular />}
                            style={{ marginLeft: '6px' }}
                            onClick={() => { setGuiaSel(seleccion.records.find((r) => r.leadTeacherId)?.leadTeacherId ?? ''); setGuiaOpen(true) }}
                          >
                            Asignar docente
                          </Button>
                        )}
                      </Text>
                    </div>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      {canManage && <Button appearance="secondary" icon={<ImageRegular />} onClick={() => setImgAula(seleccion)}>Cambiar imagen</Button>}
                      {canManage && <Button appearance="primary" icon={<CheckmarkCircleRegular />} onClick={() => setPaseOpen(true)}>Pase de asistencia</Button>}
                      {canManage && <Button appearance="secondary" icon={<BookOpenRegular />} onClick={() => setHistOpen(true)}>Historial de asistencia</Button>}
                      {canManage && <Button appearance="secondary" icon={<AddRegular />} onClick={() => setNuevoEstOpen(true)}>Nuevo estudiante</Button>}
                      {canManage && <Button appearance="secondary" icon={<PeopleTeamRegular />} onClick={() => setLogOpen(true)}>Estudiantes agregados/eliminados</Button>}
                    </div>
                  </div>
                  <AulaSubjectsPanel
                    subjects={seleccion.records}
                    canManage={canManage}
                    onOpenSubject={onOpenSubject}
                    onPlanificarIA={(g) => abrirPlanIA(g)}
                    onPlanificacionAnual={onPlanificacionAnual}
                    onChanged={() => { void gradesCol.refresh(); void assignmentsCol.refresh(); void refreshCatalogs() }}
                    puedePaseAsignatura={(g) => !!user?.teacherId && assignmentsCol.items.some((a) => a.teacherId === user.teacherId && a.gradeId === g.id)}
                    onPaseAsignatura={(g) => { setPaseAsig(g); setPaseAsigOpen(true) }}
                    docenteDe={docenteDeAsignatura}
                  />

                  <div style={{ marginTop: '18px' }}>
                    <input ref={regRef} type="file" accept="application/pdf" style={{ display: 'none' }} onChange={(e) => void subirRegistro(e.target.files?.[0])} />
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', marginBottom: '8px' }}>
                      <Text weight="semibold" size={400}>Registro de Grado</Text>
                      {canManage && (
                        <Button appearance="primary" icon={subiendoReg ? <Spinner size="tiny" /> : <ArrowUploadRegular />} disabled={subiendoReg} onClick={() => regRef.current?.click()}>
                          {subiendoReg ? 'Subiendo…' : registroDe(seleccion.curso) ? 'Actualizar registro (PDF)' : 'Subir registro del grado (PDF)'}
                        </Button>
                      )}
                    </div>
                    {(() => {
                      const reg = registroDe(seleccion.curso)
                      if (!reg) return <Text size={200} style={{ color: 'var(--texto-suave)' }}>Aún no hay registro de grado para este curso.</Text>
                      return (
                        <div style={{ border: '1px solid var(--borde)', borderRadius: '10px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          <Text size={200}><strong>Curso:</strong> {reg.curso}</Text>
                          <Text size={200}><strong>Nivel:</strong> {reg.nivel}{reg.ciclo ? ` · ${reg.ciclo}` : ''}</Text>
                          <Text size={200}><strong>Estudiantes:</strong> {reg.estudiantes.length}</Text>
                          {reg.plantillaNombre && <Text size={200}><strong>PDF:</strong> {reg.plantillaNombre}</Text>}
                          <Text size={200}><strong>Actualizado:</strong> {reg.updatedAt.slice(0, 10)}</Text>
                          {reg.plantillaUrl && (
                            <div className={styles.actions}>
                              <Button size="small" appearance="secondary" as="a" href={reg.plantillaUrl} target="_blank" rel="noopener noreferrer">Ver PDF</Button>
                            </div>
                          )}
                        </div>
                      )
                    })()}
                  </div>

                  <div style={{ marginTop: '18px' }}>
                    <input ref={planRef} type="file" accept="application/pdf,.doc,.docx" style={{ display: 'none' }} onChange={(e) => void subirPlantillaPlan(e.target.files?.[0])} />
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap', marginBottom: '6px' }}>
                      <Text weight="semibold" size={400}>Documento ejemplo de planificación de clase</Text>
                      {canManage && (
                        <Button appearance="secondary" icon={subiendoPlan ? <Spinner size="tiny" /> : <ArrowUploadRegular />} disabled={subiendoPlan} onClick={() => planRef.current?.click()}>
                          {subiendoPlan ? 'Subiendo…' : seleccion.records[0]?.planTemplateName ? 'Cambiar documento ejemplo' : 'Subir documento ejemplo'}
                        </Button>
                      )}
                    </div>
                    <Text size={200} style={{ color: 'var(--texto-suave)' }}>
                      {seleccion.records[0]?.planTemplateName ? `Modelo actual: ${seleccion.records[0].planTemplateName}` : 'Aún no hay documento modelo para este curso.'}
                    </Text>
                  </div>

                  {!puedePlanificarIA && (
                    <div style={{ background: '#FDE7E9', border: '1px solid #B42318', borderRadius: '8px', padding: '10px 12px', marginTop: '10px' }}>
                      <Text weight="semibold" size={300} block style={{ color: '#B42318' }}>Falta información para la planificación del curso</Text>
                      <Text size={200} block style={{ color: '#B42318' }}>
                        Sube el <strong>Registro de Grado</strong> de este curso para habilitar la planificación del curso por asignatura.
                      </Text>
                    </div>
                  )}
                </>
              )}
            </DialogContent>
            <DialogActions>
              <Button appearance="secondary" onClick={() => setSelected(null)}>Cerrar</Button>
            </DialogActions>
          </DialogBody>
        </DialogSurface>
      </Dialog>

      <AulaImagenModal aula={imgAula} open={!!imgAula} onClose={() => setImgAula(null)} onSaved={() => { void gradesCol.refresh() }} />

      <PaseListaModal
        open={paseOpen}
        onClose={() => setPaseOpen(false)}
        course={seleccion ? seleccion.records[0] : null}
        estudiantes={estudiantesAula}
        periodId={activePeriodId}
        tomadoPor={user?.displayName ?? ''}
        todosEstudiantes={students.map((s) => ({ id: s.id, fullName: s.fullName }))}
        onAgregarEstudiante={agregarAlCurso}
        onQuitarEstudiante={quitarDelCurso}
      />

      <HistorialAsistenciaModal
        open={histOpen}
        onClose={() => setHistOpen(false)}
        course={seleccion ? seleccion.records[0] : null}
        totalEstudiantes={estudiantesAula.length}
      />

      <NuevoEstudianteModal
        open={nuevoEstOpen}
        onClose={() => setNuevoEstOpen(false)}
        defaultCourse={seleccion?.curso}
        onSaved={() => { void gradesCol.refresh(); void enrollmentsCol.refresh(); void refreshCatalogs() }}
      />

      <PaseListaModal
        open={paseAsigOpen}
        onClose={() => setPaseAsigOpen(false)}
        course={paseAsig}
        estudiantes={estudiantesAula}
        periodId={activePeriodId}
        tomadoPor={user?.displayName ?? ''}
        subjectId={paseAsig ? asignaturaDe(paseAsig) : ''}
        subjectName={paseAsig ? asignaturaDe(paseAsig) : undefined}
        todosEstudiantes={students.map((s) => ({ id: s.id, fullName: s.fullName }))}
        onAgregarEstudiante={agregarAlCurso}
        onQuitarEstudiante={quitarDelCurso}
      />

      <ModalForm
        open={guiaOpen}
        onOpenChange={(o) => { if (!o) setGuiaOpen(false) }}
        title="Asignar docente al aula"
        subtitle={`Docente encargado del curso ${seleccion?.curso ?? ''}.`}
        width={460}
        actions={
          <>
            <Button appearance="secondary" onClick={() => setGuiaOpen(false)} disabled={guiaBusy}>Cancelar</Button>
            <Button appearance="primary" disabled={guiaBusy} onClick={async () => { await asignarMaestroGuia(guiaSel); setGuiaOpen(false) }}>
              {guiaBusy ? 'Guardando…' : 'Guardar'}
            </Button>
          </>
        }
      >
        <FormField label="Docente">
          <Select value={guiaSel} onChange={(_, d) => setGuiaSel(d.value)}>
            <option value="">— Sin asignar —</option>
            {teachers.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
          </Select>
        </FormField>
      </ModalForm>

      <ModalForm
        open={addStudentOpen}
        onOpenChange={(o) => { if (!o) setAddStudentOpen(false) }}
        title="Agregar estudiante al aula"
        subtitle={`Curso ${seleccion?.curso ?? ''}. Queda registrada la fecha y el usuario que realiza la acción.`}
        width={640}
        actions={<Button appearance="secondary" onClick={() => setAddStudentOpen(false)}>Cerrar</Button>}
      >
        <FormField label="Buscar estudiante">
          <Input value={addStudentQuery} onChange={(_, d) => setAddStudentQuery(d.value)} placeholder="Nombre del estudiante…" />
        </FormField>
        <div style={{ maxHeight: '360px', overflowY: 'auto', marginTop: '8px' }}>
          {disponiblesAula.length === 0 ? (
            <Text size={200} style={{ color: 'var(--texto-suave)' }}>No hay estudiantes para agregar (todos están en el aula o no coinciden con la búsqueda).</Text>
          ) : (
            <Table size="small">
              <TableBody>
                {disponiblesAula.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell><Text weight="semibold">{s.fullName}</Text></TableCell>
                    <TableCell><Text size={200} style={{ color: 'var(--texto-suave)' }}>{s.gradeId ? (gradeById(s.gradeId)?.name ?? '') : 'Sin curso'}</Text></TableCell>
                    <TableCell align="right">
                      <Button size="small" appearance="primary" icon={agregando === s.id ? <Spinner size="tiny" /> : <AddRegular />} disabled={!!agregando} onClick={() => void agregarDesdeModal(s.id)}>Agregar</Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </ModalForm>

      <ModalForm
        open={logOpen}
        onOpenChange={(o) => { if (!o) setLogOpen(false) }}
        title="Estudiantes agregados y eliminados"
        subtitle={`Historial del aula ${seleccion?.curso ?? ''}.`}
        width={760}
        actions={<Button appearance="secondary" onClick={() => setLogOpen(false)}>Cerrar</Button>}
      >
        {movimientosAula.length === 0 ? (
          <Text size={200} style={{ color: 'var(--texto-suave)' }}>Aún no hay movimientos registrados para este aula.</Text>
        ) : (
          <Table size="small">
            <TableHeader>
              <TableRow>
                <TableHeaderCell>Estudiante</TableHeaderCell>
                <TableHeaderCell>Acción</TableHeaderCell>
                <TableHeaderCell>Fecha</TableHeaderCell>
                <TableHeaderCell>Usuario</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {movimientosAula.map((l) => (
                <TableRow key={l.id}>
                  <TableCell><Text weight="semibold">{l.studentName}</Text></TableCell>
                  <TableCell>
                    <Badge appearance="filled" color={l.action === 'agregado' ? 'success' : 'danger'}>
                      {l.action === 'agregado' ? 'Agregado' : 'Eliminado'}
                    </Badge>
                  </TableCell>
                  <TableCell>{l.date}</TableCell>
                  <TableCell>{l.byName ?? '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </ModalForm>

      <ModalForm
        open={planOpen}
        onOpenChange={(o) => { if (!o) setPlanOpen(false) }}
        title={planEditing ? 'Planificación del curso' : 'Crear planificación del curso'}
        subtitle="La IA la construye a partir del Registro de Grado (especificaciones curriculares) e incluye la ESPECIFICACIÓN CURRICULAR APLICADA POR PERÍODO (CE, Indicadores de Logro y Contenidos Claves)."
        width={820}
        actions={
          <>
            <Button appearance="secondary" onClick={() => setPlanOpen(false)} disabled={planBusy}>Cerrar</Button>
            {planPreview && <Button appearance="secondary" icon={<ArrowDownloadRegular />} disabled={planBusy} onClick={() => void downloadPlanPdf(planPreview, `Planificación del curso · ${planForm.asignatura}`)}>Descargar PDF</Button>}
            {planEditUrl && <Button appearance="secondary" as="a" href={planEditUrl} target="_blank" rel="noopener noreferrer" disabled={planBusy}>Abrir en OneDrive</Button>}
            <Button appearance="primary" icon={planBusy ? <Spinner size="tiny" /> : <SparkleRegular />} disabled={planBusy} onClick={() => void planificarIA()}>
              {planBusy ? 'Generando…' : planEditing ? 'Regenerar con IA' : 'Crear planificación con IA'}
            </Button>
          </>
        }
      >
        {seleccion && (
          <>
            {!planEditing ? (
              <>
                <FieldRow>
                  <FormField label="Asignatura">
                    <Select value={planForm.asignatura} onChange={(_, d) => setPlanForm({ ...planForm, asignatura: d.value })}>
                      {seleccion.records.map((r) => <option key={r.id} value={asignaturaDe(r)}>{asignaturaDe(r)}</option>)}
                    </Select>
                  </FormField>
                  <FormField label="Período académico">
                    <Input value={planForm.periodo} onChange={(_, d) => setPlanForm({ ...planForm, periodo: d.value })} />
                  </FormField>
                </FieldRow>
                <FormField label="Indicaciones para la IA (opcional)">
                  <Textarea value={planForm.observaciones} resize="vertical" onChange={(_, d) => setPlanForm({ ...planForm, observaciones: d.value })} />
                </FormField>
              </>
            ) : (
              <FormField
                label="Instrucciones para regenerar (¿qué deseas modificar?)"
                hint="Escribe los cambios que quieres aplicar a la planificación actual. La IA conservará el resto y aplicará solo lo indicado."
              >
                <Textarea
                  value={planForm.observaciones}
                  resize="vertical"
                  rows={4}
                  placeholder="Ej.: Agrega una actividad con Teams en el Período II y cambia la evaluación a una rúbrica."
                  onChange={(_, d) => setPlanForm({ ...planForm, observaciones: d.value })}
                />
              </FormField>
            )}
            {(planPreview || planPreviewUrl) && (
              <div>
                <Text weight="semibold" size={300} block style={{ marginBottom: '6px' }}>Planificación del curso</Text>
                {planPreviewUrl
                  ? <iframe title="Planificación" sandbox="" src={planPreviewUrl} style={PREVIEW_STYLE} />
                  : <iframe title="Planificación" sandbox="" srcDoc={planPreview} style={PREVIEW_STYLE} />}
              </div>
            )}
            {planResult && <Text size={200} block style={{ color: 'var(--texto-suave)' }}>{planResult}</Text>}
          </>
        )}
      </ModalForm>

      <ModalForm
        open={nuevoCursoOpen}
        onOpenChange={(o) => { if (!o) setNuevoCursoOpen(false) }}
        title="Nuevo curso / aula"
        subtitle="El nombre se construye automáticamente con Grado + Sección + Nivel."
        width={560}
        actions={
          <>
            <Button appearance="secondary" onClick={() => setNuevoCursoOpen(false)}>Cancelar</Button>
            <Button appearance="primary" icon={<AddRegular />} disabled={!nuevoCurso.grado} onClick={() => void crearCursoAula()}>
              Crear curso
            </Button>
          </>
        }
      >
        <FieldRow>
          <FormField label="Nivel" required>
            <Select value={nuevoCurso.nivel} onChange={(_, d) => setNuevoCurso({ ...nuevoCurso, nivel: d.value, grado: '' })}>
              <option value="Nivel Inicial">Inicial</option>
              <option value="Nivel Primario">Primaria</option>
              <option value="Nivel Secundario">Secundaria</option>
            </Select>
          </FormField>
          <FormField label="Sección" required>
            <Select value={nuevoCurso.seccion} onChange={(_, d) => setNuevoCurso({ ...nuevoCurso, seccion: d.value })}>
              {SECCIONES.map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
          </FormField>
        </FieldRow>
        <FormField label="Grado" required>
          <Select value={nuevoCurso.grado} onChange={(_, d) => setNuevoCurso({ ...nuevoCurso, grado: d.value })}>
            <option value="">Selecciona el grado…</option>
            {(nivelShort(nuevoCurso.nivel) === 'Inicial' ? INICIAL_GRADOS.map((gi) => gi.nombre) : GRADOS).map((gr) => <option key={gr} value={gr}>{gr}</option>)}
          </Select>
        </FormField>
        {nuevoCurso.grado && (
          <Text size={200}>Se creará el aula: <strong>{`${nuevoCurso.grado}.${nuevoCurso.seccion} · ${nivelShort(nuevoCurso.nivel)}`}</strong></Text>
        )}
      </ModalForm>
    </div>
  )
}

/** Vista de aulas para el portal de estudiantes: sus cursos y asignaturas matriculadas. */
export function StudentAulasView({ studentId }: { studentId: string }) {
  const navigate = useNavigate()
  const { subjects } = useApp()
  return (
    <AulasView
      scope={{ kind: 'estudiante', studentId }}
      pageTitle="Aulas por curso"
      subtitle="Cursos y asignaturas en los que estás matriculado."
      onOpenSubject={(g) => navigate(`/estudiantes/aulas/${g.id}/${encodeURIComponent(seccionDe(g))}/${subjectIdOf(g, subjects)}`)}
    />
  )
}

/**
 * Vista de aulas para gestión (Dirección, Tecnología y Coordinación): permite
 * "Abrir aula" (aula virtual de la asignatura) además de gestionar el aula.
 */
export function AulasViewManagement({ base, scope, pageTitle, subtitle }: { base: string; scope: AulaScope; pageTitle: string; subtitle?: string }) {
  const navigate = useNavigate()
  const { subjects } = useApp()
  const root = `/${base.split('/').filter(Boolean)[0] ?? ''}`
  return (
    <AulasView
      scope={scope}
      pageTitle={pageTitle}
      subtitle={subtitle}
      documentosMinerd
      cargaHoraria
      onOpenSubject={(g) => navigate(`${base}/${g.id}/${encodeURIComponent(seccionDe(g))}/${subjectIdOf(g, subjects)}/virtual`)}
      onPlanificacionAnual={() => navigate(`${root}/planificacion-anual`)}
    />
  )
}
