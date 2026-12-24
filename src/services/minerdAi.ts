import { aiChat, parseAiJson } from './ai'
import { extractPdfTextAndSample, renderPdfFirstPageToBlob } from './pdf'
import { firmarTexto } from './minerdDuplicates'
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
  firma: number[]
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

const AREA_RX: [string, RegExp][] = [
  ['Lengua Española', /lengua espanola|lengua castellana|comprension oral|comprension escrita|produccion oral|produccion escrita/],
  ['Matemática', /matematic|numeros|geometria|fracciones|operaciones|algebra|estadistica|medicion/],
  ['Ciencias Sociales', /ciencias sociales|historia|geografia|ciudadania|constitucion/],
  ['Ciencias de la Naturaleza', /ciencias de la naturaleza|seres vivos|ecosistema|cuerpo humano|energia|materia|celula/],
  ['Lenguas Extranjeras', /lenguas extranjeras|\bingles\b|\bfrances\b|english/],
  ['Educación Artística', /educacion artistica|artes visuales|artes plasticas|\barte\b|\bplastica\b/],
  ['Educación Física', /educacion fisica|motricidad|deporte|actividad fisica|calentamiento/],
  ['Formación Integral Humana y Religiosa', /formacion integral|humana y religiosa|\bvalores\b|religion|\bdios\b|\bjesus\b/],
  ['Música', /\bmusica\b|\bmusical\b/],
  ['Artes Escénicas', /artes escenicas|\bteatro\b|\bdanza\b|\bmimo\b|\btiteres\b/],
]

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

async function imageToDataUrl(file: File, maxWidth = 900): Promise<string> {
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, maxWidth / bitmap.width)
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('sin canvas')
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close()
    return canvas.toDataURL('image/jpeg', 0.72)
  } catch {
    return fileToDataUrl(file)
  }
}

async function extractXlsx(file: File): Promise<string> {
  try {
    const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' })
    let out = ''
    for (const name of wb.SheetNames.slice(0, 2)) {
      const sheet = wb.Sheets[name]
      if (!sheet) continue
      out += `\n[Hoja: ${name}]\n${XLSX.utils.sheet_to_csv(sheet).slice(0, 3000)}\n`
    }
    return out.slice(0, 7000)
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
      if (out.length > 7000) break
    }
    return out.slice(0, 7000)
  } catch {
    return ''
  }
}

async function extractText(file: File): Promise<{ text: string; sampleText: string }> {
  if (isPdf(file)) {
    try {
      const r = await extractPdfTextAndSample(file, 4, 8)
      return { text: r.text, sampleText: r.sample }
    } catch { return { text: '', sampleText: '' } }
  }
  if (isImage(file)) return { text: '', sampleText: '' }
  const ext = fileExt(file)
  if (ext === 'xlsx' || ext === 'xls' || /spreadsheet/i.test(file.type)) {
    const text = await extractXlsx(file)
    return { text, sampleText: text }
  }
  if (ext === 'docx' || ext === 'pptx' || /wordprocessingml|presentationml/i.test(file.type)) {
    const text = await extractOfficeZip(file)
    return { text, sampleText: text }
  }
  return { text: '', sampleText: '' }
}

async function extractImage(file: File): Promise<string | undefined> {
  if (isPdf(file)) {
    try {
      const blob = await renderPdfFirstPageToBlob(file, 700)
      return blob ? await fileToDataUrl(blob) : undefined
    } catch { return undefined }
  }
  if (isImage(file)) return imageToDataUrl(file, 900)
  return undefined
}

function detectarOficialRapido(text: string): { oficial: boolean; institucion: string; motivo: string } {
  const t = normalize(text)
  if (t.length < 40) return { oficial: false, institucion: '', motivo: '' }
  const head = t.slice(0, 1400)
  const urls = /(ministeriodeeducacion\.gob\.do|minerd\.gob\.do|educa\.edu\.do|eduplan\.gob\.do)/.test(t)
  const edu = /\beduplan\b|\beduca\b|\binafocam\b|consejo nacional de educacion/.test(t)
  const issuerRx = /(ministerio de educacion|\bminerd\b|viceministerio|direccion general de curriculo|direccion general de educacion|consejo nacional de educacion|inafocam|direccion regional de educacion|distrito educativo)/g
  const issuerHead = /(ministerio de educacion|\bminerd\b|viceministerio|direccion general de curriculo|consejo nacional de educacion|inafocam|direccion regional de educacion|distrito educativo)/.test(head)
  const issuerCount = (t.match(issuerRx) || []).length
  const actHead = /(ordenanza|resolucion|decreto|diseno curricular|adecuacion curricular|calendario escolar|pruebas nacionales|manual operativo|codigo de etica|naturaleza de las areas curriculares|registro nivel inicial)/.test(t.slice(0, 900))
  const oficial = urls || edu || issuerHead || issuerCount >= 2 || actHead
  if (!oficial) return { oficial: false, institucion: '', motivo: '' }
  let institucion = 'Institución oficial autorizada'
  if (/\beduplan\b/.test(t)) institucion = 'Eduplan'
  else if (/\beduca\b/.test(t)) institucion = 'Educa'
  else if (/\binafocam\b/.test(t)) institucion = 'INAFOCAM'
  else if (/consejo nacional de educacion/.test(t)) institucion = 'Consejo Nacional de Educación'
  else if (/ministerio de educacion|\bminerd\b|viceministerio|direccion general/.test(t)) institucion = 'MINERD'
  return {
    oficial: true,
    institucion,
    motivo: 'El documento cumple al menos uno de los parámetros de oficialidad del MINERD (institución/membrete, sitio oficial o contenido normativo/curricular).',
  }
}

function extraerTituloRapido(text: string, fileName: string): string {
  const lines = text
    .split(/\n+/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter((l) => l && !/^---- PAGINA \d+ ----$/i.test(l) && !/\.{5,}/.test(l))
  const clean = lines.filter((l) => l.length >= 6 && l.length <= 170)
  const keyRx = /(ordenanza|resoluci[oó]n|dise[nñ]o curricular|adecuaci[oó]n curricular|calendario escolar|gu[ií]a|registro|evaluaci[oó]n|pruebas nacionales|manual|c[oó]digo de [eé]tica|naturaleza de las [aá]reas|componente acad[eé]mico|\bmcc\b|orientaciones|planificaci[oó]n)/i
  const found = clean.find((l) => keyRx.test(l))
  const fallback = clean.find((l) => l.length >= 12) ?? lines[0] ?? fileName.replace(/\.[^.]+$/, '')
  return (found ?? fallback).slice(0, 200)
}

function areasPorTexto(text: string): string[] {
  const t = normalize(text)
  const counts: [string, number][] = []
  for (const [area, rx] of AREA_RX) {
    const m = t.match(new RegExp(rx.source, 'g'))
    if (m && m.length >= 2) counts.push([area, m.length])
  }
  return counts.sort((a, b) => b[1] - a[1]).map(([a]) => a)
}

function areasEnTitulo(titulo: string): string[] {
  const t = normalize(titulo)
  const out: string[] = []
  for (const [area, rx] of AREA_RX) {
    if (new RegExp(rx.source).test(t)) out.push(area)
  }
  return out
}

function mejorAreaTexto(text: string): string {
  const t = normalize(text)
  let best = ''
  let score = 0
  for (const [area, rx] of AREA_RX) {
    const m = t.match(new RegExp(rx.source, 'g'))
    if (m && m.length > score) { score = m.length; best = area }
  }
  return best
}

function extraerFragmentosRapido(text: string, areasGlobal: string[]): MinerdFragmento[] {
  const partes = text.split(/---- PAGINA (\d+) ----/g)
  const pages: { p: number; t: string }[] = []
  for (let i = 1; i < partes.length; i += 2) {
    const p = Number(partes[i]) || pages.length + 1
    const t = (partes[i + 1] || '').replace(/\s+/g, ' ').trim()
    if (t) pages.push({ p, t })
  }
  if (!pages.length) {
    const t = text.replace(/\s+/g, ' ').trim()
    if (t) pages.push({ p: 1, t })
  }
  const out: MinerdFragmento[] = []
  for (const pg of pages.slice(0, 4)) {
    if (pg.t.length < 40) continue
    const area = mejorAreaTexto(pg.t) || (areasGlobal.length === 1 ? areasGlobal[0] : 'General')
    out.push({ p: pg.p, p2: pg.p, a: [area], t: pg.t.slice(0, 400) })
  }
  return out
}

function sugerirCategoriaLocal(texto: string, titulo: string, contexto: MinerdAnalysisContext): { categoriaPertenece: boolean; categoriaSugerida: string; categoriaMotivo: string } {
  const t = normalize(texto).slice(0, 6000)
  const tt = normalize(titulo)
  const rules: { test: (key: string) => boolean; rx: RegExp }[] = [
    { test: (k) => k.includes('normativa'), rx: /ordenanza|resolucion|normativa|codigo de etica|manual operativo|constitucion|\bley\b/ },
    { test: (k) => k.includes('calendario'), rx: /calendario escolar|\bcalendario\b|distribucion del tiempo|jornada escolar/ },
    { test: (k) => k.includes('ejes'), rx: /ejes transversales|transversalidad|diversidad|inclusion/ },
    { test: (k) => k.includes('base_curricular') || k.includes('salidas_optativas'), rx: /diseno curricular|adecuacion curricular|\bcurriculo\b|\bmalla|componente academico|salidas optativas|artes escenicas|\bmusica\b/ },
    { test: (k) => k.includes('tiempo_y_jornada'), rx: /trabajo diario|jornada diaria|jornada escolar extendida|rutina diaria/ },
    { test: (k) => k.includes('guias'), rx: /\bguia\b|orientaciones|manual|\bmcc\b|cmei|planificacion didactica/ },
    { test: (k) => k.includes('rincones'), rx: /rincones|ambiente de aprendizaje/ },
    { test: (k) => k.includes('evaluacion') || k.includes('registro'), rx: /evaluacion|registro|instrumentos|informe de evaluacion/ },
    { test: (k) => k.includes('carga_horaria') || k.includes('matriz'), rx: /carga horaria|distribucion del tiempo|matriz/ },
    { test: (k) => k.includes('recursos'), rx: /libro abierto|\btic\b|tecnologia|recursos digitales/ },
    { test: (k) => k.includes('pruebas'), rx: /pruebas nacionales|evaluacion diagnostica|diagnostica/ },
  ]
  const scores = contexto.categorias.map((c) => {
    let score = 0
    for (const r of rules) {
      if (!r.test(c.key)) continue
      const m = t.match(new RegExp(r.rx.source, 'g'))
      if (m) score += Math.min(5, m.length)
      const mt = tt.match(new RegExp(r.rx.source, 'g'))
      if (mt) score += 4 * Math.min(3, mt.length)
    }
    return { key: c.key, score }
  })
  const current = scores.find((s) => s.key === contexto.categoriaKey)?.score ?? 0
  const best = [...scores].sort((a, b) => b.score - a.score)[0]
  if (!best || best.score === 0 || best.key === contexto.categoriaKey) {
    return { categoriaPertenece: true, categoriaSugerida: contexto.categoriaKey, categoriaMotivo: '' }
  }
  if (best.score >= 3 && best.score >= current + 2) {
    return { categoriaPertenece: false, categoriaSugerida: best.key, categoriaMotivo: 'El contenido del documento coincide con esa categoría.' }
  }
  return { categoriaPertenece: true, categoriaSugerida: contexto.categoriaKey, categoriaMotivo: '' }
}

export async function analizarDocumentoMinerd(file: File, contexto: MinerdAnalysisContext): Promise<MinerdAnalysisResult> {
  const { text, sampleText } = await extractText(file)

  if (text.trim().length >= 40) {
    const rapido = detectarOficialRapido(text)
    if (rapido.oficial) {
      const titulo = extraerTituloRapido(text, file.name)
      const areasGlobal = [...new Set([...areasEnTitulo(titulo), ...areasPorTexto(text)])]
      const fragmentos = extraerFragmentosRapido(text, areasGlobal)
      const asignaturas = [...new Set([...areasGlobal, ...fragmentos.flatMap((f) => f.a)])].filter((a) => a !== 'General')
      if (!asignaturas.length) asignaturas.push('General')
      const cat = sugerirCategoriaLocal(text, titulo, contexto)
      const firmaBase = firmarTexto(sampleText || text, 5000)
      const firma = firmaBase.length ? firmaBase : firmarTexto(fragmentos.map((f) => f.t).join(' '))
      return {
        esOficial: true,
        confianza: 85,
        institucion: rapido.institucion,
        titulo,
        motivo: rapido.motivo,
        pertinencia: 'alta',
        asignaturas,
        fragmentos: fragmentos.length ? fragmentos : [{ p: 1, p2: 1, a: asignaturas, t: text.replace(/---- PAGINA \d+ ----/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 400) }],
        ...cat,
        firma,
      }
    }
  }

  const imageDataUrl = await extractImage(file)
  if (!text.trim() && !imageDataUrl) {
    throw new Error('No se pudo extraer el contenido del archivo. Guarda el documento como PDF, DOCX o imagen e intenta de nuevo.')
  }

  const categoriasTxt = contexto.categorias.map((c) => `${c.key}=${c.label}`).join('; ')
  const prompt = `Analiza "${file.name}" (${fileExt(file) || 'formato'}) como analista del MINERD y devuelve SOLO JSON:
{"esOficial":true|false,"confianza":0-100,"institucion":"...","titulo":"...","motivo":"...","pertinencia":"alta|media|baja","categoriaPertenece":true|false,"categoriaSugerida":"clave","categoriaMotivo":"...","asignaturas":["General"],"fragmentos":[{"pagina":1,"paginaFin":1,"asignatura":"General","extracto":"máx. 300"}]}
Categorías: ${categoriasTxt}. Seleccionada: ${contexto.categoriaKey} (${contexto.categoriaLabel}). Si no encaja en ninguna, usa ${contexto.otrosKey}.
esOficial=true si cumple AL MENOS UNA condición: logo, encabezado, timbrado, sello o membrete del MINERD o institución autorizada (Consejo Nacional de Educación, INAFOCAM, Direcciones Regionales/Distritales, Educa, Eduplan); sitio oficial (ministeriodeeducacion.gob.do, minerd.gob.do, educa.edu.do, eduplan.gob.do); o contenido oficial (ordenanza, currículo, calendario escolar, guía, registro, evaluación, pruebas nacionales, normativa). Si no es oficial, esOficial=false, indica pertinencia (alta/media/baja) y motivo.
Extrae el título del documento y etiqueta por asignatura (${AREAS.join(', ')}), hasta 5 fragmentos (página, asignatura y extracto).`

  const promptCorto = `Analiza "${file.name}" como analista del MINERD y devuelve SOLO JSON con: esOficial (bool), confianza, institucion, titulo, motivo, pertinencia, categoriaPertenece (bool), categoriaSugerida (clave de: ${contexto.categorias.map((c) => c.key).join(', ')}; si no encaja usa ${contexto.otrosKey}), categoriaMotivo, asignaturas (${AREAS.join(', ')}), fragmentos ([{pagina,paginaFin,asignatura,extracto}]). Categoría seleccionada: ${contexto.categoriaKey}. esOficial=true si cumple al menos una: logo/timbrado/membrete del MINERD o institución autorizada (Educa, Eduplan, INAFOCAM), sitio oficial o normativa/currículo oficial. Si no, esOficial=false y explica.`

  const callAi = async (pr: string, limit: number): Promise<Record<string, unknown> | null> => {
    const parts: unknown[] = [{ type: 'text', text: pr }]
    if (text.trim()) parts.push({ type: 'text', text: `Contenido:\n${text.slice(0, limit)}` })
    if (imageDataUrl) parts.push({ type: 'image_url', image_url: { url: imageDataUrl } })
    const raw = await aiChat(
      [{ role: 'user', content: parts as unknown as string }],
      { temperature: 0.1, maxTokens: 900, jsonMode: true },
    )
    return parseAiJson<Record<string, unknown>>(raw)
  }

  let data = await callAi(prompt, 3000)
  if (!data) data = await callAi(promptCorto, 1800)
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
    for (const item of data.fragmentos.slice(0, 5)) {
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

  const firmaBase = firmarTexto(sampleText || text, 5000)
  const firma = firmaBase.length ? firmaBase : firmarTexto(fragmentos.map((f) => f.t).join(' '))
  return { esOficial, confianza, institucion, titulo, motivo, pertinencia, asignaturas, fragmentos, categoriaPertenece, categoriaSugerida, categoriaMotivo, firma }
}
