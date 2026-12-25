import { useEffect, useState } from 'react'
import { Button, Input, Select, Textarea, Text } from '@fluentui/react-components'
import { ArrowUploadRegular } from '@fluentui/react-icons'
import { ModalForm } from '../../../components/shared/ModalForm'
import { FormField } from '../../../components/shared/form'
import type {
  AcuerdoPedagogico,
  AcompanamientoProgramado,
  DimensionClave,
  EstadoAcuerdo,
  EstadoGeneral,
  FasePedagogica,
  FichaObservacion,
  ModalidadAcompanamiento,
  NivelPedagogico,
  PlanAcompanamiento,
  PlanMejoraPedagogica,
  RegistroRetroalimentacion,
  RegistroTransversal,
  RubricaDimension,
  RubricaCriterio,
  TipoTransversal,
} from '../../../types/auditoriaCoordinacion'
import { TIPOS_TRANSVERSALES, criteriosDeDimension, DIMENSION_NOMBRE } from '../../../services/auditoriaPedagogicaRubrica'
import { etiquetarEvidenciaPedagogica, sugerirEtiquetasConIA } from '../../../services/auditoriaPedagogicaTags'
import { genId } from '../../../utils/helpers'
import { dataService } from '../../../services/dataService'

export interface EvidenciaMetaForm {
  dimension: DimensionClave | 'Transversal'
  criterioId?: string
  fase: FasePedagogica
  nivel?: number
  categoria: string
  teacherId?: string
  docenteName?: string
  course?: string
  subject?: string
  modalidad?: ModalidadAcompanamiento
  descripcion: string
  validar: boolean
}

export interface FormBaseProps {
  open: boolean
  anio: string
  nivel: NivelPedagogico
  coordinadorId: string
  coordinadorName: string
  teachers: Array<{ id: string; fullName: string }>
  courses: string[]
  subjects: string[]
  rubrica: RubricaDimension[]
  onClose: () => void
  onUpload?: (file: File, meta: EvidenciaMetaForm) => Promise<string>
}

const ESTADOS_GENERALES: EstadoGeneral[] = ['Borrador', 'En proceso', 'Completado', 'Pendiente']
const MODALIDADES: ModalidadAcompanamiento[] = ['Presencial', 'Virtual', 'Híbrida']

function hoy(): string { return new Date().toISOString().slice(0, 10) }

function EvidenciaAdjunta({
  rubrica,
  defaultDimension,
  setFile,
  onMeta,
  file,
  descripcion,
  setDescripcion,
  dimension,
  setDimension,
  criterioId,
  setCriterioId,
  nivelEv,
  setNivelEv,
  validar,
  setValidar,
  iaSugerida,
  setIaSugerida,
}: {
  rubrica: RubricaDimension[]
  defaultDimension: DimensionClave | 'Transversal'
  setFile: (f: File | null) => void
  onMeta?: () => void
  file: File | null
  descripcion: string
  setDescripcion: (v: string) => void
  dimension: DimensionClave | 'Transversal'
  setDimension: (v: DimensionClave | 'Transversal') => void
  criterioId: string
  setCriterioId: (v: string) => void
  nivelEv: number
  setNivelEv: (v: number) => void
  validar: boolean
  setValidar: (v: boolean) => void
  iaSugerida: boolean
  setIaSugerida: (v: boolean) => void
}) {
  const criterios = criteriosDeDimension(rubrica, dimension)
  useEffect(() => {
    if (!criterios.some((c) => c.id === criterioId)) setCriterioId(criterios[0]?.id ?? '')
  }, [dimension, criterios, criterioId, setCriterioId])
  const [sugiriendo, setSugiriendo] = useState(false)

  const sugerirIA = async () => {
    if (!descripcion.trim()) return
    setSugiriendo(true)
    const s = await sugerirEtiquetasConIA(descripcion, file?.name ?? '')
    setSugiriendo(false)
    if (s?.dimension) {
      setDimension(s.dimension)
      const crits = criteriosDeDimension(rubrica, s.dimension)
      setCriterioId(crits[0]?.id ?? '')
      setIaSugerida(true)
      setValidar(false)
    }
  }

  const sugerirLocal = () => {
    const e = etiquetarEvidenciaPedagogica(descripcion, file?.name ?? '')
    if (e.dimension) {
      setDimension(e.dimension)
      const crits = criteriosDeDimension(rubrica, e.dimension)
      setCriterioId(crits[0]?.id ?? '')
      setIaSugerida(true)
      setValidar(false)
    }
    onMeta?.()
  }

  return (
    <div data-default-dimension={defaultDimension} style={{ background: '#F3F7FB', border: '1px solid #D7E6F2', borderRadius: '10px', padding: '10px 12px', marginTop: '8px' }}>
      <Text weight="semibold" block>Evidencia adjunta y etiquetado pedagógico</Text>
      <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '8px' }}>
        Adjunta un archivo y describe el fragmento. La IA puede sugerir etiquetas; una persona debe validarlas antes de que cuenten para puntajes.
      </Text>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px' }}>
        <FormField label="Archivo de evidencia">
          <input
            type="file"
            accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.jpg,.jpeg,.png,.webp"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            style={{ fontSize: '12px' }}
          />
        </FormField>
        <FormField label="Dimensión">
          <Select value={dimension} onChange={(_, d) => setDimension(d.value as DimensionClave | 'Transversal')}>
            {(['D1', 'D2', 'D3', 'D4', 'Transversal'] as const).map((d) => <option key={d} value={d}>{DIMENSION_NOMBRE[d]}</option>)}
          </Select>
        </FormField>
        <FormField label="Criterio de rúbrica">
          <Select value={criterioId} onChange={(_, d) => setCriterioId(d.value)} disabled={dimension === 'Transversal'}>
            <option value="">Sin criterio específico</option>
            {criterios.map((c: RubricaCriterio) => <option key={c.id} value={c.id}>{c.nombre} ({c.peso} pts)</option>)}
          </Select>
        </FormField>
        <FormField label="Nivel de desempeño">
          <Select value={String(nivelEv)} onChange={(_, d) => setNivelEv(Number(d.value))}>
            <option value="0">0 Â· Sin evidencia</option>
            <option value="1">1 Â· Incipiente</option>
            <option value="2">2 Â· En desarrollo</option>
            <option value="3">3 Â· Adecuado</option>
            <option value="4">4 Â· Destacado</option>
          </Select>
        </FormField>
        <FormField label="Fragmento / descripción">
          <Textarea value={descripcion} onChange={(_, d) => setDescripcion(d.value)} rows={2} placeholder="Describe la evidencia y el fragmento que la respalda." />
        </FormField>
      </div>
      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', marginTop: '8px' }}>
        <Button size="small" appearance="secondary" onClick={sugerirLocal}>Sugerir con reglas</Button>
        <Button size="small" appearance="secondary" disabled={sugiriendo} onClick={() => void sugerirIA()}>{sugiriendo ? 'Sugiriendo…' : 'Sugerir con IA'}</Button>
        {iaSugerida && <Text size={200} style={{ color: 'var(--texto-suave)' }}>Etiqueta sugerida por IA/reglas: requiere tu validación humana.</Text>}
        <label style={{ display: 'inline-flex', gap: '6px', alignItems: 'center', fontSize: '12px' }}>
          <input type="checkbox" checked={validar} onChange={(e) => setValidar(e.target.checked)} />
          Validado por persona
        </label>
      </div>
      <Text size={100} block style={{ color: 'var(--texto-suave)', marginTop: '4px' }}>
        Archivo seleccionado: {file ? file.name : 'ninguno (puedes Adjuntar evidencia solo con texto)'}
      </Text>
    </div>
  )
}

function useEvidenciaAdjunta(defaultDimension: DimensionClave | 'Transversal', open: boolean) {
  const [file, setFile] = useState<File | null>(null)
  const [descripcion, setDescripcion] = useState('')
  const [dimension, setDimension] = useState<DimensionClave | 'Transversal'>(defaultDimension)
  const [criterioId, setCriterioId] = useState('')
  const [nivelEv, setNivelEv] = useState(3)
  const [validar, setValidar] = useState(false)
  const [iaSugerida, setIaSugerida] = useState(false)
  useEffect(() => {
    if (!open) return
    setFile(null); setDescripcion(''); setDimension(defaultDimension); setCriterioId(''); setNivelEv(3); setValidar(false); setIaSugerida(false)
  }, [open, defaultDimension])
  const meta = (extra: Partial<EvidenciaMetaForm>): EvidenciaMetaForm => ({
    dimension, criterioId: criterioId || undefined, fase: defaultDimension === 'D1' ? 'Planificación' : defaultDimension === 'D4' ? 'Resultados' : 'Ejecución',
    nivel: nivelEv, categoria: 'Evidencia de acompañamiento', descripcion, validar, ...extra,
  })
  const hasEvidence = !!(file || descripcion.trim())
  return { file, setFile, descripcion, setDescripcion, dimension, setDimension, criterioId, setCriterioId, nivelEv, setNivelEv, validar, setValidar, iaSugerida, setIaSugerida, meta, hasEvidence }
}

export function FormularioPlan({ open, onClose, anio, nivel, coordinadorId, coordinadorName, teachers, rubrica, onUpload, initial }: FormBaseProps & { initial?: PlanAcompanamiento | null }) {
  const [form, setForm] = useState<PlanAcompanamiento>(() => initial ?? {
    id: genId('aplan'), anio, nivel, periodo: 'P1', mes: hoy().slice(0, 7), semana: '', coordinadorId, coordinadorName,
    docenteIds: [], docenteNames: [], objetivos: '', acciones: '', fechaInicio: hoy(), fechaFin: hoy(), estado: 'Borrador', evidenciasIds: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  })
  useEffect(() => { if (open && initial) setForm(initial) }, [open, initial])
  const ev = useEvidenciaAdjunta('D1', open)
  const [busy, setBusy] = useState(false)
  const guardar = async () => {
    setBusy(true)
    try {
      const docentes = teachers.filter((t) => form.docenteIds.includes(t.id))
      const evId = ev.hasEvidence && onUpload ? await onUpload(ev.file ?? new File([new Blob([ev.descripcion])], `${form.id}-evidencia.txt`, { type: 'text/plain' }), ev.meta({ categoria: 'Plan de acompañamiento', fase: 'Planificación' })) : ''
      await dataService.saveAudCoordPlan({
        ...form, id: form.id, anio, nivel, coordinadorId, coordinadorName, docenteNames: docentes.map((t) => t.fullName),
        evidenciasIds: evId ? [...new Set([...form.evidenciasIds, evId])] : form.evidenciasIds, updatedAt: new Date().toISOString(),
      })
      onClose()
    } finally { setBusy(false) }
  }
  return (
    <ModalForm open={open} onOpenChange={(o) => { if (!o) onClose() }} title={initial ? 'Editar plan de acompañamiento' : 'Nuevo plan de acompañamiento'} width={760}
      actions={<><Button appearance="secondary" onClick={onClose} disabled={busy}>Cancelar</Button><Button appearance="primary" icon={busy ? undefined : <ArrowUploadRegular />} onClick={() => void guardar()} disabled={busy}>{busy ? 'Guardando…' : 'Guardar plan'}</Button></>}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px' }}>
        <FormField label="Período"><Input value={form.periodo} onChange={(_, d) => setForm({ ...form, periodo: d.value })} placeholder="P1, P2, P3, P4" /></FormField>
        <FormField label="Mes"><Input type="month" value={form.mes.length >= 7 ? form.mes.slice(0, 7) : ''} onChange={(_, d) => setForm({ ...form, mes: d.value })} /></FormField>
        <FormField label="Semana"><Input value={form.semana ?? ''} onChange={(_, d) => setForm({ ...form, semana: d.value })} placeholder="Semana 1, Semana 2…" /></FormField>
        <FormField label="Inicio"><Input type="date" value={form.fechaInicio} onChange={(_, d) => setForm({ ...form, fechaInicio: d.value })} /></FormField>
        <FormField label="Fin"><Input type="date" value={form.fechaFin} onChange={(_, d) => setForm({ ...form, fechaFin: d.value })} /></FormField>
        <FormField label="Estado"><Select value={form.estado} onChange={(_, d) => setForm({ ...form, estado: d.value as EstadoGeneral })}>{ESTADOS_GENERALES.map((e) => <option key={e}>{e}</option>)}</Select></FormField>
      </div>
      <FormField label="Docentes acompañados">
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {teachers.map((t) => (
            <label key={t.id} style={{ display: 'inline-flex', gap: '4px', alignItems: 'center', fontSize: '12px' }}>
              <input
                type="checkbox"
                checked={form.docenteIds.includes(t.id)}
                onChange={(e) => setForm({ ...form, docenteIds: e.target.checked ? [...form.docenteIds, t.id] : form.docenteIds.filter((id) => id !== t.id) })}
              />
              {t.fullName}
            </label>
          ))}
          {teachers.length === 0 && <Text size={200} style={{ color: 'var(--texto-suave)' }}>Sin docentes en este nivel.</Text>}
        </div>
      </FormField>
      <FormField label="Objetivos"><Textarea value={form.objetivos} onChange={(_, d) => setForm({ ...form, objetivos: d.value })} rows={3} /></FormField>
      <FormField label="Acciones"><Textarea value={form.acciones} onChange={(_, d) => setForm({ ...form, acciones: d.value })} rows={3} /></FormField>
      <EvidenciaAdjunta rubrica={rubrica} defaultDimension="D1" {...ev} />
    </ModalForm>
  )
}

export function FormularioObservacion({ open, onClose, anio, nivel, coordinadorId, coordinadorName, teachers, courses, subjects, rubrica, onUpload, initial }: FormBaseProps & { initial?: FichaObservacion | null }) {
  const [form, setForm] = useState<FichaObservacion>(() => initial ?? {
    id: genId('aobs'), anio, nivel, fecha: hoy(), coordinadorId, coordinadorName, teacherId: teachers[0]?.id ?? '', docenteName: teachers[0]?.fullName ?? '',
    course: courses[0] ?? '', subject: subjects[0] ?? '', modalidad: 'Presencial', tema: '', planRef: '', observaciones: '', fortalezas: '', aspectosMejorar: '', acuerdosIds: [], evidenciasIds: [], usaIA: false, estado: 'Borrador', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  })
  useEffect(() => { if (open && initial) setForm(initial) }, [open, initial])
  const ev = useEvidenciaAdjunta('D2', open)
  const [busy, setBusy] = useState(false)
  const guardar = async () => {
    setBusy(true)
    try {
      const docente = teachers.find((t) => t.id === form.teacherId)
      const evId = ev.hasEvidence && onUpload ? await onUpload(ev.file ?? new File([new Blob([ev.descripcion])], `${form.id}-evidencia.txt`, { type: 'text/plain' }), ev.meta({ categoria: 'Ficha de observación', fase: 'Ejecución', teacherId: form.teacherId, docenteName: docente?.fullName, course: form.course, subject: form.subject, modalidad: form.modalidad })) : ''
      await dataService.saveAudCoordObservacion({
        ...form, id: form.id, anio, nivel, coordinadorId, coordinadorName, docenteName: docente?.fullName ?? form.docenteName,
        evidenciasIds: evId ? [...new Set([...form.evidenciasIds, evId])] : form.evidenciasIds, usaIA: form.usaIA || ev.iaSugerida, updatedAt: new Date().toISOString(),
      })
      onClose()
    } finally { setBusy(false) }
  }
  return (
    <ModalForm open={open} onOpenChange={(o) => { if (!o) onClose() }} title={initial ? 'Editar ficha de observación' : 'Nueva ficha de observación'} width={760}
      actions={<><Button appearance="secondary" onClick={onClose} disabled={busy}>Cancelar</Button><Button appearance="primary" icon={<ArrowUploadRegular />} onClick={() => void guardar()} disabled={busy}>{busy ? 'Guardando…' : 'Guardar observación'}</Button></>}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px' }}>
        <FormField label="Fecha"><Input type="date" value={form.fecha} onChange={(_, d) => setForm({ ...form, fecha: d.value })} /></FormField>
        <FormField label="Docente"><Select value={form.teacherId} onChange={(_, d) => setForm({ ...form, teacherId: d.value, docenteName: teachers.find((t) => t.id === d.value)?.fullName ?? '' })}>{teachers.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}</Select></FormField>
        <FormField label="Curso"><Select value={form.course} onChange={(_, d) => setForm({ ...form, course: d.value })}>{courses.map((c) => <option key={c}>{c}</option>)}</Select></FormField>
        <FormField label="Asignatura"><Select value={form.subject} onChange={(_, d) => setForm({ ...form, subject: d.value })}>{subjects.map((s) => <option key={s}>{s}</option>)}</Select></FormField>
        <FormField label="Modalidad"><Select value={form.modalidad} onChange={(_, d) => setForm({ ...form, modalidad: d.value as ModalidadAcompanamiento })}>{MODALIDADES.map((m) => <option key={m}>{m}</option>)}</Select></FormField>
        <FormField label="Estado"><Select value={form.estado} onChange={(_, d) => setForm({ ...form, estado: d.value as EstadoGeneral })}>{ESTADOS_GENERALES.map((e) => <option key={e}>{e}</option>)}</Select></FormField>
      </div>
      <FormField label="Tema observado"><Input value={form.tema} onChange={(_, d) => setForm({ ...form, tema: d.value })} /></FormField>
      <FormField label="Plan de referencia (opcional)"><Input value={form.planRef ?? ''} onChange={(_, d) => setForm({ ...form, planRef: d.value })} /></FormField>
      <FormField label="Observaciones"><Textarea value={form.observaciones} onChange={(_, d) => setForm({ ...form, observaciones: d.value })} rows={3} /></FormField>
      <FormField label="Fortalezas"><Textarea value={form.fortalezas} onChange={(_, d) => setForm({ ...form, fortalezas: d.value })} rows={2} /></FormField>
      <FormField label="Aspectos por mejorar"><Textarea value={form.aspectosMejorar} onChange={(_, d) => setForm({ ...form, aspectosMejorar: d.value })} rows={2} /></FormField>
      <EvidenciaAdjunta rubrica={rubrica} defaultDimension="D2" {...ev} />
    </ModalForm>
  )
}

export function FormularioRetroalimentacion({ open, onClose, anio, nivel, coordinadorId, coordinadorName, teachers, rubrica, onUpload, observaciones, initial }: FormBaseProps & { observaciones: FichaObservacion[]; initial?: RegistroRetroalimentacion | null }) {
  const [form, setForm] = useState<RegistroRetroalimentacion>(() => initial ?? {
    id: genId('aretro'), anio, nivel, observacionId: '', coordinadorId, coordinadorName, teacherId: teachers[0]?.id ?? '', docenteName: teachers[0]?.fullName ?? '',
    fechaObservacion: hoy(), fechaEntrega: hoy(), fechaLimite: hoy(), aTiempo: true, contenido: '', fortalezas: '', aspectosMejorar: '', evidenciasIds: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  })
  useEffect(() => { if (open && initial) setForm(initial) }, [open, initial])
  const ev = useEvidenciaAdjunta('D2', open)
  const [busy, setBusy] = useState(false)
  const guardar = async () => {
    setBusy(true)
    try {
      const evId = ev.hasEvidence && onUpload ? await onUpload(ev.file ?? new File([new Blob([ev.descripcion])], `${form.id}-evidencia.txt`, { type: 'text/plain' }), ev.meta({ categoria: 'Retroalimentación', fase: 'Resultados', teacherId: form.teacherId, docenteName: form.docenteName })) : ''
      const aTiempo = !!form.fechaEntrega && !!form.fechaLimite && form.fechaEntrega.slice(0, 10) <= form.fechaLimite.slice(0, 10)
      await dataService.saveAudCoordRetroalimentacion({
        ...form, id: form.id, anio, nivel, coordinadorId, coordinadorName,
        docenteName: teachers.find((t) => t.id === form.teacherId)?.fullName ?? form.docenteName,
        aTiempo, evidenciasIds: evId ? [...new Set([...form.evidenciasIds, evId])] : form.evidenciasIds, updatedAt: new Date().toISOString(),
      })
      onClose()
    } finally { setBusy(false) }
  }
  return (
    <ModalForm open={open} onOpenChange={(o) => { if (!o) onClose() }} title={initial ? 'Editar retroalimentación' : 'Nueva retroalimentación'} width={720}
      actions={<><Button appearance="secondary" onClick={onClose} disabled={busy}>Cancelar</Button><Button appearance="primary" icon={<ArrowUploadRegular />} onClick={() => void guardar()} disabled={busy}>{busy ? 'Guardando…' : 'Guardar retroalimentación'}</Button></>}>
      <FormField label="Observación relacionada (opcional)"><Select value={form.observacionId ?? ''} onChange={(_, d) => { const o = observaciones.find((x) => x.id === d.value); setForm({ ...form, observacionId: d.value, teacherId: o?.teacherId ?? form.teacherId, docenteName: o?.docenteName ?? form.docenteName, fechaObservacion: o?.fecha ?? form.fechaObservacion }) }}><option value="">Sin observación específica</option>{observaciones.map((o) => <option key={o.id} value={o.id}>{o.fecha} Â· {o.docenteName} Â· {o.tema}</option>)}</Select></FormField>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px' }}>
        <FormField label="Docente"><Select value={form.teacherId} onChange={(_, d) => setForm({ ...form, teacherId: d.value, docenteName: teachers.find((t) => t.id === d.value)?.fullName ?? '' })}>{teachers.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}</Select></FormField>
        <FormField label="Fecha observación"><Input type="date" value={form.fechaObservacion} onChange={(_, d) => setForm({ ...form, fechaObservacion: d.value })} /></FormField>
        <FormField label="Fecha límite"><Input type="date" value={form.fechaLimite} onChange={(_, d) => setForm({ ...form, fechaLimite: d.value })} /></FormField>
        <FormField label="Fecha de entrega"><Input type="date" value={form.fechaEntrega} onChange={(_, d) => setForm({ ...form, fechaEntrega: d.value })} /></FormField>
      </div>
      <FormField label="Contenido de retroalimentación"><Textarea value={form.contenido} onChange={(_, d) => setForm({ ...form, contenido: d.value })} rows={3} /></FormField>
      <FormField label="Fortalezas"><Textarea value={form.fortalezas} onChange={(_, d) => setForm({ ...form, fortalezas: d.value })} rows={2} /></FormField>
      <FormField label="Aspectos por mejorar"><Textarea value={form.aspectosMejorar} onChange={(_, d) => setForm({ ...form, aspectosMejorar: d.value })} rows={2} /></FormField>
      <EvidenciaAdjunta rubrica={rubrica} defaultDimension="D2" {...ev} />
    </ModalForm>
  )
}

export function FormularioAcuerdo({ open, onClose, anio, nivel, coordinadorId, coordinadorName, teachers, rubrica, onUpload, initial, observacionId, teacherId }: FormBaseProps & { initial?: AcuerdoPedagogico | null; observacionId?: string; teacherId?: string }) {
  const [form, setForm] = useState<AcuerdoPedagogico>(() => initial ?? {
    id: genId('aacdo'), anio, nivel, observacionId, coordinadorId, coordinadorName, teacherId: teacherId ?? teachers[0]?.id ?? '', docenteName: teachers.find((t) => t.id === teacherId)?.fullName ?? teachers[0]?.fullName ?? '',
    descripcion: '', responsable: '', fechaLimite: hoy(), estado: 'Pendiente', seguimiento: '', evidenciasIds: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  })
  useEffect(() => { if (open && initial) setForm(initial) }, [open, initial])
  const ev = useEvidenciaAdjunta('D2', open)
  const [busy, setBusy] = useState(false)
  const guardar = async () => {
    setBusy(true)
    try {
      const docente = teachers.find((t) => t.id === form.teacherId)
      const evId = ev.hasEvidence && onUpload ? await onUpload(ev.file ?? new File([new Blob([ev.descripcion])], `${form.id}-evidencia.txt`, { type: 'text/plain' }), ev.meta({ categoria: 'Acuerdo', fase: 'Ejecución', teacherId: form.teacherId, docenteName: docente?.fullName })) : ''
      await dataService.saveAudCoordAcuerdo({
        ...form, id: form.id, anio, nivel, coordinadorId, coordinadorName, docenteName: docente?.fullName ?? form.docenteName,
        evidenciasIds: evId ? [...new Set([...form.evidenciasIds, evId])] : form.evidenciasIds, updatedAt: new Date().toISOString(),
      })
      onClose()
    } finally { setBusy(false) }
  }
  return (
    <ModalForm open={open} onOpenChange={(o) => { if (!o) onClose() }} title={initial ? 'Editar acuerdo' : 'Nuevo acuerdo'} width={740}
      actions={<><Button appearance="secondary" onClick={onClose} disabled={busy}>Cancelar</Button><Button appearance="primary" onClick={() => void guardar()} disabled={busy}>{busy ? 'Guardando…' : 'Guardar acuerdo'}</Button></>}>
      <FormField label="Descripción del acuerdo"><Textarea value={form.descripcion} onChange={(_, d) => setForm({ ...form, descripcion: d.value })} rows={2} /></FormField>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px' }}>
        <FormField label="Docente"><Select value={form.teacherId} onChange={(_, d) => setForm({ ...form, teacherId: d.value, docenteName: teachers.find((t) => t.id === d.value)?.fullName ?? '' })}>{teachers.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}</Select></FormField>
        <FormField label="Responsable"><Input value={form.responsable} onChange={(_, d) => setForm({ ...form, responsable: d.value })} /></FormField>
        <FormField label="Fecha límite"><Input type="date" value={form.fechaLimite} onChange={(_, d) => setForm({ ...form, fechaLimite: d.value })} /></FormField>
        <FormField label="Estado"><Select value={form.estado} onChange={(_, d) => setForm({ ...form, estado: d.value as EstadoAcuerdo })}>{(['Pendiente', 'Cumplido', 'Vencido'] as const).map((e) => <option key={e}>{e}</option>)}</Select></FormField>
        <FormField label="Fecha de cumplimiento"><Input type="date" value={form.fechaCumplimiento ?? ''} onChange={(_, d) => setForm({ ...form, fechaCumplimiento: d.value })} /></FormField>
      </div>
      <FormField label="Seguimiento"><Textarea value={form.seguimiento} onChange={(_, d) => setForm({ ...form, seguimiento: d.value })} rows={2} /></FormField>
      <EvidenciaAdjunta rubrica={rubrica} defaultDimension="D2" {...ev} />
    </ModalForm>
  )
}

export function FormularioPlanMejora({ open, onClose, anio, nivel, coordinadorId, coordinadorName, teachers, rubrica, onUpload, initial }: FormBaseProps & { initial?: PlanMejoraPedagogica | null }) {
  const [form, setForm] = useState<PlanMejoraPedagogica>(() => initial ?? {
    id: genId('amejora'), anio, nivel, coordinadorId, coordinadorName, teacherId: '', docenteName: '', diagnostico: '', objetivos: '', acciones: '', responsable: '', fechaInicio: hoy(), fechaFin: hoy(), estado: 'Borrador', resultados: '', evidenciasIds: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  })
  useEffect(() => { if (open && initial) setForm(initial) }, [open, initial])
  const ev = useEvidenciaAdjunta('D4', open)
  const [busy, setBusy] = useState(false)
  const guardar = async () => {
    setBusy(true)
    try {
      const evId = ev.hasEvidence && onUpload ? await onUpload(ev.file ?? new File([new Blob([ev.descripcion])], `${form.id}-evidencia.txt`, { type: 'text/plain' }), ev.meta({ categoria: 'Plan de mejora', fase: 'Resultados', teacherId: form.teacherId, docenteName: form.docenteName })) : ''
      await dataService.saveAudCoordPlanMejora({
        ...form, id: form.id, anio, nivel, coordinadorId, coordinadorName,
        evidenciasIds: evId ? [...new Set([...form.evidenciasIds, evId])] : form.evidenciasIds, updatedAt: new Date().toISOString(),
      })
      onClose()
    } finally { setBusy(false) }
  }
  return (
    <ModalForm open={open} onOpenChange={(o) => { if (!o) onClose() }} title={initial ? 'Editar plan de mejora' : 'Nuevo plan de mejora'} width={740}
      actions={<><Button appearance="secondary" onClick={onClose} disabled={busy}>Cancelar</Button><Button appearance="primary" icon={<ArrowUploadRegular />} onClick={() => void guardar()} disabled={busy}>{busy ? 'Guardando…' : 'Guardar plan de mejora'}</Button></>}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px' }}>
        <FormField label="Docente (opcional)"><Select value={form.teacherId ?? ''} onChange={(_, d) => setForm({ ...form, teacherId: d.value, docenteName: teachers.find((t) => t.id === d.value)?.fullName ?? '' })}><option value="">Área / centro</option>{teachers.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}</Select></FormField>
        <FormField label="Inicio"><Input type="date" value={form.fechaInicio} onChange={(_, d) => setForm({ ...form, fechaInicio: d.value })} /></FormField>
        <FormField label="Fin"><Input type="date" value={form.fechaFin} onChange={(_, d) => setForm({ ...form, fechaFin: d.value })} /></FormField>
        <FormField label="Responsable"><Input value={form.responsable} onChange={(_, d) => setForm({ ...form, responsable: d.value })} /></FormField>
        <FormField label="Estado"><Select value={form.estado} onChange={(_, d) => setForm({ ...form, estado: d.value as EstadoGeneral })}>{ESTADOS_GENERALES.map((e) => <option key={e}>{e}</option>)}</Select></FormField>
      </div>
      <FormField label="Diagnóstico"><Textarea value={form.diagnostico} onChange={(_, d) => setForm({ ...form, diagnostico: d.value })} rows={2} /></FormField>
      <FormField label="Objetivos"><Textarea value={form.objetivos} onChange={(_, d) => setForm({ ...form, objetivos: d.value })} rows={2} /></FormField>
      <FormField label="Acciones"><Textarea value={form.acciones} onChange={(_, d) => setForm({ ...form, acciones: d.value })} rows={2} /></FormField>
      <FormField label="Resultados"><Textarea value={form.resultados} onChange={(_, d) => setForm({ ...form, resultados: d.value })} rows={2} /></FormField>
      <EvidenciaAdjunta rubrica={rubrica} defaultDimension="D4" {...ev} />
    </ModalForm>
  )
}

export function FormularioTransversal({ open, onClose, anio, nivel, coordinadorId, coordinadorName, teachers, rubrica, onUpload }: FormBaseProps) {
  const [form, setForm] = useState<RegistroTransversal>(() => ({
    id: genId('atrans'), anio, nivel, coordinadorId, coordinadorName, teacherId: '', docenteName: '', tipo: 'Liderazgo y manejo de conflictos', fecha: hoy(), descripcion: '', evidenciasIds: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  }))
  const ev = useEvidenciaAdjunta('Transversal', open)
  const [busy, setBusy] = useState(false)
  const guardar = async () => {
    setBusy(true)
    try {
      const evId = ev.hasEvidence && onUpload ? await onUpload(ev.file ?? new File([new Blob([ev.descripcion])], `${form.id}-evidencia.txt`, { type: 'text/plain' }), ev.meta({ categoria: `Transversal: ${form.tipo}`, fase: 'Resultados', teacherId: form.teacherId, docenteName: form.docenteName })) : ''
      await dataService.saveAudCoordTransversal({
        ...form, evidenciasIds: evId ? [...new Set([...form.evidenciasIds, evId])] : form.evidenciasIds, updatedAt: new Date().toISOString(),
      })
      onClose()
    } finally { setBusy(false) }
  }
  return (
    <ModalForm open={open} onOpenChange={(o) => { if (!o) onClose() }} title="Registro transversal (sin puntaje)" width={720}
      actions={<><Button appearance="secondary" onClick={onClose} disabled={busy}>Cancelar</Button><Button appearance="primary" onClick={() => void guardar()} disabled={busy}>{busy ? 'Guardando…' : 'Guardar registro'}</Button></>}>
      <Text size={200} block style={{ color: 'var(--texto-suave)', marginBottom: '8px' }}>Estas áreas se registran aparte y no suman puntos en las dimensiones D1–D4.</Text>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px' }}>
        <FormField label="Tipo"><Select value={form.tipo} onChange={(_, d) => setForm({ ...form, tipo: d.value as TipoTransversal })}>{TIPOS_TRANSVERSALES.map((t) => <option key={t}>{t}</option>)}</Select></FormField>
        <FormField label="Fecha"><Input type="date" value={form.fecha} onChange={(_, d) => setForm({ ...form, fecha: d.value })} /></FormField>
        <FormField label="Docente (opcional)"><Select value={form.teacherId ?? ''} onChange={(_, d) => setForm({ ...form, teacherId: d.value, docenteName: teachers.find((t) => t.id === d.value)?.fullName ?? '' })}><option value="">General</option>{teachers.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}</Select></FormField>
      </div>
      <FormField label="Descripción"><Textarea value={form.descripcion} onChange={(_, d) => setForm({ ...form, descripcion: d.value })} rows={3} /></FormField>
      <EvidenciaAdjunta rubrica={rubrica} defaultDimension="Transversal" {...ev} />
    </ModalForm>
  )
}

export function FormularioCalendario({ open, onClose, anio, nivel, coordinadorId, coordinadorName, teachers, courses, subjects }: FormBaseProps) {
  const [form, setForm] = useState<AcompanamientoProgramado>(() => ({
    id: genId('acal'), anio, nivel, fecha: hoy(), hora: '09:00', coordinadorId, coordinadorName, teacherId: teachers[0]?.id ?? '', docenteName: teachers[0]?.fullName ?? '',
    course: courses[0] ?? '', subject: subjects[0] ?? '', modalidad: 'Presencial', tipo: 'Observación de clase', estado: 'Programado', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
  }))
  const guardar = async () => {
    await dataService.saveAudCoordCalendario({
      ...form, docenteName: teachers.find((t) => t.id === form.teacherId)?.fullName ?? form.docenteName, updatedAt: new Date().toISOString(),
      })
    onClose()
  }
  return (
    <ModalForm open={open} onOpenChange={(o) => { if (!o) onClose() }} title="Programar acompañamiento" width={720}
      actions={<><Button appearance="secondary" onClick={onClose}>Cancelar</Button><Button appearance="primary" onClick={() => void guardar()}>Guardar en calendario</Button></>}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px' }}>
        <FormField label="Fecha"><Input type="date" value={form.fecha} onChange={(_, d) => setForm({ ...form, fecha: d.value })} /></FormField>
        <FormField label="Hora"><Input type="time" value={form.hora} onChange={(_, d) => setForm({ ...form, hora: d.value })} /></FormField>
        <FormField label="Tipo"><Select value={form.tipo} onChange={(_, d) => setForm({ ...form, tipo: d.value as AcompanamientoProgramado['tipo'] })}>{(['Observación de clase', 'Asesoría individual', 'Asesoría colectiva', 'Grupo pedagógico', 'Seguimiento de acuerdos'] as const).map((t) => <option key={t}>{t}</option>)}</Select></FormField>
        <FormField label="Docente"><Select value={form.teacherId} onChange={(_, d) => setForm({ ...form, teacherId: d.value, docenteName: teachers.find((t) => t.id === d.value)?.fullName ?? '' })}>{teachers.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}</Select></FormField>
        <FormField label="Curso"><Select value={form.course} onChange={(_, d) => setForm({ ...form, course: d.value })}>{courses.map((c) => <option key={c}>{c}</option>)}</Select></FormField>
        <FormField label="Asignatura"><Select value={form.subject} onChange={(_, d) => setForm({ ...form, subject: d.value })}>{subjects.map((s) => <option key={s}>{s}</option>)}</Select></FormField>
        <FormField label="Modalidad"><Select value={form.modalidad} onChange={(_, d) => setForm({ ...form, modalidad: d.value as ModalidadAcompanamiento })}>{MODALIDADES.map((m) => <option key={m}>{m}</option>)}</Select></FormField>
        <FormField label="Estado"><Select value={form.estado} onChange={(_, d) => setForm({ ...form, estado: d.value as AcompanamientoProgramado['estado'] })}>{(['Programado', 'Realizado', 'Cancelado'] as const).map((e) => <option key={e}>{e}</option>)}</Select></FormField>
      </div>
    </ModalForm>
  )
}

