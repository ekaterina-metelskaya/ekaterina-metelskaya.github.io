import { existsSync, readFileSync } from 'node:fs'
import { layout, tags, pluginLink, right } from './layout.mjs'
import { photoSelection } from './photos.mjs'
import { avifSource, coverVersions, portraitAvif, previewVersions, srcset } from './previews.mjs'
import { content, ui, projectsByLanguage, tagId } from './locale.mjs'

const covers = {
  inspection: ['inspection/lighting', 'inspection/saved'],
  dispatch: ['media/cd981e'],
  ride: ['media/3c8be0', 'media/486afb', 'media/85482d'],
  resolution: ['media/c1109f'],
  map: ['team', 'map'],
  'sweet-tv': ['media/a1db0e'],
  're-instance': ['media/748fd9'],
  'in-vino': ['media/ca1539']
}
const featured = [['inspection','ride'],['sweet-tv'],['re-instance','map']]
const catalog = [['inspection','ride'],['resolution','map'],['sweet-tv'],['re-instance','in-vino']]
const toCase = slug => 'cases/' + slug + '.html'
const personalImages = {'re-instance':'media/9565cf', 'in-vino':'media/ca1539'}
export const coverSources = ['dune',...new Set(Object.values(covers).flat())]
export const previewSources = [...new Set([...Object.values(personalImages), 'portrait'])]

function preview(path, sizes) {
  const {width,height,files} = previewVersions(path)
  return `src="assets/${path}.png" width="${width}" height="${height}" srcset="${srcset(files)}" sizes="${sizes}"`
}

function coverPicture(path, sizes, priority = false) {
  const {width,height,webp,avif} = coverVersions(path)
  const available = avif.filter(({file})=>existsSync(new URL('../'+file, import.meta.url)))
  // Let the browser size the card after any catalogue filter has been applied.
  const loading = path === 'dune' ? '' : ' loading="lazy"'
  return `<picture>
    ${avifSource(available,sizes)}
    <img src="assets/${path}.png" width="${width}" height="${height}" alt="" srcset="${srcset(webp)}" sizes="${sizes}"${loading}${priority ? ' fetchpriority="high"' : ''}>
  </picture>`
}

// Fallback for browsers without sizes="auto". Each phone occupies a fraction of its card.
const imageShares = {inspection:[.6744,.1923],map:[.2051,.6615],ride:[.26,.26,.26],resolution:[.872],dispatch:[.9184]}
function cardSizes(slug, index) {
  const share = imageShares[slug]?.[index] ?? 1
  const narrow = ['ride','resolution','re-instance'].includes(slug)
  const breakpoint = slug === 'dispatch' ? 735 : 671
  return `auto, (max-width: ${breakpoint}px) ${Math.ceil(92*share)}vw, calc(min(${narrow ? '46vw, 530px' : '55vw, 808px'}) * ${share})`
}

function visual(slug, personal = false) {
  const content = personal
    ? `<img ${preview(personalImages[slug],'auto, (max-width: 767px) 94vw, (min-width: 1440px) 808px, 648px')} alt="" loading="lazy">`
    : covers[slug].map((path,i)=>coverPicture(path,cardSizes(slug,i),slug==='dispatch')).join('')
  return `<div class="art ${slug}" aria-hidden="true">${content}</div>`
}

function caption(slug, lang, personal) {
  const projects = projectsByLanguage[lang]
  let { title, tags: topics, description } = projects[slug]
  if (personal) {
    title = topics[0].slice(1)
    topics = topics.slice(1)
    description = content('about',lang).personal[slug === 're-instance' ? 0 : 1]
  }
  const copy = `<p>${description}</p>`
  return `<div class="caption">
    <h2><a href="${toCase(slug)}"><span class="title">${title}</span>${right}</a></h2>
    ${tags(topics,lang)}
    ${personal ? `<div>${copy}${pluginLink(projects[slug],lang)}</div>` : copy}
  </div>`
}

function card(slug, lang, personal = false) {
  return `<article class="card" data-project="${slug}">${visual(slug,personal)}${caption(slug,lang,personal)}</article>`
}
function grid(rows,lang) {
  return `<div class="gallery">${rows.map(row =>
    `<div class="row ${row.length === 1 ? 'cinema' : row[1] === 'ride' ? 'wide-first' : 'wide-last'}">${row.map(slug => card(slug,lang)).join('')}</div>`).join('')}</div>`
}

export function home(lang = 'ru') {
  const en = lang === 'en'
  const spans = lines => lines.map(line=>`<span>${line}</span>`).join(' ')
  const pitch = en
    ? ['I lead design from the first', 'user interview to launch.']
    : ['Веду дизайн продукта', 'от первых интервью до запуска.']
  const speciality = en
    ? ['I ask people to walk me through', 'a task. What gets in their way?', 'How will we know if a change', 'actually makes it easier?']
    : ['Прежде чем что-то менять, стараюсь', 'понять, какую задачу мы решаем,', 'что мешает пользователям', 'и как мы поймём, что стало лучше.']
  const areas = en ? ['Design','Research','Systems','Product'] : ['Дизайн','Исследования','Системы','Продукт']
  // Leave 20% headroom for the grain when the browser resamples the still image.
  const duneSizes = '(max-width: 735px) 110vw, min(88vw, 1042px)'
  return layout({
    lang, path: 'index.html', page: 'portfolio',
    title: en ? 'Product Designer' : 'Продуктовый дизайнер',
    description: en ? 'I design enterprise software and streaming apps for the web, mobile devices, and smart TVs.' : 'Проектирую корпоративные сервисы и приложения для онлайн-кинотеатров',
    body: `<section class="hero">
      <h1>${en ? 'Product<br>Designer' : 'Продуктовый<br>дизайнер'}</h1>
      <div class="hero-intro">
        <p class="pitch">${spans(pitch)}</p>
        ${tags(['#Web','#Mobile','#Smart TV'],lang)}
      </div>
      <p class="speciality">${spans(speciality)}</p>
      <div class="dune" aria-hidden="true">
        ${coverPicture('dune',duneSizes,true)}
        <canvas width="656" height="555" data-surface="assets/dune-surface.webp"></canvas>
      </div>
      <ul class="areas" aria-label="${en ? 'Areas of expertise' : 'Области работы'}">
        ${areas.map(area=>`<li>${area}</li>`).join('\n        ')}
      </ul>
      <i aria-hidden="true"></i><i aria-hidden="true"></i>
    </section>
    <section class="wrap featured">
      <div class="section-heading"><h2>${en ? 'Selected projects' : 'Избранные проекты'}</h2><a class="text-link" href="projects.html">${en ? 'All Projects' : 'Все проекты'} ${right}</a></div>
      ${grid(featured,lang)}
    </section>
    <script defer src="scripts/sand.js"></script>`
  })
}

// Static hosting cannot read a query string. Provide a compact, linked index by fragment.
function tagIndex(lang) {
  const projects = projectsByLanguage[lang]
  const t = ui[lang]
  const order = ['dispatch', ...catalog.flat()]
  const filters = [...new Set(order.flatMap(slug => projects[slug].tags))]
    .map(tag => ({tag, id: tagId(tag,lang)}))
  const selections = filters.map(({tag, id}) => {
    const matches = order.filter(slug => projects[slug].tags.includes(tag))
    const items = matches.map(slug => {
      const project = projects[slug]
      const related = project.tags.filter(label => label !== tag)
      return `<li class="caption">
          <h2><a href="${toCase(slug)}">${project.title}${right}</a></h2>
          <ul class="tags" aria-label="${t.filters}">${related.map(label =>
            `<li><a href="#${tagId(label,lang)}" aria-label="${t.showTag} ${label}">${label}</a></li>`).join('')}</ul>
          <p>${project.description}</p>
        </li>`
    })
    return `<section class="tag-results" id="${id}">
        <div class="filter"><div><p>${tag}</p><a href="projects.html">${t.reset}</a></div></div>
        <ul>${items.join('')}</ul>
      </section>`
  }).join('\n      ')
  return {filters, selections}
}

export function catalogPage(lang = 'ru') {
  const t = ui[lang]
  const {filters, selections} = tagIndex(lang)
  const summary = lang === 'en' ? 'Enterprise software, streaming apps, and tools for designers.' : 'Корпоративные сервисы, онлайн-кинотеатр и инструменты для дизайнеров.'
  const filter = readFileSync(new URL('./catalog-filter.js', import.meta.url),'utf8')
  return layout({
    lang, path: 'projects.html', title: t.all, description: summary, active: 'projects', page: 'portfolio', filters,
    body: `<div class="wrap catalog">
      <div class="catalog-opening">
        <div class="opening-title"><h1><span>${t.all}</span><noscript>${t.projects}</noscript></h1><p>${summary}</p><noscript><p>${t.tagHint}</p></noscript></div>
        <article class="card dispatch-card" data-project="dispatch">${caption('dispatch',lang)}${visual('dispatch')}</article>
      </div>
      <noscript>${selections}</noscript>
      <div class="filter" hidden data-heading="${t.projects}" data-name="${t.name}" data-empty="${t.emptyTag}" data-none="${t.noResults}">
        <div><p></p><a href="projects.html">${t.reset}</a></div>
      </div>
      ${grid(catalog,lang)}
    </div>
    <script>${filter}</script>`
  })
}

export function about(photos, lang = 'ru') {
  const t = ui[lang]
  const bio = content('about',lang)
  const sizes = '(max-width: 593px) 92vw, (max-width: 767px) 36vw, (max-width: 1199px) max(344px, 36vw), (min-width: 1440px) min(522px, 272px + 10vw), 419px'
  const portrait = portraitAvif().filter(({file})=>existsSync(new URL('../'+file, import.meta.url)))
  return layout({
    lang, path: 'about.html', title: t.about, description: bio.intro, active: 'about', page: 'portfolio', photos: photos.length > 0,
    body: `<div class="wrap about">
      <section class="about-head">
        <div class="spread">
          <picture>
            ${avifSource(portrait,sizes)}
            <img ${preview('portrait',sizes)} fetchpriority="high" alt="${bio.name}">
          </picture>
          <div>
            <h1>${bio.title}</h1>
            <p>${bio.intro}</p>
            <p>${bio.strengths}</p>
            <p class="micro">${bio.timezone}</p>
          </div>
        </div>
      </section>
      <section class="experience">
        <div class="spread"><div><h2>${t.experience}</h2><div class="tenure"><strong>8+</strong><p>${t.years}</p></div></div>
          <div>${bio.experience.map(([dates,title,text]) =>
            `<div class="job"><span class="micro">${dates}</span><h3>${title}</h3><p>${text}</p></div>`).join('')}</div>
        </div>
        <div class="spread process"><h2>${t.process}</h2><div>${bio.process.map(step=>`<p>${step}</p>`).join('')}</div></div>
      </section>
      <section class="personal">
        <h2>${t.personal}</h2>
        <div class="gallery"><div class="row wide-first">${card('re-instance',lang,true)}${card('in-vino',lang,true)}</div></div>
      </section>
    </div>
    ${photoSelection(photos,bio.photo,lang)}`
  })
}
