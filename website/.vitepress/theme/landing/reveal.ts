// Revelado al hacer scroll: añade `.in` a los elementos `.rv` cuando entran en pantalla.
export function observeReveal(root: HTMLElement): () => void {
  const els = Array.from(root.querySelectorAll<HTMLElement>('.rv'))
  if (!('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    els.forEach((e) => e.classList.add('in'))
    return () => {}
  }
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target) }
  }, { threshold: 0.15, rootMargin: '0px 0px -40px 0px' })
  els.forEach((e) => io.observe(e))
  return () => io.disconnect()
}
