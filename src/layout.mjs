import { ui, alternateTag, tagId } from './locale.mjs'
import { metadata, sitePath } from './seo.mjs'

const email = 'metelskaya.ek@gmail.com'
const profiles = {
  Telegram: 'https://t.me/ekaterina_metelskaya',
  LinkedIn: 'https://www.linkedin.com/in/ekaterina-metelskaya',
  'hh.ru': 'https://novosibirsk.hh.ru/resume/f022f4cfff10b37b790039ed1f5a3039745752'
}
const direction = path => `<svg class="direction" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" viewBox="0 0 24 24"><path d="${path}"/></svg>`
const arrow = direction('M4 20 20 4M5 4h15v15')
const up = direction('M12 23V2M3 11l9-9 9 9')
const backToTop = t => `<button class="back-to-top" type="button" aria-label="${t.top}" hidden>${up}</button>`
export const right = direction('M2 12h20m-9-9 9 9-9 9')

export function pluginLink(project, lang) {
  return project.pluginUrl
    ? `<a class="plugin-link" href="${project.pluginUrl}" target="_blank" rel="noopener">${ui[lang].plugin} <span aria-hidden="true">↗</span></a>`
    : ''
}

export function tags(values, lang) {
  const t = ui[lang]
  return `<ul class="tags" aria-label="${t.filters}">` + values.map(label => {
    const alt = alternateTag(label,lang)
    const other = alt ? ` data-alt-tag="${encodeURIComponent(alt.slice(1))}"` : ''
    const id = tagId(label,lang)
    const link = (suffix, attrs = '') => `<a href="projects.html${suffix}" aria-label="${t.showTag} ${label}"${attrs}>${label}</a>`
    return `<li>${link('?tag=' + encodeURIComponent(label.slice(1)), other + ` data-filter="${id}"`)}<noscript>${link('#' + id)}</noscript></li>`
  }).join('') + '</ul>'
}

function header(active, lang, alternate, filters) {
  const t = ui[lang]
  const languageLink = href => lang === 'en'
    ? `<a lang="ru" hreflang="ru" href="${href}" aria-label="На русском">RU</a>`
    : `<a lang="en" hreflang="en" href="${href}" aria-label="View in English">EN</a>`
  const switcher = languageLink(alternate) + (filters
    ? `<noscript>${filters.map(({id}) => languageLink(alternate + '#' + id)).join('')}</noscript>` : '')
  const languages = lang === 'en'
    ? `${switcher}<b aria-current="true">EN</b>`
    : `<b aria-current="true">RU</b>${switcher}`
  const resume = lang === 'en'
    ? `<a class="cv" href="assets/cv-en.pdf" target="_blank" rel="noopener">CV ${arrow}</a>`
    : `<a class="cv cv-pdf" href="assets/cv.pdf" target="_blank" rel="noopener">Резюме ${arrow}</a>
    <a class="cv cv-hh" href="${profiles['hh.ru']}" target="_blank" rel="noopener">Резюме ${arrow}</a>`
  const current = key => key === active ? ' aria-current="page"' : ''
  return `<header class="header wrap">
    <div class="identity">
      <a class="brand" href="index.html" aria-label="${t.initials} — ${t.name}, ${t.home}">${t.initials}</a>
      <span class="availability">${t.available}</span>
    </div>
    <nav aria-label="${t.nav}">
      <a href="projects.html"${current('projects')}>${t.projects}</a>
      <a href="about.html"${current('about')}>${t.about}</a>
      <a href="#contacts">${t.contact}</a>
    </nav>
    <div class="langs">${languages}</div>
    ${resume}
  </header>`
}

export function footer(t) {
  return `<footer class="footer night" id="contacts">
    <div class="wrap">
      <div class="contact">
        <div class="signoff">
          <h2>${t.talk}</h2>
          <a class="mail" href="mailto:${email}"><span>${email.replace('@','<wbr>@')}</span>${arrow}</a>
        </div>
        <ul class="social">${Object.entries(profiles).map(([label,url]) =>
          `<li><a href="${url}" target="_blank" rel="noopener">${label} ${arrow}</a></li>`).join('')}</ul>
      </div>
      <div class="colophon">
        <span>© 2026 ${t.name}</span>
        <div class="privacy-links">
          <a href="privacy.html">${t.privacy}</a>
          <button type="button" data-consent-open hidden>${t.settings}</button>
        </div>
        <noscript><a class="top-link" href="#top" aria-label="${t.top}">${up}</a></noscript>
      </div>
    </div>
  </footer>`
}

function consent(t, policy) {
  const c = t.consent
  return `<section class="consent" data-consent hidden aria-labelledby="consent-title">
    <div class="wrap">
      <div>
        <h2 id="consent-title" data-on="${c.on}" data-off="${c.off}">${c.title}</h2>
        <p>${c.body}${policy ? '' : ` <a href="privacy.html">${c.details}</a>`}</p>
      </div>
      <div class="consent-actions">
        <button type="button" data-consent-choice="denied" data-revoke="${c.revoke}">${c.deny}</button>
        <button type="button" data-consent-choice="granted" data-keep="${c.keep}">${c.allow}</button>
      </div>
    </div>
  </section>`
}

function imageViewer(photo, v) {
  const [fit,previous,next,error] = photo ? v.photo : v.screen
  const icon = path => `<svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="${path}"/></svg>`
  const control = (style, label, path) =>
    `<button type="button" class="${style}" aria-label="${label}" title="${label}">${icon(path)}</button>`
  const attributes = photo
    ? 'class="lightbox" aria-labelledby="photo-name"'
    : 'class="viewer" aria-labelledby="screen-name" aria-describedby="screen-description"'
  const heading = photo
    ? `<span class="position"></span>
        <div class="screen-caption"><h2 id="photo-name"></h2></div>`
    : `<span class="screen-count"></span>
        <button type="button" class="caption-toggle" aria-controls="screen-description" aria-expanded="false" hidden>${v.description}</button>
        <div class="screen-caption">
          <h2 id="screen-name"></h2>
          <p id="screen-description"></p>
        </div>`
  return `<dialog ${attributes}>
    <div class="viewer-head">
      <div class="viewer-heading" aria-live="polite" aria-atomic="true">
        ${heading}
      </div>
      <form method="dialog"><button class="viewer-close" aria-label="${v.close}" autofocus><span>${v.close}</span>${icon('M5 5l14 14M19 5L5 19')}</button></form>
      <div class="viewer-scale" role="group" aria-label="${v.zoom}">
        ${control('zoom-out',v.out,'M4 12h16')}
        <output aria-label="${v.scale}">1×</output>
        ${control('zoom',v.in,'M4 12h16M12 4v16')}
        ${control('fit',fit,'M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5')}
      </div>
    </div>
    ${control(photo ? 'previous' : 'prev-screen',previous,'M3 12h18M11 4l-8 8 8 8')}
    <div class="viewport" role="region" aria-label="${v.area}">
      ${photo ? '<figure class="viewer-frame"></figure>' : '<div class="viewer-frame"></div>'}
      <div class="${photo ? 'photo-error' : 'screen-error'}" hidden>
        <p role="status">${error}</p>
        <button type="button" class="${photo ? 'retry-photo' : 'retry-screen'}">${v.retry}</button>
      </div>
    </div>
    <p class="viewer-loading" role="status" aria-atomic="true"></p>
    ${control(photo ? 'following' : 'next-screen',next,'M3 12h18M13 4l8 8-8 8')}
  </dialog>`
}

function pageContent({active, body, caseNav = '', photos, viewer, lang, path, filters}) {
  const t = ui[lang]
  // Both error pages resolve from the site root, even for a deeply nested missing URL.
  const error = path === '404.html'
  const alternate = (lang === 'en' ? (error ? '' : '../') : 'en/') + path
  const prefix = viewer ? '../' : error && lang === 'en' ? 'en/' : ''
  const assets = error ? '' : prefix + (lang === 'en' ? '../' : '')
  // All templates use root-relative project paths. Resolve them at build time for file:// and subdirectories.
  return `<a class="skip" href="#main">${t.skip}</a>
  <button class="skip" type="button" data-consent-open hidden>${t.settings}</button>
  ${header(active,lang,alternate,filters)}
  <main id="main">${body}${backToTop(t)}${caseNav}</main>
  ${footer(t)}
  ${consent(t, path === 'privacy.html')}
  ${viewer || photos ? imageViewer(photos,t.viewer) : ''}`
    .replace(/(href|src|data-surface)="(?!#|https?:|mailto:)([^"]+)"/g, (_, attr, url) =>
      `${attr}="${/^(assets|scripts)\//.test(url) || error && url === '404.html' ? assets : prefix}${url}"`)
    .replace(/srcset="([^"]+)"/g, (_, set) => `srcset="${set.replaceAll('assets/', assets+'assets/')}"`)
}

export function layout(options) {
  const {title, description, page, viewer, photos, lang, path, englishFallback} = options
  const error = path === '404.html'
  const assets = error ? '' : (viewer ? '../' : '') + (lang === 'en' ? '../' : '')
  const hasViewer = viewer || photos
  const styles = ['base', page]
  // An empty album still needs its page styles, but has no dialog.
  if (photos !== undefined) styles.push('photos')
  if (hasViewer) styles.push('viewer')
  const head = error ? `<base href="${sitePath}">
  <script>if (location.protocol === 'file:') document.querySelector('base').href = '${lang === 'en' ? '../' : './'}'</script>
  <meta name="robots" content="noindex">
  <title>${title} · ${ui[lang].name}</title>` : metadata({lang, path, title, description})
  // GitHub Pages serves the root 404.html for every language. Keep the second
  // version inert until the path is known, without navigating away from the error.
  const fallback = englishFallback ? `
  <template id="english-error" data-title="${englishFallback.title} · ${ui.en.name}">
    ${pageContent({...englishFallback, lang: 'en', path})}
  </template>` : ''
  return `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  ${head}
  <link rel="stylesheet" href="${assets}assets/fonts/fonts.css">
  ${styles.map(name => `<link rel="stylesheet" href="${assets}styles/${name}.css">`).join('\n  ')}${options.filters ? `
  <noscript><style>${options.filters.map(({id}) =>
    `body:has(#${id}:target) .langs a[href$="#${id}"] { display: grid }`).join('\n')}</style></noscript>` : ''}
  ${error ? '<script defer src="scripts/not-found.js"></script>\n  ' : ''}<script defer src="${assets}scripts/analytics.js"></script>
  <script defer src="${assets}scripts/consent.js"></script>
  <script defer src="${assets}scripts/site.js"></script>${hasViewer ? `\n  <script defer src="${assets}scripts/viewer.js"></script>` : ''}
</head>
<body id="top">
  ${pageContent(options)}${fallback}
</body>
</html>
`
}
