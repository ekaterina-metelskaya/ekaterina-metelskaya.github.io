(() => {
  // v2 covered both providers, including Session Replay. The older GA-only key is not sufficient.
  const key = 'em-analytics-v2'
  const banner = document.querySelector('[data-consent]')
  const heading = banner.querySelector('h2')
  const deny = banner.querySelector('[data-consent-choice="denied"]')
  const allow = banner.querySelector('[data-consent-choice="granted"]')
  const initial = {title: heading.textContent, deny: deny.textContent, allow: allow.textContent}
  const policy = document.querySelector('.policy')
  let choice, opener

  function read() {
    try {
      const stored = localStorage.getItem(key)
      if (stored === 'granted' || stored === 'denied') return stored
    } catch {
      // Storage may be blocked. Treat each new document as a first visit.
    }
    return null
  }

  function clearAnalyticsData() {
    try {
      const domains = ['', '; Domain=' + location.hostname, '; Domain=metelskaya.design']
      for (const cookie of document.cookie.split(';')) {
        const name = cookie.split('=')[0].trim()
        if (!/^(_ga($|_)|_gid$|_gat|_ym_)/.test(name)) continue
        for (const domain of domains) document.cookie = name + '=; Max-Age=0; Path=/' + domain
      }
    } catch { /* Cookies may be blocked. */ }
    try {
      for (const name of Object.keys(localStorage)) {
        if (name.startsWith('_ym_')) localStorage.removeItem(name)
      }
    } catch { /* The choice still applies to this page. */ }
  }

  function apply(next) {
    const withdrawing = choice === 'granted' && next !== 'granted'
    choice = next
    banner.hidden = !!choice || !!policy
    if (choice === 'granted') {
      window.emAnalytics?.grant()
    } else {
      window.emAnalytics?.revoke()
      if (window.emAnalytics?.live && (withdrawing || choice === 'denied')) clearAnalyticsData()
    }
  }

  function showSettings(trigger) {
    opener = trigger
    heading.textContent = choice === 'granted' ? heading.dataset.on : choice === 'denied' ? heading.dataset.off : initial.title
    deny.textContent = choice === 'granted' ? deny.dataset.revoke : choice === 'denied' ? allow.dataset.keep : initial.deny
    allow.textContent = choice === 'granted' ? allow.dataset.keep : initial.allow
    banner.hidden = false
    banner.scrollTop = 0
    deny.focus({preventScroll: true})
  }

  for (const button of document.querySelectorAll('[data-consent-open]')) {
    button.hidden = false
    button.addEventListener('click', () => showSettings(button))
  }
  banner.addEventListener('click', event => {
    const button = event.target.closest('[data-consent-choice]')
    if (!button) return
    const next = button.dataset.consentChoice
    try { localStorage.setItem(key, next) } catch { /* In-memory choice only. */ }
    apply(next)
    opener?.focus({preventScroll: true})
    opener = null
  })
  banner.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !opener) return
    banner.hidden = !!choice || !!policy
    opener.focus({preventScroll: true})
    opener = null
  })

  function syncChoice() {
    const next = read()
    if (next === choice) return
    opener = null
    heading.textContent = initial.title
    deny.textContent = initial.deny
    allow.textContent = initial.allow
    apply(next)
  }
  window.addEventListener('storage', event => {
    if (event.key === key || event.key === null) syncChoice()
  })
  window.addEventListener('pageshow', event => {
    if (event.persisted) syncChoice()
  })
  syncChoice()
})()
