import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { coverSources, previewSources } from '../src/pages.mjs'
import { casePreviewSources } from '../src/cases.mjs'
import { coverVersions, portraitAvif, previewVersions } from '../src/previews.mjs'
import { canEncodeAvif, renderPreview } from './photos.mjs'

process.chdir(fileURLToPath(new URL('../',import.meta.url)))
mkdirSync('assets/previews', {recursive:true})
function encode(path, width, lossless = false) {
  const options = lossless ? ['-pix_fmt','bgra','-lossless','1'] : ['-quality',path === 'portrait' ? '88' : '94']
  const result = spawnSync('ffmpeg', [
    '-nostdin','-v','error','-protocol_whitelist','file','-i','assets/' + path + '.png',
    '-frames:v','1','-map_metadata','-1','-vf',`scale=${width}:-1:flags=lanczos`,
    '-c:v','libwebp',...options,'-f','webp','pipe:1'
  ], {windowsHide:true, maxBuffer:32*1024*1024})
  if (result.error) throw result.error
  if (result.status !== 0) throw Error('Не удалось подготовить ' + path + ': ' + result.stderr)
  return result.stdout
}

function encodeCover(path, width, file) {
  // Keep the alpha plane lossless, and retain full chroma resolution for small UI text.
  const graph = `[0:v]scale=${width}:-1:flags=lanczos,format=rgba,split[c][a];` +
    '[a]alphaextract,setparams=colorspace=unknown[alpha];[c]format=yuv444p[color]'
  const result = spawnSync('ffmpeg', [
    '-nostdin','-v','error','-y','-protocol_whitelist','file','-i','assets/'+path+'.png',
    '-map_metadata','-1','-filter_complex',graph,'-map','[color]','-map','[alpha]',
    '-c:v','libaom-av1','-still-picture','1','-cpu-used','5','-crf','16','-crf:v:1','0',file
  ],{windowsHide:true})
  if (result.error) throw result.error
  if (result.status !== 0) throw Error('Не удалось подготовить ' + file + ': ' + result.stderr)
}

function encodeWebp(path, width, original) {
  const bytes = encode(path,width)
  if (width !== original) return bytes
  const lossless = encode(path,width,true)
  return lossless.length < bytes.length ? lossless : bytes
}

const portraitOnly = process.argv.includes('--portrait')
const coversOnly = process.argv.includes('--covers')
const casesOnly = process.argv.includes('--cases')
const written = new Set()
for (const path of portraitOnly || coversOnly ? [] : casePreviewSources()) {
  const {width:original,files} = previewVersions(path,true)
  let smallest = Infinity
  for (const {width,file} of files.reverse()) {
    const bytes = encodeWebp(path,width,original)
    // Keep existing shared catalogue sizes up to date even if the case can skip them.
    if (bytes.length >= smallest && !existsSync(file)) continue
    writeFileSync(file,bytes)
    written.add(file)
    smallest = Math.min(smallest,bytes.length)
  }
}

if (!casesOnly && !portraitOnly) {
  const avifEnabled = canEncodeAvif()
  for (const path of coverSources) {
    const {width:original,webp,avif} = coverVersions(path)
    for (const {width,file} of webp) {
      if (!written.has(file)) writeFileSync(file,encodeWebp(path,width,original))
      written.add(file)
    }
    if (avifEnabled) {
      for (const {width,file} of avif) encodeCover(path,width,file)
    }
  }
}

if (!casesOnly && !coversOnly) {
  for (const path of portraitOnly ? ['portrait'] : previewSources) {
    for (const {width,file} of previewVersions(path).files) {
      if (!written.has(file)) writeFileSync(file,encode(path,width))
    }
  }
  if (canEncodeAvif()) {
    for (const {width,file} of portraitAvif()) renderPreview('assets/portrait.png',file,width,19)
  }
}
