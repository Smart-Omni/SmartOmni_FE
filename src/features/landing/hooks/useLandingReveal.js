import { useEffect } from 'react'

export function useLandingReveal(containerRef) {
  useEffect(() => {
    const container = containerRef.current
    if (!container || typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') return undefined

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    let observer = null

    const teardownObserver = () => {
      if (observer) {
        observer.disconnect()
        observer = null
      }
      delete container.dataset.revealReady
    }

    const setupObserver = () => {
      if (motionQuery.matches) {
        teardownObserver()
        return
      }

      const targets = Array.from(container.querySelectorAll('[data-reveal]'))
      if (!targets.length) return

      const viewportHeight = window.innerHeight || document.documentElement.clientHeight
      for (const target of targets) {
        const rect = target.getBoundingClientRect()
        const visible = rect.top < viewportHeight * 0.92 && rect.bottom > 0
        target.dataset.inView = visible ? 'true' : 'false'
      }

      container.dataset.revealReady = 'true'

      observer = new IntersectionObserver(
        entries => {
          for (const entry of entries) {
            if (entry.isIntersecting && entry.intersectionRatio >= 0.08) {
              entry.target.dataset.inView = 'true'
            } else if (!entry.isIntersecting && entry.intersectionRatio === 0) {
              entry.target.dataset.inView = 'false'
            }
          }
        },
        {
          threshold: [0, 0.08, 0.2],
          rootMargin: '0px 0px -5% 0px',
        },
      )

      for (const target of targets) observer.observe(target)
    }

    setupObserver()
    motionQuery.addEventListener('change', setupObserver)

    return () => {
      motionQuery.removeEventListener('change', setupObserver)
      teardownObserver()
    }
  }, [containerRef])
}
