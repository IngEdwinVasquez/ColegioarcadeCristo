import { aiChat, parseAiJson } from './ai'
import { extractPdfText, renderPdfFirstPageToBlob } from './pdf'
import * as XLSX from 'xlsx'
import type { MinerdFragmento } from '../types'

export interface MinerdAnalysisContext {
  nivel: string
  categoriaKey: string
  categoriaLabel: string
  categorias: { key: string; label: string }[]
  otrosKey: string
}

export interface MinerdAnalysisResult {
  esOficial: boolean
  confianza: number
  institucion: string
  titulo: string
  motivo: string
  pertinencia: 'alta' | 'media' | 'baja' | ''
  asignaturas: string[]
  fragmentos: MinerdFragmento[]
  categoriaPertenece: boolean
  categoriaSugerida: string
  categoriaMotivo: string
}

export const CONDICIONES_OFICIAL: string[] = [
  'Tener logo, encabezado, timbrado, sello o membrete del MINERD (Ministerio de Educación de la República Dominicana) o de sus viceministerios y direcciones generales.',
  'Ser emitido por el MINERD o por una institución autorizada (Consejo Nacional de Educación, INAFOCAM, Direcciones Regionales/Distritales, Educa, Eduplan u otra entidad oficial del sector educativo) o descargado de sus sitios oficiales (ministeriodeeducacion.gob.do, minerd.gob.do, educa.edu.do, eduplan.gob.do).',
  'Tener carácter oficial: ordenanza, resolución, diseño o adecuación curricular, calendario escolar, guía, registro, instrumento de evaluación, pruebas nacionales, normativa o planificación oficial del MINERD.',
  'No ser un informe, tarea, presentación, planificación personal, apunte, fotografía u otro documento elaborado por un centro educativo o docente sin respaldo oficial del MINERD.',
]

const AREAS = [
  'General',
  'Lengua Española',
  'Matemática',
  'Ciencias Sociales',
  'Ciencias de la Naturaleza',
  'Lenguas Extranjeras',
  'Educación Artística',
  'Educación Física',
  'Formación Integral Humana y Religiosa',
  'Música',
  'Artes Escénicas',
]

const normalize = (s: string): string => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

function canonicalArea(label: string): string | null {
  const n = normalize(label)
  if (!n) return null
  if (n.includes('general')) return 'General'
  if (n.includes('matemat')) return 'Matemática'
  if (n.includes('lengua') || n.includes('espanol') || n.includes('castell')) return 'Lengua Española'
  if (n.includes('social')) return 'Ciencias Sociales'
  if (n.includes('naturaleza') || n.includes('natural') || n.includes('ciencias')) return 'Ciencias de la Naturaleza'
  if (n.includes('extranjer') || /\bingles\b/.test(n) || /\bfrances\b/.test(n) || n.includes('idioma')) return 'Lenguas Extranjeras'
  if (/\bmusica\b/.test(n)) return 'Música'
  if (n.includes('escenic') || n.includes('teatro') || n.includes('danza')) return 'Artes Escénicas'
  if (n.includes('artistic') || n.includes('arte') || n.includes('plastica') || n.includes('visual')) return 'Educación Artística'
  if (n.includes('fisic')) return 'Educación Física'
  if (n.includes('formacion') || n.includes('religio') || n.includes('humana') || n.includes('etica') || n.includes('valores')) return 'Formación Integral Humana y Religiosa'
  return null
}

const isPdf = (f: File): boolean => /pdf/i.test(f.type) || /\.pdf$/i.test(f.name)
const isImage = (f: File): boolean => /^image\//i.test(f.type) || /\.(png|jpe?g|webp|gif|bmp)$/i.test(f.name)
const fileExt = (f: File): string => (f.name.split('.').pop() ?? '').toLowerCase()

function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(new Error('No se pudo leer el archivo.'))
    r.readAsDataURL(file)
  })
}

async function imageToDataUrl(file: File, maxWidth = 1100): Promise<string> {
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, maxWidth / bitmap.width)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('sin canvas')
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    if ('close' in bitmap && typeof bitmap.close === 'function') bitmap.close()
    return canvas.toDataURL('image/jpeg', 0.78)
  } catch {
    return fileToDataUrl(file)
  }
}

async function extractXlsx(file: File): Promise<string> {
  try {
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' })
    let out = ''
    for (const name of wb.SheetNames.slice(0, 3)) {
      const sheet = wb.Sheets[name]
      if (!sheet) continue
      out += `\n[Hoja: ${name}]\n${XLSX.utils.sheet_to_csv(sheet).slice(0, 4000)}\n`
    }
    return out.slice(0, 14000)
  } catch {
    return ''
  }
}

async function extractOfficeZip(file: File): Promise<string> {
  try {
    const { unzipSync, strFromU8 } = await import('fflate')
    const zip = unzipSync(new Uint8Array(await file.arrayBuffer()))
    const names = Object.keys(zip)
      .filter((n) => {
        const l = n.toLowerCase()
        return l === 'word/document.xml' || /^word\/(header|footer)\d*\.xml$/.test(l) || /^ppt\/slides\/slide\d+\.xml$/.test(l)
      })
      .sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
    let out = ''
    for (const n of names) {
      const xml = strFromU8(zip[n])
      const text = xml
        .replace(/<w:tab[^>]*\/>/gi, ' ')
        .replace(/<\/w:p>/gi, '\n')
        .replace(/<a:p>/gi, '\n')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/[ \t]+/g, ' ')
        .replace(/\n\s+/g, '\n')
        .trim()
      if (text) out += `\n[${n}]\n${text}\n`
      if (out.length > 14000) break
    }
    return out.slice(0, 14000)
  } catch {
    return ''
  }
}

async function extractFileContent(file: File): Promise<{ text: string; imageDataUrl?: string }> {
  if (isPdf(file)) {
    let text = ''
    try { text = await extractPdfText(file, 10) } catch { text = '' }
    let imageDataUrl: string | undefined
    try {
      const blob = await renderPdfFirstPageToBlob(file, 900)
      if (blob) imageDataUrl = await fileToDataUrl(blob)
    } catch { imageDataUrl = undefined }
    return { text, imageDataUrl }
  }
  if (isImage(file)) return { text: '', imageDataUrl: await imageToDataUrl(file) }
  const ext = fileExt(file)
  if (ext === 'xlsx' || ext === 'xls' || /spreadsheet/i.test(file.type)) return { text: await extractXlsx(file) }
  if (ext === 'docx' || ext === 'pptx' || /wordprocessingml|presentationml/i.test(file.type)) return { text: await extractOfficeZip(file) }
  return { text: '' }
}

export async function analizarDocumentoMinerd(file: File, contexto: MinerdAnalysisContext): Promise<MinerdAnalysisResult> {
  const { text, imageDataUrl } = await extractFileContent(file)
  if (!text.trim() && !imageDataUrl) {
    throw new Error('No se pudo extraer el contenido del archivo. Guarda el documento como PDF, DOCX o imagen e intenta de nuevo.')
  }

  const categoriasTxt = contexto.categorias.map((c) => `${c.key} = ${c.label}`).join('; ')
  const prompt = `Analiza el documento "${file.name}" (${fileExt(file) || 'formato'}) como analista del MINERD y devuelve SOLO JSON válido:
{"esOficial":true|false,"confianza":0-100,"institucion":"...","titulo":"...","motivo":"...","pertinencia":"alta|media|baja","categoriaPertenece":true|false,"categoriaSugerida":"clave","categoriaMotivo":"...","asignaturas":["General"],"fragmentos":[{"pagina":1,"paginaFin":1,"asignatura":"General","extracto":"máx. 300 caracteres"}]}

Reglas:
- Extrae el título del documento (no uses el nombre del archivo si el documento muestra un título claro).
- esOficial=true si tiene logo, encabezado, timbrado, sello o membrete del MINERD (Ministerio de Educación de la República Dominicana) o de institución autorizada (Consejo Nacional de Educación, INAFOCAM, Direcciones Regionales/Distritales, Educa, Eduplan, etc.), proviene de sus sitios oficiales (ministeriodeeducacion.gob.do, minerd.gob.do, educa.edu.do, eduplan.gob.do) o es normativa, currículo, calendario, guía, registro, evaluación o pruebas nacionales oficial.
- esOficial=false si es informe, tarea, presentación, planificación personal, apunte, foto o documento de centro/docente sin respaldo oficial; en ese caso evalúa pertinencia (alta/media/baja) y explica el motivo.
- Etiqueta el contenido por asignatura: ${AREAS.join(', ')}. Indica hasta 8 fragmentos representativos (página, asignatura y extracto) y las asignaturas detectadas.
- CATEGORÍA: el documento se intenta subir al nivel "${contexto.nivel}" en la categoría seleccionada "${contexto.categoriaKey}" (${contexto.categoriaLabel}). Categorías disponibles: ${categoriasTxt}.
  Determina si el documento pertenece a la categoría seleccionada (categoriaPertenece=true/false). Si pertenece a otra de las categorías de la lista, devuelve su clave exacta en categoriaSugerida y explica en categoriaMotivo. Si no encaja en ninguna categoría existente, usa la clave "${contexto.otrosKey}" (Otros documentos oficiales). Si pertenece a la seleccionada, usa la clave "${contexto.categoriaKey}".`

  const promptCorto = `Analiza "${file.name}" como analista del MINERD y devuelve SOLO JSON con: esOficial (bool), confianza (0-100), institucion, titulo, motivo, pertinencia (alta/media/baja), categoriaPertenece (bool), categoriaSugerida (clave de: ${contexto.categorias.map((c) => c.key).join(', ')}; si no encaja usa ${contexto.otrosKey}), categoriaMotivo, asignaturas (${AREAS.join(', ')}), fragmentos ([{pagina,paginaFin,asignatura,extracto}]). Categoría seleccionada: ${contexto.categoriaKey}. esOficial=true si tiene logo/timbrado/membrete del MINERD o institución autorizada (Educa, Eduplan, INAFOCAM) o es normativa/currículo oficial; false si es informe, tarea o documento de centro sin respaldo oficial.`

  const callAi = async (pr: string, limit: number): Promise<Record<string, unknown> | null> => {
    const parts: unknown[] = [{ type: 'text', text: pr }]
    if (text.trim()) parts.push({ type: 'text', text: `Contenido extraído del documento:\n${text.slice(0, limit)}` })
    if (imageDataUrl) parts.push({ type: 'image_url', image_url: { url: imageDataUrl } })
    const raw = await aiChat(
      [{ role: 'user', content: parts as unknown as string }],
      { temperature: 0.1, maxTokens: 1500, jsonMode: true },
    )
    return parseAiJson<Record<string, unknown>>(raw)
  }

  let data = await callAi(prompt, 6000)
  if (!data) data = await callAi(promptCorto, 3000)
  if (!data) throw new Error('La IA no devolvió un análisis válido del documento.')

  const esOficial = data.esOficial === true || data.esOficial === 'true'
  const confianza = Math.max(0, Math.min(100, Math.round(Number(data.confianza) || 0)))
  const institucion = typeof data.institucion === 'string' ? data.institucion.trim() : ''
  const tituloRaw = typeof data.titulo === 'string' ? data.titulo.trim() : ''
  const titulo = (tituloRaw || file.name.replace(/\.[^.]+$/, '')).slice(0, 200)
  const motivo = typeof data.motivo === 'string' ? data.motivo.trim() : ''
  const pertRaw = typeof data.pertinencia === 'string' ? normalize(data.pertinencia) : ''
  const pertinencia: MinerdAnalysisResult['pertinencia'] = pertRaw.includes('alta') ? 'alta' : pertRaw.includes('media') ? 'media' : pertRaw.includes('baja') ? 'baja' : ''
  const catRaw = typeof data.categoriaSugerida === 'string' ? data.categoriaSugerida.trim() : ''
  const normCat = normalize(catRaw)
  const catMatch = catRaw
    ? contexto.categorias.find((c) => c.key === catRaw || normalize(c.label) === normCat || normalize(c.label).includes(normCat) || normCat.includes(c.key))
    : undefined
  const perteneceRaw = data.categoriaPertenece === true || data.categoriaPertenece === 'true'
  const hasPertenece = typeof data.categoriaPertenece === 'boolean' || data.categoriaPertenece === 'true' || data.categoriaPertenece === 'false'
  const sugeridaKey = catMatch?.key ?? (perteneceRaw ? contexto.categoriaKey : contexto.otrosKey)
  const categoriaPertenece = (hasPertenece ? perteneceRaw : sugeridaKey === contexto.categoriaKey) && sugeridaKey === contexto.categoriaKey
  const categoriaSugerida = sugeridaKey
  const categoriaMotivo = typeof data.categoriaMotivo === 'string' ? data.categoriaMotivo.trim() : ''

  const asignaturas: string[] = []
  if (Array.isArray(data.asignaturas)) {
    for (const a of data.asignaturas) {
      if (typeof a !== 'string') continue
      const c = canonicalArea(a)
      if (c && !asignaturas.includes(c)) asignaturas.push(c)
    }
  }

  const fragmentos: MinerdFragmento[] = []
  if (Array.isArray(data.fragmentos)) {
    for (const item of data.fragmentos.slice(0, 10)) {
      if (!item || typeof item !== 'object') continue
      const o = item as Record<string, unknown>
      const ex = typeof o.extracto === 'string' ? o.extracto.trim() : ''
      if (!ex) continue
      const area = canonicalArea(typeof o.asignatura === 'string' ? o.asignatura : '') ?? asignaturas[0] ?? 'General'
      if (!asignaturas.includes(area)) asignaturas.push(area)
      const p = Math.max(1, Math.round(Number(o.pagina) || 1))
      const p2raw = Math.round(Number(o.paginaFin) || p)
      fragmentos.push({ p, p2: p2raw >= p ? p2raw : p, a: [area], t: ex.slice(0, 400) })
    }
  }

  if (!asignaturas.length) asignaturas.push('General')
  if (!fragmentos.length) {
    const limpio = text.replace(/---- PAGINA \d+ ----/g, ' ').replace(/\s+/g, ' ').trim()
    fragmentos.push({ p: 1, p2: 1, a: asignaturas, t: (limpio || `Documento: ${file.name}`).slice(0, 400) })
  }

  return { esOficial, confianza, institucion, titulo, motivo, pertinencia, asignaturas, fragmentos, categoriaPertenece, categoriaSugerida, categoriaMotivo }
}
