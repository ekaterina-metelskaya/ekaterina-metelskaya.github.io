// The same two properties as the published portfolio. Previews never send visits.
(() => {
  const ga = 'G-QF1XHVLY6B'
  const metrica = 113747202
  const live = location.protocol === 'https:' && ['metelskaya.design', 'www.metelskaya.design'].includes(location.hostname)
  let enabled = false

  // Each provider has its own queue. Only events after opt-in can enter it.
  function provider(src, start, send, stop) {
    let status = 'idle'
    const queue = []
    function activate() {
      if (!enabled || status !== 'ready') return
      start()
      status = 'active'
      for (const [name, params] of queue.splice(0)) send(name, params)
    }
    return {
      load() {
        if (status !== 'idle') return activate()
        status = 'loading'
        const script = document.createElement('script')
        script.src = src
        script.async = true
        script.onload = () => {
          status = 'ready'
          activate()
        }
        script.onerror = () => {
          status = 'idle'
          queue.length = 0
          script.remove()
        }
        document.head.append(script)
      },
      track(name, params) {
        if (status === 'active') send(name, params)
        if (status === 'loading' && queue.length < 100) queue.push([name, params])
      },
      stop() {
        queue.length = 0
        if (status === 'active') {
          status = 'ready'
          stop()
        }
      }
    }
  }

  let configured = false
  const google = provider('https://www.googletagmanager.com/gtag/js?id=' + ga, () => {
    window['ga-disable-' + ga] = false
    window.gtag('consent', 'update', {analytics_storage: 'granted'})
    if (configured) return
    configured = true
    window.gtag('js', new Date())
    window.gtag('config', ga, {allow_google_signals: false, allow_ad_personalization_signals: false})
  }, (name, params) => window.gtag('event', name, params), () => {
    window['ga-disable-' + ga] = true
    window.gtag('consent', 'update', {analytics_storage: 'denied'})
  })

  const yandex = provider('https://mc.yandex.ru/metrika/tag.js?id=' + metrica, () => {
    window.ym(metrica, 'init', {
      ssr: true, webvisor: true, clickmap: true, ecommerce: 'dataLayer',
      referrer: document.referrer, url: location.href,
      accurateTrackBounce: true, trackLinks: true
    })
  }, (name, params) => {
    window.ym(metrica, 'reachGoal', name, params)
    if (name === 'scroll_depth') {
      window.ym(metrica, 'reachGoal', 'scroll_depth_' + params.percent_scrolled, params)
    }
  }, () => window.ym(metrica, 'destruct'))

  function grant() {
    if (!live || enabled) return
    enabled = true
    window.dataLayer ||= []
    window.gtag ||= function () { window.dataLayer.push(arguments) }
    if (!configured) {
      window.gtag('consent', 'default', {
        analytics_storage: 'denied', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied'
      })
    }
    window.ym ||= function () { (window.ym.a ||= []).push(arguments) }
    window.ym.l ||= Date.now()
    // Respect a pre-existing GA opt-out. Re-enable only a tag that we stopped.
    if (configured || window['ga-disable-' + ga] !== true) google.load()
    yandex.load()
    refresh()
  }

  function revoke() {
    if (!enabled) return
    enabled = false
    // ga-disable prevents new events, but a previously batched request can
    // still flush on a timer or on pagehide. Block it before either tag stops.
    const csp = document.createElement('meta')
    csp.httpEquiv = 'Content-Security-Policy'
    csp.content = "connect-src 'self'; img-src 'self' data: blob:; frame-src 'self'; script-src 'self'"
    document.head.append(csp)
    observer?.disconnect()
    try {
      google.stop()
    } finally {
      yandex.stop()
    }
  }

  const pageType = document.querySelector('.cover') ? 'case' :
    document.querySelector('.hero') ? 'home' : document.querySelector('.catalog') ? 'projects' :
    document.querySelector('.album') ? 'photos' : document.querySelector('.about-head') ? 'about' :
    document.querySelector('.missing') ? '404' : 'privacy'
  function track(name, params) {
    if (!enabled || document.hidden) return
    const data = {page_path: location.pathname, page_type: pageType, language: document.documentElement.lang, ...params}
    if (window['ga-disable-' + ga] !== true) google.track(name, data)
    yandex.track(name, data)
  }

  const depths = new Set()
  let scheduled = false
  function checkDepth() {
    scheduled = false
    if (!enabled || document.hidden || !['case','home'].includes(pageType)) return
    const height = document.documentElement.scrollHeight
    if (height <= innerHeight) return
    const percent = 100 * (scrollY + innerHeight) / height
    for (const depth of [25,50,75,90]) {
      if (percent < depth || depths.has(depth)) continue
      depths.add(depth)
      track('scroll_depth', {percent_scrolled: depth})
    }
  }
  function scheduleDepth() {
    if (!enabled || scheduled) return
    scheduled = true
    requestAnimationFrame(checkDepth)
  }
  window.addEventListener('scroll', scheduleDepth, {passive: true})
  window.addEventListener('resize', scheduleDepth)

  // Each section and the end of the content count once, even after Back or re-consent.
  const unseen = new Map()
  document.querySelectorAll('main section').forEach((section, i) => {
    const id = section.matches('.cover, .hero') ? 'hero' :
      section.classList.contains('band') ? 'section_' + i : section.id || section.classList[section.classList.length - 1]
    unseen.set(section, id)
  })
  const end = document.querySelector('.case-nav') || document.querySelector('.footer')
  const observer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    if (!enabled || document.hidden) return
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting || !unseen.has(target)) continue
      if (target === end) track('content_end')
      else track('section_view', {section_id: unseen.get(target)})
      unseen.delete(target)
      observer.unobserve(target)
    }
  }) : null
  if (pageType !== 'privacy') unseen.set(end, 'end')
  function refresh() {
    if (!enabled || document.hidden) return
    scheduleDepth()
    if (observer) {
      observer.disconnect()
      for (const target of unseen.keys()) observer.observe(target)
    }
  }
  document.addEventListener('visibilitychange', refresh)
  window.addEventListener('pageshow', refresh)

  // Use only authored identifiers. Never send free text, link destinations or photo filenames.
  document.addEventListener('click', event => {
    if (!enabled || !event.isTrusted) return
    const el = event.target.closest('a, button')
    if (!el || el.disabled || el.closest('[data-consent], [data-consent-open], .privacy-links, .policy')) return
    const location = el.closest('.header') ? 'header' : el.closest('.footer') ? 'footer' :
      el.closest('.cover, .hero') ? 'hero' : el.closest('dialog') ? 'viewer' : 'page'
    if (el.matches('.cv')) return track('cv_click', {location})
    if (el.matches('.mail, .social a')) {
      const channel = el.matches('.mail') ? 'email' : el.hostname === 't.me' ? 'telegram' :
        el.hostname.endsWith('linkedin.com') ? 'linkedin' : 'hh'
      return track('contact_click', {channel, location})
    }
    if (el.matches('.plugin-link')) return track('plugin_click', {location})
    const project = el.closest('[data-project]')?.dataset.project
    const element = el.matches('.tags a') ? 'tag' : el.matches('.langs a') ? 'language' :
      el.closest('.header nav') ? el.hash || el.getAttribute('href').split('/').pop() :
      el.matches('a.screen') ? 'screen' : project || el.classList[0]
    if (element) track('ui_interaction', {element, location, action: 'click'})
  }, true)

  window.emAnalytics = {grant, revoke, live}
})()
