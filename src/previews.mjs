import { readFileSync, statSync } from 'node:fs'

const dimensions = new Map()
function pngSize(path) {
  if (!dimensions.has(path)) {
    const png = readFileSync(new URL('../assets/' + path + '.png', import.meta.url))
    if (png.toString('ascii',1,4) !== 'PNG') throw Error('Invalid PNG: ' + path)
    dimensions.set(path, {width:png.readUInt32BE(16), height:png.readUInt32BE(20)})
  }
  return dimensions.get(path)
}

export function previewVersions(path, screen = false) {
  const {width,height} = pngSize(path)
  let widths = height > width ? [192,384,640] : [480,800,1440]
  if (path === 'portrait') widths = [432,864,width]
  if (screen) {
    // Tall plugin panels occupy a wider column than the phones shown in pairs.
    let steps = [480,800,1280,2160]
    if (height > width) steps = width > 960 ? [320,480,800,1200] : [192,384,640]
    if (width < 800 && height < 200) steps = [320]
    widths = [...steps.filter(w => w < width * .9),width]
  }
  const sizes = new Set(widths.map(w => Math.min(w,width)))
  const files = [...sizes].map(w => ({width:w, file:`assets/previews/${path.replaceAll('/','-')}-${w}.webp`}))
  return {width,height,files}
}

// Card thumbnails can be as small as a single phone in a filtered result.
// Keep the existing WebP sizes shared with case studies and the biography.
export function coverVersions(path) {
  const {width,height,files} = previewVersions(path)
  const phone = height > width
  // Only the filtered list uses tiny phones. Keep enough pixels for text on the cards.
  const steps = path === 'dune' ? [400,720,800,width]
    : phone ? [64,192,256,320,384,512,640]
    : [160,240,320,400,480,640,800,1088,1440]
  const stem = 'assets/previews/' + path.replaceAll('/','-')
  const variants = (sizes,format) => [...new Set(sizes.map(w=>Math.min(width,w)))]
    .map(w => ({width:w, file:`${stem}-${w}.${format}`}))
  const fallback = phone ? [64,256] : [160,320,640]
  const webp = path === 'dune' ? variants(steps,'webp') :
    variants([...fallback,...files.map(f=>f.width)].sort((a,b)=>a-b),'webp')
  return {width,height,webp,avif:variants(steps,'avif')}
}

// A lossless UI screenshot can be smaller than a downscaled version of the same screen.
export function screenVersions(path) {
  const {width,height,files} = previewVersions(path,true)
  let smallest = Infinity
  const selected = []
  for (const file of files.reverse()) {
    const size = statSync(new URL('../' + file.file, import.meta.url), {throwIfNoEntry:false})?.size
    if (size && size < smallest) {
      selected.unshift(file)
      smallest = size
    }
  }
  if (!selected.length) throw Error('Нет превью для ' + path + '. Запустите node tools/previews.mjs --cases')
  return {width,height,files:selected}
}

export function srcset(files, prefix = '') {
  return files.map(item => prefix + item.file + ' ' + item.width + 'w').join(', ')
}

export function photoVersions({id, previews}) {
  const base = 'assets/photo/' + id
  const widths = previews?.widths || []
  if (widths.some(w => !Number.isInteger(w) || w < 1 || w > 800)) throw Error('Неверный размер превью ' + id)
  return {
    webp: widths.map(width => ({width, file:base + '-' + (width === widths.at(-1) ? 'small' : width) + '.webp'})),
    avif: previews?.avif ? widths.map(width => ({width, file:base + '-' + width + '.avif'})) : []
  }
}

export function portraitAvif() {
  const {width} = pngSize('portrait')
  return [...[320,432,560,720,864].filter(w => w < width),width]
    .map(w => ({width:w, file:'assets/previews/portrait-' + w + '.avif'}))
}

export function avifSource(files, sizes) {
  return files.length ? `<source type="image/avif" srcset="${srcset(files)}" sizes="${sizes}">` : ''
}
