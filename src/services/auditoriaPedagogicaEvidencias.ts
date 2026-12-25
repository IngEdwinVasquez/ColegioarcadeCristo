import { deleteDocenteFile, uploadDocenteFile } from './docenteDocs'

export function carpetaEvidenciaPedagogica(anio: string, nivel: string, coordinador: string): string {
  const safe = (s: string) => (s || 'sin-nombre').replace(/[\\/:*?"<>|#%]/g, '-').trim()
  return `Auditoria Coordinacion Pedagogica/${safe(anio)}/${safe(nivel)}/${safe(coordinador)}`
}

export async function subirArchivoEvidenciaPedagogica(
  anio: string,
  nivel: string,
  coordinador: string,
  file: File,
): Promise<{ id: string; webUrl: string; fileName: string; size: number; mimeType: string }> {
  const up = await uploadDocenteFile(carpetaEvidenciaPedagogica(anio, nivel, coordinador), file)
  return { id: up.id, webUrl: up.webUrl, fileName: file.name, size: file.size, mimeType: file.type }
}

export async function eliminarArchivoEvidenciaPedagogica(ref?: string): Promise<void> {
  if (!ref) return
  try {
    await deleteDocenteFile(ref)
  } catch {
    /* el archivo puede haber sido eliminado manualmente */
  }
}
