import { ui, content, projectsByLanguage } from './locale.mjs'
import { layout, tags, pluginLink, right } from './layout.mjs'
import { screenVersions, srcset } from './previews.mjs'

function copy(text, style = '') {
  const paragraphs = text.split('\n\n').map(t => `<p${style ? ' class="'+style+'"' : ''}>${t}</p>`)
  return paragraphs.length === 1 ? paragraphs[0] : block('paragraphs', paragraphs.join(''))
}
const small = text => copy(text, 'small')
const label = text => `<p class="label">${text}</p>`
const p = text => copy(text)
const block = (style, body) => `<div class="${style}">${body}</div>`
const columns = (a, b) => block('columns', a + b)
const stack = (...items) => block('stack', items.join(''))
const section = (style, html) => `<section class="band ${style.trim()}"><div class="story">${html}</div></section>`
const intro = (heading, text) => columns(`<h2 class="medium">${heading}</h2>`, block('prose', p(text)))
const subhead = (title, text) => stack(`<h3>${title}</h3>`, p(text))
const aside = (title, text) => block('split', `<h3>${title}</h3>` + p(text))
const twoParagraphs = text => columns(...text.split('\n\n').map(p))
const chapter = (eyebrow, title) => stack(label(eyebrow), `<h2>${title}</h2>`)
const lesson = ([title, takeaway, text]) => block('split lesson',
  label(title) + stack(`<h2 class="medium">${takeaway}</h2>`, small(text)))

function screenPath(item) {
  if (typeof item === 'string') return 'inspection/' + item
  return /^[a-f\d]{6}$/.test(item.src) ? 'media/' + item.src : item.src
}

export function casePreviewSources() {
  return new Set(Object.keys(projectsByLanguage.ru).flatMap(slug => {
    if (slug === 'inspection') return Object.keys(content(slug).screens).map(screenPath)
    const {cover,sections} = content(slug)
    return [...cover.images, ...sections.flatMap(section => section.content)]
      .filter(item => item?.src).map(screenPath)
  }))
}

// Eager cover images need explicit sizes. The rest can use their rendered width.
function coverSizes(slug, count, index) {
  if (count === 3) return '(max-width: 735px) 31vw, min(19vw, 266px)'
  if (slug === 're-instance') return index === 0
    ? '(max-width: 735px) 57vw, min(35vw, 500px)'
    : '(max-width: 735px) 35vw, min(21vw, 300px)'
  if (count === 2) return index === 0
    ? '(max-width: 735px) 70vw, min(43vw, 612px)'
    : '(max-width: 735px) 22vw, min(14vw, 180px)'
  return '(max-width: 735px) 92vw, min(56vw, 808px)'
}

export function casePage(slug, lang = 'ru') {
  const t = ui[lang]
  const projects = projectsByLanguage[lang]
  const data = content(slug,lang)
  const meta = projects[slug]
  const back = `<a class="back text-link" href="projects.html">${right} ${t.all}</a>`

  function screen(item, coverSize) {
    const local = typeof item === 'string'
    const {src, alt, caption} = local ? {src:item, ...data.screens[item]} : item
    if (!caption?.trim()) throw Error('Нет описания экрана ' + src)
    const path = screenPath(item)
    const url = 'assets/' + path + '.png'
    const {width,height,files} = screenVersions(path)
    const style = width / height < .5 ? 'phone' : width / height > 1.52 && width / height < 1.59 && width >= 2800 ? 'web' : ''
    const details = item.crop ? 'crop crop-' + item.crop : local ? src : ''
    return `<a class="screen ${style} ${details}" href="${url}" data-caption="${caption.replaceAll('&','&amp;').replaceAll('"','&quot;')}" aria-label="${t.enlarge} — ${alt}" aria-haspopup="dialog">
      <img src="${url}" alt="${alt}" width="${width}" height="${height}" srcset="${srcset(files)}" sizes="${coverSize || 'auto, min(92vw, 1360px)'}" ${coverSize ? 'fetchpriority="high"' : 'loading="lazy"'} decoding="async">
    </a>`
  }

  function cover(slug, data, meta) {
    const images = data.images || ['journal']
    const words = meta.title.split(' ')
    const title = data.breakAfter && data.breakAfter < words.length
      ? words.slice(0,data.breakAfter).join(' ') + '\n' + words.slice(data.breakAfter).join(' ')
      : meta.title
    return section('night cover', `${back}
      <div class="cover-grid">
        <div class="cover-text">
          <div class="cover-name">
            <p>${data.role}</p><h1>${title}</h1>${tags(meta.tags,lang)}
          </div>
          <div class="cover-copy">${data.intro.map(p).join('')}${pluginLink(meta,lang)}</div>
          ${data.result ? `<p class="result">${data.result}</p>` : ''}
        </div>
        <div class="cover-images ${slug} count-${images.length}">${images.map((x,i)=>screen(x,coverSizes(slug,images.length,i))).join('')}</div>
      </div>`)
  }

  function navigation(meta) {
    const next = projects[meta.next]
    return `<nav class="story case-nav" aria-label="${t.caseNav}">
      <div>${tags(meta.tags,lang)}${back}</div>
      <a class="next text-link" href="${toPath(meta.next)}"><span>${t.next}</span>
        <strong>${next.title}</strong>${right}
      </a>
    </nav>`
  }
  const toPath = slug => 'cases/' + slug + '.html'

  function brief([a,b,c,d,e,f]) {
    return block('columns context', stack(`<h2>${a}</h2>`,p(b)) + stack(`<h2 class="medium">${c}</h2>`,p(d))) +
      block('constraint',subhead(e,f))
  }
  function phones(title, text, caption, images, reverse = false, eyebrow = '') {
    return block('phones' + (reverse ? ' reverse' : ''),
      block('scenario', (eyebrow ? label(eyebrow) : '') + `<h2>${title}</h2>` + block('prose',p(text))) +
      block('screens',images.map(x => screen(x)).join('')) + small(caption))
  }

  function inspection(d) {
    const {context, draft, resume, rooms, web, submission, test, outcome, fence} = d
    const errors = ['missing','retry'].map(key => stack(label(submission[key][0]),screen(key),small(submission[key][1])))
    const pair = (a,b,i) => stack(block('screens',screen(a)+screen(b)), small(fence.captions[i]))
    return [
      section('brief', brief([...context.problem,...context.role,...context.constraint])),
      section('muted draft', `<h2>${draft.title}</h2>
        ${columns(...draft.intro.map(p))}
        <div class="template">${block('template-images',screen('parameters')+screen('participants'))}
          ${subhead(...draft.template)}</div>
        <figure>${small(draft.caption)}${screen('form')}</figure>`),
      section('resume',phones(...resume,['sections','checklist'])),
      section('night rooms',phones(rooms[0],rooms[1]+'\n\n'+rooms[2],rooms[3],['lamps','damage'],true)),
      section('lighting-web',intro(web[0],web.slice(1).join('\n\n'))+screen('lighting')),
      section('muted errors', `<h2>${submission.title}</h2>${columns(...errors)}`),
      section('muted test',block('split',`<h2 class="minor">${test[0]}</h2>`+stack(...test.slice(1).map(p)))),
      section('night outcome',`<h2>${outcome.title}</h2>
        <dl class="columns">${outcome.metrics.map(([number,text]) =>
          `<div><dt>${number}</dt><dd>${text}</dd></div>`).join('')}</dl>
        ${small(outcome.impact)}`),
      section('fence',`<h2>${fence.title}</h2>${columns(...fence.intro.map(p))}
        ${columns(pair('category','count',0),pair('areas','barrier',1))}`),
      section('reflection',lesson(d.reflection))
    ].join('\n')
  }

  const comparison = ([a,b,c,d,e,f]) => columns(stack(label(a),screen(b),small(c)),stack(label(d),screen(e),small(f)))
  const spread = (title,text,image) => intro(title,text) + screen(image)
  const annotated = (a,b,c,d) => columns(screen(a),screen(b)) + block('annotation',label(c)+small(d))
  const transportIntro = (title,text,image) => columns(`<h2>${title}</h2>`, p(text)) + screen(image)
  const note = ([heading,body],after='') => block('split', `<h2 class="minor">${heading}</h2>` + stack(p(body),after))
  const patterns = {
    brief, lesson, note,
    wide: ([a,b,c]) => spread(a,b,c),
    figure: ([a,b,c,d]) => chapter(a,b)+screen(c)+small(d),
    strip: ([a,b]) => screen(a)+small(b),
    compare: ([a,b,...rest]) => chapter(a,b)+comparison(rest),
    flow: ([a,b,...steps]) => chapter(a,b) + block('steps',[0,3,6].map(i =>
      stack(screen(steps[i]),`<h3>${steps[i+1]}</h3>`,small(steps[i+2]))).join('')),
    metric: ([a,b,c,d,e]) => `<h2>${a}</h2>`+columns(stack(`<strong class="number">${b}</strong>`,p(c)),p(d))+(e?small(e):''),
    phones: ([a,b,c,d,e]) => phones(a,b,c,[d,e]),
    reverse: ([a,b,...rest]) => phones(...rest.slice(-3),[a,b],true,rest.length === 4 ? rest[0] : ''),
    registry: ([a,b,c,d,e,f,g,h,i]) => `<h2>${a}</h2>`+twoParagraphs(b)+screen(c)+aside(d,e)+aside(f,g)+stack(screen(h),small(i)),
    detail: ([a,b,c,...rest]) => block('split',
      stack(label(a),`<h2>${b}</h2>`,p(c),rest.length === 3 ? small(rest[0]) : '') +
      stack(screen(rest.at(-2)),small(rest.at(-1)))),
    ranking: ([a,b,c,d,e,f,g,h]) => `<h2>${a}</h2>`+twoParagraphs(b)+stack(screen(c),small(d))+block('ratings',block('screens',screen(e)+screen(f))+subhead(g,h)),
    assignment: ([a,b,c,d,...rest]) => transportIntro(a,b,c)+`<h3 class="medium">${d}</h3>`+comparison(rest),
    accept: ([a,b,c,d,e,f,g,h]) => phones(a,b,c,[d,e])+block('split response',`<h3>${f}</h3>`+columns(screen(g),screen(h))),
    plan: ([a,b,c,d,e,f]) => transportIntro(a,b,c)+spread(d,e,f),
    study: ([a,b,c,d,e,f,g,h,i]) => chapter(a,b) + columns(stack(label(c),`<h3 class="medium">${d}</h3>`), stack(label(e),small(f),label(g),small(h)))+small(i),
    state: ([a,b,c,d,e]) => block('state-head',`<h2>${a}</h2>`+label(b))+screen(c)+stack(label(d),p(e)),
    aside: ([a,b,c]) => columns(stack(`<h2 class="medium">${a}</h2>`,p(b)),screen(c)),
    'aside-left': ([a,b,c]) => columns(screen(a),stack(`<h2 class="medium">${b}</h2>`,p(c))),
    before: ([a,b,c,d,e,f,g,h]) => intro(a,b)+columns(stack(screen(c),label(d),small(e)),stack(screen(f),label(g),small(h))),
    program: ([a,b,...rest]) => intro(a,b)+annotated(...rest.slice(0,4))+annotated(...rest.slice(4)),
    pair: ([a,b,...rest]) => intro(a,b)+annotated(...rest),
    discover: ([a,b,c,d,e,f,g]) => intro(a,b)+screen(c)+block('annotation',label(d)+small(e))+columns(p(f),screen(g)),
    trailer: ([a,b,c,d,e,f,g]) => intro(a,b)+columns(stack(small(c),screen(d)),stack(small(e),screen(f)))+label(g),
    library: ([a,b,c,d,e]) => spread(a,b,c)+block('annotation',label(d)+small(e)),
    translation: ([a,b,c,d]) => spread(a,b,c)+small(d)
  }

  const sections = slug === 'inspection' ? inspection(data) :
    data.sections.map(({layout:type,theme,content,showPlugin}) => {
      const tone = theme === 'dark' ? 'night' : (theme || '')
      const style = ['phones', 'reverse'].includes(type) ? 'device-pair' : type
      return section(style + ' ' + tone, patterns[type](content, showPlugin ? pluginLink(meta,lang) : ''))
    }).join('\n')
  return layout({
    title: meta.title.replace('\n',' '), description: meta.description.replace('\n',' '),
    lang, path: toPath(slug), active: 'projects', page: 'case', viewer: true,
    body: `<article class="case-${slug}">${cover(slug,data.cover,meta)}${sections}</article>`,
    caseNav: navigation(meta)
  })
}
