// Optional offline renderer. Only the finished PNGs are needed by the site.
import { chromium } from 'playwright-core'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { dirname } from 'node:path'
import { content, projectsByLanguage, ui } from '../src/locale.mjs'
import { previewPath } from '../src/seo.mjs'

const root = fileURLToPath(new URL('../',import.meta.url))
process.chdir(root)
const css = readFileSync('tools/og.css','utf8')
const photos = content('photos')
const png = name => 'assets/' + name + '.png'
const shot = id => png('media/' + id)
const art = {
  index: [png('dune')],
  privacy: [png('dune')],
  about: [png('portrait')],
  photos: photos.slice(0,2).map(photo=>'assets/photo/' + photo.id + '.webp'),
  projects: [shot('85dd8c'),shot('3c8be0'),png('inspection/sections')],
  inspection: [png('inspection/sections'),png('inspection/checklist')],
  ride: [shot('3c8be0'),shot('486afb')],
  resolution: [shot('c1109f'),shot('f14512')],
  dispatch: [shot('73489b'),shot('68bbfe')],
  map: [shot('1adab5'),shot('d623de')],
  'sweet-tv': [shot('d6d2d1')],
  'in-vino': [shot('21e07b')],
  're-instance': [shot('a446e1'),shot('e4d2ec')]
}

function card(id, lang) {
  const t = ui[lang]
  const project = projectsByLanguage[lang][id]
  const role = lang === 'ru' ? 'Продуктовый дизайнер' : 'Product Designer'
  const heading = {
    index: role, projects: t.all, privacy: t.privacy, about: t.name, photos: t.photos,
    'in-vino': lang === 'en' ? 'In Vino design system' : null
  }[id] || project.title.replaceAll('\n',' ')
  const byline = id === 'about' ? t.about : t.name
  const chips = project ? project.tags.slice(1) : ['#Web','#Mobile','#Smart TV']
  const info = id === 'about' ? role : ['photos','privacy'].includes(id) ? 'metelskaya.design' :
    chips.map(chip=>`<span>${chip}</span>`).join('')
  const brand = ['sweet-tv','re-instance'].includes(id) ? `<p>${project.tags[0].slice(1)}</p>` : ''
  for (const src of art[id]) if (!existsSync(src)) throw Error('Нет файла ' + src)
  return `<!doctype html>
    <html lang="${lang}"><head><meta charset="utf-8">
    <base href="${pathToFileURL(root).href}">
    <link rel="stylesheet" href="assets/fonts/fonts.css"><style>${css}</style></head>
    <body class="${id} ${project ? 'case' : ''}">
      <div class="art">${art[id].map(src=>`<img src="${src}" alt="">`).join('')}</div>
      <div class="byline">${byline}</div>
      <div class="title">${brand}<h1>${heading}</h1></div>
      <div class="info">${info}</div>
    </body></html>`
}

const ids = process.argv.slice(2)
for (const id of ids) if (!Object.hasOwn(art,id)) throw Error('Неизвестная обложка ' + id)
const browser = await chromium.launch(process.env.OG_BROWSER
  ? {executablePath: process.env.OG_BROWSER}
  : {channel: process.platform === 'win32' ? 'msedge' : 'chrome'})
try {
  const page = await browser.newPage({viewport:{width:1200,height:630},deviceScaleFactor:1,offline:true})
  // Start on a local, script-free URL so the template can load file: images and fonts.
  await page.goto(pathToFileURL(root+'tools/og.css').href)
  for (const lang of ['ru','en']) {
    for (const id of ids.length ? ids : Object.keys(art)) {
      const file = previewPath(lang,id)
      await page.setContent(card(id,lang))
      await page.evaluate(async () => {
        await Promise.all([...document.images].map(img=>img.decode()))
        await document.fonts.ready
        for (const el of document.querySelectorAll('.byline, .title, .info')) {
          const box = el.getBoundingClientRect()
          if (box.top < 0 || box.bottom > 630 || box.left < 0 || box.right > 1200 || el.scrollWidth > el.clientWidth + 1)
            throw Error('Не помещается текст: ' + el.textContent)
        }
      })
      const png = await page.screenshot()
      mkdirSync(dirname(file),{recursive:true})
      writeFileSync(file, png)
      console.log(file, Math.round(png.length / 1024) + ' KiB')
    }
  }
} finally {
  await browser.close()
}
