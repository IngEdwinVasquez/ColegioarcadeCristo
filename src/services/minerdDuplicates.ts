export function normalizarTokens(text: string): string[] {
  const t = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  return t.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((w) => w.length >= 2)
}

function hash32(s: string): number {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function firmarTexto(text: string, maxWords = 3500): number[] {
  const tokens = normalizarTokens(text).slice(0, maxWords)
  const set = new Set<number>()
  const n = 4
  if (tokens.length < n) {
    const t = tokens.join(' ')
    if (t) set.add(hash32(t))
  } else {
    for (let i = 0; i + n <= tokens.length; i++) set.add(hash32(tokens.slice(i, i + n).join(' ')))
  }
  const arr = [...set].sort((a, b) => a - b)
  return arr.length > 2000 ? arr.slice(0, 2000) : arr
}

export function similitudFirmas(a: number[], b: number[]): number {
  if (!a.length || !b.length) return 0
  const sa = new Set(a)
  const sb = new Set(b)
  let inter = 0
  for (const x of sa) if (sb.has(x)) inter++
  const union = sa.size + sb.size - inter
  return union ? inter / union : 0
}
