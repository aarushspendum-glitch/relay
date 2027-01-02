import { createReadStream, existsSync, statSync } from 'node:fs'
import { extname, join, normalize, resolve, sep } from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.zip': 'application/zip',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8'
}

export function safeJoin(root: string, requestPath: string): string | null {
  const decoded = decodeURIComponent(requestPath.split('?')[0] || '/')
  const cleaned = normalize(decoded).replace(/^(\.\.(\/|\\|$))+/, '')
  const resolved = resolve(root, `.${cleaned.startsWith('/') ? cleaned : `/${cleaned}`}`)
  const rootResolved = resolve(root)
  if (resolved !== rootResolved && !resolved.startsWith(rootResolved + sep)) return null
  return resolved
}

export function serveStatic(req: IncomingMessage, res: ServerResponse, roots: string[]): boolean {
  const url = req.url || '/'
  const pathname = url.split('?')[0] || '/'
  if (pathname.startsWith('/api/') || pathname.startsWith('/ws/')) return false

  for (const root of roots) {
    if (!existsSync(root)) continue
    const target = pathname === '/' ? join(root, 'index.html') : safeJoin(root, pathname)
    if (!target) {
      res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' })
      res.end('Bad path')
      return true
    }
    if (existsSync(target) && statSync(target).isFile()) {
      sendFile(res, target)
      return true
    }
  }

  const indexRoot = roots.find((root) => existsSync(join(root, 'index.html')))
  if (indexRoot && !extname(pathname)) {
    sendFile(res, join(indexRoot, 'index.html'))
    return true
  }
  return false
}

function sendFile(res: ServerResponse, file: string): void {
  const type = MIME[extname(file).toLowerCase()] || 'application/octet-stream'
  res.writeHead(200, {
    'content-type': type,
    'cache-control': file.endsWith('.html') ? 'no-cache' : 'public, max-age=60'
  })
  createReadStream(file).pipe(res)
}
