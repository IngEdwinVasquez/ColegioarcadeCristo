import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Button, Checkbox, Input, Select, Spinner, Tab, TabList, Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow, Text, makeStyles, useToastController } from '@fluentui/react-components'
import { ArrowUploadRegular, DeleteRegular, OpenRegular, SearchRegular } from '@fluentui/react-icons'
import { PageHeader } from '../../components/shared/PageHeader'
import { ModalForm } from '../../components/shared/ModalForm'
import { FormField } from '../../components/shared/form'
import { useApp } from '../../context/useApp'
import { dataService } from '../../services/dataService'
import { useCollection } from '../../hooks/useCollection'
import { uploadDocenteFile, deleteDocenteFile } from '../../services/docenteDocs'
import { analizarDocumentoMinerd, CONDICIONES_OFICIAL, type MinerdAnalysisResult } from '../../services/minerdAi'
import { firmarTexto, similitudFirmas } from '../../services/minerdDuplicates'
import { graphErrorMessage } from '../../services/graph'
import { genId } from '../../utils/helpers'
import { asignaturaDe, esGradoValido, isRealSubject } from '../../utils/academic'
import type { GradeSection, MinerdDoc } from '../../types'

const LEVELS = ['Inicial', 'Primario', 'Secundario']

interface Cat { key: string; label: string }

const OTROS_CATEGORIA_KEY = '99_otros_documentos_oficiales'

const COMMON_CATS: Cat[] = [
  { key: '01_normativa_y_evaluacion', label: '01 · Normativa y evaluación' },
  { key: '02_calendario_y_temporalizacion', label: '02 · Calendario y temporalización' },
  { key: '03_ejes_transversales_y_diversidad', label: '03 · Ejes transversales y diversidad' },
  { key: OTROS_CATEGORIA_KEY, label: '99 · Otros documentos oficiales' },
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

interface MinerdFragment { d: string; p: number; p2: number; a: string[]; t: string }
interface DuplicadoInfo { docId: string; titulo: string; nivel: string; categoria: string; similitud: number }

const normalizeTxt = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

function areasForSubject(asig: string): string[] {
  const n = normalizeTxt(asig)
  const out: string[] = []
  const add = (a: string) => { if (!out.includes(a)) out.push(a) }
  if (/matemat/.test(n)) add('Matemática')
  if (/lengua|espanol|castell/.test(n)) add('Lengua Española')
  if (/social/.test(n)) add('Ciencias Sociales')
  else if (/naturaleza|natural|ciencias/.test(n)) add('Ciencias de la Naturaleza')
  if (/extranjer|ingles|frances|idioma/.test(n)) add('Lenguas Extranjeras')
  if (/artistic|arte|musica|escenic|teatro|danza|plastica|visual/.test(n)) { add('Educación Artística'); add('Música'); add('Artes Escénicas') }
  if (/fisic/.test(n)) add('Educación Física')
  if (/formacion|religio|humana|etica|valores/.test(n)) add('Formación Integral Humana y Religiosa')
  if (/general/.test(n)) add('General')
  return out
}

function subjectOptionForAreas(areas: string[], subjectsList: string[]): string {
  const patterns: Record<string, RegExp> = {
    'Matemática': /matemat/,
    'Lengua Española': /\blengua\b|espanol|castell/,
    'Ciencias Sociales': /social/,
    'Ciencias de la Naturaleza': /naturaleza|natural/,
    'Lenguas Extranjeras': /extranjer|ingles|frances/,
    'Educación Artística': /artistic|artistica|\barte\b/,
    'Música': /\bmusica\b/,
    'Artes Escénicas': /escenic|teatro|danza/,
    'Educación Física': /fisic/,
    'Formación Integral Humana y Religiosa': /formacion|religio|humana/,
  }
  const prioritarias = areas.filter((a) => a !== 'General')
  for (const a of prioritarias.length ? prioritarias : areas) {
    const pat = patterns[a]
    if (!pat) continue
    const found = subjectsList.find((s) => pat.test(normalizeTxt(s)))
    if (found) return found
  }
  return 'General'
}

export const OFFICIAL_DOCS: MinerdDoc[] = [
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
  { id: 'minerd-of-14', nivel: 'Comunes', categoria: '01_normativa_y_evaluacion', asignatura: 'General', title: 'Ordenanza 04-2023 – Sistema de Evaluación de los Aprendizajes (Inicial, Primario y Secundario)', fileName: 'Ordenanza_04-2023_Evaluacion_Aprendizajes.pdf', webUrl: 'https://minerd.gob.do/docs/direccion-de-educacion-tecnico-profesional/KsqJ-ordenanza-no-04-2023evaluacionpdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-15', nivel: 'Comunes', categoria: '01_normativa_y_evaluacion', asignatura: 'General', title: 'Ordenanza 03-2023 – Currículo Adecuado (Inicial, Primario y Secundario)', fileName: 'Ordenanza_03-2023_Curriculo_Adecuado.pdf', webUrl: 'https://www.colegioquisqueya.edu.do/wp-content/uploads/2024/05/Ordenanza_03_2023.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-16', nivel: 'Comunes', categoria: '02_calendario_y_temporalizacion', asignatura: 'General', title: 'Calendario Escolar 2026-2027', fileName: 'Calendario_Escolar_2026-2027.pdf', webUrl: 'https://ministeriodeeducacion.gob.do/media/05d94e27834e69638914e5a1755bbb9965f30385calendario-escolar-2026-2027pdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-17', nivel: 'Comunes', categoria: '02_calendario_y_temporalizacion', asignatura: 'General', title: 'Ordenanza 02-2019 – Distribución y Buen Uso del Tiempo', fileName: 'Ordenanza_02-2019_Distribucion_Buen_Uso_Tiempo.pdf', webUrl: 'https://duarteanalitica.com/wp-content/uploads/2021/10/Ordenanza-02-2019.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-21', nivel: 'Secundario', categoria: '01_base_curricular_y_salidas_optativas', asignatura: 'General', title: 'Componente Académico, Técnico-Profesional y Artes (Secundario)', fileName: 'Componente_Academico_Tecnico_Profesional_y_Artes.pdf', webUrl: 'https://ministeriodeeducacion.gob.do/docs/direccion-general-de-curriculo/hp5g-componente-academico-tecnico-prof-y-artespdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-22', nivel: 'Inicial', categoria: '01_base_curricular_y_mallas', asignatura: 'General', title: 'Naturaleza del Nivel Inicial', fileName: 'Naturaleza_del_Nivel_Inicial.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-general-de-educacion-inicial/DCJH-naturaleza-del-nivel-inicialpdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-23', nivel: 'Inicial', categoria: '02_tiempo_y_jornada_diaria', asignatura: 'General', title: 'Guía Jornada Escolar Extendida – Nivel Inicial', fileName: 'Guia_Jornada_Escolar_Extendida_Nivel_Inicial.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-general-de-educacion-inicial/nr18-talleres-curriculares-guia-jornada-escolar-extendidapdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-24', nivel: 'Inicial', categoria: '02_tiempo_y_jornada_diaria', asignatura: 'General', title: 'El Trabajo Diario en el Nivel Inicial (tiempo y rutina)', fileName: 'Guia_Trabajo_Diario_Nivel_Inicial.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-general-de-educacion-inicial/Up9r-guia-el-trabajo-diario-en-el-nivel-inicialpdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-25', nivel: 'Inicial', categoria: '03_guias_planificacion_didactica', asignatura: 'General', title: 'MCC para Padres – Nivel Inicial', fileName: 'MCC_para_padres_Nivel_Inicial.pdf', webUrl: 'https://ministeriodeeducacion.gob.do/media/guias/MCC_para_padres_Nivel_Inicial.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-26', nivel: 'Inicial', categoria: '03_guias_planificacion_didactica', asignatura: 'General', title: 'Guía Manual CMEI – Nivel Inicial', fileName: 'Guia_Manual_CMEI.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-general-de-educacion-inicial/QqaD-guia-manual-cmeipdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-27', nivel: 'Inicial', categoria: '04_recursos_y_rincones', asignatura: 'General', title: 'El Trabajo Diario en el Nivel Inicial (organización del ambiente y rincones)', fileName: 'Guia_Trabajo_Diario_Ambiente_y_Rincones.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-general-de-educacion-inicial/Up9r-guia-el-trabajo-diario-en-el-nivel-inicialpdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-28', nivel: 'Inicial', categoria: '05_evaluacion_y_registro', asignatura: 'General', title: 'Orientaciones para la Evaluación Educativa – Nivel Inicial', fileName: 'Orientaciones_Evaluacion_Educativa_Nivel_Inicial.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-general-de-educacion-inicial/oW0c-orientaciones-sobre-la-evaluacion-educativa-nivel-inicialpdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-29', nivel: 'Inicial', categoria: '05_evaluacion_y_registro', asignatura: 'General', title: 'Informe de Evaluación – 3 años', fileName: 'Informe_Evaluacion_3_Anos.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-general-de-educacion-inicial/lqWy-informe-3-anospdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-30', nivel: 'Inicial', categoria: '05_evaluacion_y_registro', asignatura: 'General', title: 'Registro Inicial – Niños y Niñas de 45 días a 1 año (2023)', fileName: 'Registro_Inicial_Ninos_45_Dias_A_1_Ano.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-general-de-educacion-inicial/ra8x-registro-inicial-ninos-y-ninas-45-dias-a-1-ano-2023pdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-31', nivel: 'Inicial', categoria: '05_evaluacion_y_registro', asignatura: 'General', title: 'Registro Inicial – Niños y Niñas de 1 año', fileName: 'Registro_Inicial_Ninos_1_Ano.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-general-de-educacion-inicial/LYLx-registro-inicial-de-ninos-y-ninas-de-1-ano-58-paginaspdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-32', nivel: 'Inicial', categoria: '05_evaluacion_y_registro', asignatura: 'General', title: 'Registro Inicial – Niños y Niñas de 2 años', fileName: 'Registro_Inicial_Ninos_2_Anos.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-general-de-educacion-inicial/0fZ6-registro-inicial-de-ninos-y-ninas-2-anos-60-paginaspdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-33', nivel: 'Inicial', categoria: '05_evaluacion_y_registro', asignatura: 'General', title: 'Registro Inicial – Niños y Niñas de 3 años (2023)', fileName: 'Registro_Inicial_Ninos_3_Anos.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-general-de-educacion-inicial/HUKg-registro-inicial-de-ninos-y-ninas-3-anos-68-paginas-2023pdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-34', nivel: 'Inicial', categoria: '05_evaluacion_y_registro', asignatura: 'General', title: 'Registro Inicial – Niños y Niñas de 4 años (2023)', fileName: 'Registro_Inicial_Ninos_4_Anos.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-general-de-educacion-inicial/SSOj-registro-inicial-de-ninos-y-ninas-4-anos-68-paginas-2023pdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-35', nivel: 'Inicial', categoria: '05_evaluacion_y_registro', asignatura: 'General', title: 'Registro Inicial – Niños y Niñas de 5 años (2023)', fileName: 'Registro_Inicial_Ninos_5_Anos.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-general-de-educacion-inicial/j2YG-registro-inicial-de-ninos-y-ninas-5-anos-76-paginas-2023pdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-36', nivel: 'Primario', categoria: '05_evaluacion_y_registro', asignatura: 'General', title: 'Instrumentos para la Evaluación Diagnóstica – Primer y Segundo Ciclo', fileName: 'Instrumentos_Evaluacion_Diagnostica_Primer_y_Segundo_Ciclo.pdf', webUrl: 'https://www.sismap.gob.do/Educacion/uploads/evidencias/638651201809625868-Instrumentos-Primer-y-Segundo-Ciclo.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-37', nivel: 'Primario', categoria: '05_evaluacion_y_registro', asignatura: 'General', title: 'Registro de Grado – Nivel Primario – 1er Grado', fileName: 'Registro_Grado_Primario_1ro.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-de-educacion-primaria/i9eX-registro-de-1o-gradopdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-38', nivel: 'Primario', categoria: '05_evaluacion_y_registro', asignatura: 'General', title: 'Registro de Grado – Nivel Primario – 2do Grado', fileName: 'Registro_Grado_Primario_2do.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-de-educacion-primaria/Oiah-registro-de-2o-gradopdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-39', nivel: 'Primario', categoria: '05_evaluacion_y_registro', asignatura: 'General', title: 'Registro de Grado – Nivel Primario – 3er Grado', fileName: 'Registro_Grado_Primario_3ro.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-de-educacion-primaria/16kZ-registro-de-3o-gradopdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-40', nivel: 'Primario', categoria: '05_evaluacion_y_registro', asignatura: 'General', title: 'Registro de Grado – Nivel Primario – 4to Grado', fileName: 'Registro_Grado_Primario_4to.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-de-educacion-primaria/nIWz-registro-de-4o-gradopdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-41', nivel: 'Primario', categoria: '05_evaluacion_y_registro', asignatura: 'General', title: 'Registro de Grado – Nivel Primario – 5to Grado', fileName: 'Registro_Grado_Primario_5to.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-de-educacion-primaria/4pDN-registro-de-5o-gradopdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-42', nivel: 'Primario', categoria: '05_evaluacion_y_registro', asignatura: 'General', title: 'Registro de Grado – Nivel Primario – 6to Grado', fileName: 'Registro_Grado_Primario_6to.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-de-educacion-primaria/73we-registro-de-6o-gradopdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-43', nivel: 'Secundario', categoria: '05_evaluacion_y_registro', asignatura: 'General', title: 'Registro de Grado – Nivel Secundario – 1er Grado', fileName: 'Registro_Grado_Secundario_1ro.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-general-de-educacion-secundaria/mRRi-registro-1er-grado-general-webpdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-44', nivel: 'Secundario', categoria: '05_evaluacion_y_registro', asignatura: 'General', title: 'Registro de Grado – Nivel Secundario – 2do Grado', fileName: 'Registro_Grado_Secundario_2do.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-general-de-educacion-secundaria/eDwT-registro-2do-grado-general-webpdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-45', nivel: 'Secundario', categoria: '05_evaluacion_y_registro', asignatura: 'General', title: 'Registro de Grado – Nivel Secundario – 3er Grado', fileName: 'Registro_Grado_Secundario_3ro.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-general-de-educacion-secundaria/BOnO-registro-3er-grado-sec-general-webpdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-46', nivel: 'Secundario', categoria: '05_evaluacion_y_registro', asignatura: 'General', title: 'Registro de Grado – Nivel Secundario – 4to Grado (Modalidad Académica)', fileName: 'Registro_Grado_Secundario_4to.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-general-de-educacion-secundaria/YfOB-registro-4to-grado-academico-webpdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-47', nivel: 'Secundario', categoria: '05_evaluacion_y_registro', asignatura: 'General', title: 'Registro de Grado – Nivel Secundario – 5to Grado (Modalidad Académica)', fileName: 'Registro_Grado_Secundario_5to.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-general-de-educacion-secundaria/Q0KS-registro-5to-grado-acadeuemica-webpdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
  { id: 'minerd-of-48', nivel: 'Secundario', categoria: '05_evaluacion_y_registro', asignatura: 'General', title: 'Registro de Grado – Nivel Secundario – 6to Grado (Modalidad Académica)', fileName: 'Registro_Grado_Secundario_6to.pdf', webUrl: 'https://www.ministeriodeeducacion.gob.do/docs/direccion-general-de-educacion-secundaria/k3jO-registro-6to-grado-sec-academica-webpdf.pdf', source: 'oficial', createdAt: '', updatedAt: '' },
]

type DocNivel = 'Inicial' | 'Primario' | 'Secundario'

function nivelDocumentoDesde(v?: string): DocNivel | '' {
  const s = (v ?? '').toLowerCase()
  if (s.includes('inicial')) return 'Inicial'
  if (s.includes('primar')) return 'Primario'
  if (s.includes('secund')) return 'Secundario'
  return ''
}

function asignaturasDeNivel(grades: GradeSection[], nivel: string): string[] {
  const out: string[] = []
  for (const g of grades) {
    if (!isRealSubject(asignaturaDe(g)) || !esGradoValido(g)) continue
    const lv = nivelDocumentoDesde(`${g.level ?? ''} ${g.nivel ?? ''}`)
    if (lv !== nivel) continue
    const name = asignaturaDe(g).trim()
    if (name && !out.includes(name)) out.push(name)
  }
  return out.sort((a, b) => a.localeCompare(b, 'es'))
}

interface DocumentosMinerdPageProps {
  embeddedLevel?: DocNivel
  subjectsByLevel?: Record<string, string[]>
  coursesByLevel?: Record<string, string[]>
  subjectsByCourse?: Record<string, string[]>
}

const useStyles = makeStyles({
  filters: { display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center', margin: '12px 0' },
  tableWrap: { border: '1px solid var(--borde)', borderRadius: '12px', background: 'var(--superficie)', overflow: 'hidden' },
  actions: { display: 'flex', gap: '4px', flexWrap: 'wrap' },
  hint: { background: 'linear-gradient(135deg,#EAF3FB,#F6FBFE)', border: '1px solid #CFE5F3', borderRadius: '10px', padding: '10px 12px', marginBottom: '12px', fontSize: '12.5px' },
  catBar: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', padding: '10px 12px', borderBottom: '1px solid var(--borde)' },
  destino: { background: '#F3F7FB', border: '1px solid #D7E6F2', borderRadius: '8px', padding: '8px 10px', marginBottom: '10px', display: 'flex', flexDirection: 'column', gap: '2px' },
  reqBox: { background: '#F6F8FB', border: '1px solid #D7E0EA', borderRadius: '8px', padding: '10px 12px', marginBottom: '10px', display: 'flex', flexDirection: 'column', gap: '4px' },
  okBox: { background: '#EAF7EE', border: '1px solid #B7E0C2', borderRadius: '8px', padding: '10px 12px', marginBottom: '10px', display: 'flex', flexDirection: 'column', gap: '4px' },
  errBox: { background: '#FDF1F0', border: '1px solid #F1BDB8', borderRadius: '8px', padding: '10px 12px', marginBottom: '10px', display: 'flex', flexDirection: 'column', gap: '4px' },
  warnBox: { background: '#FFF7E6', border: '1px solid #F0D9A8', borderRadius: '8px', padding: '10px 12px', marginBottom: '10px', display: 'flex', flexDirection: 'column', gap: '4px' },
})

function FragmentosTable({ items, docById }: { items: MinerdFragment[]; docById: Map<string, MinerdDoc> }) {
  return (
    <Table size="small">
      <TableHeader>
        <TableRow>
          <TableHeaderCell>Documento</TableHeaderCell>
          <TableHeaderCell>Páginas</TableHeaderCell>
          <TableHeaderCell>Asignatura</TableHeaderCell>
          <TableHeaderCell>Fragmento</TableHeaderCell>
        </TableRow>
      </TableHeader>
      <TableBody>
        {items.map((f, i) => {
          const doc = docById.get(f.d)
          const href = doc?.webUrl ? `${doc.webUrl}#page=${f.p}` : undefined
          return (
            <TableRow key={`${f.d}-${f.p}-${i}`}>
              <TableCell>
                {href
                  ? <Button size="small" appearance="subtle" icon={<OpenRegular />} as="a" href={href} target="_blank" rel="noopener noreferrer">{doc?.title ?? f.d}</Button>
                  : (doc?.title ?? f.d)}
              </TableCell>
              <TableCell>{f.p === f.p2 ? `Pág. ${f.p}` : `Págs. ${f.p}–${f.p2}`}</TableCell>
              <TableCell>{f.a.join(', ')}</TableCell>
              <TableCell style={{ fontSize: '12.5px' }}>{f.t}</TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}

/** Gestor de documentos curriculares, normativos y de planificación del MINERD. */
export function DocumentosMinerdPage({ embeddedLevel, subjectsByLevel, coursesByLevel, subjectsByCourse }: DocumentosMinerdPageProps = {}) {
  const styles = useStyles()
  const toaster = useToastController()
  const { user, grades } = useApp()
  const [sp] = useSearchParams()
  const docsCol = useCollection<MinerdDoc>(dataService.getMinerdDocs, dataService.saveMinerdDoc, dataService.deleteMinerdDoc)

  const paramNivel = sp.get('nivel') ?? ''
  const initialNivel = embeddedLevel ?? (paramNivel === 'Primaria' ? 'Primario' : (LEVELS.includes(paramNivel) ? paramNivel : 'Inicial'))

  const [nivel, setNivel] = useState(initialNivel)
  const [fCat, setFCat] = useState('')
  const [fCurso, setFCurso] = useState(sp.get('curso') ?? '')
  const [fAsig, setFAsig] = useState(sp.get('asignatura') ?? '')
  const [incluirGenerales, setIncluirGenerales] = useState(false)
  const [q, setQ] = useState('')
  const [fragments, setFragments] = useState<MinerdFragment[]>([])

  useEffect(() => {
    let alive = true
    fetch(`${import.meta.env.BASE_URL}minerd/fragments.json`)
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => { if (alive) setFragments(Array.isArray(data) ? (data as MinerdFragment[]) : []) })
      .catch(() => { /* sin fragmentos */ })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    let alive = true
    fetch(`${import.meta.env.BASE_URL}minerd/firmas.json`)
      .then((r) => (r.ok ? r.json() : {}))
      .then((data) => { if (alive && data && typeof data === 'object') setFirmasOficiales(data as Record<string, number[]>) })
      .catch(() => { /* sin firmas */ })
    return () => { alive = false }
  }, [])

  useEffect(() => {
    if (embeddedLevel && embeddedLevel !== nivel) {
      setNivel(embeddedLevel)
      setFCat('')
      setFCurso('')
      setFAsig('')
      setIncluirGenerales(false)
    }
  }, [embeddedLevel, nivel])

  const [open, setOpen] = useState(false)
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [analyzing, setAnalyzing] = useState(false)
  const [analysis, setAnalysis] = useState<MinerdAnalysisResult | null>(null)
  const [analysisError, setAnalysisError] = useState('')
  const [duplicado, setDuplicado] = useState<DuplicadoInfo | null>(null)
  const [firmasOficiales, setFirmasOficiales] = useState<Record<string, number[]>>({})
  const fileRef = useRef<HTMLInputElement>(null)

  const cats = useMemo(() => [...COMMON_CATS, ...(LEVEL_CATS[nivel] ?? [])], [nivel])
  const cursosList = useMemo(
    () => [...new Set(coursesByLevel?.[nivel] ?? [])].sort((a, b) => a.localeCompare(b, 'es')),
    [coursesByLevel, nivel],
  )
  const subjectsList = useMemo(() => {
    const names = fCurso ? (subjectsByCourse?.[fCurso] ?? []) : (subjectsByLevel?.[nivel] ?? asignaturasDeNivel(grades, nivel))
    const map = new Map<string, string>()
    map.set('general', 'General')
    for (const raw of names) {
      const s = raw?.trim()
      if (!s) continue
      const norm = normalizeTxt(s).replace(/\s+/g, ' ').trim()
      const clean = /^(asignaturas?|areas?)\s+generales?$/.test(norm) ? 'Asignatura General' : s
      const key = normalizeTxt(clean).replace(/\s+/g, ' ').trim()
      if (!map.has(key)) map.set(key, clean)
    }
    return [...map.values()].sort((a, b) => a.localeCompare(b, 'es'))
  }, [fCurso, subjectsByCourse, subjectsByLevel, grades, nivel])

  useEffect(() => {
    if (fCurso && cursosList.length > 0 && !cursosList.includes(fCurso)) {
      setFCurso('')
      setFAsig('')
      setIncluirGenerales(false)
    }
  }, [cursosList, fCurso])

  useEffect(() => {
    if (fAsig && subjectsList.length > 1 && !subjectsList.includes(fAsig)) {
      setFAsig('')
      setIncluirGenerales(false)
    }
  }, [subjectsList, fAsig])

  const hiddenIds = useMemo(() => new Set(docsCol.items.filter((d) => d.hidden).map((d) => d.id)), [docsCol.items])
  const hiddenRecords = useMemo(() => docsCol.items.filter((d) => d.hidden), [docsCol.items])
  const allDocs = useMemo(
    () => [...OFFICIAL_DOCS, ...docsCol.items.filter((d) => !d.hidden)].filter((d) => !hiddenIds.has(d.id)),
    [docsCol.items, hiddenIds],
  )

  const courseSubjectsSet = useMemo(
    () => new Set((fCurso ? (subjectsByCourse?.[fCurso] ?? []) : []).map((s) => normalizeTxt(s.trim()))),
    [fCurso, subjectsByCourse],
  )
  const coincideCursoDoc = (d: MinerdDoc): boolean => {
    if (!fCurso || fAsig) return true
    if (d.nivel === 'Comunes' || d.asignatura === 'General' || (d.asignaturas ?? []).includes('General')) return true
    const names = [d.asignatura, ...(d.asignaturas ?? [])].filter((x): x is string => !!x)
    return names.some((a) => courseSubjectsSet.has(normalizeTxt(a)))
  }

  const docsFiltrados = useMemo(() => {
    const query = q.trim().toLowerCase()
    return allDocs
      .filter((d) => d.nivel === nivel || d.nivel === 'Comunes')
      .filter((d) => coincideCursoDoc(d))
      .filter((d) => !fCat || d.categoria === fCat)
      .filter((d) => !query || `${d.title} ${d.fileName} ${d.asignatura} ${catLabel(d.nivel === 'Comunes' ? nivel : d.nivel, d.categoria)}`.toLowerCase().includes(query))
  }, [allDocs, nivel, fCat, fCurso, fAsig, courseSubjectsSet, q])

  const docsAmbito = useMemo(
    () => allDocs.filter((d) => (d.nivel === nivel || d.nivel === 'Comunes') && coincideCursoDoc(d) && (!fCat || d.categoria === fCat)),
    [allDocs, nivel, fCat, fCurso, fAsig, courseSubjectsSet],
  )
  const docById = useMemo(() => new Map(allDocs.map((d) => [d.id, d])), [allDocs])
  const uploadedFragments = useMemo(() => {
    const out: MinerdFragment[] = []
    for (const d of docsCol.items) {
      if (d.hidden || !Array.isArray(d.fragmentos)) continue
      for (const f of d.fragmentos) out.push({ d: d.id, p: f.p, p2: f.p2, a: f.a, t: f.t })
    }
    return out
  }, [docsCol.items])
  const allFragments = useMemo(() => [...fragments, ...uploadedFragments], [fragments, uploadedFragments])
  const queryFrag = q.trim().toLowerCase()
  const fragmentosBase = useMemo(() => {
    const ids = new Set(docsAmbito.map((d) => d.id))
    return allFragments.filter((f) => {
      if (!ids.has(f.d)) return false
      if (!queryFrag) return true
      if (f.t.toLowerCase().includes(queryFrag)) return true
      return docById.get(f.d)?.title.toLowerCase().includes(queryFrag) ?? false
    })
  }, [allFragments, docsAmbito, queryFrag, docById])
  const areasSeleccionadas = useMemo(() => (fAsig ? areasForSubject(fAsig) : []), [fAsig])
  const fragmentosMateria = useMemo(
    () => (fAsig ? fragmentosBase.filter((f) => f.a.some((a) => areasSeleccionadas.includes(a))) : []),
    [fragmentosBase, fAsig, areasSeleccionadas],
  )
  const fragmentosGenerales = useMemo(
    () => (fAsig ? fragmentosBase.filter((f) => f.a.includes('General')) : []),
    [fragmentosBase, fAsig],
  )
  const docIdsConMateria = useMemo(() => new Set(fragmentosMateria.map((f) => f.d)), [fragmentosMateria])
  const docIdsGenerales = useMemo(() => new Set(fragmentosGenerales.map((f) => f.d)), [fragmentosGenerales])
  const { fragmentosMateriaOrdenados, fragmentosGeneralesOrdenados } = useMemo(() => {
    const sortFn = (arr: MinerdFragment[]) => arr.slice().sort((a, b) => {
      const da = docById.get(a.d)?.title ?? ''
      const db = docById.get(b.d)?.title ?? ''
      return da.localeCompare(db, 'es') || a.p - b.p
    })
    return {
      fragmentosMateriaOrdenados: sortFn(fragmentosMateria),
      fragmentosGeneralesOrdenados: sortFn(fragmentosGenerales),
    }
  }, [fragmentosMateria, fragmentosGenerales, docById])
  const totalFragmentosVisibles = fragmentosMateriaOrdenados.length + (incluirGenerales ? fragmentosGeneralesOrdenados.length : 0)

  const visibles = useMemo(() => {
    const esDeAsignatura = (d: MinerdDoc): boolean =>
      d.asignatura === fAsig || docIdsConMateria.has(d.id) || (d.asignaturas ?? []).some((a) => areasSeleccionadas.includes(a))
    return docsFiltrados
      .filter((d) => {
        if (!fAsig) return true
        if (esDeAsignatura(d)) return true
        if (!incluirGenerales) return false
        return d.asignatura === 'General' || (d.asignaturas ?? []).includes('General') || docIdsGenerales.has(d.id)
      })
      .slice()
      .sort((a, b) => {
        if (fAsig && incluirGenerales) {
          const ma = esDeAsignatura(a) ? 0 : 1
          const mb = esDeAsignatura(b) ? 0 : 1
          if (ma !== mb) return ma - mb
        }
        return catLabel(nivel, a.categoria).localeCompare(catLabel(nivel, b.categoria), 'es') || a.title.localeCompare(b.title, 'es')
      })
  }, [docsFiltrados, fAsig, incluirGenerales, nivel, docIdsConMateria, docIdsGenerales, areasSeleccionadas])

  const buscarDuplicado = (firma: number[]): DuplicadoInfo | null => {
    if (!firma.length) return null
    const candidatos: { id: string; titulo: string; nivel: string; categoria: string; firma: number[] }[] = []
    for (const d of OFFICIAL_DOCS) {
      if (hiddenIds.has(d.id)) continue
      const f = firmasOficiales[d.id]
      if (f?.length) {
        candidatos.push({
          id: d.id,
          titulo: d.title,
          nivel: d.nivel,
          categoria: catLabel(d.nivel === 'Comunes' ? nivel : d.nivel, d.categoria),
          firma: f,
        })
      }
    }
    for (const d of docsCol.items) {
      if (d.hidden || d.source !== 'docente') continue
      let f = d.firma
      if (!f?.length) {
        const txt = [d.title, ...(d.fragmentos ?? []).map((x) => x.t)].join(' ')
        f = firmarTexto(txt)
      }
      if (f?.length) {
        candidatos.push({
          id: d.id,
          titulo: d.title,
          nivel: d.nivel,
          categoria: catLabel(d.nivel === 'Comunes' ? nivel : d.nivel, d.categoria),
          firma: f,
        })
      }
    }
    let best: DuplicadoInfo | null = null
    for (const c of candidatos) {
      const s = similitudFirmas(firma, c.firma)
      if (s > 0.8 && (!best || s > best.similitud)) {
        best = { docId: c.id, titulo: c.titulo, nivel: c.nivel, categoria: c.categoria, similitud: s }
      }
    }
    return best
  }

  const abrirNuevo = () => {
    if (fAsig) { toaster.dispatchToast('Para subir un documento selecciona «Todas las asignaturas» y una categoría.', { intent: 'error' }); return }
    if (!fCat) { toaster.dispatchToast('Selecciona una categoría para agregar documentos.', { intent: 'error' }); return }
    setFile(null)
    setAnalysis(null)
    setAnalysisError('')
    setDuplicado(null)
    setAnalyzing(false)
    setOpen(true)
  }

  const analizar = async () => {
    if (!file) { toaster.dispatchToast('Selecciona el archivo.', { intent: 'error' }); return }
    setAnalyzing(true)
    setAnalysisError('')
    setAnalysis(null)
    setDuplicado(null)
    try {
      const res = await analizarDocumentoMinerd(file, {
        nivel,
        categoriaKey: fCat,
        categoriaLabel: catActualLabel,
        categorias: cats,
        otrosKey: OTROS_CATEGORIA_KEY,
      })
      setAnalysis(res)
      if (res.esOficial) setDuplicado(buscarDuplicado(res.firma))
    } catch (e) {
      setAnalysisError(e instanceof Error ? e.message : 'No se pudo analizar el documento.')
    } finally {
      setAnalyzing(false)
    }
  }

  const guardar = async () => {
    if (!fCat) { toaster.dispatchToast('Selecciona una categoría.', { intent: 'error' }); return }
    if (!file) { toaster.dispatchToast('Selecciona el archivo.', { intent: 'error' }); return }
    if (!analysis?.esOficial) { toaster.dispatchToast('Analiza el documento y verifica que sea oficial del MINERD antes de agregarlo.', { intent: 'error' }); return }
    if (duplicado) { toaster.dispatchToast('Este documento es demasiado similar a uno existente y no se puede agregar.', { intent: 'error' }); return }
    setBusy(true)
    try {
      const docNivel = COMMON_KEYS.has(fCat) ? 'Comunes' : nivel
      const folder = `Documentos MINERD/${docNivel}/${fCat}`
      const up = await uploadDocenteFile(folder, file)
      const now = new Date().toISOString()
      const asignatura = subjectOptionForAreas(analysis.asignaturas, subjectsList)
      const title = (analysis.titulo || file.name.replace(/\.[^.]+$/, '')).trim()
      const rec: MinerdDoc = {
        id: genId('minerd'),
        nivel: docNivel,
        categoria: fCat,
        asignatura,
        title,
        fileName: file.name,
        ref: up.id,
        webUrl: up.webUrl,
        size: file.size,
        mimeType: file.type,
        source: 'docente',
        uploadedBy: user?.displayName ?? user?.email ?? '',
        asignaturas: analysis.asignaturas,
        fragmentos: analysis.fragmentos,
        firma: analysis.firma,
        createdAt: now,
        updatedAt: now,
      }
      await docsCol.save(rec)
      if (q) setQ('')
      if (fAsig) {
        const coincide = asignatura === fAsig || analysis.asignaturas.some((a) => areasSeleccionadas.includes(a))
        if (!coincide) {
          if (asignatura === 'General' || analysis.asignaturas.includes('General')) setIncluirGenerales(true)
          else setFAsig('')
        }
      }
      toaster.dispatchToast('Documento agregado.', { intent: 'success' })
      setOpen(false)
    } catch (e) {
      toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const eliminar = async (d: MinerdDoc) => {
    const nivelTxt = d.nivel === 'Comunes' ? 'Comunes (todos los niveles)' : d.nivel
    const catTxt = catLabel(d.nivel === 'Comunes' ? nivel : d.nivel, d.categoria)
    const extra = d.source === 'oficial' ? '\nEs un documento oficial: se ocultará de la plataforma (puedes restaurarlo después).' : ''
    if (!window.confirm(`¿Eliminar el documento "${d.title}"?\nNivel: ${nivelTxt}\nCategoría: ${catTxt}${extra}`)) return
    try {
      if (d.source === 'oficial') {
        await docsCol.save({ ...d, hidden: true, updatedAt: new Date().toISOString() })
        toaster.dispatchToast('Documento oficial ocultado.', { intent: 'success' })
      } else {
        if (d.ref) { try { await deleteDocenteFile(d.ref) } catch { /* se elimina el registro */ } }
        await docsCol.remove(d.id)
        toaster.dispatchToast('Documento eliminado.', { intent: 'success' })
      }
    } catch (e) {
      toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' })
    }
  }

  const restaurarOcultos = async () => {
    if (!hiddenRecords.length) return
    if (!window.confirm(`¿Restaurar ${hiddenRecords.length} documento(s) oficial(es) oculto(s)?`)) return
    try {
      for (const r of hiddenRecords) await docsCol.remove(r.id)
      toaster.dispatchToast('Documentos oficiales restaurados.', { intent: 'success' })
    } catch (e) {
      toaster.dispatchToast(graphErrorMessage(e), { intent: 'error' })
    }
  }

  const docNivelActual = COMMON_KEYS.has(fCat) ? 'Comunes' : nivel
  const catActualLabel = fCat ? catLabel(nivel, fCat) : ''
  const mostrarDocumentos = !fAsig && !!fCat
  const conteoFiltro = fAsig ? `${totalFragmentosVisibles} fragmento(s)` : (mostrarDocumentos ? `${visibles.length} documento(s)` : '')
  const sugeridaLabel = analysis ? (cats.find((c) => c.key === analysis.categoriaSugerida)?.label ?? analysis.categoriaSugerida) : ''
  const categoriaCoincide = !!analysis && analysis.categoriaSugerida === fCat

  return (
    <div>
      {!embeddedLevel && (
        <>
          <PageHeader
            title="Documentos MINERD"
            subtitle="Documentos curriculares, normativos y de planificación oficiales del MINERD y aportes de los docentes, organizados por nivel, categoría y asignatura."
          />

          <TabList selectedValue={nivel} onTabSelect={(_, d) => { setNivel(d.value as string); setFCat('') }} style={{ marginBottom: '10px' }}>
            {LEVELS.map((l) => <Tab key={l} value={l}>{l}</Tab>)}
          </TabList>
        </>
      )}

      <div className={styles.hint}>
        Elige un curso o aula para ver solo sus asignaturas; al cambiar el curso, la lista de asignaturas se actualiza. Elige una asignatura para ver primero sus fragmentos; al marcar «Incluir generales» se muestran al final los fragmentos generales. Para ver documentos completos y poder subir un documento, selecciona «Todas las asignaturas» y una categoría.
      </div>

      {hiddenRecords.length > 0 && (
        <div style={{ marginBottom: '10px' }}>
          <Button size="small" appearance="secondary" onClick={() => void restaurarOcultos()}>
            Restaurar documentos oficiales ocultos ({hiddenRecords.length})
          </Button>
        </div>
      )}

      <div className={styles.filters}>
        <Select
          value={fCurso}
          onChange={(_, d) => { setFCurso(d.value); setFAsig(''); setIncluirGenerales(false) }}
          style={{ minWidth: '230px' }}
          aria-label="Curso o Aula"
        >
          <option value="">Todos los cursos / aulas</option>
          {cursosList.map((c) => <option key={c} value={c}>{c}</option>)}
        </Select>
        <Select value={fAsig} onChange={(_, d) => { setFAsig(d.value); setIncluirGenerales(false) }} style={{ minWidth: '240px' }} aria-label="Asignatura">
          <option value="">Todas las asignaturas</option>
          {subjectsList.filter((s) => s !== 'General').map((s) => <option key={s} value={s}>{s}</option>)}
        </Select>
        <Select value={fCat} onChange={(_, d) => setFCat(d.value)} style={{ minWidth: '280px' }}>
          <option value="">Todas las categorías</option>
          {cats.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
        </Select>
        {fAsig && fragmentosGenerales.length > 0 && (
          <Checkbox
            label={`Incluir generales (${fragmentosGenerales.length})`}
            checked={incluirGenerales}
            onChange={(_, d) => setIncluirGenerales(!!d.checked)}
          />
        )}
        <Input value={q} onChange={(_, d) => setQ(d.value)} placeholder="Buscar documento…" contentBefore={<SearchRegular />} style={{ minWidth: '240px', flex: 1 }} />
        {conteoFiltro && <Text size={200} style={{ color: 'var(--texto-suave)' }}>{conteoFiltro}</Text>}
      </div>

      {fAsig && !incluirGenerales && fragmentosGenerales.length > 0 && (
        <div style={{ marginBottom: '10px', fontSize: '12.5px', color: 'var(--texto-suave)' }}>
          Hay {fragmentosGenerales.length} fragmento(s) etiquetado(s) como general(es). Marca «Incluir generales» para mostrarlos al final.
        </div>
      )}

      {!fAsig && (
        docsCol.loading ? (
          <Spinner label="Cargando documentos…" />
        ) : mostrarDocumentos ? (
          <div className={styles.tableWrap}>
            <div className={styles.catBar}>
              <div>
                <Text weight="semibold">{catActualLabel}</Text>
                <Text size={200} style={{ color: 'var(--texto-suave)', marginLeft: '8px' }}>{visibles.length} documento(s)</Text>
              </div>
              <Button appearance="primary" icon={<ArrowUploadRegular />} onClick={abrirNuevo}>Agregar documento</Button>
            </div>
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
                        <Button size="small" appearance="subtle" icon={<DeleteRegular />} onClick={() => void eliminar(d)}>
                          {d.source === 'oficial' ? 'Ocultar' : 'Eliminar'}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
                {visibles.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={6}>
                      <Text size={200} style={{ color: 'var(--texto-suave)' }}>
                        No hay documentos en esta categoría. Pulsa «Agregar documento» para subir uno.
                      </Text>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        ) : (
          <div className={styles.tableWrap} style={{ padding: '12px' }}>
            <Text size={200} style={{ color: 'var(--texto-suave)' }}>
              Selecciona una categoría para ver los documentos completos y poder subir un documento.
            </Text>
          </div>
        )
      )}

      {fAsig && (
        <div style={{ marginTop: '16px' }}>
          <div className={styles.catBar} style={{ border: '1px solid var(--borde)', borderRadius: '12px 12px 0 0', background: 'var(--superficie)' }}>
            <div>
              <Text weight="semibold">Fragmentos de «{fAsig}»</Text>
              <Text size={200} style={{ color: 'var(--texto-suave)', marginLeft: '8px' }}>{totalFragmentosVisibles} fragmento(s)</Text>
            </div>
            {fCat && <Text size={200} style={{ color: 'var(--texto-suave)' }}>{catActualLabel}</Text>}
          </div>
          <div className={styles.tableWrap} style={{ borderRadius: '0 0 12px 12px', borderTop: 'none' }}>
            <div className={styles.catBar} style={{ borderBottom: '1px solid var(--borde)' }}>
              <Text weight="semibold">Fragmentos de la asignatura «{fAsig}»</Text>
              <Text size={200} style={{ color: 'var(--texto-suave)' }}>{fragmentosMateriaOrdenados.length} fragmento(s)</Text>
            </div>
            {fragmentosMateriaOrdenados.length === 0 ? (
              <div style={{ padding: '12px' }}>
                <Text size={200} style={{ color: 'var(--texto-suave)' }}>No hay fragmentos etiquetados para «{fAsig}» en la selección actual.</Text>
              </div>
            ) : (
              <FragmentosTable items={fragmentosMateriaOrdenados} docById={docById} />
            )}
            {incluirGenerales && (
              <>
                <div className={styles.catBar} style={{ borderTop: '1px solid var(--borde)', borderBottom: '1px solid var(--borde)' }}>
                  <Text weight="semibold">Fragmentos generales</Text>
                  <Text size={200} style={{ color: 'var(--texto-suave)' }}>{fragmentosGeneralesOrdenados.length} fragmento(s)</Text>
                </div>
                {fragmentosGeneralesOrdenados.length === 0 ? (
                  <div style={{ padding: '12px' }}>
                    <Text size={200} style={{ color: 'var(--texto-suave)' }}>No hay fragmentos generales en la selección actual.</Text>
                  </div>
                ) : (
                  <FragmentosTable items={fragmentosGeneralesOrdenados} docById={docById} />
                )}
              </>
            )}
          </div>
        </div>
      )}

      <ModalForm
        open={open}
        onOpenChange={(o) => { if (!o) setOpen(false) }}
        title="Agregar documento MINERD"
        subtitle={`Se agregará a ${docNivelActual === 'Comunes' ? 'Comunes (todos los niveles)' : nivel} · ${catActualLabel}`}
        width={620}
        actions={
          <>
            <Button appearance="secondary" onClick={() => setOpen(false)} disabled={busy || analyzing}>Cancelar</Button>
            {analysis?.esOficial && !duplicado ? (
              <Button appearance="primary" icon={busy ? <Spinner size="tiny" /> : <ArrowUploadRegular />} onClick={() => void guardar()} disabled={busy}>
                {busy ? 'Guardando…' : 'Agregar documento'}
              </Button>
            ) : (
              <Button appearance="primary" icon={analyzing ? <Spinner size="tiny" /> : <SearchRegular />} onClick={() => void analizar()} disabled={!file || analyzing || busy || !!duplicado}>
                {analyzing ? 'Analizando…' : 'Analizar documento'}
              </Button>
            )}
          </>
        }
      >
        <div className={styles.destino}>
          <Text size={200} style={{ color: 'var(--texto-suave)' }}>Se guardará en</Text>
          <Text weight="semibold">Documentos MINERD/{docNivelActual}/{fCat}</Text>
        </div>
        <div className={styles.reqBox}>
          <Text weight="semibold" size={200}>Requisitos para subir un documento:</Text>
          <ul style={{ margin: '2px 0 0 18px', padding: 0, fontSize: '12.5px' }}>
            {CONDICIONES_OFICIAL.map((c) => <li key={c}>{c}</li>)}
          </ul>
          <Text size={200} style={{ color: 'var(--texto-suave)', marginTop: '4px' }}>
            Después de seleccionar el archivo, pulsa «Analizar documento»; solo se agregará si el análisis confirma que es oficial del MINERD.
          </Text>
        </div>
        <FormField label="Archivo" required hint="PDF, Word, PowerPoint, Excel o imagen.">
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.jpg,.jpeg,.png,.webp"
            style={{ display: 'none' }}
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null)
              setAnalysis(null)
              setAnalysisError('')
              setDuplicado(null)
            }}
          />
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <Button appearance="secondary" icon={<ArrowUploadRegular />} onClick={() => fileRef.current?.click()} disabled={busy || analyzing}>Seleccionar archivo</Button>
            <Text size={200} style={{ color: 'var(--texto-suave)' }}>{file ? file.name : 'Ningún archivo seleccionado'}</Text>
          </div>
        </FormField>

        {file && !analysis && !analyzing && !analysisError && (
          <Text size={200} style={{ color: 'var(--texto-suave)', display: 'block', marginBottom: '8px' }}>
            Pulsa «Analizar documento» para verificar que sea oficial del MINERD y etiquetar su contenido por asignatura.
          </Text>
        )}
        {analyzing && (
          <div style={{ marginBottom: '8px' }}><Spinner size="small" label="Analizando documento…" /></div>
        )}
        {analysisError && (
          <div className={styles.errBox}>
            <Text weight="semibold">No se pudo analizar el documento</Text>
            <Text size={200}>{analysisError}</Text>
          </div>
        )}
        {analysis && analysis.esOficial && (
          <div className={styles.okBox}>
            <Text weight="semibold">Documento oficial del MINERD</Text>
            {analysis.institucion && <Text size={200}>Institución: {analysis.institucion}</Text>}
            <Text size={200}>Título extraído: {analysis.titulo}</Text>
            {analysis.motivo && <Text size={200}>{analysis.motivo}</Text>}
            <Text size={200}>Asignaturas detectadas: {analysis.asignaturas.join(', ')}</Text>
            <Text size={200}>Se etiquetaron {analysis.fragmentos.length} fragmento(s) para el filtro por asignatura.</Text>
            {categoriaCoincide
              ? <Text size={200}>Categoría: pertenece a la categoría seleccionada «{catActualLabel}».</Text>
              : <Text size={200}>Categoría sugerida: «{sugeridaLabel}».</Text>}
          </div>
        )}
        {analysis && analysis.esOficial && !categoriaCoincide && (
          <div className={styles.warnBox}>
            <Text weight="semibold">Este documento no pertenece a la categoría seleccionada.</Text>
            <Text size={200}>Según el análisis, pertenece a «{sugeridaLabel}». {analysis.categoriaMotivo}</Text>
            <Text size={200} style={{ color: 'var(--texto-suave)' }}>
              {analysis.categoriaSugerida === OTROS_CATEGORIA_KEY
                ? 'No encaja en las categorías existentes; se recomienda la categoría «Otros documentos oficiales».'
                : 'Puedes cambiarte a esa categoría antes de agregar el documento.'}
            </Text>
            {analysis.categoriaSugerida !== fCat && cats.some((c) => c.key === analysis.categoriaSugerida) && (
              <div style={{ marginTop: '4px' }}>
                <Button size="small" appearance="secondary" onClick={() => setFCat(analysis.categoriaSugerida)}>
                  Cambiar a «{sugeridaLabel}»
                </Button>
              </div>
            )}
          </div>
        )}
        {duplicado && (
          <div className={styles.errBox}>
            <Text weight="semibold">No se puede agregar este documento</Text>
            <Text size={200}>
              Contiene información más de un 80% similar a un documento que ya existe: «{duplicado.titulo}» ({duplicado.nivel === 'Comunes' ? 'Comunes' : duplicado.nivel} · {duplicado.categoria}). Similitud estimada: {Math.round(duplicado.similitud * 100)}%.
            </Text>
            <Text size={200}>
              Nota: no se admiten documentos duplicados en ninguna categoría. Si es una actualización, reemplaza o elimina el documento existente.
            </Text>
          </div>
        )}
        {analysis && !analysis.esOficial && (
          <div className={styles.errBox}>
            <Text weight="semibold">No se puede agregar este documento: en este sitio solo se admiten documentos oficiales del MINERD.</Text>
            {analysis.motivo && <Text size={200}>{analysis.motivo}</Text>}
            {analysis.pertinencia && <Text size={200}>Pertinencia estimada: {analysis.pertinencia}.</Text>}
            <Text size={200} weight="semibold" style={{ marginTop: '4px' }}>Condiciones para ser aceptado:</Text>
            <ul style={{ margin: '2px 0 0 18px', padding: 0, fontSize: '12.5px' }}>
              {CONDICIONES_OFICIAL.map((c) => <li key={c}>{c}</li>)}
            </ul>
          </div>
        )}
      </ModalForm>
    </div>
  )
}
