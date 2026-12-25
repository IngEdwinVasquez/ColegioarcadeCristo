export const MOMENTOS_TIC = ['Planificación', 'Ejecución', 'Planificación y Ejecución', 'No especificado'] as const
export type MomentoUsoTIC = (typeof MOMENTOS_TIC)[number]

export const USOS_HERRAMIENTA = ['Creado', 'Editado', 'Configurado', 'Usado existente', 'No especificado'] as const
export type TipoUsoHerramienta = (typeof USOS_HERRAMIENTA)[number]

export interface HerramientaTIC {
  nombre: string
  uso: TipoUsoHerramienta
}

export interface TecnologiaTIC {
  momento: MomentoUsoTIC
  unidad: string
  recursosActividades: string[]
  herramientas: HerramientaTIC[]
  evidencias: string[]
  usaIA: boolean
  modelosIA: string[]
  agentesIA: string[]
  recursosFisicos: string[]
  recursosVirtuales: string[]
  etiquetadoAutomatico?: boolean
}

export interface DocumentoEtiquetable {
  fileName?: string
  categoria?: string
  categorias?: string[]
  subject?: string
  asignaturas?: string[]
  course?: string
  nivel?: string
  grados?: number[]
  dimensiones?: string[]
  year?: string
  ownerName?: string
  mimeType?: string
  texto?: string
  tecnologiaTic?: TecnologiaTIC
}

const norm = (s: string): string =>
  (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

const unicos = (items: string[]): string[] => {
  const out: string[] = []
  const vistos = new Set<string>()
  for (const raw of items) {
    const item = raw.trim()
    const key = norm(item)
    if (!item || vistos.has(key)) continue
    vistos.add(key)
    out.push(item)
  }
  return out
}

interface Regla {
  nombre: string
  re: RegExp
}

const HERRAMIENTAS: Regla[] = [
  { nombre: 'Microsoft Word', re: /(?:^|[^a-z])word\b|microsoft word|\.docx?\b/ },
  { nombre: 'PowerPoint', re: /power\s*point|\.pptx?\b|\bppt\b/ },
  { nombre: 'Microsoft Excel', re: /(?:^|[^a-z])excel\b|\.xlsx?\b|\bxls\b/ },
  { nombre: 'Canva', re: /\bcanva\b/ },
  { nombre: 'YouTube', re: /youtube|youtu\.be/ },
  { nombre: 'Microsoft Teams', re: /\bteams\b|microsoft teams/ },
  { nombre: 'Google Classroom', re: /classroom/ },
  { nombre: 'Google Forms', re: /\bforms\b|google forms/ },
  { nombre: 'Google Drive', re: /google drive|\bdrive\b/ },
  { nombre: 'Google Meet', re: /google meet|\bmeet\b/ },
  { nombre: 'Kahoot!', re: /kahoot/ },
  { nombre: 'Plataforma Educa', re: /plataforma\s+educa|\beduca\b/ },
  { nombre: 'Libro Abierto', re: /libro\s+abierto/ },
  { nombre: 'GeoGebra', re: /geogebra/ },
  { nombre: 'Simulador virtual', re: /simulador(?:es)?/ },
  { nombre: 'Robótica / Robots', re: /robotica|\brobots?\b/ },
  { nombre: 'WhatsApp', re: /whatsapp/ },
  { nombre: 'Padlet', re: /\bpadlet\b/ },
  { nombre: 'Genially', re: /genially/ },
  { nombre: 'Quizizz', re: /quizizz/ },
  { nombre: 'Nearpod', re: /nearpod/ },
  { nombre: 'Mentimeter', re: /mentimeter/ },
  { nombre: 'Prezi', re: /\bprezi\b/ },
  { nombre: 'Figma', re: /\bfigma\b/ },
  { nombre: 'Aula virtual', re: /aula\s+virtual/ },
  { nombre: 'ChatGPT', re: /chat\s*gpt|openai/ },
  { nombre: 'Google Gemini', re: /\bgemini\b/ },
  { nombre: 'Microsoft Copilot', re: /\bcopilot\b/ },
  { nombre: 'Claude (Anthropic)', re: /\bclaude\b|anthropic/ },
  { nombre: 'DeepSeek', re: /\bdeepseek\b/ },
  { nombre: 'Perplexity', re: /\bperplexity\b/ },
  { nombre: 'NotebookLM', re: /notebook\s*lm/ },
]

const MODELOS_IA: Regla[] = [
  { nombre: 'ChatGPT (OpenAI)', re: /chat\s*gpt|openai/ },
  { nombre: 'Google Gemini', re: /\bgemini\b/ },
  { nombre: 'Microsoft Copilot', re: /\bcopilot\b/ },
  { nombre: 'Claude (Anthropic)', re: /\bclaude\b|anthropic/ },
  { nombre: 'DeepSeek', re: /\bdeepseek\b/ },
  { nombre: 'Perplexity', re: /\bperplexity\b/ },
  { nombre: 'Llama (Meta)', re: /\bllama\b|\bmeta\s+ai\b/ },
  { nombre: 'Mistral', re: /\bmistral\b/ },
  { nombre: 'Grok', re: /\bgrok\b/ },
  { nombre: 'GPT-4', re: /\bgpt\s*-?\s*4/ },
  { nombre: 'GPT-3.5', re: /\bgpt\s*-?\s*3/ },
  { nombre: 'NotebookLM', re: /notebook\s*lm/ },
]

const AGENTES_IA: Regla[] = [
  { nombre: 'Microsoft Copilot', re: /\b(?:microsoft\s*)?copilot\b/ },
  { nombre: 'ChatGPT', re: /chat\s*gpt/ },
  { nombre: 'Google Gemini', re: /\bgemini\b/ },
  { nombre: 'NotebookLM', re: /notebook\s*lm/ },
  { nombre: 'Claude', re: /\bclaude\b/ },
  { nombre: 'Perplexity', re: /\bperplexity\b/ },
  { nombre: 'Agente inteligente', re: /agentes?\s+inteligentes?/ },
  { nombre: 'Asistente IA', re: /asistente\s+(?:de\s+)?(?:ia|inteligencia artificial)/ },
]

const RECURSOS_FISICOS: Regla[] = [
  { nombre: 'Pizarra', re: /\bpizarra/ },
  { nombre: 'Proyector', re: /proyector/ },
  { nombre: 'Televisor / Smart TV', re: /televisor|smart\s*tv|\btv\b/ },
  { nombre: 'Computadora', re: /computadora|computador/ },
  { nombre: 'Laptop', re: /laptop|portatil/ },
  { nombre: 'Tablet', re: /tablet/ },
  { nombre: 'Celular', re: /celular|telefono movil|smartphone/ },
  { nombre: 'Parlante', re: /parlante|bocina|altavoz/ },
  { nombre: 'Radio', re: /\bradio\b/ },
  { nombre: 'Laboratorio', re: /laboratorio/ },
  { nombre: 'Microscopio', re: /microscopio/ },
  { nombre: 'Libros y cuadernos', re: /libros?|cuadernos?/ },
  { nombre: 'Material didáctico', re: /material didactico|material concreto/ },
  { nombre: 'Cartulina y marcadores', re: /cartulina|marcadores|papelografo/ },
  { nombre: 'Calculadora', re: /calculadora/ },
  { nombre: 'Impresora / fotocopias', re: /impresora|fotocopias?/ },
  { nombre: 'Ábaco / bloques', re: /abaco|bloques|regletas/ },
  { nombre: 'Instrumentos musicales', re: /instrumentos? musicales?/ },
  { nombre: 'Material deportivo', re: /balon|conos?|cancha|gimnasio|material deportivo/ },
]

const RECURSOS_VIRTUALES: Regla[] = [
  { nombre: 'Libro Abierto', re: /libro\s+abierto/ },
  { nombre: 'Video', re: /\bvideos?\b|youtube/ },
  { nombre: 'Audio / podcast', re: /\baudio\b|podcast/ },
  { nombre: 'Presentación digital', re: /presentacion(?:es)? digital|diapositivas|power\s*point|canva/ },
  { nombre: 'Aula virtual', re: /aula\s+virtual|classroom|teams/ },
  { nombre: 'Simulador', re: /simulador/ },
  { nombre: 'Juego interactivo', re: /juego interactivo|kahoot|quizizz|genially/ },
  { nombre: 'Cuestionario en línea', re: /cuestionario|formulario|forms|encuesta/ },
  { nombre: 'Recurso digital / PDF', re: /recurso digital|\bpdf\b/ },
  { nombre: 'Imagen digital', re: /imagen(?:es)? digital|fotografia/ },
  { nombre: 'Plataforma educativa', re: /plataforma\s+educa|\beduca\b/ },
  { nombre: 'Herramienta de IA', re: /\bia\b|inteligencia artificial|chat\s*gpt|gemini|copilot/ },
]

const ACTIVIDADES: Regla[] = [
  { nombre: 'Planificación de unidad', re: /planificaci|unidad de aprendizaje|secuencia didactica/ },
  { nombre: 'Guía didáctica', re: /guia didactica|guia de/ },
  { nombre: 'Actividad práctica', re: /actividad practica|practica/ },
  { nombre: 'Exposición', re: /exposicion|presentacion oral/ },
  { nombre: 'Investigación', re: /investigacion|indagacion/ },
  { nombre: 'Proyecto', re: /proyecto/ },
  { nombre: 'Resolución de problemas', re: /resolucion de problemas|ejercicios/ },
  { nombre: 'Evaluación', re: /evaluaci|prueba|examen|rubrica|lista de cotejo/ },
  { nombre: 'Tarea / asignación', re: /tarea|asignacion/ },
  { nombre: 'Foro / discusión', re: /foro|discusion|debate/ },
  { nombre: 'Lectura', re: /lectura|cuento|texto/ },
  { nombre: 'Experimento', re: /experimento|practica de laboratorio/ },
  { nombre: 'Mapa conceptual / esquema', re: /mapa conceptual|esquema|organizador grafico/ },
  { nombre: 'Trabajo en grupo', re: /trabajo en grupo|grupal/ },
  { nombre: 'Retroalimentación', re: /retroalimentaci|seguimiento/ },
  { nombre: 'Simulación', re: /simulacion/ },
]

const EVIDENCIAS: Regla[] = [
  { nombre: 'Planificación documentada', re: /planificaci/ },
  { nombre: 'Registro de clase', re: /registro de clase|pase de lista|asistencia/ },
  { nombre: 'Fotografía / captura', re: /foto|fotografia|captura|pantallazo/ },
  { nombre: 'Video de práctica', re: /\bvideos?\b/ },
  { nombre: 'Producción de estudiantes', re: /trabajo de (?:los )?estudiantes?|produccion|entregable/ },
  { nombre: 'Evaluación aplicada', re: /evaluaci|prueba|rubrica/ },
  { nombre: 'Informe / ficha', re: /informe|ficha|auditor/ },
  { nombre: 'Calificaciones / resultados', re: /calificacion|nota|resultado/ },
  { nombre: 'Cuaderno / portafolio', re: /cuaderno|portafolio/ },
  { nombre: 'Evidencia de uso TIC', re: /\btic\b|tecnolog|herramienta digital/ },
]

function detectarReglas(texto: string, reglas: Regla[]): string[] {
  const out: string[] = []
  for (const r of reglas) {
    if (r.re.test(texto)) out.push(r.nombre)
  }
  return unicos(out)
}

function inferirUsoHerramienta(textoNorm: string, nombre: string, categoriaNorm: string): TipoUsoHerramienta {
  const n = norm(nombre)
  const idx = textoNorm.indexOf(n)
  if (idx >= 0) {
    const ventana = textoNorm.slice(Math.max(0, idx - 70), Math.min(textoNorm.length, idx + n.length + 70))
    if (/configur|instal|activ|conect|crear (?:el )?(?:aula|grupo|sitio)|administr/.test(ventana)) return 'Configurado'
    if (/edit|modific|adapta|actualiz|corrig|ajust/.test(ventana)) return 'Editado'
    if (/cread|elabor|dise[nñ]|constru|compus|hice|desarroll/.test(ventana)) return 'Creado'
    if (/usad|utiliz|aplic|emple|existente|compart|acced|proyect|present/.test(ventana)) return 'Usado existente'
  }
  if (/evaluaci|instrumento|registro/.test(categoriaNorm)) return 'Editado'
  if (/planificaci|guia|unidad/.test(categoriaNorm)) return 'Creado'
  if (/configur|aula|plataforma/.test(categoriaNorm)) return 'Configurado'
  if (/recurso|libro abierto|tic/.test(categoriaNorm)) return 'Usado existente'
  return 'Usado existente'
}

function inferirUnidad(texto: string): string {
  const m = texto.match(/\bunidad\s*(?:de\s+aprendizaje\s*)?(?:n[°ºo.]*\s*)?([0-9]{1,2}|[ivx]{1,4})\b/i)
  if (m) return `Unidad ${m[1].toUpperCase()}`
  const u = texto.match(/\bU\s*([0-9]{1,2})\b/i)
  if (u) return `Unidad ${u[1]}`
  return ''
}

function inferirMomento(textoNorm: string, dimsNorm: string[], categoriaNorm: string): MomentoUsoTIC {
  const enCategoriaPlan = /planificaci|guia|unidad|secuencia|calendario|base curricular|programaci/.test(categoriaNorm)
  const enCategoriaEjec = /recurso|actividad|clase|tic|tecnolog|libro abierto|rincon/.test(categoriaNorm)
  const plan = enCategoriaPlan || dimsNorm.includes('planificacion') || /planificaci|secuencia didactica|unidad de aprendizaje/.test(textoNorm)
  const ejec = enCategoriaEjec || dimsNorm.includes('ejecucion') || /ejecuci|actividad(?:es)? de (?:aula|clase)|practica docente|implementaci/.test(textoNorm)
  if (plan && ejec) return 'Planificación y Ejecución'
  if (plan) return 'Planificación'
  if (ejec) return 'Ejecución'
  return 'No especificado'
}

function derivarTecnologia(doc: DocumentoEtiquetable): TecnologiaTIC {
  const cats = [doc.categoria, ...(doc.categorias ?? [])].filter((x): x is string => !!x)
  const baseTexto = [
    doc.fileName ?? '',
    doc.subject ?? '',
    ...(doc.asignaturas ?? []),
    ...cats,
    doc.course ?? '',
    doc.nivel ?? '',
    doc.texto ?? '',
  ].join(' ')
  const textoNorm = norm(baseTexto)
  const categoriaNorm = norm(doc.categoria ?? '')
  const dimsNorm = (doc.dimensiones ?? []).map(norm)

  const momento = inferirMomento(textoNorm, dimsNorm, categoriaNorm)
  const unidad = inferirUnidad(baseTexto)

  const herramientasDetectadas = detectarReglas(textoNorm, HERRAMIENTAS)
  const ext = norm(doc.fileName ?? '')
  if (/\.docx?\b/.test(ext) && !herramientasDetectadas.includes('Microsoft Word')) herramientasDetectadas.push('Microsoft Word')
  if (/\.pptx?\b/.test(ext) && !herramientasDetectadas.includes('PowerPoint')) herramientasDetectadas.push('PowerPoint')
  if (/\.xlsx?\b/.test(ext) && !herramientasDetectadas.includes('Microsoft Excel')) herramientasDetectadas.push('Microsoft Excel')
  const herramientas: HerramientaTIC[] = unicos(herramientasDetectadas).map((nombre) => ({
    nombre,
    uso: inferirUsoHerramienta(textoNorm, nombre, categoriaNorm),
  }))

  const modelosIA = detectarReglas(textoNorm, MODELOS_IA)
  const agentesIA = detectarReglas(textoNorm, AGENTES_IA)
  const mencionaIA = /\bia\b|inteligencia artificial/.test(textoNorm)
  const usaIA = modelosIA.length > 0 || agentesIA.length > 0 || mencionaIA
  if (usaIA && modelosIA.length === 0) modelosIA.push('Modelo IA no especificado')

  const recursosFisicos = detectarReglas(textoNorm, RECURSOS_FISICOS)
  const recursosVirtualesBase = detectarReglas(textoNorm, RECURSOS_VIRTUALES)
  const recursosVirtuales = unicos([
    ...recursosVirtualesBase,
    ...herramientas.map((h) => h.nombre).filter((n) => !/^(padlet|prezi|figma)$/i.test(n)),
  ])

  let actividades = detectarReglas(textoNorm, ACTIVIDADES)
  if (!actividades.length) {
    if (/evaluaci/.test(categoriaNorm)) actividades = ['Evaluación']
    else if (/planificaci/.test(categoriaNorm)) actividades = ['Planificación de unidad']
    else if (/recurso/.test(categoriaNorm)) actividades = ['Actividad práctica']
    else actividades = ['Actividad documentada']
  }

  let evidencias = detectarReglas(textoNorm, EVIDENCIAS)
  if (/auditor|informe|ficha|analisis/.test(categoriaNorm)) evidencias.push('Informe / ficha')
  if (/planificaci/.test(categoriaNorm)) evidencias.push('Planificación documentada')
  if (!evidencias.length) evidencias = ['Documento de evidencia']

  return {
    momento,
    unidad,
    recursosActividades: unicos(actividades),
    herramientas,
    evidencias: unicos(evidencias),
    usaIA,
    modelosIA: unicos(modelosIA),
    agentesIA: unicos(agentesIA),
    recursosFisicos: unicos(recursosFisicos),
    recursosVirtuales,
    etiquetadoAutomatico: true,
  }
}

/** Aplica las reglas de etiquetado TIC y respeta los ajustes manuales ya guardados. */
export function etiquetarTecnologia(doc: DocumentoEtiquetable): TecnologiaTIC {
  const auto = derivarTecnologia(doc)
  const guardado = doc.tecnologiaTic
  if (!guardado) return auto
  return {
    ...auto,
    ...guardado,
    momento: guardado.momento && guardado.momento !== 'No especificado' ? guardado.momento : auto.momento,
    unidad: guardado.unidad || auto.unidad,
    recursosActividades: guardado.recursosActividades?.length ? unicos(guardado.recursosActividades) : auto.recursosActividades,
    herramientas: guardado.herramientas?.length
      ? guardado.herramientas.map((h) => ({ nombre: h.nombre.trim(), uso: h.uso || 'No especificado' })).filter((h) => h.nombre)
      : auto.herramientas,
    evidencias: guardado.evidencias?.length ? unicos(guardado.evidencias) : auto.evidencias,
    usaIA: typeof guardado.usaIA === 'boolean' ? guardado.usaIA : auto.usaIA,
    modelosIA: guardado.modelosIA?.length ? unicos(guardado.modelosIA) : auto.modelosIA,
    agentesIA: guardado.agentesIA?.length ? unicos(guardado.agentesIA) : auto.agentesIA,
    recursosFisicos: guardado.recursosFisicos?.length ? unicos(guardado.recursosFisicos) : auto.recursosFisicos,
    recursosVirtuales: guardado.recursosVirtuales?.length ? unicos(guardado.recursosVirtuales) : auto.recursosVirtuales,
    etiquetadoAutomatico: false,
  }
}

export function parseListaTags(valor: string): string[] {
  return unicos((valor ?? '').split(/[,;\n]+/))
}

export function parseHerramientasTIC(valor: string, usoPorDefecto: TipoUsoHerramienta): HerramientaTIC[] {
  return parseListaTags(valor).map((entrada) => {
    const m = entrada.match(/^(.*?)\s*[\(\[]\s*([^\)\]]+)\s*[\)\]]\s*$/)
    if (!m) return { nombre: entrada, uso: usoPorDefecto }
    const usoNorm = norm(m[2])
    let uso: TipoUsoHerramienta = usoPorDefecto
    if (/cread|elabor|dise/.test(usoNorm)) uso = 'Creado'
    else if (/edit|modific/.test(usoNorm)) uso = 'Editado'
    else if (/configur|instal|activ/.test(usoNorm)) uso = 'Configurado'
    else if (/usad|existente|aplic|utiliz/.test(usoNorm)) uso = 'Usado existente'
    return { nombre: m[1].trim(), uso }
  }).filter((h) => h.nombre)
}

export function formatearHerramientasTIC(herramientas: HerramientaTIC[]): string {
  return herramientas
    .map((h) => (h.uso && h.uso !== 'No especificado' ? `${h.nombre} (${h.uso})` : h.nombre))
    .join(', ')
}

export function resumenTecnologiaTIC(t: TecnologiaTIC): string {
  const partes: string[] = []
  if (t.momento && t.momento !== 'No especificado') partes.push(t.momento)
  if (t.unidad) partes.push(t.unidad)
  if (t.herramientas.length) partes.push(`Herramientas: ${t.herramientas.slice(0, 3).map((h) => h.nombre).join(', ')}${t.herramientas.length > 3 ? '…' : ''}`)
  if (t.usaIA) partes.push(`IA: ${[...t.modelosIA, ...t.agentesIA].slice(0, 2).join(', ') || 'Sí'}`)
  return partes.join(' · ') || 'Sin etiquetar'
}
