import { graphRequest } from './graph'
import { resolveSiteId } from './sharepoint'
import { acquireToken } from './msal'

const SIMPLE_UPLOAD_LIMIT = 4 * 1024 * 1024
const CHUNK_SIZE = 5 * 1024 * 1024

interface DriveItem {
  id: string
  name: string
  webUrl: string
  size?: number
}

function sanitizeSegment(segment: string): string {
  return segment.replace(/[\\/:*?"<>|#%]/g, '-').trim() || 'carpeta'
}

function buildPath(folder: string, fileName: string): string {
  const parts = folder.split('/').filter(Boolean).map((s) => encodeURIComponent(sanitizeSegment(s)))
  return [...parts, encodeURIComponent(sanitizeSegment(fileName))].join('/')
}

async function uploadLarge(siteId: string, path: string, fileName: string, file: File): Promise<DriveItem> {
  const session = await graphRequest<{ uploadUrl: string }>(
    `/sites/${siteId}/drive/root:/${path}:/createUploadSession`,
    'POST',
    { item: { '@microsoft.graph.conflictBehavior': 'replace', name: fileName } },
  )
  const token = await acquireToken()
  let offset = 0
  let last: DriveItem | null = null
  while (offset < file.size) {
    const end = Math.min(offset + CHUNK_SIZE, file.size)
    const chunk = file.slice(offset, end)
    const response = await fetch(session.uploadUrl, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Length': String(end - offset),
        'Content-Range': `bytes ${offset}-${end - 1}/${file.size}`,
      },
      body: chunk,
    })
    if (!response.ok) throw new Error(`Error al subir el archivo (${response.status})`)
    if (response.status === 200 || response.status === 201) last = (await response.json()) as DriveItem
    offset = end
  }
  if (!last) throw new Error('La carga del archivo no se completó')
  return last
}

/**
 * Sube un documento al drive del sitio de SharePoint (carpeta compartida del colegio),
 * devolviendo el id del archivo y un enlace de vista para la organización.
 */
export async function uploadDocenteFile(folder: string, file: File): Promise<{ id: string; webUrl: string }> {
  const siteId = await resolveSiteId()
  const path = buildPath(folder, file.name)
  let item: DriveItem
  if (file.size <= SIMPLE_UPLOAD_LIMIT) {
    item = await graphRequest<DriveItem>(`/sites/${siteId}/drive/root:/${path}:/content`, 'PUT', file)
  } else {
    item = await uploadLarge(siteId, path, file.name, file)
  }
  let webUrl = item.webUrl
  try {
    const link = await graphRequest<{ link: { webUrl: string } }>(
      `/sites/${siteId}/drive/items/${item.id}/createLink`,
      'POST',
      { type: 'view', scope: 'organization' },
    )
    webUrl = link.link.webUrl
  } catch {
    /* si no se puede crear el enlace, se usa la URL del archivo */
  }
  return { id: item.id, webUrl }
}

/** Elimina un documento del drive del sitio de SharePoint. */
export async function deleteDocenteFile(itemId: string): Promise<void> {
  if (!itemId) return
  const siteId = await resolveSiteId()
  await graphRequest(`/sites/${siteId}/drive/items/${itemId}`, 'DELETE')
}

/** Carpeta destino dentro del drive del sitio. */
export function docenteFolder(year: string, course: string, subject: string): string {
  return `Documentos Docentes/${year}/${course}/${subject}`
}
