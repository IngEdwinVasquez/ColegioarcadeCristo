export const DIMENSIONES = ['Planificación', 'Ejecución', 'Instrumentos', 'Resultados'] as const

export type Dimension = (typeof DIMENSIONES)[number]

const norm = (s: string): string =>
  (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export function dimensionesDeCategoria(categoria: string): Dimension[] {
  const c = norm(categoria)
  const out: Dimension[] = []
  const add = (d: Dimension) => { if (!out.includes(d)) out.push(d) }
  if (/planificaci|base curricular|carga horaria|matriz de carga|calendario|temporalizaci|ejes transversales|guias de planificaci/.test(c)) add('Planificación')
  if (/recurso|\btic\b|tecnolog|libro abierto|rincones|jornada|tiempo/.test(c)) add('Ejecución')
  if (/evaluaci|instrumento|pruebas|normativa|registro/.test(c)) add('Instrumentos')
  if (/informe de an|auditor|ficha|resultado|evidencia/.test(c)) add('Resultados')
  return out
}

export function dimensionesDeDocumento(d: { dimensiones?: string[]; categoria?: string; categorias?: string[] }): Dimension[] {
  if (Array.isArray(d.dimensiones) && d.dimensiones.length) {
    return d.dimensiones.filter((x): x is Dimension => (DIMENSIONES as readonly string[]).includes(x))
  }
  const out: Dimension[] = []
  const cats = [d.categoria, ...(d.categorias ?? [])].filter((x): x is string => !!x)
  for (const cat of cats) {
    for (const dim of dimensionesDeCategoria(cat)) {
      if (!out.includes(dim)) out.push(dim)
    }
  }
  return out
}
