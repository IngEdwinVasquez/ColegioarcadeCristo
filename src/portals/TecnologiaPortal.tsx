import { Route, Routes } from 'react-router-dom'
import { AppShell, type NavItem } from '../components/layout/AppShell'
import { TecnologiaDashboard } from '../modules/tecnologia/TecnologiaDashboard'
import { GestionTicPage } from '../modules/tecnologia/GestionTicPage'
import { GestionDepTecnologia } from '../modules/tecnologia/GestionDepTecnologia'
import { AcademicaTecPage } from '../modules/tecnologia/AcademicaTecPage'
import { ObservacionPlanificacionesPage } from '../modules/tecnologia/ObservacionPlanificacionesPage'
import { AnualPlanPage } from '../modules/anualPlan/AnualPlanPage'
import { AsignacionesPage } from '../modules/administrativo/AsignacionesPage'
import { PromocionPage } from '../modules/administrativo/PromocionPage'
import { PersonasPage } from '../modules/administrativo/PersonasPage'
import { SigerdPage } from '../modules/tecnologia/SigerdPage'
import { AulasViewManagement } from '../modules/aulas/aulas'
import { PlanificadorPage } from '../modules/planificador/PlanificadorPage'
import { CursoAsignaturaPage } from '../modules/aulas/CursoAsignaturaPage'
import { DocumentosDocentesPage } from '../modules/academico/DocumentosDocentesPage'
import { DocumentosMinerdPage } from '../modules/academico/DocumentosMinerdPage'
import { RegistroGradoPage } from '../modules/registro/RegistroGradoPage'
import { CargaHorariaPage } from '../modules/administrativo/CargaHorariaPage'
import { AcompanamientosPage } from '../modules/coordinacion/AcompanamientosPage'
import { UsuariosPage } from '../modules/administrativo/UsuariosPage'
import { RolesPage } from '../modules/administrativo/RolesPage'
import { ChatPage } from '../modules/chat/ChatPage'
import { CopilotPage } from '../modules/copilot/CopilotPage'
import { DeveloperBoardRegular, PeopleTeamRegular, ShieldPersonRegular, ShieldCheckmarkRegular, ChatRegular, SparkleRegular, ClipboardTaskRegular, BookRegular, BookOpenRegular, LinkSquareRegular, ArrowUpRegular, VideoRegular, DocumentPdfRegular, HeartPulseRegular } from '@fluentui/react-icons'

const NAV: NavItem[] = [
  { to: '/tecnologia', label: 'Panel de Tecnología', icon: <DeveloperBoardRegular />, end: true, group: 'General' },
  { to: '/tecnologia/gestion-tic', label: 'Planificación TIC', icon: <ClipboardTaskRegular />, group: 'Coordinación TIC' },
  { to: '/tecnologia/gestion-dep-tecnologia', label: 'Gestión Dep. Tecnología', icon: <ClipboardTaskRegular />, group: 'Coordinación TIC' },
  { to: '/tecnologia/academica', label: 'Agregar Asignaturas', icon: <BookRegular />, group: 'Gestión' },
  { to: '/tecnologia/observacion-planificaciones', label: 'Observación de planificaciones', icon: <ClipboardTaskRegular />, group: 'Coordinación TIC' },
  { to: '/tecnologia/acompanamientos', label: 'Acompañamiento Virtual', icon: <HeartPulseRegular />, group: 'Coordinación TIC' },
  { to: '/tecnologia/asignaciones', label: 'Asignaciones', icon: <LinkSquareRegular />, group: 'Gestión' },
  { to: '/tecnologia/aulas', label: 'Aulas Virtuales', icon: <VideoRegular />, group: 'Académico', highlight: true },
  { to: '/tecnologia/carga-horaria', label: 'Carga horaria', icon: <DocumentPdfRegular />, group: 'Académico' },
  { to: '/tecnologia/documentos', label: 'Documentos Docentes', icon: <DocumentPdfRegular />, group: 'Académico', highlight: true },
  { to: '/tecnologia/documentos-minerd', label: 'Documentos MINERD', icon: <DocumentPdfRegular />, group: 'Académico' },
  { to: '/tecnologia/promocion', label: 'Promoción', icon: <ArrowUpRegular />, group: 'Gestión' },
  { to: '/tecnologia/personas', label: 'Personal', icon: <PeopleTeamRegular />, group: 'Personas' },
  { to: '/tecnologia/siger', label: 'SIGERD', icon: <BookOpenRegular />, group: 'Personas' },
  { to: '/tecnologia/usuarios', label: 'Usuarios y roles', icon: <ShieldPersonRegular />, group: 'Personas' },
  { to: '/tecnologia/roles', label: 'Roles', icon: <ShieldCheckmarkRegular />, group: 'Personas' },
  { to: '/tecnologia/chat', label: 'Mensajería', icon: <ChatRegular />, group: 'Comunidad' },
  { to: '/tecnologia/copilot', label: 'Copilot', icon: <SparkleRegular />, group: 'Herramientas' },
]

export function TecnologiaPortal() {
  return (
    <Routes>
      <Route element={<AppShell nav={NAV} />}>
        <Route index element={<TecnologiaDashboard />} />
        <Route path="gestion-tic" element={<GestionTicPage />} />
        <Route path="gestion-dep-tecnologia" element={<GestionDepTecnologia />} />
        <Route path="academica" element={<AcademicaTecPage />} />
        <Route path="planificacion-anual" element={<AnualPlanPage />} />
        <Route path="planificador-ia" element={<PlanificadorPage />} />
        <Route path="observacion-planificaciones" element={<ObservacionPlanificacionesPage />} />
        <Route path="acompanamientos" element={<AcompanamientosPage />} />
        <Route path="asignaciones" element={<AsignacionesPage />} />
        <Route path="aulas" element={<AulasViewManagement base="/tecnologia/aulas" scope={{ kind: 'todos' }} pageTitle="Aulas por curso" subtitle="Todas las aulas del colegio con sus asignaturas y aulas de Teams." />} />
        <Route path="aulas/:gradeId/:section/:subjectId/virtual" element={<CursoAsignaturaPage />} />
        <Route path="registro-grado" element={<RegistroGradoPage scope={{ kind: 'todos' }} />} />
        <Route path="carga-horaria" element={<CargaHorariaPage />} />
        <Route path="documentos" element={<DocumentosDocentesPage />} />
        <Route path="documentos-minerd" element={<DocumentosMinerdPage />} />
        <Route path="promocion" element={<PromocionPage />} />
        <Route path="personas" element={<PersonasPage />} />
        <Route path="siger" element={<SigerdPage />} />
        <Route path="usuarios" element={<UsuariosPage />} />
        <Route path="roles" element={<RolesPage />} />
        <Route path="chat" element={<ChatPage />} />
        <Route path="copilot" element={<CopilotPage />} />
      </Route>
    </Routes>
  )
}
