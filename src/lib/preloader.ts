// Long enough for the intro to play through once, so a fast boot never just flashes it.
const MIN_VISIBLE_MS = 1400
const EXIT_MS = 700

/** Fades out the static preloader from index.html and lets the window animate in. */
export function dismissPreloader(): void {
  const el = document.getElementById('preloader')
  if (!el || el.dataset.leaving) return
  el.dataset.leaving = 'true'
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  setTimeout(
    () => {
      el.classList.add('done')
      document.documentElement.classList.add('app-in')
      setTimeout(() => el.remove(), reduce ? 0 : EXIT_MS)
      // Entrance animations only apply to what's on screen when the window appears.
      setTimeout(() => document.documentElement.classList.remove('app-in'), 1600)
    },
    reduce ? 0 : Math.max(0, MIN_VISIBLE_MS - performance.now()),
  )
}
