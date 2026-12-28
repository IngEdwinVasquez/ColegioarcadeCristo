import { OFFICIAL_DOCS } from '../modules/academico/DocumentosMinerdPage'
import { dataService } from './dataService'

export interface FragmentoPlanFuente {
  id: string
  origen: 'Documentos MINERD' | 'Documentos Docentes'
  documento: string
  ubicacion: string
  asignatura: string
  nivel: string
  fecha: string
  etiquetas: string
  texto: string
  url?: string
}

interface MinerdFragmentRaw {
  d: string
  p: number
  p2: number
  a: string[]
  t: string
}

interface AnalisisDocRaw {
  id: string
  nombre: string
  docente: string
  categoria: string
  nivel: string
  asignaturas?: string[]
  anios?: string[]
  grados?: number[]
  pdf?: string
  docx?: string
  createdAt?: string
  updatedAt?: string
  fragmentos?: Array<{ p?: number; a?: string[]; t: string }>
}

const norm = (s: string): string =>
  (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

const STOP = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'y', 'e', 'o', 'u', 'para', 'con', 'en', 'al', 'por', 'una', 'un', 'curso', 'aula', 'nivel', 'grado', 'seccion'])

function tokens(s: string): string[] {
  return norm(s).replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((t) => t.length > 2 && !STOP.has(t))
}

const SINONIMOS: Record<string, string[]> = {
  ingles: ['english', 'lenguas extranjeras', 'lengua extranjera', 'ingles'],
  frances: ['frances', 'lenguas extranjeras', 'lengua extranjera'],
  matematica: ['matematica', 'matematicas', 'matem'],
  lengua: ['lengua', 'lengua espanola', 'espanol', 'lenguaje'],
  sociales: ['ciencias sociales', 'sociales', 'historia', 'geografia', 'civica'],
  naturales: ['naturales', 'ciencias de la naturaleza', 'ciencia', 'biologia', 'fisica', 'quimica'],
  formacion: ['formacion', 'formacion humana', 'formacion integral', 'religiosa'],
  artistica: ['artistica', 'educacion artistica', 'arte', 'artes'],
  fisica: ['educacion fisica', 'ed fisica', 'fisica'],
  informatica: ['informatica', 'tecnologia', 'tic'],
  inicial: ['inicial', 'preprimario', 'kinder', 'pre-kinder'],
}

function sinonimosDe(subject: string): string[] {
  const n = norm(subject)
  const out = new Set<string>([n])
  for (const key of Object.keys(SINONIMOS)) {
    if (n.includes(key)) for (const s of SINONIMOS[key]) out.add(s)
  }
  return [...out]
}

export function materiaCoincide(texto: string, subject: string): boolean {
  const n = norm(texto)
  if (!n) return false
  const sin = sinonimosDe(subject)
  if (sin.some((s) => s && (n.includes(s) || s.includes(n)))) return true
  const nt = tokens(texto)
  const ns = tokens(subject)
  if (!nt.length || !ns.length) return false
  return ns.some((st) => nt.some((tt) => st === tt || (st.length >= 4 && tt.startsWith(st.slice(0, Math.min(st.length, 5))) && tt.length >= 4)))
}

function nivelKey(s: string | undefined): 'Inicial' | 'Primaria' | 'Secundaria' | 'Comunes' | '' {
  const n = norm(s ?? '')
  if (/inicial|preprim|kinder|preescolar/.test(n)) return 'Inicial'
  if (/primar|b[aá]sica/.test(n)) return 'Primaria'
  if (/secund|bachiller|media/.test(n)) return 'Secundaria'
  if (/comun/.test(n)) return 'Comunes'
  return ''
}

function nivelCoincide(a: string | undefined, b: string | undefined): boolean {
  const na = nivelKey(a)
  const nb = nivelKey(b)
  if (!na || !nb) return true
  return na === nb || na === 'Comunes' || nb === 'Comunes'
}

function gradoNumero(curso: string): number | null {
  const m = norm(curso).match(/\b([1-6])(?:ro|do|er|to|mo|vo)?\b/)
  if (m) return Number(m[1])
  if (/pre-?kinder|kinder|preprimario|pre-?primaria/.test(norm(curso))) return 0
  return null
}

function coincideCursoTexto(courseDoc: string | undefined, curso: string, _nivel: string): boolean {
  if (!courseDoc) return true
  const a = norm(courseDoc)
  const b = norm(curso)
  if (a === b || a.includes(b) || b.includes(a)) return true
  const g = gradoNumero(curso)
  if (g != null && g > 0 && new RegExp(`\\b${g}(?:ro|do|er|to|mo|vo)?\\b`).test(a)) return true
  return false
}

export async function buscarFragmentosPlanCurso(params: {
  asignatura: string
  curso: string
  nivel: string
  anio: string
}): Promise<FragmentoPlanFuente[]> {
  const { asignatura, curso, nivel, anio } = params
  const out: FragmentoPlanFuente[] = []

  // 1) Documentos MINERD: todos los fragmentos de todas las categorías relacionados con la asignatura y el nivel.
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}minerd/fragments.json`, { cache: 'no-store' })
    if (res.ok) {
      const frags = (await res.json()) as MinerdFragmentRaw[]
      const docsById = new Map(OFFICIAL_DOCS.map((d) => [d.id, d]))
      const generales: FragmentoPlanFuente[] = []
      for (const f of frags) {
        const doc = docsById.get(f.d)
        if (!doc) continue
        if (!nivelCoincide(doc.nivel, nivel)) continue
        const areas = (f.a ?? []).join(', ')
        const materiaHit = (f.a ?? []).some((a) => materiaCoincide(a, asignatura))
        const textoHit = materiaCoincide(f.t ?? '', asignatura) || materiaCoincide(doc.title, asignatura)
        const esGeneral = (f.a ?? []).length === 1 && (f.a ?? [])[0] === 'General'
        const item: FragmentoPlanFuente = {
          id: `minerd-${f.d}-${f.p}-${out.length}`,
          origen: 'Documentos MINERD',
          documento: doc.title,
          ubicacion: f.p === f.p2 ? `Página ${f.p}` : `Páginas ${f.p}-${f.p2}`,
          asignatura: areas || 'General',
          nivel: nivelKey(doc.nivel) || doc.nivel,
          fecha: doc.createdAt || doc.updatedAt || 'Documento oficial MINERD',
          etiquetas: `Oficial MINERD · ${areas || 'General'}`,
          texto: f.t,
          url: doc.webUrl,
        }
        if (materiaHit || textoHit) out.push(item)
        else if (esGeneral && /planificaci|curricul|evaluaci|aprendizaje|competencia|unidad|estrategia|recurso/.test(norm(f.t))) generales.push(item)
      }
      for (const g of generales.slice(0, 25)) out.push(g)
    }
  } catch {
    /* sin acceso a fragmentos MINERD */
  }

  // 2) Documentos Docentes: análisis integrado (fragmentos etiquetados) y documentos subidos.
  try {
    const res = await fetch('/auditoria-tic/documentos-etiquetados.json', { cache: 'no-store' })
    if (res.ok) {
      const data = (await res.json()) as { documentos?: AnalisisDocRaw[] }
      const docs = data.documentos ?? []
      const relevantes = docs.filter((d) => {
        if (!nivelCoincide(d.nivel, nivel)) return false
        if (d.anios?.length && !d.anios.includes(anio)) return false
        const g = gradoNumero(curso)
        if (g != null && g > 0 && d.grados?.length && !d.grados.includes(g)) return false
        const subs = [d.nombre, ...(d.asignaturas ?? [])]
        return subs.some((s) => materiaCoincide(s, asignatura))
      })
      for (const d of relevantes) {
        const url = d.pdf || d.docx
        const fecha = `Creado: ${d.createdAt || 'No registrado'} · Modificado: ${d.updatedAt || 'No registrado'}`
        const frags = (d.fragmentos ?? []).filter((f) => (f.a ?? []).length === 0 || (f.a ?? []).some((a) => a === 'General' || materiaCoincide(a, asignatura)))
        for (const f of (frags.length ? frags : (d.fragmentos ?? []))) {
          out.push({
            id: `doc-${d.id}-${f.p ?? 0}-${out.length}`,
            origen: 'Documentos Docentes',
            documento: d.nombre || d.id,
            ubicacion: f.p != null ? `Página ${f.p}` : 'Fragmento del documento',
            asignatura: (d.asignaturas ?? []).join(', ') || asignatura,
            nivel: d.nivel || nivel,
            fecha,
            etiquetas: `Categoría: ${d.categoria} · Año: ${(d.anios ?? []).join(', ')}`,
            texto: f.t,
            url,
          })
        }
      }
    }
  } catch {
    /* sin acceso a manifiesto */
  }

  try {
    const docs = await dataService.getDocenteDocs()
    for (const d of docs) {
      if (d.year !== anio) continue
      if (!nivelCoincide(d.nivel || '', nivel)) continue
      if (!coincideCursoTexto(d.course, curso, nivel)) continue
      const materia = [d.subject, ...(d.asignaturas ?? [])].some((s) => materiaCoincide(s, asignatura))
      if (!materia) continue
      const fecha = `Creado: ${d.createdAt || 'No registrado'} · Modificado: ${d.updatedAt || 'No registrado'}`
      const texto = [
        `Documento: ${d.fileName}`,
        `Asignatura: ${d.subject}`,
        `Curso: ${d.course}`,
        `Categoría: ${d.categoria ?? 'General'}`,
        d.tecnologiaTic?.recursosActividades?.length ? `Recursos/actividades: ${d.tecnologiaTic.recursosActividades.join(', ')}` : '',
      ].filter(Boolean).join('. ')
      out.push({
        id: `subido-${d.id}`,
        origen: 'Documentos Docentes',
        documento: d.fileName,
        ubicacion: 'Archivo completo',
        asignatura: d.subject,
        nivel: d.nivel || nivel,
        fecha,
        etiquetas: `Documento subido por docente · ${d.categoria ?? 'General'} · Año ${d.year}`,
        texto,
        url: d.webUrl,
      })
    }
  } catch {
    /* sin acceso a documentos subidos */
  }

  return out
}

export function construirTextoFuentes(fragmentos: FragmentoPlanFuente[], maxChars = 26000): string {
  const partes: string[] = []
  let total = 0
  for (const f of fragmentos) {
    const bloque = `[${f.origen} · ${f.documento} · ${f.ubicacion} · ${f.etiquetas}]\n${f.texto.slice(0, 1600)}`
    if (total + bloque.length > maxChars) break
    partes.push(bloque)
    total += bloque.length
  }
  return partes.join('\n\n---\n\n')
}
