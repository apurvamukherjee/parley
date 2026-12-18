// The intro finishes drawing at ~1.6s; holding until 2.6s lets the finished loader be seen for a beat.
const MIN_VISIBLE_MS = 2600
const EXIT_MS = 900

/** Fades out the static preloader from index.html and lets the window animate in. */
export function dismissPreloader(): void {
  const el = document.getElementById('preloader')
  if (!el || el.dataset.leaving) return
  el.dataset.leaving = 'true'
  // Reduced motion still shows the loader (static, via CSS); it only skips the animated exit.
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  setTimeout(
    () => {
      el.classList.add('done')
      document.documentElement.classList.add('app-in')
      setTimeout(() => el.remove(), reduce ? 0 : EXIT_MS)
      // Entrance animations only apply to what's on screen when the window appears.
      setTimeout(() => document.documentElement.classList.remove('app-in'), 1800)
    },
    Math.max(0, MIN_VISIBLE_MS - performance.now()),
  )
}
