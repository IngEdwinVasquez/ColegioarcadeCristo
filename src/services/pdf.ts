import * as pdfjs from 'pdfjs-dist'

let workerReady = false

/** Configura el worker de PDF.js (una sola vez) para Vite. */
async function ensureWorker(): Promise<void> {
  if (workerReady) return
  const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  workerReady = true
}

/** Extrae el texto de todas las páginas (o de las primeras `maxPages`) de un archivo PDF. */
export async function extractPdfText(file: File, maxPages?: number): Promise<string> {
  if (!file || (!/pdf/i.test(file.type) && !/\.pdf$/i.test(file.name))) {
    throw new Error('El archivo debe ser un PDF.')
  }
  await ensureWorker()
  const data = new Uint8Array(await file.arrayBuffer())
  const doc = await pdfjs.getDocument({ data }).promise
  const pages: string[] = []
  const limit = maxPages ? Math.min(maxPages, doc.numPages) : doc.numPages
  for (let i = 1; i <= limit; i++) {
    const page = await doc.getPage(i)
    const content = await page.getTextContent()
    let text = ''
    for (const item of content.items) {
      if ('str' in item) text += (item as unknown as { str: string }).str + '\n'
    }
    pages.push(`---- PAGINA ${i} ----\n${text}`)
  }
  return pages.join('\n')
}

/** Extrae el texto de las primeras páginas y una muestra distribuida del PDF (para análisis y firma de contenido). */
export async function extractPdfTextAndSample(file: File, firstPages = 4, sampleCount = 8): Promise<{ text: string; sample: string }> {
  if (!file || (!/pdf/i.test(file.type) && !/\.pdf$/i.test(file.name))) {
    throw new Error('El archivo debe ser un PDF.')
  }
  await ensureWorker()
  const data = new Uint8Array(await file.arrayBuffer())
  const doc = await pdfjs.getDocument({ data }).promise
  const total = doc.numPages
  const sampleIdx = (j: number, n: number): number => (n <= 1 ? 1 : Math.round((j * (total - 1)) / (n - 1)) + 1)
  const indices = new Set<number>()
  for (let i = 1; i <= Math.min(firstPages, total); i++) indices.add(i)
  const n = Math.min(sampleCount, total)
  for (let j = 0; j < n; j++) indices.add(sampleIdx(j, n))
  const sorted = [...indices].sort((a, b) => a - b)
  const texts = new Map<number, string>()
  for (const i of sorted) {
    const page = await doc.getPage(i)
    const content = await page.getTextContent()
    let t = ''
    for (const item of content.items) {
      if ('str' in item) t += (item as unknown as { str: string }).str + '\n'
    }
    texts.set(i, t)
  }
  const first: string[] = []
  for (let i = 1; i <= Math.min(firstPages, total); i++) {
    first.push(`---- PAGINA ${i} ----\n${texts.get(i) ?? ''}`)
  }
  const sampleParts: string[] = []
  for (let j = 0; j < n; j++) {
    const t = texts.get(sampleIdx(j, n)) ?? ''
    if (t.trim()) sampleParts.push(t)
  }
  return { text: first.join('\n'), sample: sampleParts.join('\n') }
}

/** Extrae solo el texto de la primera página (para metadatos del registro). */
export async function extractPdfFirstPageText(file: File): Promise<string> {
  await ensureWorker()
  const data = new Uint8Array(await file.arrayBuffer())
  const doc = await pdfjs.getDocument({ data }).promise
  const page = await doc.getPage(1)
  const content = await page.getTextContent()
  return content.items
    .filter((item) => 'str' in item)
    .map((item) => (item as unknown as { str: string }).str)
    .join(' ')
}

/** Renderiza la primera página del PDF como imagen (JPEG) para usarla de portada. */
export async function renderPdfFirstPageToBlob(file: File, maxWidth = 340): Promise<Blob | null> {
  await ensureWorker()
  const data = new Uint8Array(await file.arrayBuffer())
  const doc = await pdfjs.getDocument({ data }).promise
  const page = await doc.getPage(1)
  const base = page.getViewport({ scale: 1 })
  const scale = maxWidth / base.width
  const viewport = page.getViewport({ scale })
  const canvas = document.createElement('canvas')
  canvas.width = Math.ceil(viewport.width)
  canvas.height = Math.ceil(viewport.height)
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  await page.render({ canvas, canvasContext: ctx, viewport }).promise
  return await new Promise<Blob | null>((resolve) => canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.72))
}
