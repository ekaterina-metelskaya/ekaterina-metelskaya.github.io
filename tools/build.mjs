import { writeFileSync, mkdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { content, projectsByLanguage } from '../src/locale.mjs'
import { home, catalogPage, about } from '../src/pages.mjs'
import { casePage } from '../src/cases.mjs'
import { syncPhotos } from './photos.mjs'
import { photosPage } from '../src/photos.mjs'
import { privacyPage } from '../src/privacy.mjs'
import { notFoundPage } from '../src/not-found.mjs'
import { robots, sitemap } from '../src/seo.mjs'

process.chdir(fileURLToPath(new URL('../', import.meta.url)))
const projects = projectsByLanguage.ru
const photos = syncPhotos(process.cwd())
// Browsers block file:// images as WebGL textures. Only local previews need the data URL.
const surface = readFileSync('src/dune-surface.webp')
writeFileSync('assets/dune-surface.webp',surface)
writeFileSync('scripts/dune-surface.js',`document.currentScript.dataset.surface = "data:image/webp;base64,${surface.toString('base64')}"\n`)
const pages = {}
const captions = content('photos','en')
for (const lang of ['ru', 'en']) {
  const dir = lang === 'en' ? 'en/' : ''
  const album = lang === 'ru' ? photos : photos.map((photo,i) => ({
    ...photo, title: captions[photo.id] || 'Photo ' + (i+1)
  }))
  pages[dir+'index.html'] = home(lang)
  pages[dir+'projects.html'] = catalogPage(lang)
  pages[dir+'about.html'] = about(album,lang)
  pages[dir+'photos.html'] = photosPage(album,lang)
  pages[dir+'privacy.html'] = privacyPage(lang)
  for (const slug of Object.keys(projects)) pages[dir+'cases/'+slug+'.html'] = casePage(slug,lang)
  mkdirSync(dir+'cases',{recursive:true})
}
// Error documents are served under missing URLs and must stay outside the sitemap.
const indexable = Object.keys(pages)
pages['404.html'] = notFoundPage('ru')
pages['en/404.html'] = notFoundPage('en')
for (const [path,html] of Object.entries(pages)) {
  if (/\bundefined\b|\[object Object\]|@\{/.test(html)) throw Error('Ошибка шаблона ' + path)
  writeFileSync(path,html)
}
writeFileSync('sitemap.xml', sitemap(indexable))
writeFileSync('robots.txt', robots)
console.log('Собрано страниц — ' + Object.keys(pages).length)
console.log('Фотографий в галерее — ' + photos.length)
