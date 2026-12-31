import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync, unlinkSync, renameSync, rmdirSync } from 'node:fs'
import { join, extname, basename } from 'node:path'
import { photoVersions } from '../src/previews.mjs'

const natural = new Intl.Collator('ru', {numeric:true})
const isPhoto = name => /\.(jpe?g|webp|png)$/i.test(name)
const idPattern = /^[0-9a-f]{24}$/

function files(folder) {
  if (!existsSync(folder)) return []
  return readdirSync(folder, {withFileTypes:true})
    .filter(f => f.isFile() && !f.name.startsWith('.') && !f.name.startsWith('~'))
    .map(f => f.name).sort((a,b) => natural.compare(a,b) || a.localeCompare(b))
}

export function collectPhotos(folder) {
  const seen = new Set()
  const list = []
  for (const featured of [true, false]) {
    const dir = featured ? join(folder,'Избранное') : folder
    for (const name of files(dir)) {
      if (!isPhoto(name)) {
        if (/\.(heic|heif|avif|tiff?|dng|raw|gif)$/i.test(name)) {
          console.warn('Пропущен снимок «' + name + '». Сохраните его как JPEG, PNG или WebP.')
        }
        continue
      }
      const path = join(dir,name)
      const bytes = readFileSync(path)
      const id = createHash('sha256').update(bytes).digest('hex').slice(0,24)
      if (seen.has(id)) continue
      seen.add(id)
      const title = basename(name,extname(name)).match(/^\d+\s+[-–—]\s+(.+)$/u)?.[1].trim() || ''
      list.push({id, path, featured, title})
    }
  }
  return list
}

function run(cmd,args) {
  const result = spawnSync(cmd,args,{windowsHide:true, encoding:'utf8'})
  if (result.error?.code === 'ENOENT') {
    throw Error('Для добавления новых фото нужен FFmpeg с ffprobe. Проверьте доступность команды ' + cmd + '.')
  }
  if (result.error) throw result.error
  if (result.status !== 0) throw Error(result.stderr.trim() || cmd + ' не смог прочитать изображение.')
  return result.stdout.trim()
}

let avifAvailable
export function canEncodeAvif() {
  return avifAvailable ??= /\blibaom-av1\b/.test(run('ffmpeg',['-hide_banner','-encoders'])) &&
    /\bavif\b/.test(run('ffmpeg',['-hide_banner','-muxers']))
}

function render(path, output, scale, options) {
  run('ffmpeg', ['-nostdin','-v','error','-y','-protocol_whitelist','file','-i',path,
    '-map','0:v:0','-frames:v','1','-map_metadata','-1','-vf',scale,
    ...options,output])
}

function webp(path, output, size, quality) {
  const scale = "scale='min(" + size + ",iw)':'min(" + size + ",ih)':force_original_aspect_ratio=decrease:flags=lanczos"
  render(path,output,scale,['-c:v','libwebp','-quality',String(quality)])
}

export function renderPreview(path, output, width, crf = width <= 560 ? 19 : 22) {
  const options = output.endsWith('.avif')
    ? ['-c:v','libaom-av1','-pix_fmt','yuv420p','-still-picture','1','-cpu-used','5','-crf',String(crf)]
    : ['-c:v','libwebp','-quality','84']
  render(path,output,`scale=${width}:-1:flags=lanczos`,options)
}

function dimensions(path) {
  const [w,h,format] = run('ffprobe', ['-v','error','-select_streams','v:0',
    '-show_entries','stream=width,height,pix_fmt','-of','csv=p=0',path]).split(',')
  const width = Number(w), height = Number(h)
  if (!(width > 0 && height > 0)) throw Error('Не удалось определить размеры фото.')
  return {width,height,format}
}

function variants(item) {
  const {webp,avif} = photoVersions(item)
  return [...webp.slice(0,-1), ...avif]
}

function convert(item, dir, pending, cached) {
  const full = item.id + '.webp'
  const preview = item.id + '-small.webp'
  try {
    if (!cached || !existsSync(join(dir,full))) {
      webp(item.path,join(pending,full),2400,90)
      cached = dimensions(join(pending,full))
    }
    let previews = cached.previews
    const missing = !existsSync(join(dir,preview))
    if (!previews || missing) {
      if (missing) webp(item.path,join(pending,preview),800,84)
      // The actual thumbnail width accounts for rotation, rounding and small originals.
      const {width,format} = dimensions(join(missing ? pending : dir,preview))
      const widths = [...[256,360,480,560,720].filter(w => w < width * .95),width]
      previews = {widths, avif:!format.includes('a') && canEncodeAvif()}
    }
    for (const {file,width} of variants({id:item.id,previews})) {
      const name = basename(file)
      if (!existsSync(join(dir,name))) renderPreview(item.path,join(pending,name),width)
    }
    return {width:cached.width, height:cached.height, previews}
  } catch (e) {
    throw Error('Снимок «' + basename(item.path) + '». ' + e.message)
  }
}

export function syncPhotos(root) {
  const folder = join(root,'photos')
  const dir = join(root,'assets','photo')
  const manifest = join(root,'src','content','photos.json')
  const previous = existsSync(manifest) ? JSON.parse(readFileSync(manifest,'utf8')) : []
  // A repository checkout contains the prepared gallery without the private source folder.
  if (!existsSync(folder)) return previous
  mkdirSync(dir, {recursive:true})
  const byId = new Map(previous.map(item=>[item.id,item]))
  // Prepare the whole batch outside the public tree. A corrupt file must not
  // leave other, unpublished frames from that batch in assets.
  const pending = mkdtempSync(join(folder,'.processing-'))
  let photos
  try {
    photos = collectPhotos(folder).map(item => {
      const sizes = convert(item,dir,pending,byId.get(item.id))
      return {id:item.id, featured:item.featured, title:item.title, ...sizes}
    })
    for (const name of readdirSync(pending)) renameSync(join(pending,name),join(dir,name))
  } finally {
    for (const name of readdirSync(pending)) unlinkSync(join(pending,name))
    rmdirSync(pending)
  }
  const filenames = item => [item.id+'.webp',item.id+'-small.webp',...variants(item).map(v=>basename(v.file))]
  const active = new Set(photos.flatMap(filenames))
  const json = JSON.stringify(photos,null,2)+'\n'
  if (!existsSync(manifest) || readFileSync(manifest,'utf8') !== json) writeFileSync(manifest,json)
  // Remove only previously recorded derivatives. The originals are always read-only.
  for (const item of previous) {
    if (!idPattern.test(item.id)) continue
    for (const name of filenames(item)) {
      if (active.has(name) || !name.startsWith(item.id)) continue
      const file = join(dir,name)
      if (existsSync(file)) unlinkSync(file)
    }
  }
  return photos
}
