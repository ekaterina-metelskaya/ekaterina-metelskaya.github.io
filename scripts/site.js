// Remember a keyboard activation on this history entry, including its current filter.
const projectLinks = document.querySelectorAll('[data-project] h2 a, .hero .tags a')
for (const link of projectLinks) {
  link.addEventListener('click', event => {
    if (event.detail !== 0 || event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    history.replaceState({...history.state, returnProject: link.href}, '')
  })
}
window.addEventListener('pageshow', event => {
  const {returnProject, ...state} = history.state || {}
  if (!returnProject) return
  history.replaceState(state, '')
  // Let native scroll restoration and the back/forward cache take precedence.
  if (event.persisted || performance.getEntriesByType('navigation')[0]?.type !== 'back_forward') return
  const link = Array.from(projectLinks).find(item => item.href === returnProject)
  if (document.activeElement === document.body) link?.focus({preventScroll:true})
})

window.addEventListener('pageswap', e => {
  if (!e.viewTransition) return
  // Only the outgoing page is captured. Links on the new page stay interactive.
  document.documentElement.style.viewTransitionName = 'root'
  const destination = e.activation?.entry?.url
  const card = [...document.querySelectorAll('[data-project]')].find(item =>
    item.querySelector('h2 a').href === destination)
  if (!card) return
  const art = card.querySelector('.art')
  const bounds = art.getBoundingClientRect()
  if (bounds.bottom <= 0 || bounds.top >= innerHeight) return
  art.style.viewTransitionName = 'project'
  e.viewTransition.finished.then(() => art.style.removeProperty('view-transition-name'))
})
window.addEventListener('pagereveal', e => {
  document.documentElement.style.removeProperty('view-transition-name')
  if (!e.viewTransition) return
  const nav = window.navigation?.activation
  const back = nav?.from && nav.from.index > nav.entry.index
  e.viewTransition.types?.add(back ? 'return' : 'enter')
})

const backToTop = document.querySelector('.back-to-top')
if (backToTop) {
  const colophon = document.querySelector('.colophon')
  colophon.append(backToTop)
  let updateViewport
  if (document.querySelector('.hero, .about-head, .policy, .missing')) {
    backToTop.hidden = false
  } else {
    updateViewport = watchFloatingButton(backToTop, colophon)
  }
  const banner = document.querySelector('[data-consent]')
  const measure = () => {
    const height = banner.offsetHeight
    document.documentElement.style.setProperty('--consent-height', height + 'px')
    updateViewport?.(height)
  }
  measure()
  new ResizeObserver(measure).observe(banner)
  window.addEventListener('resize', measure)
  backToTop.addEventListener('click', () => {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    document.querySelector('.brand').focus({preventScroll: true})
    window.scrollTo({top: 0, behavior: reduced ? 'instant' : 'smooth'})
  })
}

function watchFloatingButton(backToTop, colophon) {
  const revealOnScrollUp = matchMedia('(width < 1280px), (pointer: coarse)')
  // Short landscape windows need the side gutter because the heading scrolls out of view.
  const narrow = matchMedia('(width < 46rem)')
  const start = document.querySelector('.cover') || document.querySelector('main h1')
  const caseNav = document.querySelector('.case-nav')
  const footer = colophon.closest('.footer')
  const contact = footer.querySelector('.contact')
  footer.classList.add('has-floating-button')
  const visibleEdges = new Set()
  let lastY = scrollY
  let lastWidth = innerWidth
  let goingUp = false
  let dockAtHeading = false
  function updateButton() {
    const floating = !visibleEdges.has(start) && (!revealOnScrollUp.matches || (goingUp && !visibleEdges.has(caseNav)))
    const inFooter = visibleEdges.has(footer)
    const inLastRow = visibleEdges.has(colophon)
    // In a single column the links span the full width. Park above them until the last row arrives.
    const byHeading = dockAtHeading && visibleEdges.has(contact) && !inLastRow
    backToTop.hidden = !inFooter && !floating
    backToTop.classList.toggle('by-heading', byHeading)
    backToTop.classList.toggle('floating', !inLastRow && !byHeading)
  }

  function observeEdges(entries) {
    for (const entry of entries) {
      if (entry.isIntersecting) visibleEdges.add(entry.target)
      else visibleEdges.delete(entry.target)
    }
    updateButton()
  }

  // Touch layouts keep the same behavior when rotated to a wide viewport.
  revealOnScrollUp.addEventListener('change', updateButton)
  window.addEventListener('resize', () => {
    // Reflow can move the scroll anchor without the reader scrolling up.
    if (innerWidth === lastWidth) return
    lastWidth = innerWidth
    lastY = scrollY
  })
  window.addEventListener('scroll', () => {
    const delta = scrollY - lastY
    if (Math.abs(delta) < 12) return
    lastY = scrollY
    if (goingUp === (delta < 0)) return
    goingUp = delta < 0
    if (revealOnScrollUp.matches) updateButton()
  })

  let observer, previousHeight
  return height => {
    dockAtHeading = narrow.matches && innerHeight - height >= 384
    footer.classList.toggle('short', narrow.matches && !dockAtHeading)
    if (previousHeight === height) return updateButton()
    previousHeight = height
    observer?.disconnect()
    observer = new IntersectionObserver(observeEdges, {rootMargin: '0px 0px -' + (64 + height) + 'px'})
    for (const edge of [start, caseNav, footer, contact, colophon]) {
      if (edge) observer.observe(edge)
    }
  }
}

// Preserve the frame through the exit, including a quick close and reopen.
document.querySelector('dialog')?.addEventListener('close', async ({target: modal}) => {
  const animations = modal.getAnimations?.() || []
  await Promise.allSettled(animations.map(animation => animation.finished))
  if (!modal.open) modal.querySelectorAll('img').forEach(image => image.remove())
})
