import { test } from 'node:test'
import { fork } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import { readFileSync, statSync } from 'node:fs'
import { dirname, resolve, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import projects from '../src/content/projects.json' with {type:'json'}
import { about } from '../src/pages.mjs'
import { photosPage } from '../src/photos.mjs'
import { photoVersions, srcset } from '../src/previews.mjs'
import { collectPhotos } from './photos.mjs'
import { projectsByLanguage, alternateTag, tagId } from '../src/locale.mjs'

const root = fileURLToPath(new URL('../',import.meta.url))
const read = file => readFileSync(resolve(root,file),'utf8')
const slugs = Object.keys(projects)
const pages = ['index.html','about.html','photos.html','projects.html','privacy.html', ...slugs.map(id=>'cases/'+id+'.html')]
const baseURL = (process.env.SITE_URL || 'https://metelskaya.design').replace(/\/+$/, '') + '/'
const publicURL = path => baseURL + path.replace(/index\.html$/, '')
const normalize = s => s.replaceAll('<br>',' ').replace(/\s+/g,' ').trim()
const links = html => [...html.matchAll(/(?:href|src)="([^"]+)"/g)].map(m=>m[1])

function checkLocal(file, url) {
  if (/^(?:https:|mailto:)/.test(url) || url.startsWith(baseURL)) return
  const path = resolve(root,dirname(file),decodeURIComponent(url.split(/[?#]/)[0]))
  assert.ok(!relative(root,path).startsWith('..'),file+' → '+url)
  const item = statSync(path, {throwIfNoEntry:false})
  assert.ok(item?.isFile() && item.size>0,file+' → '+url)
}

test('Страницы и локальные ссылки', () => {
  for (const file of pages) {
    const html=read(file)
    assert.equal(html.match(/<h1>/g)?.length,1,file)
    assert.match(html,/<title>[^<]+<\/title>/,file)
    assert.doesNotMatch(html.replaceAll(baseURL,''),/figma\.com\/api\/|localhost:|\bundefined\b|\[object Object\]|\$\{/,file)
    for (const url of links(html)) {
      if (url.startsWith('#')) assert.ok(html.includes('id="'+url.slice(1)+'"'),file+' → '+url)
      else checkLocal(file,url)
    }
  }
})

test('Страницы 404 содержат навигацию на нужном языке и исключены из карты сайта', () => {
  const ru = read('404.html')
  const en = read('en/404.html')
  const fallback = ru.match(/<template id="english-error"[^>]*>([\s\S]*?)<\/template>/)[1]
  assert.equal(normalize(fallback), normalize(en.split('<body id="top">')[1].split('</body>')[0]))
  assert.doesNotMatch(read('sitemap.xml'), /\/404\.html/)
  for (const [lang,html,prefix,other] of [['ru',ru.split('<template')[0],'','en/404.html'],['en',en,'en/','404.html']]) {
    assert.ok(html.includes('<html lang="'+lang+'">'))
    assert.ok(html.includes('<base href="'+new URL(baseURL).pathname+'">'))
    assert.match(html, /<meta name="robots" content="noindex">/)
    assert.match(html, /<title>404 — /)
    assert.equal(html.match(/<h1>/g)?.length,1)
    assert.ok(html.includes('class="missing-projects" href="'+prefix+'projects.html"'))
    assert.ok(html.includes('class="missing-home" href="'+prefix+'index.html"'))
    assert.ok(html.includes('hreflang="'+(lang === 'ru' ? 'en' : 'ru')+'" href="'+other+'"'))
    assert.match(html, /type="range" class="cable".+aria-label="[^"]+"/)
    assert.ok(html.includes('data-pause="'+(lang === 'ru' ? 'Остановить канатную дорогу' : 'Pause the cable car')+'"'))
    const artwork = html.match(/<svg class="tramway"[\s\S]*?<\/svg>/)[0]
    assert.equal(artwork.match(/<text [^>]*>4<\/text>/g)?.length,2)
    const [back,front] = [...artwork.matchAll(/class="zero-side"/g)]
    const car = artwork.indexOf('class="lift"')
    assert.ok(back.index < car && car < front.index, 'Кабинка должна проходить сквозь ноль')
    assert.doesNotMatch(html,/assets\/(?:ridge|dunes-)/)
    for (const url of links(html)) {
      if (url.startsWith('#')) assert.ok(html.includes('id="'+url.slice(1)+'"'))
      else if (url !== new URL(baseURL).pathname) checkLocal('404.html',url)
    }
  }
})

test('Локальный сервер сохраняет код 404 для вложенных адресов RU и EN', {timeout: 8000}, async t => {
  const server = fork(resolve(root,'tools/serve.mjs'),[],{silent:true,env:{...process.env,PORT:'0'}})
  t.after(() => server.kill())
  const [address] = await once(server.stdout,'data')
  for (const prefix of ['','en/']) {
    for (const path of ['cases/unknown.html','archive/missing/item?source=bookmark']) {
      const res = await fetch(new URL(prefix+path,address.toString().trim()))
      assert.equal(res.status,404)
      assert.match(res.headers.get('content-type'),/^text\/html/)
      assert.equal(await res.text(),read(prefix+'404.html'))
    }
  }
})

test('Переключатель языка и hreflang связывают соответствующие страницы RU и EN', () => {
  for (const path of pages) {
    const versions = {ru:path, en:'en/'+path}
    for (const [lang,file] of Object.entries(versions)) {
      const html = read(file)
      const other = lang === 'ru' ? 'en' : 'ru'
      const destination = url => resolve(root,dirname(file),url)
      const switcher = html.match(/<div class="langs">(.+?)<\/div>/)?.[1]
      assert.ok(html.includes('<html lang="'+lang+'">'),file)
      assert.ok(switcher.includes('aria-current="true">'+lang.toUpperCase()),file)
      assert.equal(destination(links(switcher)[0]),resolve(root,versions[other]),file)
      for (const [code,url] of Object.entries({...versions,'x-default':path})) {
        const alternate = html.match(new RegExp('<link rel="alternate" hreflang="'+code+'" href="([^"]+)"'))
        assert.equal(alternate[1],publicURL(url),file)
      }
    }
  }
})

test('Канонические адреса, карта сайта и карточки ссылок соответствуют обеим версиям портфолио', () => {
  const urls = new Set()
  const titles = new Set()
  const descriptions = new Set()
  const cards = new Set()
  for (const lang of ['ru','en']) {
    for (const path of pages) {
      const file = (lang === 'ru' ? '' : 'en/') + path
      const head = read(file).split('</head>')[0]
      const canonical = publicURL(file)
      const imageFile = 'assets/og/' + lang + '/' + path.replace(/^cases\//,'').replace('.html','.png')
      const title = head.match(/<title>(.+?)<\/title>/)[1]
      const meta = name => {
        const tags = [...head.matchAll(new RegExp('<meta (?:property|name)="'+name+'" content="([^"]+)">','g'))]
        assert.equal(tags.length,1,file + ' ' + name)
        return tags[0][1]
      }
      assert.equal(head.match(/<link rel="canonical"/g)?.length,1,file)
      assert.ok(head.includes('<link rel="canonical" href="'+canonical+'">'),file)
      assert.equal(meta('og:url'),canonical)
      assert.equal(meta('og:type'),path.startsWith('cases/') ? 'article' : 'website')
      assert.equal(meta('og:locale'),lang === 'ru' ? 'ru_RU' : 'en_US')
      assert.equal(meta('og:locale:alternate'),lang === 'ru' ? 'en_US' : 'ru_RU')
      assert.equal(meta('twitter:card'),'summary_large_image')
      for (const prefix of ['og:','twitter:']) {
        assert.equal(meta(prefix+'title'),title)
        assert.equal(meta(prefix+'description'),meta('description'))
        assert.equal(meta(prefix+'image'),publicURL(imageFile))
        assert.equal(meta(prefix+'image:alt'),meta('og:image:alt'))
      }
      const png = readFileSync(resolve(root,imageFile))
      assert.equal(meta('og:image:type'),'image/png')
      assert.equal(png.toString('ascii',1,4),'PNG')
      for (const [axis,offset,px] of [['width',16,1200],['height',20,630]]) {
        assert.equal(png.readUInt32BE(offset),px,file)
        assert.equal(meta('og:image:'+axis),String(px),file)
      }
      urls.add(canonical)
      titles.add(title)
      descriptions.add(meta('description'))
      cards.add(meta('og:image'))
    }
  }
  for (const set of [urls,titles,descriptions,cards]) assert.equal(set.size,2*pages.length)
  const locs = [...read('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1])
  assert.equal(locs.length,urls.size)
  assert.deepEqual(new Set(locs),urls)
  assert.ok(read('robots.txt').includes('Sitemap: '+publicURL('sitemap.xml')))
})

test('В английской версии переведены подписи, подключены общие ресурсы и английское резюме', () => {
  for (const path of pages) {
    const file = 'en/'+path
    const html = read(file)
    assert.doesNotMatch(html.replaceAll('aria-label="На русском"',''), /[а-яё]|\bundefined\b|\$\{/i,file)
    if (path === 'index.html') assert.ok(html.includes('<title>Ekaterina Metelskaya — Product Designer</title>'))
    else assert.match(html, /<title>.+ · Ekaterina Metelskaya<\/title>/,file)
    assert.match(html, /href="(?:\.\.\/)+assets\/cv-en\.pdf"[^>]*>CV /,file)
    assert.equal(html.match(/<h1>/g)?.length,1,file)
    for (const url of links(html)) {
      if (url.startsWith('#')) assert.ok(html.includes('id="'+url.slice(1)+'"'),file)
      else checkLocal(file,url)
    }
    for (const [,set] of html.matchAll(/srcset="([^"]+)"/g)) {
      for (const candidate of set.split(', ')) checkLocal(file,candidate.split(' ')[0])
    }
    const images = text => [...text.matchAll(/<img src="(?:\.\.\/)*(assets\/[^"]+)"/g)].map(m=>m[1])
    assert.deepEqual(images(html),images(read(path)),file)
    assert.equal(html.match(/data-caption="/g)?.length,read(path).match(/data-caption="/g)?.length,file)
    if (path.startsWith('cases/')) {
      assert.match(html,/aria-label="Next screen"/)
      assert.match(html,/class="next text-link" href="\.\.\/cases\//)
    }
  }
  assert.match(read('en/index.html'),/data-surface="\.\.\/assets\/dune-surface.webp"/)
  assert.match(read('en/index.html'),/src="\.\.\/scripts\/sand.js"/)
})

test('Оба языка сохраняют порядок кейсов, ссылку на плагин и состав подборки по тегу', () => {
  const en = projectsByLanguage.en
  assert.deepEqual(Object.keys(en).sort(),[...slugs].sort())
  for (const slug of slugs) {
    assert.equal(en[slug].next,projects[slug].next)
    assert.equal(en[slug].pluginUrl,projects[slug].pluginUrl)
    const translate = (tag,lang) => alternateTag(tag,lang) || tag
    assert.deepEqual(en[slug].tags,projects[slug].tags.map(tag=>translate(tag,'ru')))
    assert.deepEqual(projects[slug].tags,en[slug].tags.map(tag=>translate(tag,'en')))
    const html = read('en/cases/'+slug+'.html')
    assert.ok(html.includes('href="../cases/'+en[slug].next+'.html"'))
    assert.ok(read('en/projects.html').includes('href="cases/'+slug+'.html"'))
    for (const tag of en[slug].tags) {
      assert.ok(html.includes('href="../projects.html?tag='+encodeURIComponent(tag.slice(1))+'"'))
    }
  }
})

test('Обложки и портрет имеют локальные превью', () => {
  for (const file of ['index.html','projects.html','about.html']) {
    const html = read(file)
    const previews = [...html.matchAll(/<img src="assets\/(?!dune\.png)([^"]+\.png)"[^>]*>/g)]
    assert.ok(previews.length > 0, file)
    for (const [image] of previews) {
      const candidates = image.match(/ srcset="([^"]+)"/)?.[1].split(', ')
      assert.ok(candidates?.length >= 2 && image.includes(' sizes="'), image)
      for (const candidate of candidates) {
        assert.match(candidate,/^assets\/previews\/[\w-]+\.webp \d+w$/)
        checkLocal(file,candidate.split(' ')[0])
      }
    }
  }
})

test('Все кейсы используют адаптивные превью и сохраняют ссылки на оригинальные PNG', () => {
  for (const slug of slugs) {
    const file = 'cases/'+slug+'.html'
    const page = read(file)
    const screens = [...page.matchAll(/<a class="screen [^"]*" href="([^"]+)"[^>]*>\s*(<img [^>]+>)/g)]
    assert.ok(screens.length > 0, slug)
    assert.equal(screens.length, page.match(/<img /g).length, slug)
    for (const [,href,image] of screens) {
      assert.match(href, /^\.\.\/assets\/.+\.png$/)
      assert.ok(image.includes(`src="${href}"`) && image.includes(' sizes="'), image)
      const candidates = image.match(/ srcset="([^"]+)"/)?.[1].split(', ')
      assert.ok(candidates?.length >= 2, image)
      let last = 0, lastBytes = 0
      const original = readFileSync(resolve(root,dirname(file),href))
      for (const candidate of candidates) {
        const [url,size] = candidate.split(' ')
        assert.match(url,/^\.\.\/assets\/previews\/[\w-]+\.webp$/)
        assert.match(size,/^\d+w$/)
        const width = parseInt(size,10)
        assert.ok(width > last && width <= original.readUInt32BE(16),candidate)
        last = width
        checkLocal(file,url)
        const preview = readFileSync(resolve(root,dirname(file),url))
        assert.equal(preview.toString('ascii',8,12),'WEBP')
        assert.ok(preview.length > lastBytes, url)
        assert.ok(preview.length < original.length, url)
        lastBytes = preview.length
      }
      assert.equal(last, original.readUInt32BE(16), href)
    }
  }
})

test('Статус загрузки фото и макетов расположен вне занятой области просмотра', () => {
  for (const file of pages) {
    const html = read(file)
    if (!html.includes('<dialog')) continue
    assert.match(html, /<div class="viewport"[^>]*>[\s\S]*?<\/div>\s*<\/div>\s*<p class="viewer-loading" role="status" aria-atomic="true"><\/p>/, file)
  }
})

test('Локальные шрифты и графика в CSS', () => {
  for (const file of ['styles/base.css','styles/grid.css','styles/case.css','styles/portfolio.css','styles/photos.css','styles/viewer.css','styles/privacy.css','styles/not-found.css','assets/fonts/fonts.css']) {
    for (const [,url] of read(file).matchAll(/url\(["']?([^"')]+)["']?\)/g)) checkLocal(file,url)
  }
})

test('Обложки и дюна используют адаптивные версии с одинаковыми размерами слотов', () => {
  for (const file of ['index.html','projects.html']) {
    const html = read(file)
    const pictures = [...html.matchAll(/<picture>([\s\S]*?)<\/picture>/g)]
    assert.equal(pictures.length,html.match(/<img /g).length)
    for (const [,picture] of pictures) {
      const [,path,nativeWidth] = picture.match(/<img src="assets\/(.+?)\.png" width="(\d+)"/)
      const sets = [...picture.matchAll(/srcset="([^"]+)" sizes="([^"]+)"/g)]
      assert.equal(sets.length,picture.includes('type="image/avif"') ? 2 : 1)
      assert.equal(picture.includes('loading="lazy"'),path !== 'dune')
      for (const [i,[,list,sizes]] of sets.entries()) {
        assert.equal(sizes,sets[0][2])
        assert.equal(sizes.startsWith('auto,'),path !== 'dune')
        const format = i === sets.length-1 ? 'webp' : 'avif'
        let last = 0
        for (const candidate of list.split(', ')) {
          const [url,descriptor] = candidate.split(' ')
          const width = parseInt(descriptor,10)
          assert.ok(width > last && width <= +nativeWidth,candidate)
          assert.equal(url,`assets/previews/${path.replaceAll('/','-')}-${width}.${format}`)
          checkLocal(file,url)
          last = width
        }
      }
    }
  }
})

test('Дюна остаётся видимой без анимации, а текстура загружается отдельно по HTTP и с диска', () => {
  const home = read('index.html')
  assert.match(home, /<img src="assets\/dune\.png"/)
  assert.match(home, /<script defer src="scripts\/sand\.js"><\/script>/)
  assert.match(home, /data-surface="assets\/dune-surface\.webp"/)
  assert.doesNotMatch(home, /base64,/)
  const texture = read('scripts/dune-surface.js').match(/data:image\/webp;base64,([^"]+)"/)
  assert.ok(texture)
  const original = readFileSync(resolve(root,'src/dune-surface.webp'))
  assert.deepEqual(Buffer.from(texture[1], 'base64'), original)
  assert.deepEqual(readFileSync(resolve(root,'assets/dune-surface.webp')),original)
})

test('Все экраны кейсов доступны локально в заданном порядке', () => {
  for (const slug of slugs) {
    const html=read('cases/'+slug+'.html')
    const data=JSON.parse(read('src/content/'+slug+'.json'))
    const actual=[...html.matchAll(/<img src="[^"]+" alt="([^"]+)" width="(\d+)" height="(\d+)"/g)]
    if (slug === 'inspection') {
      assert.equal(actual.length,15)
    } else {
      const source=[...data.cover.images,...data.sections.flatMap(section=>section.content)]
      const screens=source.filter(item=>item?.src)
      assert.deepEqual(actual.map(m=>m[1]),screens.map(item=>item.alt),slug)
      assert.equal(html.match(/<section class="band /g)?.length, data.sections.length+1, slug)
    }
    for (const [,alt,width,height] of actual) assert.ok(+width>0 && +height>0,alt)
  }
})

test('Инициалы и статус в общей шапке, направления работы на главной', () => {
  for (const file of pages) {
    const header = read(file).match(/<header class="header wrap">([\s\S]*?)<\/header>/)?.[1]
    assert.match(header, /<a class="brand" href="(?:\.\.\/)?index\.html"[^>]*>Е\.М\.<\/a>/, file)
    assert.ok(normalize(header).includes('Открыта к предложениям'), file)
    assert.match(header,/href="(?:\.\.\/)?assets\/cv\.pdf"[^>]*>Резюме\s*<svg/,file)
    assert.match(header,/href="https:\/\/[^"]+\.hh\.ru\/resume\/[^"]+"[^>]*>Резюме\s*<svg/,file)
  }
  const hero = read('index.html').match(/<section class="hero">([\s\S]*?)<\/section>/)?.[1]
  const pitch = hero.match(/<p class="pitch">(.+?)<\/p>/)?.[1]
  assert.equal(normalize(pitch.replace(/<\/?span>/g,'')), 'Веду дизайн продукта от первых интервью до запуска.')
  const copy = normalize(hero.replace(/<\/?(?:span|li)>/g,''))
  assert.ok(copy.includes('Прежде чем что-то менять, стараюсь понять, какую задачу мы решаем, что мешает пользователям и как мы поймём, что стало лучше.'))
  assert.ok(copy.includes('Дизайн Исследования Системы Продукт'))
  assert.doesNotMatch(copy, /8\+ лет в дизайне|Метрики|Начинаю с анализа/)
  assert.deepEqual(links(hero).filter(url=>url.includes('?tag=')),[
    'projects.html?tag=Web','projects.html?tag=Mobile','projects.html?tag=Smart%20TV'
  ])
})

test('На всех страницах одинаковые контакты без иллюстрации и рабочая ссылка наверх', () => {
  const footers = new Set()
  for (const file of pages) {
    const html = read(file)
    const matches = [...html.matchAll(/<footer class="footer night" id="contacts">([\s\S]*?)<\/footer>/g)]
    assert.equal(matches.length, 1, file)
    const footer = matches[0][1]
    footers.add(footer.replace('href="../privacy.html"', 'href="privacy.html"'))
    assert.match(footer, /<h2>Обсудим\?<\/h2>/, file)
    assert.match(footer, /<noscript><a class="top-link" href="#top" aria-label="Вернуться наверх">.*<\/a><\/noscript>/, file)
    assert.doesNotMatch(footer, /<img\b|<canvas\b|class="ribbon"/, file)
    assert.deepEqual(links(footer).map(url => url.startsWith('https:') ? new URL(url).hostname : url),
      ['mailto:metelskaya.ek@gmail.com','t.me','www.linkedin.com','novosibirsk.hh.ru',file.startsWith('cases/') ? '../privacy.html' : 'privacy.html','#top'], file)
    assert.match(footer, /<button type="button" data-consent-open hidden>/)
    assert.match(html, /<body id="top">/, file)
  }
  assert.equal(footers.size, 1)
})

test('На каждой странице есть одна и та же стрелка «Наверх» без видимой подписи', () => {
  const controls = new Set()
  for (const file of pages) {
    const html = read(file)
    const isCase = file.startsWith('cases/')
    const buttons = html.match(/<button class="back-to-top"[^>]*>[\s\S]*?<\/button>/g) || []
    assert.equal(buttons.length, 1, file)
    const [button] = buttons
    controls.add(button)
    assert.match(button, /aria-label="Вернуться наверх"/, file)
    assert.match(button, /\bhidden\b/, file)
    assert.match(button, /<svg\b/, file)
    assert.equal(button.replace(/<[^>]*>/g, '').trim(), '', file)
    const end = isCase ? '<nav class="story case-nav"' : '</main>'
    assert.ok(html.indexOf(button) < html.indexOf(end), file)
  }
  assert.equal(controls.size, 1)
})

test('На всех страницах выбор аналитики доступен без прямой загрузки внешних счётчиков', () => {
  for (const prefix of ['', 'en/']) {
    for (const path of pages) {
      const file = prefix + path
      const html = read(file)
      const scripts = [...html.matchAll(/<script [^>]*src="([^"]+)"/g)].map(m => m[1])
      assert.deepEqual(scripts.slice(0,2).map(src=>src.split('/').pop()), ['analytics.js','consent.js'], file)
      assert.doesNotMatch(html, /googletagmanager\.com|mc\.yandex\./, file)
      assert.match(html, /data-consent hidden aria-labelledby="consent-title"/, file)
      assert.match(html, /<a class="skip" href="#main">[^<]+<\/a>\s*<button class="skip" type="button" data-consent-open hidden>[^<]+<\/button>\s*<header/, file)
      for (const value of ['denied','granted']) {
        assert.equal(html.split('data-consent-choice="'+value+'"').length, 2, file)
      }
      assert.match(html, /<footer[\s\S]*data-consent-open[\s\S]*<\/footer>/, file)
      const policyLinks = links(html).filter(url=>url.endsWith('privacy.html') && !url.startsWith('http'))
      const local = policyLinks.filter(url=>resolve(root,dirname(file),url)===resolve(root,prefix+'privacy.html'))
      assert.equal(local.length, path === 'privacy.html' ? 1 : 2, file)
    }
  }
})

test('Просмотр экранов во всех кейсах и прямые ссылки без JavaScript', () => {
  for (const slug of slugs) {
    const html = read('cases/'+slug+'.html')
    const viewer = html.match(/<dialog class="viewer" aria-labelledby="([^"]+)" aria-describedby="([^"]+)">([\s\S]*?)<\/dialog>/)
    assert.ok(viewer && viewer[3].includes(`id="${viewer[1]}"`), slug)
    assert.ok(viewer[3].includes(`id="${viewer[2]}"`), slug)
    assert.ok(viewer[3].includes(`aria-controls="${viewer[2]}"`), slug)
    assert.match(viewer[3], /class="screen-error" hidden>\s*<p role="status">[^<]+<\/p>\s*<button type="button" class="retry-screen">Загрузить ещё раз<\/button>/, slug)
    assert.ok(html.includes('src="../scripts/viewer.js"'), slug)
    assert.ok(html.includes('href="../styles/viewer.css"'), slug)
    assert.match(viewer[3], /<form method="dialog">/, slug)
    const captions = [...html.matchAll(/data-caption="([^"]+)"/g)].map(m => normalize(m[1]))
    assert.equal(captions.length, html.match(/<img /g).length, slug)
    assert.ok(captions.every(Boolean), slug)
    assert.equal(new Set(captions).size, captions.length, slug)
    const screens = [...html.matchAll(/<a class="screen [^"]*" href="([^"]+)"[^>]*aria-haspopup="dialog">\s*<img src="([^"]+)"/g)]
    assert.equal(screens.length, html.match(/<img /g).length, slug)
    for (const [,href,src] of screens) assert.equal(href,src,slug)
  }
})

test('Re:Instance открывается в Figma Community с обложки, из заключения и из личных проектов', () => {
  const url = projects['re-instance'].pluginUrl
  assert.equal(url, 'https://www.figma.com/community/plugin/1692874724505786423/re-instance')
  const sections = read('cases/re-instance.html').split('</article>')[0].split('</section>')
  const personal = read('about.html')
  for (const section of [sections[0], sections.at(-2), personal]) {
    assert.deepEqual(links(section).filter(link => link === url), [url])
    assert.ok(section.includes(`href="${url}" target="_blank" rel="noopener"`))
    assert.match(section, /class="plugin-link"[^>]*>Открыть в\sFigma Community/)
  }
  assert.ok(personal.includes('href="cases/re-instance.html"'))
})

test('Сайт не публикует браузерное демо Re:Instance', () => {
  for (const file of ['re-instance-playground.html','assets/re-instance/playground.html']) {
    assert.equal(statSync(resolve(root,file), {throwIfNoEntry:false}), undefined, file)
  }
  for (const file of pages) {
    assert.doesNotMatch(read(file), /re-instance-playground|re-instance\/playground|Открыть демо|демофайле Field|#demo\b/i, file)
  }
})

test('Все снимки попадают в галерею ровно один раз, первые пять — в раздел «Обо мне»', () => {
  const items = JSON.parse(read('src/content/photos.json'))
  const hrefs = html => [...html.matchAll(/class="photo" href="assets\/photo\/([0-9a-f]+)\.webp"/g)].map(m=>m[1])
  const ids = items.map(item=>item.id)
  assert.equal(new Set(ids).size,items.length)
  assert.deepEqual(hrefs(read('photos.html')),ids)
  assert.deepEqual(hrefs(read('about.html')),ids.slice(0,5))
  assert.equal(read('about.html').includes('href="photos.html"'),ids.length>0)
  const folder = resolve(root,'photos')
  if (statSync(folder,{throwIfNoEntry:false})) {
    assert.deepEqual(collectPhotos(folder).map(item=>item.id),ids)
  }
  for (const item of items) {
    assert.ok(item.width>0 && item.height>0)
    for (const suffix of ['.webp','-small.webp']) {
      const bytes = readFileSync(resolve(root,'assets/photo/'+item.id+suffix))
      assert.equal(bytes.toString('ascii',8,12),'WEBP')
    }
  }
})

test('На обеих страницах фотографии загружаются по размеру ячейки, полная версия остаётся в ссылке', () => {
  const items = JSON.parse(read('src/content/photos.json'))
  for (const page of ['about.html','photos.html']) {
    const pictures = [...read(page).matchAll(/<a class="photo" href="([^"]+)"[^>]*>\s*<picture>([\s\S]*?)<\/picture>/g)]
    assert.equal(pictures.length,page === 'about.html' ? Math.min(items.length,5) : items.length)
    for (const [index,[,full,picture]] of pictures.entries()) {
      const item = items[index]
      assert.equal(full,'assets/photo/'+item.id+'.webp')
      assert.ok(!picture.includes(full))
      assert.ok(picture.includes(`width="${item.width}" height="${item.height}"`))
      const eager = page === 'photos.html' && index < 2
      assert.ok(picture.includes(eager ? 'loading="eager"' : 'loading="lazy"'))
      const {webp,avif} = photoVersions(item)
      assert.ok(webp.length >= 1 && webp.at(-1).file.endsWith('-small.webp'))
      assert.ok(picture.includes(`srcset="${srcset(webp)}" sizes="`))
      if (avif.length) assert.ok(picture.includes(`type="image/avif" srcset="${srcset(avif)}" sizes="`))
      for (const files of [webp,avif]) {
        let previous = 0
        for (const {width,file} of files) {
          assert.ok(width > previous && width <= Math.min(800,item.width),file)
          checkLocal(page,file)
          previous = width
        }
      }
    }
  }
  const head = read('about.html').match(/<section class="about-head">([\s\S]*?)<\/section>/)[1]
  assert.match(head,/<picture>[\s\S]*?<img [^>]*fetchpriority="high"/)
  for (const [,file] of head.matchAll(/(assets\/previews\/portrait-\d+\.avif) \d+w/g)) checkLocal('about.html',file)
})

test('«Все фото» и «Обо мне» открывают полные снимки с навигацией и масштабом', () => {
  const items = [{id:'test',width:1280,height:960,title:'Трясогузка'}]
  for (const render of [photosPage, about]) {
    const html = render(items)
    assert.match(html, /href="assets\/photo\/test\.webp"[^>]*aria-haspopup="dialog"[^>]*>\s*<picture>\s*<img src="assets\/photo\/test-small\.webp"/)
    assert.ok(html.includes('href="styles/viewer.css"') && html.includes('src="scripts/viewer.js"'))
    const dialog = html.match(/<dialog class="lightbox" aria-labelledby="([^"]+)">([\s\S]*?)<\/dialog>/)
    assert.ok(dialog && dialog[2].includes('id="' + dialog[1] + '"'))
    for (const label of ['Предыдущее фото','Следующее фото','Увеличить масштаб','Уменьшить масштаб','Показать фото целиком','Закрыть']) {
      assert.ok(dialog[2].includes('aria-label="' + label + '"'), label)
    }
    assert.doesNotMatch(render([]), /<dialog|scripts\/viewer\.js/)
  }
  assert.ok(photosPage([]).includes('href="styles/photos.css"'))
})

test('Пустая галерея, одиночные фото, несколько рядов и подписи со спецсимволами', () => {
  for (const count of [0,1,2,3,4,5,6,25]) {
    const items=Array.from({length:count},(_,i)=>({
      id:String(i),width:[400,1600,3200][i%3],height:1000,title:'Лето & "Зима" <снимок>'
    }))
    const gallery=photosPage(items)
    const selection=about(items)
    assert.equal((gallery.match(/class="photo"/g)||[]).length,count)
    assert.equal((selection.match(/class="photo"/g)||[]).length,Math.min(count,5))
    assert.equal(selection.includes('id="photography"'),count>0)
    assert.equal(gallery.includes('class="lightbox"'),count>0)
    assert.equal(gallery.includes('class="retry-photo"'),count>0)
    assert.equal(selection.includes('Открыть галерею'),count>0 && count<=5)
    assert.doesNotMatch(gallery,/<снимок>|undefined|NaN/)
    if(count) assert.match(gallery,/Лето &amp; &quot;Зима&quot; &lt;снимок&gt;/)
  }
})

test('Каждый проект представлен один раз в каталоге. Все теги ведут к проектам', () => {
  const cards = [...read('projects.html').matchAll(/data-project="([^"]+)"/g)].map(m=>m[1])
  assert.deepEqual(cards.sort(),[...slugs].sort())
  const tags = new Set(Object.values(projects).flatMap(p=>p.tags))
  for (const file of pages) {
    for (const url of links(read(file)).filter(url=>url.includes('?tag='))) {
      assert.ok(tags.has('#'+decodeURIComponent(url.split('?tag=')[1])),file+' → '+url)
    }
  }
})

test('Без JavaScript каждый тег открывает те же кейсы и сохраняет подборку при смене языка', () => {
  for (const [lang, data] of Object.entries(projectsByLanguage)) {
    const prefix = lang === 'ru' ? '' : 'en/'
    const alternate = lang === 'ru' ? 'en/' : '../'
    const html = read(prefix+'projects.html')
    const tags = new Set(Object.values(data).flatMap(project => project.tags))
    const results = [...html.matchAll(/<section class="tag-results" id="([^"]+)">([\s\S]*?)<\/section>/g)]
    const index = new Map(results.map(([,id,body]) => [id,body]))
    assert.equal(index.size, tags.size)
    assert.equal(results.length, tags.size)
    for (const tag of tags) {
      const id = tagId(tag,lang)
      assert.match(id, /^tag-[a-z0-9-]+$/)
      assert.ok(html.includes(`href="${alternate}projects.html#${id}"`), tag)
      const body = index.get(id)
      assert.ok(body.includes(`<p>${tag}</p><a href="projects.html">`), tag)
      const expected = slugs.filter(slug => data[slug].tags.includes(tag))
      const cases = links(body).filter(url => url.startsWith('cases/'))
      assert.deepEqual(cases.sort(), expected.map(slug => 'cases/'+slug+'.html').sort())
      for (const slug of expected) {
        assert.ok(read(prefix+'cases/'+slug+'.html').includes(`<noscript><a href="../projects.html#${id}"`), tag)
      }
    }
  }
})

test('Полный цикл переходов, совпадение заголовков и подписей к экранам', () => {
  const seen=new Set()
  let id=slugs[0]
  while(!seen.has(id)) {
    seen.add(id)
    const project=projects[id]
    const html=read('cases/'+id+'.html')
    const heading=html.match(/<h1>(.*?)<\/h1>/s)[1]
    assert.equal(normalize(heading),normalize(project.title))
    assert.ok(html.includes('class="next text-link" href="../cases/'+project.next+'.html"'))
    const screens=[...html.matchAll(/<a class="screen [^"]+" href="([^"]+)"[^>]*>\s*<img src="([^"]+)" alt="([^"]*)"/g)]
    assert.ok(screens.length>0,id)
    assert.equal(screens.length,html.match(/<img /g).length,id)
    for (const [,href,src,alt] of screens) {
      assert.equal(href,src)
      assert.ok(alt.trim(),src)
    }
    id=project.next
  }
  assert.equal(id,slugs[0])
  assert.equal(seen.size,slugs.length)
})
