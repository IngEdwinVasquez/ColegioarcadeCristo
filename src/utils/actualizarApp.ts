export async function recargarUltimaVersion(): Promise<void> {
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations()
      await Promise.all(regs.map((r) => r.unregister()))
    }
    if ('caches' in window) {
      const keys = await window.caches.keys()
      await Promise.all(keys.map((k) => window.caches.delete(k)))
    }
  } catch {
    /* sin service worker o sin caché */
  }
  const url = `${window.location.pathname}?v=${Date.now()}${window.location.hash}`
  window.location.replace(url)
}
