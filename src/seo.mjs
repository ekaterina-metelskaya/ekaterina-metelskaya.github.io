import { content, ui } from './locale.mjs'

const base = new URL((process.env.SITE_URL || 'https://metelskaya.design').replace(/\/+$/, '') + '/')
if (!['https:', 'http:'].includes(base.protocol) || base.search || base.hash || base.username || base.password) {
  throw Error('SITE_URL должен быть адресом сайта без параметров, фрагмента и авторизации')
}
const copy = {ru: content('seo'), en: content('seo','en')}
const locales = {ru: 'ru_RU', en: 'en_US'}
const escape = value => value.replaceAll('&','&amp;').replaceAll('"','&quot;')
  .replaceAll('<','&lt;').replaceAll('>','&gt;')
const plain = value => value.replace(/\s+/g,' ').trim()
const url = path => new URL(path.replace(/(^|\/)index\.html$/, '$1'), base).href
export const sitePath = base.pathname
export const previewPath = (lang, id) => `assets/og/${lang}/${id}.png`

export function metadata({lang, path, title, description}) {
  const id = path.replace(/^cases\//,'').replace(/\.html$/,'')
  const data = copy[lang][id]
  const site = ui[lang].name
  const role = lang === 'ru' ? title.toLowerCase() : title
  const name = plain(id === 'index' ? `${site} — ${role}` : `${data.title || title} · ${site}`)
  const summary = plain(data.description || description)
  const versions = {ru: url(path), en: url('en/' + path)}
  const canonical = versions[lang]
  const image = url(previewPath(lang, id))
  const og = {
    type: path.startsWith('cases/') ? 'article' : 'website',
    site_name: site, locale: locales[lang], 'locale:alternate': locales[lang === 'ru' ? 'en' : 'ru'],
    title: name, description: summary, url: canonical,
    image, 'image:type': 'image/png', 'image:width': '1200', 'image:height': '630', 'image:alt': data.alt
  }
  const twitter = {card: 'summary_large_image', title: name, description: summary, image, 'image:alt': data.alt}
  return [
    `<title>${escape(name)}</title>`,
    `<meta name="description" content="${escape(summary)}">`,
    `<link rel="canonical" href="${escape(canonical)}">`,
    ...Object.entries({...versions, 'x-default':versions.ru}).map(([code, href]) =>
      `<link rel="alternate" hreflang="${code}" href="${escape(href)}">`),
    ...Object.entries(og).map(([key,value]) => `<meta property="og:${key}" content="${escape(value)}">`),
    ...Object.entries(twitter).map(([key,value]) => `<meta name="twitter:${key}" content="${escape(value)}">`)
  ].join('\n  ')
}

export function sitemap(paths) {
  const entries = paths.map(path => `  <url><loc>${escape(url(path))}</loc></url>`)
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.join('\n')}
</urlset>
`
}

export const robots = `User-agent: *
Allow: /

Sitemap: ${url('sitemap.xml')}
`
