import { ui } from './locale.mjs'
import { layout, right } from './layout.mjs'
import { avifSource, photoVersions, srcset } from './previews.mjs'

const escape = text => text.replaceAll('&', '&amp;').replaceAll('"', '&quot;')
  .replaceAll('<', '&lt;').replaceAll('>', '&gt;')

// Upper bound of .wrap in grid.css, before taking out the gaps between frames.
const contentWidth = 'min(92vw, clamp(1088px, 728px + 25vw, 1360px))'

function picture(item, index, sizes, eager = false) {
  const alt = escape(item.title || 'Фотография ' + (index+1))
  const src = 'assets/photo/' + item.id
  const {webp,avif} = photoVersions(item)
  const responsive = webp.length ? ` srcset="${srcset(webp)}" sizes="${sizes}"` : ''
  return `<a class="photo" href="${src}.webp" aria-haspopup="dialog" style="--ratio:${item.width / item.height}">
    <picture>
      ${avifSource(avif,sizes)}
      <img src="${src}-small.webp"${responsive} width="${item.width}" height="${item.height}" alt="${alt}"
        loading="${eager ? 'eager':'lazy'}" decoding="async">
    </picture>
  </a>`
}

function selectionSizes(item, index, count) {
  if (count === 1) return 'auto, min(92vw, 808px)'
  // With object-fit: cover a landscape photo can extend beyond its narrow visible column.
  const ratio = item.width / item.height
  const firstRow = index < 2
  const columns = firstRow ? 3 : count - 2
  const span = index === 1 ? 2 : 1
  const crop = Math.max(span,ratio * (firstRow ? 1.5 : 1/1.15))
  const mobile = `calc((92vw - ${16*(columns-1)}px) * ${(crop/columns).toFixed(4)}${span === 2 ? ' + 16px' : ''})`
  let desktop = `max(344px, ${contentWidth} * 0.407 - 24px)`
  if (index === 1 || (index === 3 && count === 4)) desktop = `calc(${contentWidth} * 0.594)`
  if (index >= 3 && count === 5) desktop = `calc(${contentWidth} * 0.297 - 12px)`
  if (!firstRow) {
    // The bottom row has a fixed height of 21cqw when multiple photos share it.
    desktop = count === 3 ? contentWidth : `max(${desktop}, ${contentWidth} * ${(0.21*ratio).toFixed(4)})`
  }
  return `(max-width: 766px) ${mobile}, ${desktop}`
}

export function photoSelection(photos, text, lang = 'ru') {
  const t = ui[lang]
  if (!photos.length) return ''
  const selection = photos.slice(0,5)
  const [first,second,...bottom] = selection.map((item,i)=>picture(item,i,selectionSizes(item,i,selection.length)))
  return `<section class="photography" id="photography"><div class="wrap about">
    <div class="spread${second ? '' : ' single'}">
      <div class="photo-intro">
        <div class="photo-heading"><h2>${t.photography}</h2>
          <p>${text}</p><a class="text-link" href="photos.html">${photos.length > 5 ? t.photos : t.open} ${right}</a>
        </div>
        ${second ? first : ''}
      </div>
      ${second || first}
    </div>
    ${bottom.length ? `<div class="triptych">${bottom.join('')}</div>` : ''}
  </div></section>`
}

// Keep photographs at their native aspect ratios. Wide frames need fewer neighbours.
function photoRows(photos) {
  const rows = []
  let row = []
  let ratio = 0
  for (const [i,item] of photos.entries()) {
    const next = item.width / item.height
    const left = photos.length - i
    if (row.length && (next > 2.3 || ratio + next > 4.5 || (row.length === 2 && (left === 2 || !rows.length)))) {
      rows.push(row)
      row = []
      ratio = 0
    }
    row.push({item,index:i})
    ratio += next
    if (ratio >= 3.6 || row.length >= 4 || next > 2.3) {
      rows.push(row)
      row = []
      ratio = 0
    }
  }
  if (row.length) rows.push(row)
  return rows.map(items => {
    const total = items.reduce((sum,{item})=>sum + item.width / item.height,0)
    const images = items.map(({item,index})=>{
      // The first two images load before layout. Their flex shares depend on all frames in the row.
      const share = item.width / item.height / total
      const sizes = `(max-width: 599px) 92vw, calc(${contentWidth} * ${share.toFixed(4)})`
      return picture(item,index,index < 2 ? sizes : 'auto, ' + sizes,index < 2)
    })
    return `<div class="photo-row">${images.join('')}</div>`
  }).join('\n')
}

export function photosPage(photos, lang = 'ru') {
  const t = ui[lang]
  return layout({
    lang, path: 'photos.html', title: t.photos, description: t.photoDescription,
    active: 'about', page: 'portfolio', photos: photos.length > 0,
    body: `<section class="wrap album">
      <a class="text-link" href="about.html${photos.length ? '#photography' : ''}">${right} ${t.about}</a>
      <h1>${t.photos}</h1>
      ${photos.length ? photoRows(photos) : `<p>${'${t.emptyGallery}'}</p>`}
    </section>`
  })
}
