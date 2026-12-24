import { useEffect, useMemo, useState } from 'react'
import { Button, Card, Checkbox, Select, Spinner, Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow, Text, makeStyles, useToastController } from '@fluentui/react-components'
import { AddRegular, DeleteRegular, EditRegular } from '@fluentui/react-icons'
import { PageHeader } from '../../components/shared/PageHeader'
import { ModalForm } from '../../components/shared/ModalForm'
import { FormField } from '../../components/shared/form'
import { useApp } from '../../context/useApp'
import { dataService } from '../../services/dataService'
import { useCollection } from '../../hooks/useCollection'
import { graphErrorMessage } from '../../services/graph'
import { genId } from '../../utils/helpers'
import { asignaturaDe, cursoNombre, esGradoValido, gradoDe, isRealSubject, nivelShort, seccionDe } from '../../utils/academic'
import type { CargaHorariaAsignacion, GradeSection, Subject, TeacherAssignment } from '../../types'
import type { Role } from '../../types/roles'

const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes']
const HORARIOS = [
  '8:15 - 9:00',
  '9:00 - 9:45',
  '9:45 - 10:30',
  '11:00 - 11:45',
  '11:45 - 12:30',
  '1:30 - 2:15',
  '2:15 - 3:00',
  '3:00 - 3:45',
]
const NIVELES = ['Inicial', 'Primaria', 'Secundaria']

const norm = (s: string): string =>
  (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

type DiasForm = Record<string, { activo: boolean; horarios: string[] }>

function initDias(initial?: { dia: string; horarios: string[] }[]): DiasForm {
  const out: DiasForm = {}
  for (const dia of DIAS) {
    const found = initial?.find((d) => d.dia === dia)
    out[dia] = { activo: !!found, horarios: found ? [...found.horarios] : [] }
  }
  return out
}

const useStyles = makeStyles({
  tableWrap: { border: '1px solid var(--borde)', borderRadius: '12px', background: 'var(--superficie)', overflow: 'hidden' },
  actions: { display: 'flex', gap: '4px', flexWrap: 'wrap' },
  empty: { border: '1px solid var(--borde)', borderRadius: '12px', padding: '14px', background: 'var(--superficie)' },
})

export function CargaHorariaPage({ embeddedLevel, onChanged }: { embeddedLevel?: 'Inicial' | 'Primaria' | 'Secundaria'; onChanged?: () => void } = {}) {
  const styles = useStyles()
  const toaster = useToastController()
  const { grades, subjects, teachers, periods, refreshCatalogs } = useApp()
  const cargasCol = useCollection<CargaHorariaAsignacion>(
    dataService.getCargaHorariaAsignaciones,
    dataService.saveCargaHorariaAsignacion,
    dataService.deleteCargaHorariaAsignacion,
  )
  const assignmentsCol = useCollection<TeacherAssignment>(dataService.getTeacherAssignments)
  const [nivelManual, setNivelManual] = useState<string>(embeddedLevel ?? 'Inicial')
  const nivel = embeddedLevel ?? nivelManual
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<CargaHorariaAsignacion | null>(null)
  const [fTeacher, setFTeacher] = useState('')
  const [fCourse, setFCourse] = useState('')
  const [fSubject, setFSubject] = useState('')
  const [diasForm, setDiasForm] = useState<DiasForm>(() => initDias())
  const [busy, setBusy] = useState(false)
  const [filtroDocente, setFiltroDocente] = useState('')
  const [filtroCurso, setFiltroCurso] = useState('')
  const [filtroAsignatura, setFiltroAsignatura] = useState('')

  useEffect(() => {
    if (embeddedLevel) {
      setNivelManual(embeddedLevel)
      setFormOpen(false)
      setEditing(null)
      setFiltroDocente('')
      setFiltroCurso('')
      setFiltroAsignatura('')
    }
  }, [embeddedLevel])

  const teachersList = useMemo(() => teachers.slice().sort((a, b) => a.fullName.localeCompare(b.fullName, 'es')), [teachers])
  const subjectsList = useMemo(() => {
    const set = new Set<string>()
    for (const g of grades) {
      if (!esGradoValido(g)) continue
      if (nivelShort(g.level || g.nivel || '') !== nivel) continue
      const name = asignaturaDe(g).trim()
      if (name && isRealSubject(name)) set.add(name)
    }
    for (const s of subjects) {
      if (s.nivel === nivel && s.name?.trim()) set.add(s.name.trim())
    }
    return [...set].sort((a, b) => a.localeCompare(b, 'es'))
  }, [grades, subjects, nivel])

  const cursosNivel = useMemo(() => {
    const map = new Map<string, { curso: string; grado: string; seccion: string; level: string; nivel: string; ciclo?: string }>()
    for (const g of grades) {
      if (!esGradoValido(g)) continue
      if (nivelShort(g.level || g.nivel || '') !== nivel) continue
      const curso = cursoNombre(g)
      if (!curso || map.has(curso)) continue
      map.set(curso, { curso, grado: gradoDe(g), seccion: seccionDe(g), level: g.level, nivel: g.nivel ?? nivel, ciclo: g.ciclo })
    }
    return [...map.values()].sort((a, b) => a.curso.localeCompare(b.curso, 'es'))
  }, [grades, nivel])

  const cargasNivel = useMemo(() => cargasCol.items.filter((c) => c.nivel === nivel), [cargasCol.items, nivel])

  const docenteNombre = (id: string): string => teachers.find((t) => t.id === id)?.fullName ?? id
  const subjectNombre = (id: string): string => subjects.find((s) => s.id === id)?.name ?? id
  const cursoDe = (gradeId: string): string => {
    const g = grades.find((x) => x.id === gradeId)
    return g ? cursoNombre(g) : gradeId
  }
  const resumenDias = (dias: { dia: string; horarios: string[] }[]): string =>
    dias.map((d) => `${d.dia}: ${d.horarios.join(', ')}`).join(' | ')

  const levelGradeIds = useMemo(
    () => new Set(grades.filter((g) => nivelShort(g.level || g.nivel || '') === nivel).map((g) => g.id)),
    [grades, nivel],
  )

  const docentesFiltro = useMemo(() => {
    const map = new Map<string, string>()
    for (const t of teachers) {
      const enNivel = (t.grades ?? []).some((id) => levelGradeIds.has(id)) || assignmentsCol.items.some((a) => a.teacherId === t.id && levelGradeIds.has(a.gradeId))
      if (enNivel) map.set(t.id, t.fullName)
    }
    for (const c of cargasNivel) map.set(c.teacherId, docenteNombre(c.teacherId))
    return [...map.entries()].sort((a, b) => a[1].localeCompare(b[1], 'es'))
  }, [teachers, levelGradeIds, assignmentsCol.items, cargasNivel])

  const cursosFiltro = useMemo(() => {
    const set = new Set<string>()
    for (const c of cursosNivel) set.add(c.curso)
    for (const c of cargasNivel) set.add(cursoDe(c.gradeId))
    return [...set].sort((a, b) => a.localeCompare(b, 'es'))
  }, [cursosNivel, cargasNivel, grades])

  const asignaturasFiltro = useMemo(() => {
    const set = new Set<string>()
    for (const g of grades) {
      if (!esGradoValido(g)) continue
      if (nivelShort(g.level || g.nivel || '') !== nivel) continue
      if (filtroCurso && cursoNombre(g) !== filtroCurso) continue
      const name = asignaturaDe(g).trim()
      if (name && isRealSubject(name)) set.add(name)
    }
    for (const c of cargasNivel) {
      if (filtroCurso && cursoDe(c.gradeId) !== filtroCurso) continue
      set.add(subjectNombre(c.subjectId))
    }
    if (!filtroCurso) {
      for (const s of subjects) if (s.nivel === nivel && s.name?.trim()) set.add(s.name.trim())
    }
    return [...set].sort((a, b) => a.localeCompare(b, 'es'))
  }, [grades, cargasNivel, filtroCurso, nivel, subjects])

  useEffect(() => {
    if (filtroAsignatura && !asignaturasFiltro.includes(filtroAsignatura)) setFiltroAsignatura('')
  }, [asignaturasFiltro, filtroAsignatura])

  const cargasFiltradas = useMemo(
    () => cargasNivel.filter((c) =>
      (!filtroDocente || c.teacherId === filtroDocente) &&
      (!filtroCurso || cursoDe(c.gradeId) === filtroCurso) &&
      (!filtroAsignatura || subjectNombre(c.subjectId) === filtroAsignatura)),
    [cargasNivel, filtroDocente, filtroCurso, filtroAsignatura, grades, subjects],
  )

  const ocupados = useMemo(() => {
    const set = new Set<string>()
    if (!fCourse && !fTeacher) return set
    for (const c of cargasCol.items) {
      if (editing && c.id === editing.id) continue
      const mismoCurso = !!fCourse && cursoDe(c.gradeId) === fCourse
      const mismoDocente = !!fTeacher && c.teacherId === fTeacher
      if (!mismoCurso && !mismoDocente) continue
      for (const d of c.dias) for (const h of d.horarios) set.add(`${d.dia}|${h}`)
    }
    return set
  }, [cargasCol.items, editing, fCourse, fTeacher, grades])

  useEffect(() => {
    setDiasForm((prev) => {
      let changed = false
      const next: DiasForm = {}
      for (const dia of DIAS) {
        const cur = prev[dia] ?? { activo: false, horarios: [] }
        const disponibles = HORARIOS.filter((h) => !ocupados.has(`${dia}|${h}`))
        const horarios = cur.horarios.filter((h) => disponibles.includes(h))
        const activo = cur.activo && (disponibles.length > 0 || (!fCourse && !fTeacher))
        if (horarios.length !== cur.horarios.length || activo !== cur.activo) changed = true
        next[dia] = { activo, horarios }
      }
      return changed ? next : prev
    })
  }, [ocupados, fCourse, fTeacher])

  const abrirNueva = () => {
    setEditing(null)
    setFTeacher('')
    setFCourse('')
    setFSubject('')
    setDiasForm(initDias())
    setFormOpen(true)
  }

  const abrirEditar = (c: CargaHorariaAsignacion) => {
    setEditing(c)
    setFTeacher(c.teacherId)
    setFSubject(subjectNombre(c.subjectId))
    const g = grades.find((x) => x.id === c.gradeId)
    setFCourse(g ? cursoNombre(g) : '')
    setDiasForm(initDias(c.dias))
    setFormOpen(true)
  }

  const setDiaActivo = (dia: string, activo: boolean) => {
    setDiasForm((prev) => ({
      ...prev,
      [dia]: activo ? { activo: true, horarios: prev[dia]?.horarios ?? [] } : { activo: false, horarios: [] },
    }))
  }

  const toggleHorario = (dia: string, horario: string, checked: boolean) => {
    setDiasForm((prev) => {
      const cur = prev[dia] ?? { activo: true, horarios: [] }
      const horarios = checked
        ? [...new Set([...cur.horarios, horario])].sort((a, b) => HORARIOS.indexOf(a) - HORARIOS.indexOf(b))
        : cur.horarios.filter((h) => h !== horario)
      return { ...prev, [dia]: { activo: true, horarios } }
    })
  }

  const actualizarDocente = async (teacherId: string, period: (typeof periods)[number] | undefined) => {
    const asignaciones = await dataService.getTeacherAssignments()
    const mias = asignaciones.filter((a) => a.teacherId === teacherId && (!period || a.periodId === period.id || !a.periodId))
    const freshTeachers = await dataService.getTeachers()
    const teacher = freshTeachers.find((t) => t.id === teacherId)
    if (teacher) {
      await dataService.saveTeacher({
        ...teacher,
        grades: [...new Set(mias.map((a) => a.gradeId))],
        subjects: [...new Set(mias.map((a) => a.subjectId))],
      })
    }
    const users = await dataService.getUsers()
    const cuenta = (teacher?.userId && users.find((u) => u.id === teacher.userId)) || users.find((u) => u.teacherId === teacherId)
    if (cuenta && !cuenta.roles.includes('docente')) {
      await dataService.saveUser({
        ...cuenta,
        teacherId,
        roles: [...new Set<Role>([...cuenta.roles, 'docente'])],
        updatedAt: new Date().toISOString(),
      })
    }
  }

  const quitarAsignacion = async (teacherId: string, gradeId: string, subjectId: string, periodId: string) => {
    const todas = await dataService.getTeacherAssignments()
    for (const a of todas) {
      if (a.teacherId === teacherId && a.gradeId === gradeId && a.subjectId === subjectId && (!periodId || a.periodId === periodId || !a.periodId)) {
        await dataService.deleteTeacherAssignment(a.id)
      }
    }
  }

  const guardar = async () => {
    if (!fTeacher || !fCourse || !fSubject) {
      toaster.dispatchToast('Selecciona docente, curso y asignatura.', { intent: 'error' })
      return
    }
    const dias = DIAS.filter((d) => diasForm[d]?.activo).map((d) => ({
      dia: d,
      horarios: [...new Set(diasForm[d].horarios)].sort((a, b) => HORARIOS.indexOf(a) - HORARIOS.indexOf(b)),
    }))
    if (!dias.length) {
      toaster.dispatchToast('Selecciona al menos un día con sus horarios.', { intent: 'error' })
      return
    }
    const sinHorario = dias.find((d) => d.horarios.length === 0)
    if (sinHorario) {
      toaster.dispatchToast(`Selecciona al menos un horario para ${sinHorario.dia}.`, { intent: 'error' })
      return
    }
    const base = cursosNivel.find((c) => c.curso === fCourse)
    if (!base || !fSubject.trim()) {
      toaster.dispatchToast('El curso o la asignatura seleccionados no están disponibles.', { intent: 'error' })
      return
    }
    const period = periods.find((p) => p.isActive) ?? periods[0]
    const periodId = period?.id ?? ''
    setBusy(true)
    try {
      let subject = subjects.find((s) => norm(s.name) === norm(fSubject))
      if (!subject) {
        subject = { id: genId('sub'), name: fSubject.trim(), shortName: fSubject.trim().slice(0, 14), nivel }
        await dataService.saveSubject(subject)
      }
      const subjectActual: Subject = subject
      const freshGrades = await dataService.getGrades()
      const existente = freshGrades.find(
        (g) => nivelShort(g.level || g.nivel || '') === nivel && cursoNombre(g) === fCourse && norm(asignaturaDe(g)) === norm(subjectActual.name),
      )
      const frescoCargas = await dataService.getCargaHorariaAsignaciones()
      const conflictos: string[] = []
      for (const d of dias) {
        for (const h of d.horarios) {
          const otro = frescoCargas.find(
            (c) => c.id !== editing?.id && c.dias.some((x) => x.dia === d.dia && x.horarios.includes(h)) &&
              (c.teacherId === fTeacher || c.gradeId === existente?.id || cursoDe(c.gradeId) === fCourse),
          )
          if (otro) conflictos.push(`${d.dia} ${h}`)
        }
      }
      if (conflictos.length) {
        toaster.dispatchToast(`Horario no disponible (${conflictos.join(', ')}): no se puede impartir dos asignaturas en el mismo curso al mismo tiempo ni tener al docente en dos clases a la vez.`, { intent: 'error' })
        return
      }
      const dup = frescoCargas.find(
        (c) => c.id !== editing?.id && c.nivel === nivel && c.teacherId === fTeacher && c.subjectId === subjectActual.id &&
          (c.gradeId === existente?.id || cursoDe(c.gradeId) === fCourse),
      )
      if (dup) {
        toaster.dispatchToast('Ya existe carga horaria para ese docente, curso y asignatura. Edítala en su lugar.', { intent: 'error' })
        return
      }
      let gradeId = existente?.id
      if (!gradeId) {
        const nuevo: GradeSection = {
          id: genId('g'),
          name: fCourse,
          grado: base.grado,
          section: base.seccion,
          level: base.level,
          nivel: base.nivel,
          ciclo: base.ciclo,
          asignatura: subjectActual.name,
        }
        await dataService.saveGrade(nuevo)
        gradeId = nuevo.id
      }
      const now = new Date().toISOString()
      const rec: CargaHorariaAsignacion = {
        id: editing?.id ?? genId('cha'),
        nivel,
        periodoId: periodId || editing?.periodoId,
        teacherId: fTeacher,
        gradeId: gradeId as string,
        subjectId: subjectActual.id,
        dias,
        createdAt: editing?.createdAt ?? now,
        updatedAt: now,
      }
      await cargasCol.save(rec)
      if (editing && (editing.teacherId !== rec.teacherId || editing.gradeId !== rec.gradeId || editing.subjectId !== rec.subjectId)) {
        const sigue = frescoCargas.some(
          (c) => c.id !== editing.id && c.teacherId === editing.teacherId && c.gradeId === editing.gradeId && c.subjectId === editing.subjectId,
        )
        if (!sigue) await quitarAsignacion(editing.teacherId, editing.gradeId, editing.subjectId, periodId)
        await actualizarDocente(editing.teacherId, period)
      }
      const todasAsg = await dataService.getTeacherAssignments()
      const ya = todasAsg.find(
        (a) => a.teacherId === rec.teacherId && a.gradeId === rec.gradeId && a.subjectId === rec.subjectId && (!period || a.periodId === period.id || !a.periodId),
      )
      if (!ya) {
        const nuevaAsg: TeacherAssignment = {
          id: genId('ta'),
          teacherId: rec.teacherId,
          gradeId: rec.gradeId,
          subjectId: rec.subjectId,
          periodId: period?.id ?? '',
        }
        await dataService.saveTeacherAssignment(nuevaAsg)
      }
      await actualizarDocente(rec.teacherId, period)
      await refreshCatalogs()
      onChanged?.()
      toaster.dispatchToast(editing ? 'Carga horaria actualizada.' : 'Carga horaria agregada.', { intent: 'success' })
      setFormOpen(false)
    } catch (e) {
      toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const eliminar = async (c: CargaHorariaAsignacion) => {
    if (!window.confirm(`¿Eliminar la carga horaria de ${docenteNombre(c.teacherId)} en ${subjectNombre(c.subjectId)} (${cursoDe(c.gradeId)})?`)) return
    setBusy(true)
    try {
      const period = periods.find((p) => p.isActive) ?? periods[0]
      await cargasCol.remove(c.id)
      const fresco = await dataService.getCargaHorariaAsignaciones()
      const sigue = fresco.some((x) => x.teacherId === c.teacherId && x.gradeId === c.gradeId && x.subjectId === c.subjectId)
      if (!sigue) await quitarAsignacion(c.teacherId, c.gradeId, c.subjectId, period?.id ?? '')
      await actualizarDocente(c.teacherId, period)
      await refreshCatalogs()
      onChanged?.()
      toaster.dispatchToast('Carga horaria eliminada.', { intent: 'success' })
    } catch (e) {
      toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      {!embeddedLevel && (
        <PageHeader
          title="Carga horaria"
          subtitle="Asigna manualmente la carga horaria por docente, curso, asignatura, días y horarios."
        />
      )}

      {!embeddedLevel && (
        <Select value={nivel} onChange={(_, d) => { setNivelManual(d.value); setFiltroDocente(''); setFiltroCurso(''); setFiltroAsignatura('') }} style={{ marginBottom: '12px', maxWidth: '240px' }}>
          {NIVELES.map((n) => <option key={n} value={n}>{n}</option>)}
        </Select>
      )}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
        <div>
          <Text weight="semibold" size={400}>Carga horaria · Nivel {nivel}</Text>
          <Text size={200} block style={{ color: 'var(--texto-suave)' }}>
            Al guardar, el docente queda asignado a la asignatura en Aulas Virtuales con sus permisos correspondientes.
          </Text>
        </div>
        <Button appearance="primary" icon={<AddRegular />} onClick={abrirNueva}>Agregar carga horaria</Button>
      </div>

      <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', marginBottom: '12px' }}>
        <Select value={filtroDocente} onChange={(_, d) => setFiltroDocente(d.value)} style={{ minWidth: '230px' }}>
          <option value="">Todos los docentes</option>
          {docentesFiltro.map(([id, nombre]) => <option key={id} value={id}>{nombre}</option>)}
        </Select>
        <Select value={filtroCurso} onChange={(_, d) => setFiltroCurso(d.value)} style={{ minWidth: '200px' }}>
          <option value="">Todos los grados/cursos</option>
          {cursosFiltro.map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
        <Select value={filtroAsignatura} onChange={(_, d) => setFiltroAsignatura(d.value)} style={{ minWidth: '200px' }}>
          <option value="">Todas las asignaturas</option>
          {asignaturasFiltro.map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
        <Text size={200} style={{ color: 'var(--texto-suave)' }}>{cargasFiltradas.length} registro(s)</Text>
      </div>

      {cargasCol.loading ? (
        <Spinner label="Cargando carga horaria…" />
      ) : cargasNivel.length === 0 ? (
        <div className={styles.empty}>
          <Text size={200} style={{ color: 'var(--texto-suave)' }}>No hay carga horaria registrada para el nivel {nivel}. Pulsa «Agregar carga horaria» para crear la primera.</Text>
        </div>
      ) : cargasFiltradas.length === 0 ? (
        <div className={styles.empty}>
          <Text size={200} style={{ color: 'var(--texto-suave)' }}>No hay carga horaria para los filtros seleccionados.</Text>
        </div>
      ) : (
        <div className={styles.tableWrap}>
          <Table size="small">
            <TableHeader>
              <TableRow>
                <TableHeaderCell>Docente</TableHeaderCell>
                <TableHeaderCell>Curso o grado</TableHeaderCell>
                <TableHeaderCell>Asignatura</TableHeaderCell>
                <TableHeaderCell>Días y horarios</TableHeaderCell>
                <TableHeaderCell>Acciones</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {cargasFiltradas.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>{docenteNombre(c.teacherId)}</TableCell>
                  <TableCell>{cursoDe(c.gradeId)}</TableCell>
                  <TableCell>{subjectNombre(c.subjectId)}</TableCell>
                  <TableCell style={{ fontSize: '12.5px' }}>{resumenDias(c.dias)}</TableCell>
                  <TableCell>
                    <div className={styles.actions}>
                      <Button size="small" appearance="secondary" icon={<EditRegular />} onClick={() => abrirEditar(c)} disabled={busy}>Modificar</Button>
                      <Button size="small" appearance="subtle" icon={<DeleteRegular />} onClick={() => void eliminar(c)} disabled={busy}>Eliminar</Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <ModalForm
        open={formOpen}
        onOpenChange={(o) => { if (!o) setFormOpen(false) }}
        title={editing ? 'Modificar carga horaria' : 'Agregar carga horaria'}
        subtitle={`Nivel ${nivel} · selecciona docente, curso o grado, asignatura, días y horarios de clase.`}
        width={820}
        actions={
          <>
            <Button appearance="secondary" onClick={() => setFormOpen(false)} disabled={busy}>Cancelar</Button>
            <Button appearance="primary" icon={busy ? <Spinner size="tiny" /> : <AddRegular />} onClick={() => void guardar()} disabled={busy}>
              {busy ? 'Guardando…' : editing ? 'Guardar cambios' : 'Agregar carga horaria'}
            </Button>
          </>
        }
      >
        <Card style={{ padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <FormField label="Docente" required>
            <Select value={fTeacher} onChange={(_, d) => setFTeacher(d.value)}>
              <option value="">Selecciona…</option>
              {teachersList.map((t) => <option key={t.id} value={t.id}>{t.fullName}</option>)}
            </Select>
          </FormField>
          <FormField label="Curso o grado" required>
            <Select value={fCourse} onChange={(_, d) => setFCourse(d.value)}>
              <option value="">Selecciona…</option>
              {cursosNivel.map((c) => <option key={c.curso} value={c.curso}>{c.curso}</option>)}
            </Select>
          </FormField>
          <FormField label="Asignatura" required>
            <Select value={fSubject} onChange={(_, d) => setFSubject(d.value)}>
              <option value="">Selecciona…</option>
              {subjectsList.map((s) => <option key={s} value={s}>{s}</option>)}
            </Select>
          </FormField>
          <FormField label="Días y horarios de clase" required hint="Marca los días y luego uno o más horarios disponibles para cada día. No se muestran horarios ocupados del curso o del docente.">
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {DIAS.map((dia) => {
                const estado = diasForm[dia] ?? { activo: false, horarios: [] }
                const disponibles = HORARIOS.filter((h) => !ocupados.has(`${dia}|${h}`))
                const sinDisponibles = disponibles.length === 0 && (!!fCourse || !!fTeacher)
                return (
                  <div key={dia} style={{ border: '1px solid var(--borde)', borderRadius: '8px', padding: '8px 10px' }}>
                    <Checkbox label={dia} checked={estado.activo} disabled={sinDisponibles} onChange={(_, d) => setDiaActivo(dia, !!d.checked)} />
                    {sinDisponibles ? (
                      <Text size={200} style={{ marginLeft: '24px', color: 'var(--texto-suave)' }}>Sin horarios disponibles</Text>
                    ) : estado.activo ? (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', marginLeft: '24px', marginTop: '6px' }}>
                        {disponibles.map((h) => (
                          <Checkbox key={h} label={h} checked={estado.horarios.includes(h)} onChange={(_, d) => toggleHorario(dia, h, !!d.checked)} />
                        ))}
                      </div>
                    ) : null}
                  </div>
                )
              })}
            </div>
          </FormField>
        </Card>
      </ModalForm>
    </div>
  )
}
