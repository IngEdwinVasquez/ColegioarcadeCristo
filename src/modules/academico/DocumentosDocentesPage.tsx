import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, Input, Select, Spinner, Tab, TabList, Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow, Text, makeStyles, useToastController } from '@fluentui/react-components'
import { ArrowUploadRegular, DeleteRegular, EditRegular, OpenRegular, SearchRegular } from '@fluentui/react-icons'
import { PageHeader } from '../../components/shared/PageHeader'
import { ModalForm } from '../../components/shared/ModalForm'
import { FormField, FieldRow } from '../../components/shared/form'
import { useApp } from '../../context/useApp'
import { dataService } from '../../services/dataService'
import { useCollection } from '../../hooks/useCollection'
import { uploadDocenteFile, deleteDocenteFile, docenteFolder } from '../../services/docenteDocs'
import { graphErrorMessage } from '../../services/graph'
import { cursoNombre, nivelShort } from '../../utils/academic'
import { useCoordinationLevel } from '../coordinacion/useCoordinationLevel'
import { genId } from '../../utils/helpers'
import type { DocenteDocumento } from '../../types'

const MANAGER_ROLES = ['admin', 'coordinacion', 'tecnologia']
const ALL_LEVELS = ['Inicial', 'Primaria', 'Secundaria']

const useStyles = makeStyles({
  filters: { display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', margin: '12px 0' },
  tableWrap: { border: '1px solid var(--borde)', borderRadius: '12px', background: 'var(--superficie)', overflow: 'hidden' },
  actions: { display: 'flex', gap: '4px', flexWrap: 'wrap' },
  hint: { background: 'linear-gradient(135deg,#EAF3FB,#F6FBFE)', border: '1px solid #CFE5F3', borderRadius: '10px', padding: '10px 12px', marginBottom: '12px', fontSize: '12.5px' },
})

const currentSchoolYear = (): string => {
  const now = new Date()
  const y = now.getFullYear()
  const start = now.getMonth() >= 7 ? y : y - 1
  return `${start}-${start + 1}`
}

/** Repositorio de documentos de los docentes (subir, ver, modificar y eliminar). */
export function DocumentosDocentesPage({ embeddedLevel }: { embeddedLevel?: 'Inicial' | 'Primaria' | 'Secundaria' } = {}) {
  const styles = useStyles()
  const toaster = useToastController()
  const { user, role, subjects, grades, periods, teachers, teacherById } = useApp()
  const docsCol = useCollection<DocenteDocumento>(dataService.getDocenteDocs, dataService.saveDocenteDoc, dataService.deleteDocenteDoc)

  const isManager = MANAGER_ROLES.includes(role ?? '')
  const allLevelsAccess = ['admin', 'tecnologia'].includes(role ?? '')
  const myId = user?.teacherId ?? user?.id ?? ''
  const fileRef = useRef<HTMLInputElement>(null)
  const coord = useCoordinationLevel()
  const [nivel, setNivel] = useState<string>(embeddedLevel ?? 'Inicial')

  const [fYear, setFYear] = useState('')
  const [fCourse, setFCourse] = useState('')
  const [fSubject, setFSubject] = useState('')
  const [fOwner, setFOwner] = useState('')
  const [q, setQ] = useState('')

  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<DocenteDocumento | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [selYear, setSelYear] = useState('')
  const [selCourse, setSelCourse] = useState('')
  const [selSubject, setSelSubject] = useState('')
  const [selOwner, setSelOwner] = useState('')
  const [busy, setBusy] = useState(false)

  const years = useMemo(() => {
    const set = new Set<string>()
    for (const p of periods) {
      const m = (p.name ?? '').match(/(20\d{2})\s*[-–]\s*(20\d{2})/)
      if (m) set.add(`${m[1]}-${m[2]}`)
    }
    if (!set.size) ['2024-2025', '2025-2026', '2026-2027', '2027-2028', '2028-2029', '2029-2030'].forEach((y) => set.add(y))
    return [...set].sort()
  }, [periods])

  const courses = useMemo(() => {
    const set = new Set<string>()
    for (const g of grades) { const c = cursoNombre(g).trim(); if (c) set.add(c) }
    return [...set].sort((a, b) => a.localeCompare(b, 'es'))
  }, [grades])

  const subjectsList = useMemo(() => {
    const set = new Set<string>()
    for (const s of subjects) { if (s.name?.trim()) set.add(s.name.trim()) }
    return [...set].sort((a, b) => a.localeCompare(b, 'es'))
  }, [subjects])

  const teachersList = useMemo(() => teachers.slice().sort((a, b) => a.fullName.localeCompare(b.fullName, 'es')), [teachers])

  const courseLevel = useMemo(() => {
    const m = new Map<string, string>()
    for (const g of grades) { const c = cursoNombre(g).trim(); if (c && !m.has(c)) m.set(c, nivelShort(g.level)) }
    return m
  }, [grades])

  const allowedLevels = useMemo(() => {
    if (allLevelsAccess) return ALL_LEVELS
    if (role === 'coordinacion') {
      return coord.level && ALL_LEVELS.includes(coord.level) ? [coord.level] : ALL_LEVELS
    }
    if (role === 'docente') {
      const me = teachers.find((t) => t.userId === user?.id) ?? teachers.find((t) => t.id === user?.teacherId)
      const set = new Set<string>()
      for (const id of me?.grades ?? []) { const g = grades.find((x) => x.id === id); if (g) set.add(nivelShort(g.level)) }
      const list = ALL_LEVELS.filter((l) => set.has(l))
      if (list.length) return list
      return coord.level && ALL_LEVELS.includes(coord.level) ? [coord.level] : ALL_LEVELS
    }
    return ALL_LEVELS
  }, [allLevelsAccess, role, coord.level, teachers, user?.id, user?.teacherId, grades])

  useEffect(() => {
    const deseado = embeddedLevel && allowedLevels.includes(embeddedLevel) ? embeddedLevel : null
    if (deseado && deseado !== nivel) { setNivel(deseado); return }
    if (allowedLevels.length && !allowedLevels.includes(nivel)) setNivel(allowedLevels[0])
  }, [allowedLevels, nivel, embeddedLevel])

  const courseOptions = useMemo(
    () => courses.filter((c) => (courseLevel.get(c) ?? '') === nivel),
    [courses, courseLevel, nivel],
  )

  const teachersForLevel = useMemo(() => {
    if (allLevelsAccess) return teachersList
    const list = teachersList.filter((t) => (t.grades ?? []).some((id) => {
      const g = grades.find((x) => x.id === id)
      return g && nivelShort(g.level) === nivel
    }))
    return list.length ? list : teachersList
  }, [teachersList, allLevelsAccess, grades, nivel])

  const visibles = useMemo(() => {
    const base = isManager ? docsCol.items : docsCol.items.filter((d) => d.ownerId === myId)
    return base.filter((d) => {
      const lv = d.nivel || courseLevel.get(d.course) || ''
      return !lv || lv === nivel
    })
  }, [docsCol.items, isManager, myId, courseLevel, nivel])

  const filtrados = useMemo(() => {
    const query = q.trim().toLowerCase()
    return visibles
      .filter((d) => !fYear || d.year === fYear)
      .filter((d) => !fCourse || d.course === fCourse)
      .filter((d) => !fSubject || d.subject === fSubject)
      .filter((d) => !fOwner || d.ownerId === fOwner)
      .filter((d) => !query || `${d.fileName} ${d.ownerName} ${d.course} ${d.subject}`.toLowerCase().includes(query))
      .slice()
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
  }, [visibles, fYear, fCourse, fSubject, fOwner, q])

  const canEdit = (d: DocenteDocumento) => isManager || d.ownerId === myId

  const abrirNuevo = () => {
    setEditing(null)
    setFile(null)
    setSelYear(years.includes(currentSchoolYear()) ? currentSchoolYear() : (years[0] ?? currentSchoolYear()))
    setSelCourse('')
    setSelSubject('')
    setSelOwner(isManager ? (teachersForLevel[0]?.id ?? '') : myId)
    setOpen(true)
  }

  const abrirEditar = (d: DocenteDocumento) => {
    if (!canEdit(d)) return
    setEditing(d)
    setFile(null)
    setSelYear(d.year)
    setSelCourse(d.course)
    setSelSubject(d.subject)
    setSelOwner(d.ownerId)
    setOpen(true)
  }

  const guardar = async () => {
    if (!selYear || !selCourse || !selSubject) {
      toaster.dispatchToast('Indica el año educativo, el curso y la asignatura.', { intent: 'error' })
      return
    }
    if (!editing && !file) {
      toaster.dispatchToast('Selecciona el archivo que deseas subir.', { intent: 'error' })
      return
    }
    const ownerId = isManager ? selOwner : myId
    if (!ownerId) {
      toaster.dispatchToast('No se pudo determinar el docente dueño del documento.', { intent: 'error' })
      return
    }
    const ownerName = teacherById(ownerId)?.fullName ?? (ownerId === myId ? (user?.displayName ?? '') : ownerId)
    setBusy(true)
    try {
      const now = new Date().toISOString()
      if (editing) {
        let ref = editing.ref
        let webUrl = editing.webUrl
        let fileName = editing.fileName
        let size = editing.size
        let mimeType = editing.mimeType
        if (file) {
          const up = await uploadDocenteFile(docenteFolder(selYear, selCourse, selSubject), file)
          if (editing.ref) { try { await deleteDocenteFile(editing.ref) } catch { /* se conserva el nuevo */ } }
          ref = up.id
          webUrl = up.webUrl
          fileName = file.name
          size = file.size
          mimeType = file.type
        }
        await docsCol.save({ ...editing, ownerId, ownerName, year: selYear, nivel: courseLevel.get(selCourse) ?? nivel, course: selCourse, subject: selSubject, ref, webUrl, fileName, size, mimeType, updatedAt: now })
        toaster.dispatchToast('Documento actualizado.', { intent: 'success' })
      } else {
        const up = await uploadDocenteFile(docenteFolder(selYear, selCourse, selSubject), file as File)
        const rec: DocenteDocumento = {
          id: genId('ddocto'),
          ownerId,
          ownerName,
          year: selYear,
          nivel: courseLevel.get(selCourse) ?? nivel,
          course: selCourse,
          subject: selSubject,
          fileName: (file as File).name,
          ref: up.id,
          webUrl: up.webUrl,
          size: (file as File).size,
          mimeType: (file as File).type,
          createdAt: now,
          updatedAt: now,
        }
        await docsCol.save(rec)
        toaster.dispatchToast('Documento subido.', { intent: 'success' })
      }
      setOpen(false)
    } catch (e) {
      toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const eliminar = async (d: DocenteDocumento) => {
    if (!canEdit(d)) return
    if (!window.confirm(`¿Eliminar el documento "${d.fileName}"? Se eliminará también del drive del colegio.`)) return
    try {
      if (d.ref) { try { await deleteDocenteFile(d.ref) } catch { /* si ya no existe, se elimina el registro */ } }
      await docsCol.remove(d.id)
      toaster.dispatchToast('Documento eliminado.', { intent: 'success' })
    } catch (e) {
      toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' })
    }
  }

  return (
    <div>
      {!embeddedLevel && (
        <>
          <PageHeader
            title="Documentos Docentes"
            subtitle="Repositorio compartido de documentos por nivel, año educativo, curso y asignatura. Cada nivel tiene su pestaña; docentes y coordinadores gestionan su nivel."
            actions={<Button appearance="primary" icon={<ArrowUploadRegular />} onClick={abrirNuevo}>Subir documento</Button>}
          />

          <TabList selectedValue={nivel} onTabSelect={(_, d) => setNivel(d.value as string)} style={{ marginBottom: '10px' }}>
            {allowedLevels.map((l) => <Tab key={l} value={l}>{l}</Tab>)}
          </TabList>
        </>
      )}

      <div className={styles.hint}>
        {isManager
          ? (allLevelsAccess
            ? 'Como parte de Dirección/Tecnología puedes ver, modificar y eliminar los documentos de todos los niveles y docentes.'
            : `Como coordinación, gestionas los documentos del nivel ${nivel} de los docentes.`)
          : `Solo puedes ver y gestionar los documentos que tú subiste en el nivel ${nivel}.`}
      </div>

      <div className={styles.filters}>
        <Select value={fYear} onChange={(_, d) => setFYear(d.value)} style={{ minWidth: '150px' }}>
          <option value="">Todos los años</option>
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </Select>
        <Select value={fCourse} onChange={(_, d) => setFCourse(d.value)} style={{ minWidth: '200px' }}>
          <option value="">Todos los cursos</option>
          {courseOptions.map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
        <Select value={fSubject} onChange={(_, d) => setFSubject(d.value)} style={{ minWidth: '190px' }}>
          <option value="">Todas las asignaturas</option>
          {subjectsList.map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
        {isManager && (
          <Select value={fOwner} onChange={(_, d) => setFOwner(d.value)} style={{ minWidth: '200px' }}>
            <option value="">Todos los docentes</option>
            {teachersForLevel.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
          </Select>
        )}
        <Input value={q} onChange={(_, d) => setQ(d.value)} placeholder="Buscar archivo, curso o asignatura…" contentBefore={<SearchRegular />} style={{ minWidth: '260px', flex: 1 }} />
        <Text size={200} style={{ color: 'var(--texto-suave)' }}>{filtrados.length} documento(s)</Text>
      </div>

      {docsCol.loading ? (
        <Spinner label="Cargando documentos…" />
      ) : (
        <div className={styles.tableWrap}>
          <Table size="small">
            <TableHeader>
              <TableRow>
                <TableHeaderCell>Archivo</TableHeaderCell>
                <TableHeaderCell>Año</TableHeaderCell>
                <TableHeaderCell>Curso</TableHeaderCell>
                <TableHeaderCell>Asignatura</TableHeaderCell>
                <TableHeaderCell>Docente</TableHeaderCell>
                <TableHeaderCell>Actualizado</TableHeaderCell>
                <TableHeaderCell>Acciones</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtrados.map((d) => (
                <TableRow key={d.id}>
                  <TableCell>
                    {d.webUrl
                      ? <Button size="small" appearance="subtle" icon={<OpenRegular />} as="a" href={d.webUrl} target="_blank" rel="noopener noreferrer">{d.fileName}</Button>
                      : d.fileName}
                  </TableCell>
                  <TableCell>{d.year}</TableCell>
                  <TableCell>{d.course}</TableCell>
                  <TableCell>{d.subject}</TableCell>
                  <TableCell>{d.ownerName}</TableCell>
                  <TableCell>{(d.updatedAt || '').slice(0, 10)}</TableCell>
                  <TableCell>
                    <div className={styles.actions}>
                      {canEdit(d) && <Button size="small" appearance="secondary" icon={<EditRegular />} onClick={() => abrirEditar(d)}>Modificar</Button>}
                      {canEdit(d) && <Button size="small" appearance="subtle" icon={<DeleteRegular />} onClick={() => void eliminar(d)}>Eliminar</Button>}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {filtrados.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7}>
                    <Text size={200} style={{ color: 'var(--texto-suave)' }}>No hay documentos para mostrar. Pulsa «Subir documento» para agregar el primero.</Text>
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
        title={editing ? 'Modificar documento' : 'Subir documento'}
        subtitle="Indica el año educativo, el curso y la asignatura a la que pertenece el documento."
        width={640}
        actions={
          <>
            <Button appearance="secondary" onClick={() => setOpen(false)} disabled={busy}>Cancelar</Button>
            <Button appearance="primary" icon={busy ? <Spinner size="tiny" /> : <ArrowUploadRegular />} onClick={() => void guardar()} disabled={busy}>
              {busy ? 'Guardando…' : editing ? 'Guardar cambios' : 'Subir documento'}
            </Button>
          </>
        }
      >
        <FieldRow>
          <FormField label="Año educativo" required>
            <Select value={selYear} onChange={(_, d) => setSelYear(d.value)}>
              <option value="">Selecciona…</option>
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </Select>
          </FormField>
          {isManager && (
            <FormField label="Docente dueño" required>
              <Select value={selOwner} onChange={(_, d) => setSelOwner(d.value)}>
                <option value="">Selecciona…</option>
                {teachersForLevel.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
              </Select>
            </FormField>
          )}
        </FieldRow>
        <FieldRow>
          <FormField label="Curso" required>
            <Select value={selCourse} onChange={(_, d) => setSelCourse(d.value)}>
              <option value="">Selecciona…</option>
              {courseOptions.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
          </FormField>
          <FormField label="Asignatura" required>
            <Select value={selSubject} onChange={(_, d) => setSelSubject(d.value)}>
              <option value="">Selecciona…</option>
              {subjectsList.map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
          </FormField>
        </FieldRow>
        <FormField label={editing ? 'Reemplazar archivo (opcional)' : 'Archivo'} hint="PDF, Word, PowerPoint, Excel o imagen.">
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.jpg,.jpeg,.png,.webp"
            style={{ display: 'none' }}
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <Button appearance="secondary" icon={<ArrowUploadRegular />} onClick={() => fileRef.current?.click()} disabled={busy}>Seleccionar archivo</Button>
            <Text size={200} style={{ color: 'var(--texto-suave)' }}>{file ? file.name : editing ? editing.fileName : 'Ningún archivo seleccionado'}</Text>
          </div>
        </FormField>
      </ModalForm>
    </div>
  )
}
