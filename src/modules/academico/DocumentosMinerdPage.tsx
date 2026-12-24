import { useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Button, Input, Select, Spinner, Tab, TabList, Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow, Text, makeStyles, useToastController } from '@fluentui/react-components'
import { ArrowUploadRegular, DeleteRegular, OpenRegular, SearchRegular } from '@fluentui/react-icons'
import { PageHeader } from '../../components/shared/PageHeader'
import { ModalForm } from '../../components/shared/ModalForm'
import { FormField } from '../../components/shared/form'
import { useApp } from '../../context/useApp'
import { dataService } from '../../services/dataService'
import { useCollection } from '../../hooks/useCollection'
import { uploadDocenteFile, deleteDocenteFile } from '../../services/docenteDocs'
import { graphErrorMessage } from '../../services/graph'
import { genId } from '../../utils/helpers'
import type { MinerdDoc } from '../../types'

const LEVELS = ['Inicial', 'Primario', 'Secundario']

interface Cat { key: string; label: string }

const COMMON_CATS: Cat[] = [
  { key: '01_normativa_y_evaluacion', label: '01 · Normativa y evaluación' },
  { key: '02_calendario_y_temporalizacion', label: '02 · Calendario y temporalización' },
  { key: '03_ejes_transversales_y_diversidad', label: '03 · Ejes transversales y diversidad' },
]

const LEVEL_CATS: Record<string, Cat[]> = {
  Inicial: [
    { key: '01_base_curricular_y_mallas', label: '01 · Base curricular y mallas' },
    { key: '02_tiempo_y_jornada_diaria', label: '02 · Tiempo y jornada diaria' },
    { key: '03_guias_planificacion_didactica', label: '03 · Guías de planificación didáctica' },
    { key: '04_recursos_y_rincones', label: '04 · Recursos y rincones' },
    { key: '05_evaluacion_y_registro', label: '05 · Evaluación y registro' },
  ],
  Primario: [
    { key: '01_base_curricular_y_mallas', label: '01 · Base curricular y mallas' },
    { key: '02_carga_horaria', label: '02 · Carga horaria' },
    { key: '03_guias_planificacion_y_articulacion', label: '03 · Guías de planificación y articulación' },
    { key: '04_recursos_y_libro_abierto', label: '04 · Recursos y Libro Abierto' },
    { key: '05_evaluacion_y_registro', label: '05 · Evaluación y registro' },
  ],
  Secundario: [
    { key: '01_base_curricular_y_salidas_optativas', label: '01 · Base curricular y salidas optativas' },
    { key: '02_matriz_carga_horaria', label: '02 · Matriz de carga horaria' },
    { key: '03_guias_planificacion_y_articulacion', label: '03 · Guías de planificación y articulación' },
    { key: '04_recursos_tic_y_libro_abierto', label: '04 · Recursos TIC y Libro Abierto' },
    { key: '05_evaluacion_y_registro', label: '05 · Evaluación y registro' },
    { key: '06_pruebas_nacionales_y_diagnosticas', label: '06 · Pruebas nacionales y diagnósticas' },
  ],
}

const COMMON_KEYS = new Set(COMMON_CATS.map((c) => c.key))
const catLabel = (nivel: string, key: string): string => {
  const all = [...COMMON_CATS, ...(LEVEL_CATS[nivel] ?? [])]
  return all.find((c) => c.key === key)?.label ?? key
}

const OFFICIAL_DOCS: MinerdDoc[] = [
  { id: 'minerd-of-01', nivel: 'Comunes', categoria: '01_normativa_y_evaluacion', asignatura: 'General', title: 'Manual Operativo de Centro Educativo Público', fileName: 'Manual_Operativo_Centro_Educativo_Publico.pdf', webUrl: 'https://www.sismap.gob.do/Educacion/uploads/evidencias/101b-0005809-1002.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-02', nivel: 'Comunes', categoria: '01_normativa_y_evaluacion', asignatura: 'General', title: 'Código de Ética de Centros Educativos', fileName: 'Codigo_de_Etica_Centros_Educativos.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/repositorio-de-documentaciones/atAq-codigo-de-etica-centros-educativospdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-03', nivel: 'Comunes', categoria: '03_ejes_transversales_y_diversidad', asignatura: 'General', title: 'Naturaleza de las Áreas Curriculares (2020)', fileName: 'Naturaleza_de_las_Areas_Curriculares_2020.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-general-de-curriculo/2fPZ-naturaleza-de-las-areas-curriculares-2020-web-1pdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-04', nivel: 'Inicial', categoria: '01_base_curricular_y_mallas', asignatura: 'General', title: 'Diseño Curricular Nivel Inicial', fileName: 'Diseno_Curricular_Nivel_Inicial_MINERD.pdf', webUrl: 'https://ministeriodeeducacion.gob.do/docs/direccion-general-de-curriculo/raHf-nivel-inicial-diseno-curricular-actualizado-webpdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-05', nivel: 'Inicial', categoria: '01_base_curricular_y_mallas', asignatura: 'General', title: 'Adecuación Curricular Nivel Inicial 2023', fileName: 'Adecuacion_Curricular_Nivel_Inicial_2023.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-general-de-curriculo/1Z1p-adecuacion-curricular-nivel-inicial-final-2023pdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-06', nivel: 'Primario', categoria: '01_base_curricular_y_mallas', asignatura: 'General', title: 'Diseño Curricular Nivel Primario – Primer Ciclo', fileName: 'Diseno_Curricular_Nivel_Primario_Primer_Ciclo.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-general-de-educacion-primaria/Jazg-diseno-curricular-nivel-primario-primer-ciclopdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-07', nivel: 'Primario', categoria: '01_base_curricular_y_mallas', asignatura: 'General', title: 'Diseño Curricular Nivel Primario – Segundo Ciclo', fileName: 'Diseno_Curricular_Nivel_Primario_Segundo_Ciclo.pdf', webUrl: 'https://ministeriodeeducacion.gob.do/docs/direccion-general-de-curriculo/gZol-diseno-curricular-del-nivel-primario-segundo-ciclopdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-08', nivel: 'Primario', categoria: '01_base_curricular_y_mallas', asignatura: 'General', title: 'Adecuación Curricular Primaria', fileName: 'Adecuacion_Curricular_Primaria.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-general-de-curriculo/lq58-adecuacion-curricular-primariapdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-09', nivel: 'Secundario', categoria: '01_base_curricular_y_salidas_optativas', asignatura: 'General', title: 'Diseño Curricular Nivel Secundario – Primer Ciclo', fileName: 'Diseno_Curricular_Nivel_Secundario_Primer_Ciclo.pdf', webUrl: 'https://ministeriodeeducacion.gob.do/docs/direccion-general-de-curriculo/RtcE-diseno-curricular-del-nivel-secundario-primer-ciclopdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-10', nivel: 'Secundario', categoria: '01_base_curricular_y_salidas_optativas', asignatura: 'General', title: 'Diseño Curricular Secundario – Segundo Ciclo – Salidas Optativas (Modalidad Académica)', fileName: 'Diseno_Curricular_Secundario_Segundo_Ciclo_Salidas_Optativas_Modalidad_Academica.pdf', webUrl: 'https://ministeriodeeducacion.gob.do/docs/direccion-general-de-curriculo/diseno-curricular/KP2I-secundaria-segundo-ciclo-salidas-optativas-modalidad-academicapdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-11', nivel: 'Secundario', categoria: '01_base_curricular_y_salidas_optativas', asignatura: 'General', title: 'Adecuación Curricular Secundaria 2023', fileName: 'Adecuacion_Curricular_Secundaria_2023.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-general-de-curriculo/Ht7X-adecuacion-secundaria-2023pdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-12', nivel: 'Secundario', categoria: '01_base_curricular_y_salidas_optativas', asignatura: 'General', title: 'Diseño Curricular de Música', fileName: 'Diseno_Curricular_Musica.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-general-de-curriculo/5kpG-diseno-curricular-de-musica-webpdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-13', nivel: 'Secundario', categoria: '01_base_curricular_y_salidas_optativas', asignatura: 'General', title: 'Diseño Curricular de Artes Escénicas', fileName: 'Diseno_Curricular_Artes_Escenicas.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-general-de-curriculo/KscZ-diseno-curricular-de-artes-escenicas-web-1pdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-14', nivel: 'Comunes', categoria: '01_normativa_y_evaluacion', asignatura: 'General', title: 'Ordenanza 02-2016 – Evaluación de los Aprendizajes (Inicial y Primaria)', fileName: 'Ordenanza_02-2016_Evaluacion_Inicial_y_Primaria.pdf', webUrl: 'https://ministeriodeeducacion.gob.do/transparencia/file/descarga?fileNombre=Ordenanza+2-2016+que+establece+el+sistema+de+evaluaci%C3%B3n+de+los+aprendizajes+en+la+Educaci%C3%B3n+Inicial+y+Primaria+en+correspondencia+con+el+curr%C3%ADculo+revisado+y+actualizado.pdf&fileExt=pdf&fileName=tMB-ordenanza-2-2016-que-establece-del-sistema-de-evaluacion-de-los-aprendizajes-en-la-educacion-inicial-y-primaria-en-correspondencia-con-el-curriculo-revisado-y-actualizadopdf.pdf&category=base-legal-de-la-institucion&subcategory=otras-normativas', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-15', nivel: 'Comunes', categoria: '01_normativa_y_evaluacion', asignatura: 'General', title: 'Ordenanza 03-2023 – Currículo Adecuado (Inicial, Primario y Secundario)', fileName: 'Ordenanza_03-2023_Curriculo_Adecuado.pdf', webUrl: 'https://www.colegioquisqueya.edu.do/wp-content/uploads/2024/05/Ordenanza_03_2023.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-16', nivel: 'Comunes', categoria: '02_calendario_y_temporalizacion', asignatura: 'General', title: 'Calendario Escolar 2026-2027', fileName: 'Calendario_Escolar_2026-2027.pdf', webUrl: 'https://ministeriodeeducacion.gob.do/media/05d94e27834e69638914e5a1755bbb9965f30385calendario-escolar-2026-2027pdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-17', nivel: 'Comunes', categoria: '02_calendario_y_temporalizacion', asignatura: 'General', title: 'Ordenanza 02-2019 – Distribución y Buen Uso del Tiempo', fileName: 'Ordenanza_02-2019_Distribucion_Buen_Uso_Tiempo.pdf', webUrl: 'https://duarteanalitica.com/wp-content/uploads/2021/10/Ordenanza-02-2019.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-18', nivel: 'Primario', categoria: '02_carga_horaria', asignatura: 'General', title: 'Carga Horaria – Nivel Primario – Primer Ciclo', fileName: 'Carga_Horaria_Primer_Ciclo.pdf', webUrl: 'https://www.sismap.gob.do/Educacion/uploads/evidencias/603b-16322-0805-CARGAHORARIOPORGRADOYMODALIDAD-2-.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-19', nivel: 'Primario', categoria: '02_carga_horaria', asignatura: 'General', title: 'Carga Horaria – Nivel Primario – Segundo Ciclo', fileName: 'Carga_Horaria_Segundo_Ciclo.pdf', webUrl: 'https://www.sismap.gob.do/Educacion/uploads/evidencias/603b-01729-0503.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-20', nivel: 'Secundario', categoria: '02_matriz_carga_horaria', asignatura: 'General', title: 'Matriz de Carga Horaria – Nivel Secundario', fileName: 'Matriz_Carga_Horaria_Secundario.pdf', webUrl: 'https://www.sismap.gob.do/Educacion/uploads/evidencias/603b-16322-0805-CARGAHORARIOPORGRADOYMODALIDAD-2-.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-21', nivel: 'Secundario', categoria: '01_base_curricular_y_salidas_optativas', asignatura: 'General', title: 'Componente Académico, Técnico-Profesional y Artes (Secundario)', fileName: 'Componente_Academico_Tecnico_Profesional_y_Artes.pdf', webUrl: 'https://ministeriodeeducacion.gob.do/docs/direccion-general-de-curriculo/hp5g-componente-academico-tecnico-prof-y-artespdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
]

const useStyles = makeStyles({
  filters: { display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', margin: '12px 0' },
  tableWrap: { border: '1px solid var(--borde)', borderRadius: '12px', background: 'var(--superficie)', overflow: 'hidden' },
  actions: { display: 'flex', gap: '4px', flexWrap: 'wrap' },
  hint: { background: 'linear-gradient(135deg,#EAF3FB,#F6FBFE)', border: '1px solid #CFE5F3', borderRadius: '10px', padding: '10px 12px', marginBottom: '12px', fontSize: '12.5px' },
})

/** Gestor de documentos curriculares, normativos y de planificación del MINERD. */
export function DocumentosMinerdPage() {
  const styles = useStyles()
  const toaster = useToastController()
  const { user, subjects } = useApp()
  const [sp] = useSearchParams()
  const docsCol = useCollection<MinerdDoc>(dataService.getMinerdDocs, dataService.saveMinerdDoc, dataService.deleteMinerdDoc)

  const paramNivel = sp.get('nivel') ?? ''
  const initialNivel = paramNivel === 'Primaria' ? 'Primario' : (LEVELS.includes(paramNivel) ? paramNivel : 'Inicial')

  const [nivel, setNivel] = useState(initialNivel)
  const [fCat, setFCat] = useState('')
  const [fAsig, setFAsig] = useState(sp.get('asignatura') ?? '')
  const [q, setQ] = useState('')

  const [open, setOpen] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [selCat, setSelCat] = useState('')
  const [selAsig, setSelAsig] = useState('General')
  const [selTitle, setSelTitle] = useState('')
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const cats = useMemo(() => [...COMMON_CATS, ...(LEVEL_CATS[nivel] ?? [])], [nivel])
  const subjectsList = useMemo(() => {
    const set = new Set<string>(['General'])
    for (const s of subjects) { if (s.name?.trim()) set.add(s.name.trim()) }
    return [...set].sort((a, b) => a.localeCompare(b, 'es'))
  }, [subjects])

  const hiddenIds = useMemo(() => new Set(docsCol.items.filter((d) => d.hidden).map((d) => d.id)), [docsCol.items])
  const allDocs = useMemo(
    () => [...OFFICIAL_DOCS, ...docsCol.items.filter((d) => !d.hidden)].filter((d) => !hiddenIds.has(d.id)),
    [docsCol.items, hiddenIds],
  )

  const visibles = useMemo(() => {
    const query = q.trim().toLowerCase()
    return allDocs
      .filter((d) => d.nivel === nivel || d.nivel === 'Comunes')
      .filter((d) => !fCat || d.categoria === fCat)
      .filter((d) => !fAsig || d.asignatura === 'General' || d.asignatura === fAsig)
      .filter((d) => !query || `${d.title} ${d.fileName} ${d.asignatura} ${catLabel(d.nivel === 'Comunes' ? nivel : d.nivel, d.categoria)}`.toLowerCase().includes(query))
      .slice()
      .sort((a, b) => catLabel(nivel, a.categoria).localeCompare(catLabel(nivel, b.categoria), 'es') || a.title.localeCompare(b.title, 'es'))
  }, [allDocs, nivel, fCat, fAsig, q])

  const abrirNuevo = () => {
    setFile(null)
    setSelCat(LEVEL_CATS[nivel]?.[0]?.key ?? '')
    setSelAsig('General')
    setSelTitle('')
    setOpen(true)
  }

  const guardar = async () => {
    if (!selCat) { toaster.dispatchToast('Selecciona la categoría.', { intent: 'error' }); return }
    if (!file) { toaster.dispatchToast('Selecciona el archivo.', { intent: 'error' }); return }
    setBusy(true)
    try {
      const docNivel = COMMON_KEYS.has(selCat) ? 'Comunes' : nivel
      const folder = `Documentos MINERD/${docNivel}/${selCat}`
      const up = await uploadDocenteFile(folder, file)
      const now = new Date().toISOString()
      const rec: MinerdDoc = {
        id: genId('minerd'),
        nivel: docNivel,
        categoria: selCat,
        asignatura: selAsig || 'General',
        title: selTitle.trim() || file.name.replace(/\.[^.]+$/, ''),
        fileName: file.name,
        ref: up.id,
        webUrl: up.webUrl,
        size: file.size,
        mimeType: file.type,
        source: 'docente',
        uploadedBy: user?.displayName ?? user?.email ?? '',
        createdAt: now,
        updatedAt: now,
      }
      await docsCol.save(rec)
      toaster.dispatchToast('Documento agregado.', { intent: 'success' })
      setOpen(false)
    } catch (e) {
      toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const eliminar = async (d: MinerdDoc) => {
    if (!window.confirm(`¿Eliminar el documento "${d.title}"?`)) return
    try {
      if (d.source === 'oficial') {
        await docsCol.save({ ...d, hidden: true, updatedAt: new Date().toISOString() })
      } else {
        if (d.ref) { try { await deleteDocenteFile(d.ref) } catch { /* se elimina el registro */ } }
        await docsCol.remove(d.id)
      }
      toaster.dispatchToast('Documento eliminado.', { intent: 'success' })
    } catch (e) {
      toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' })
    }
  }

  return (
    <div>
      <PageHeader
        title="Documentos MINERD"
        subtitle="Documentos curriculares, normativos y de planificación oficiales del MINERD y aportes de los docentes, organizados por nivel, categoría y asignatura."
        actions={<Button appearance="primary" icon={<ArrowUploadRegular />} onClick={abrirNuevo}>Agregar documento</Button>}
      />

      <TabList selectedValue={nivel} onTabSelect={(_, d) => { setNivel(d.value as string); setFCat('') }} style={{ marginBottom: '10px' }}>
        {LEVELS.map((l) => <Tab key={l} value={l}>{l}</Tab>)}
      </TabList>

      <div className={styles.hint}>
        Explora los documentos por nivel y categoría. Los documentos «Comunes» aparecen en los tres niveles. Cualquier docente puede ver, agregar y eliminar documentos.
      </div>

      <div className={styles.filters}>
        <Select value={fCat} onChange={(_, d) => setFCat(d.value)} style={{ minWidth: '280px' }}>
          <option value="">Todas las categorías</option>
          {cats.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
        </Select>
        <Select value={fAsig} onChange={(_, d) => setFAsig(d.value)} style={{ minWidth: '220px' }}>
          <option value="">Todas las asignaturas</option>
          {subjectsList.filter((s) => s !== 'General').map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
        <Input value={q} onChange={(_, d) => setQ(d.value)} placeholder="Buscar documento…" contentBefore={<SearchRegular />} style={{ minWidth: '240px', flex: 1 }} />
        <Text size={200} style={{ color: 'var(--texto-suave)' }}>{visibles.length} documento(s)</Text>
      </div>

      {docsCol.loading ? (
        <Spinner label="Cargando documentos…" />
      ) : (
        <div className={styles.tableWrap}>
          <Table size="small">
            <TableHeader>
              <TableRow>
                <TableHeaderCell>Documento</TableHeaderCell>
                <TableHeaderCell>Nivel</TableHeaderCell>
                <TableHeaderCell>Categoría</TableHeaderCell>
                <TableHeaderCell>Asignatura</TableHeaderCell>
                <TableHeaderCell>Origen</TableHeaderCell>
                <TableHeaderCell>Acciones</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibles.map((d) => (
                <TableRow key={d.id}>
                  <TableCell>
                    {d.webUrl
                      ? <Button size="small" appearance="subtle" icon={<OpenRegular />} as="a" href={d.webUrl} target="_blank" rel="noopener noreferrer">{d.title}</Button>
                      : d.title}
                  </TableCell>
                  <TableCell>{d.nivel === 'Comunes' ? 'Comunes' : d.nivel}</TableCell>
                  <TableCell>{catLabel(d.nivel === 'Comunes' ? nivel : d.nivel, d.categoria)}</TableCell>
                  <TableCell>{d.asignatura || 'General'}</TableCell>
                  <TableCell>{d.source === 'oficial' ? 'Oficial MINERD' : 'Docente'}</TableCell>
                  <TableCell>
                    <div className={styles.actions}>
                      <Button size="small" appearance="subtle" icon={<DeleteRegular />} onClick={() => void eliminar(d)}>Eliminar</Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {visibles.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6}>
                    <Text size={200} style={{ color: 'var(--texto-suave)' }}>No hay documentos para los filtros seleccionados. Pulsa «Agregar documento» para subir uno.</Text>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      )}

      <ModalForm
        open={open}
        onOpenChange={(o) => { if (!o) setOpen(false) }}
        title="Agregar documento MINERD"
        subtitle={`Nivel ${nivel} · elige la categoría según la estructura y la asignatura.`}
        width={620}
        actions={
          <>
            <Button appearance="secondary" onClick={() => setOpen(false)} disabled={busy}>Cancelar</Button>
            <Button appearance="primary" icon={busy ? <Spinner size="tiny" /> : <ArrowUploadRegular />} onClick={() => void guardar()} disabled={busy}>
              {busy ? 'Guardando…' : 'Agregar documento'}
            </Button>
          </>
        }
      >
        <FormField label="Categoría" required>
          <Select value={selCat} onChange={(_, d) => setSelCat(d.value)}>
            <option value="">Selecciona…</option>
            {cats.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
          </Select>
        </FormField>
        <FormField label="Asignatura" hint="Elige «General» si aplica a todas las asignaturas.">
          <Select value={selAsig} onChange={(_, d) => setSelAsig(d.value)}>
            {subjectsList.map((s) => <option key={s} value={s}>{s}</option>)}
          </Select>
        </FormField>
        <FormField label="Título (opcional)" hint="Si lo dejas vacío se usa el nombre del archivo.">
          <Input value={selTitle} onChange={(_, d) => setSelTitle(d.value)} placeholder="Ej. Diseño Curricular Nivel Primario" />
        </FormField>
        <FormField label="Archivo" required hint="PDF, Word, PowerPoint, Excel o imagen.">
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.jpg,.jpeg,.png,.webp"
            style={{ display: 'none' }}
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <Button appearance="secondary" icon={<ArrowUploadRegular />} onClick={() => fileRef.current?.click()} disabled={busy}>Seleccionar archivo</Button>
            <Text size={200} style={{ color: 'var(--texto-suave)' }}>{file ? file.name : 'Ningún archivo seleccionado'}</Text>
          </div>
        </FormField>
      </ModalForm>
    </div>
  )
}
