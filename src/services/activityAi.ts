import { aiChat, parseAiJson } from './ai'
import { downloadFileAsDataUrl } from './onedrive'
import { extractPdfText } from './pdf'
import { acquireToken } from './msal'
import type { CursoActividad, CursoEntrega } from '../types'

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(r.error ?? new Error('No se pudo leer el archivo.'))
    r.readAsDataURL(blob)
  })
}

function encodeShareUrl(url: string): string {
  const b64 = btoa(unescape(encodeURIComponent(url))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
  return `u!${b64}`
}

async function downloadByShareUrl(url: string): Promise<Blob | null> {
  try {
    const token = await acquireToken()
    const res = await fetch(`https://graph.microsoft.com/v1.0/shares/${encodeShareUrl(url)}/driveItem/content`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (res.ok) return await res.blob()
  } catch {
    /* intenta con el siguiente método */
  }
  return null
}

async function downloadEntregaFile(file: { name: string; url: string; ref?: string }): Promise<Blob | null> {
  if (file.ref) {
    try {
      const dataUrl = await downloadFileAsDataUrl(file.ref)
      return await (await fetch(dataUrl)).blob()
    } catch {
      /* intenta por URL compartida */
    }
  }
  if (file.url) return downloadByShareUrl(file.url)
  return null
}

const esImagen = (name: string, blob: Blob): boolean => /^image\//i.test(blob.type) || /\.(png|jpe?g|webp|gif|bmp)$/i.test(name)
const esPdf = (name: string, blob: Blob): boolean => /pdf/i.test(blob.type) || /\.pdf$/i.test(name)

export async function calificarEntregaActividad(
  actividad: CursoActividad,
  entrega: CursoEntrega,
  studentName: string,
): Promise<{ calificacion: number; comentario: string }> {
  const parts: unknown[] = []
  const prompt = `Eres un docente de la República Dominicana. Califica la entrega del estudiante "${studentName}" para la actividad "${actividad.titulo}".
${actividad.tema ? `Tema: ${actividad.tema}\n` : ''}${actividad.instrucciones ? `Instrucciones: ${actividad.instrucciones}\n` : ''}Evalúa únicamente la entrega del estudiante y asigna una calificación numérica de 0 a 100 y un comentario breve. Responde SOLO JSON válido: {"calificacion": 0, "comentario": "..."}`
  parts.push({ type: 'text', text: prompt })

  if (entrega.texto?.trim()) {
    parts.push({ type: 'text', text: `Texto entregado por el estudiante:\n${entrega.texto.slice(0, 8000)}` })
  }

  for (const archivo of entrega.archivos ?? []) {
    const blob = await downloadEntregaFile(archivo)
    if (!blob) continue
    if (esImagen(archivo.name, blob)) {
      parts.push({ type: 'image_url', image_url: { url: await blobToDataUrl(blob) } })
    } else if (esPdf(archivo.name, blob)) {
      try {
        const file = new File([blob], archivo.name || 'entrega.pdf', { type: 'application/pdf' })
        const texto = await extractPdfText(file, 10)
        if (texto.trim()) parts.push({ type: 'text', text: `Contenido del archivo ${archivo.name}:\n${texto.slice(0, 12000)}` })
      } catch {
        /* ignora PDF ilegible */
      }
    }
  }

  if (parts.length <= 1) {
    throw new Error('No se pudo leer el contenido de la entrega del estudiante.')
  }

  const raw = await aiChat(
    [{ role: 'user', content: parts as unknown as string }],
    { temperature: 0.1, maxTokens: 800, jsonMode: true },
  )
  const data = parseAiJson<{ calificacion?: number | string; comentario?: string }>(raw)
  if (!data) throw new Error('La IA no devolvió una calificación válida para la entrega.')
  const n = Number(data.calificacion)
  if (!Number.isFinite(n)) throw new Error('La IA no devolvió una calificación numérica.')
  return {
    calificacion: Math.max(0, Math.min(100, Math.round(n))),
    comentario: typeof data.comentario === 'string' ? data.comentario.trim() : '',
  }
}
