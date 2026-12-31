import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../',import.meta.url))
const types = {'.html':'text/html; charset=utf-8','.xml':'application/xml','.txt':'text/plain','.css':'text/css','.js':'text/javascript','.png':'image/png',
  '.webp':'image/webp','.avif':'image/avif','.pdf':'application/pdf','.woff2':'font/woff2','.ttf':'font/ttf'}
const port = Number(process.env.PORT || 5173)
http.createServer((req,res) => {
  let name
  try { name = decodeURIComponent(new URL(req.url,'http://localhost').pathname) } catch {
    return res.writeHead(400).end()
  }
  if (name === '/en') return res.writeHead(302,{Location:'/en/'}).end()
  if (name === '/' || name === '/en/') name += 'index.html'
  const missing = () => {
    res.writeHead(404,{'Content-Type':types['.html'],'Cache-Control':'no-cache'})
    fs.createReadStream(path.join(root, name.startsWith('/en/') ? 'en/404.html' : '404.html')).pipe(res)
  }
  if (!/^\/(?:robots\.txt|sitemap\.xml|(?:en\/)?(?:cases\/)?[\w-]+\.html|(?:assets|styles|scripts)\/[\w/-]+\.[a-z0-9]+)$/.test(name)) return missing()
  const file = path.join(root,name)
  const type = types[path.extname(file)]
  if (!type || !fs.statSync(file,{throwIfNoEntry:false})?.isFile()) return missing()
  res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-cache'})
  fs.createReadStream(file).pipe(res)
}).listen(port,'127.0.0.1',function () { console.log('http://127.0.0.1:'+this.address().port) })
