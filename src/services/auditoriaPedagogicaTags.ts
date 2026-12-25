import { aiChat, isAiConfigured, parseAiJson } from './ai'
import { etiquetarTecnologia } from './tecnologiaTags'
import type { DimensionClave, FasePedagogica, SugerenciaIAEvidencia } from '../types/auditoriaCoordinacion'

const norm = (s: string): string =>
  (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

const REGLAS_DIMENSION: Array<{ dimension: DimensionClave; re: RegExp }> = [
  { dimension: 'D1', re: /diagnostico|plan de acompanamiento|plan anual|plan mensual|plan semanal|\bpec\b|\bpoa\b|plan de mejora|planificacion estrategica/ },
  { dimension: 'D2', re: /observacion de clase|observacion|asesoria|retroalimentacion|acuerdo|grupo pedagogico|acompanamiento docente/ },
  { dimension: 'D3', re: /curriculo|planificacion docente|instrumento de evaluacion|registro|cuaderno|portafolio|adaptacion curricular|evaluacion de los aprendizajes/ },
  { dimension: 'D4', re: /plan de mejora|resultado de aprendizaje|formacion docente|innovacion|cumplimiento de acuerdos|mejora continua/ },
]

export function sugerirDimension(texto: string): DimensionClave | undefined {
  const t = norm(texto)
  for (const r of REGLAS_DIMENSION) if (r.re.test(t)) return r.dimension
  return undefined
}

export function sugerirFase(texto: string): FasePedagogica {
  const t = norm(texto)
  if (/resultado|impacto|logro|mejora|evaluacion final|rendimiento/.test(t)) return 'Resultados'
  if (/ejecucion|clase|observacion|aplicacion|practica|implementacion/.test(t)) return 'Ejecución'
  return 'Planificación'
}

export function sugerirCriterioPorTexto(dimension: DimensionClave | 'Transversal', texto: string, criterios: Array<{ id: string; nombre: string; descripcion: string }>): string | undefined {
  if (dimension === 'Transversal') return undefined
  const t = norm(texto)
  let best: { id: string; score: number } | undefined
  for (const c of criterios) {
    const palabras = norm(`${c.nombre} ${c.descripcion}`).split(/\W+/).filter((w) => w.length > 4)
    const score = palabras.filter((w) => t.includes(w)).length
    if (score > 0 && (!best || score > best.score)) best = { id: c.id, score }
  }
  return best?.id
}

const FORTALEZAS_RE = /(fortaleza|logro|buena practica|excelente|destacad[oa]|compromiso|domina|adecuad[oa]|positiv[oa])/i
const MEJORAS_RE = /(mejorar|debilidad|dificultad|oportunidad|requiere|pendiente|reforzar|debe|falta|limitacion)/i

export function extraerFortalezasYMejoras(textos: string[]): { fortalezas: string[]; aspectosMejorar: string[] } {
  const fortalezas = new Set<string>()
  const aspectosMejorar = new Set<string>()
  for (const raw of textos) {
    const text = (raw ?? '').trim()
    if (!text) continue
    const partes = text.split(/[\n.;•]+/).map((s) => s.trim()).filter((s) => s.length > 8)
    for (const p of partes) {
      if (FORTALEZAS_RE.test(p)) fortalezas.add(p.slice(0, 180))
      if (MEJORAS_RE.test(p)) aspectosMejorar.add(p.slice(0, 180))
    }
  }
  return { fortalezas: [...fortalezas].slice(0, 8), aspectosMejorar: [...aspectosMejorar].slice(0, 8) }
}

export interface EtiquetadoPedagogico {
  dimension?: DimensionClave
  fase: FasePedagogica
  etiquetas: string[]
  tecnologias: string[]
  usaIA: boolean
  modelosIA: string[]
  agentesIA: string[]
  sugerenciaIA: SugerenciaIAEvidencia
}

/** Reglas locales para sugerir etiquetas (siempre pasan por validación humana). */
export function etiquetarEvidenciaPedagogica(texto: string, fileName = ''): EtiquetadoPedagogico {
  const dimension = sugerirDimension(`${texto} ${fileName}`)
  const fase = sugerirFase(`${texto} ${fileName}`)
  const tecn = etiquetarTecnologia({ fileName, texto })
  const etiquetas = new Set<string>()
  if (dimension) etiquetas.add(dimension)
  etiquetas.add(fase)
  for (const h of tecn.herramientas) etiquetas.add(h.nombre)
  for (const cat of tecn.recursosActividades) etiquetas.add(cat)
  const { fortalezas, aspectosMejorar } = extraerFortalezasYMejoras([texto])
  return {
    dimension,
    fase,
    etiquetas: [...etiquetas],
    tecnologias: tecn.herramientas.map((h) => h.nombre),
    usaIA: tecn.usaIA,
    modelosIA: tecn.modelosIA,
    agentesIA: tecn.agentesIA,
    sugerenciaIA: {
      dimension,
      fase,
      etiquetas: [...etiquetas],
      fortalezas,
      aspectosMejorar,
      modelosIA: tecn.modelosIA,
      agentesIA: tecn.agentesIA,
      resumen: texto.slice(0, 240),
      creadaEn: new Date().toISOString(),
    },
  }
}

/** Sugerencia asistida por IA; devuelve null si no está configurada o falla. */
export async function sugerirEtiquetasConIA(texto: string, fileName = ''): Promise<SugerenciaIAEvidencia | null> {
  if (!isAiConfigured() || !texto.trim()) return null
  try {
    const prompt = `Analiza esta evidencia de acompañamiento pedagógico según el Compendio de Estándares MINERD 2016.
Devuelve SOLO JSON: {"dimension":"D1|D2|D3|D4","fase":"Planificación|Ejecución|Resultados","etiquetas":["..."],"fortalezas":["..."],"aspectosMejorar":["..."],"resumen":"..."}.
Dimensiones: D1 Planificación, D2 Acompañamiento, D3 Currículo y evaluación, D4 Mejora y resultados.
Archivo: ${fileName}
Texto: ${texto.slice(0, 3500)}`
    const res = await aiChat([{ role: 'user', content: prompt }], { temperature: 0.1, maxTokens: 500, jsonMode: true })
    const parsed = parseAiJson<Partial<SugerenciaIAEvidencia>>(res)
    if (!parsed) return null
    const local = etiquetarEvidenciaPedagogica(texto, fileName)
    return {
      dimension: (['D1', 'D2', 'D3', 'D4'] as DimensionClave[]).includes(parsed.dimension as DimensionClave) ? parsed.dimension : local.dimension,
      fase: parsed.fase === 'Planificación' || parsed.fase === 'Ejecución' || parsed.fase === 'Resultados' ? parsed.fase : local.fase,
      etiquetas: parsed.etiquetas ?? local.sugerenciaIA.etiquetas,
      fortalezas: parsed.fortalezas ?? local.sugerenciaIA.fortalezas,
      aspectosMejorar: parsed.aspectosMejorar ?? local.sugerenciaIA.aspectosMejorar,
      resumen: parsed.resumen ?? local.sugerenciaIA.resumen,
      modelosIA: local.modelosIA,
      agentesIA: local.agentesIA,
      creadaEn: new Date().toISOString(),
    }
  } catch {
    return null
  }
}
