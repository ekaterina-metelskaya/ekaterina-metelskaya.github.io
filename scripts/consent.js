(() => {
  // v2 covered both providers, including Session Replay. The older GA-only key is not sufficient.
  const key = 'em-analytics-v2'
  const banner = document.querySelector('[data-consent]')
  const heading = banner.querySelector('h2')
  const deny = banner.querySelector('[data-consent-choice="denied"]')
  const allow = banner.querySelector('[data-consent-choice="granted"]')
  const initial = {title: heading.textContent, deny: deny.textContent, allow: allow.textContent}
  const policy = document.querySelector('.policy')
  const shortcut = document.querySelector('.skip[data-consent-open]')
  let choice, opener

  // The click map observes clicks before the banner's own handler runs.
  for (const el of document.querySelectorAll('[data-consent], [data-consent-choice], [data-consent-open], .privacy-links, .policy')) {
    el.classList.add('ym-disable-clickmap')
  }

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
        if (!/^(_ga($|_)|_gid$|_gat|_ym_|mdd$)/.test(name)) continue
        for (const domain of domains) document.cookie = name + '=; Max-Age=0; Path=/' + domain
      }
    } catch { /* Cookies may be blocked. */ }
    for (const store of ['localStorage', 'sessionStorage']) {
      try {
        const storage = window[store]
        for (const name of Object.keys(storage)) {
          if (/^(_ym_|_ym\d+[:_]|__ym_tab_guid$)/.test(name)) storage.removeItem(name)
        }
      } catch { /* The two storage areas may be blocked independently. */ }
    }
  }

  function apply(next) {
    const withdrawing = choice === 'granted' && next !== 'granted'
    choice = next
    banner.hidden = !!choice || !!policy
    if (shortcut) shortcut.hidden = banner.hidden
    if (choice === 'granted') {
      window.emAnalytics?.grant()
    } else if (window.emAnalytics?.live && (withdrawing || choice === 'denied')) {
      try {
        if (withdrawing) window.emAnalytics.revoke()
      } finally {
        clearAnalyticsData()
        // Replace the old document so late Metrica callbacks cannot recreate
        // identifiers. On reload a saved denial also clears any last writes.
        if (withdrawing && read() !== 'granted') location.reload()
      }
    }
  }

  function showSettings(trigger) {
    opener = trigger
    heading.textContent = choice === 'granted' ? heading.dataset.on : choice === 'denied' ? heading.dataset.off : initial.title
    deny.textContent = choice === 'granted' ? deny.dataset.revoke : choice === 'denied' ? allow.dataset.keep : initial.deny
    allow.textContent = choice === 'granted' ? allow.dataset.keep : initial.allow
    banner.hidden = false
    banner.scrollTop = banner.scrollHeight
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
    try {
      localStorage.setItem(key, next)
    } catch {
      // A full store may still permit removing a previous opt-in.
      if (next === 'denied') {
        try { localStorage.removeItem(key) } catch { /* Storage is unavailable. */ }
      }
    }
    apply(next)
    // Shift+Tab can also reach the sticky bar directly from the top of a new page.
    const fromTop = !opener && event.detail === 0 && window.scrollY === 0
    const returnTo = fromTop || opener === shortcut ? document.querySelector('a.skip') : opener
    returnTo?.focus({preventScroll: true})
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
