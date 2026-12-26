import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.dirname(fileURLToPath(import.meta.url))
const distDirectory = path.resolve(root, '../frontend/dist')

export const products = [
  { id: 'temple-maroon', name: 'Temple Border Kanjivaram', image: 'maroon', price: 18500, category: 'Kanjivaram', note: 'Pure silk · Handwoven zari', rating: '4.9 · 126 reviews' },
  { id: 'ivory-banarasi', name: 'Antique Gold Banarasi', image: 'ivory', price: 22900, category: 'Banarasi', note: 'Silk brocade · Floral butis', rating: '4.8 · 84 reviews' },
  { id: 'emerald-organza', name: 'Emerald Garden Organza', image: 'emerald', price: 11200, category: 'Organza', note: 'Lightweight · Woven border', rating: '4.7 · 52 reviews' },
  { id: 'rose-chiffon', name: 'Rosewater Chiffon', image: 'rose', price: 9600, category: 'Chiffon', note: 'Soft drape · Fine zari edge', rating: '4.8 · 37 reviews' },
  { id: 'mustard-silk', name: 'Sunlit Check Silk', image: 'mustard', price: 15750, category: 'Kanjivaram', note: 'Mulberry silk · Checked weave', rating: '4.7 · 41 reviews' },
  { id: 'teal-peacock', name: 'Peacock Teal Kanjivaram', image: 'teal', price: 19200, category: 'Kanjivaram', note: 'Pure silk · Traditional motifs', rating: '4.9 · 69 reviews' },
  { id: 'bridal-ivory', name: 'Ivory Heirloom Bridal', image: 'bridal', price: 32900, category: 'Bridal', note: 'Ceremonial silk · Gold zari', rating: '5.0 · 28 reviews' },
  { id: 'rust-silk', name: 'Sundried Rust Silk', image: 'rust', price: 16400, category: 'Kanjivaram', note: 'Handloom silk · Temple border', rating: '4.8 · 33 reviews' },
]

const carts = new Map()
const sendJson = (response, status, value) => {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.setHeader('Cache-Control', 'no-store')
  response.end(JSON.stringify(value))
}

function getCart(sessionId) {
  if (!carts.has(sessionId)) carts.set(sessionId, new Map())
  return carts.get(sessionId)
}

function cartResponse(cart) {
  const lines = [...cart.values()].map((line) => {
    const product = products.find((item) => item.id === line.productId)
    return { id: `${line.productId}:${line.size}`, productId: line.productId, size: line.size, quantity: line.quantity, product }
  })
  return {
    lines,
    itemCount: lines.reduce((sum, line) => sum + line.quantity, 0),
    subtotal: lines.reduce((sum, line) => sum + line.product.price * line.quantity, 0),
  }
}

async function readBody(request) {
  let raw = ''
  for await (const chunk of request) {
    raw += chunk
    if (raw.length > 16_384) throw new Error('Request body is too large')
  }
  return raw ? JSON.parse(raw) : {}
}

export async function handleApi(request, response, next = () => {}) {
  const url = new URL(request.url ?? '/', 'http://localhost')
  if (!url.pathname.startsWith('/api/')) return next()
  if (request.method === 'OPTIONS') {
    response.statusCode = 204
    response.setHeader('Access-Control-Allow-Origin', '*')
    response.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, OPTIONS')
    response.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Cart-Id')
    return response.end()
  }
  try {
    if (url.pathname === '/api/health' && request.method === 'GET') return sendJson(response, 200, { ok: true, service: 'vastraa-api' })
    if (url.pathname === '/api/products' && request.method === 'GET') {
      const category = url.searchParams.get('category')
      const result = category && category !== 'All sarees' ? products.filter((item) => item.category === category) : products
      return sendJson(response, 200, { products: result })
    }
    const productMatch = url.pathname.match(/^\/api\/products\/([a-z0-9-]+)$/)
    if (productMatch && request.method === 'GET') {
      const product = products.find((item) => item.id === productMatch[1])
      return product ? sendJson(response, 200, { product }) : sendJson(response, 404, { error: 'Product not found' })
    }

    if (url.pathname.startsWith('/api/cart')) {
      const sessionId = request.headers['x-cart-id']
      if (typeof sessionId !== 'string' || !/^[a-zA-Z0-9-]{8,80}$/.test(sessionId)) return sendJson(response, 400, { error: 'A valid X-Cart-Id header is required' })
      const cart = getCart(sessionId)
      if (url.pathname === '/api/cart' && request.method === 'GET') return sendJson(response, 200, { cart: cartResponse(cart) })
      if (url.pathname === '/api/cart/items' && request.method === 'POST') {
        const { productId, size = 'Unstitched' } = await readBody(request)
        if (!products.some((item) => item.id === productId)) return sendJson(response, 404, { error: 'Product not found' })
        if (!['Unstitched', 'Ready to stitch'].includes(size)) return sendJson(response, 400, { error: 'Choose a valid blouse option' })
        const key = `${productId}:${size}`
        const existing = cart.get(key)
        cart.set(key, { productId, size, quantity: Math.min((existing?.quantity ?? 0) + 1, 20) })
        return sendJson(response, 200, { cart: cartResponse(cart) })
      }
      if (url.pathname === '/api/cart/items' && request.method === 'PATCH') {
        const { id, quantity } = await readBody(request)
        const key = typeof id === 'string' ? id : ''
        const line = cart.get(key)
        if (!line) return sendJson(response, 404, { error: 'Cart item not found' })
        if (!Number.isInteger(quantity) || quantity < 0 || quantity > 20) return sendJson(response, 400, { error: 'Quantity must be between 0 and 20' })
        if (quantity === 0) cart.delete(key)
        else cart.set(key, { ...line, quantity })
        return sendJson(response, 200, { cart: cartResponse(cart) })
      }
      return sendJson(response, 404, { error: 'Cart endpoint not found' })
    }
    return sendJson(response, 404, { error: 'API endpoint not found' })
  } catch (error) {
    if (error instanceof SyntaxError) return sendJson(response, 400, { error: 'Request body must be valid JSON' })
    console.error('Vastraa API error:', error)
    return sendJson(response, 500, { error: 'Internal server error' })
  }
}

async function serveStatic(request, response) {
  let requestedPath = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname)
  if (requestedPath === '/') requestedPath = '/index.html'
  let filePath = path.resolve(distDirectory, `.${requestedPath}`)
  if (!filePath.startsWith(`${distDirectory}${path.sep}`) && filePath !== path.join(distDirectory, 'index.html')) {
    response.statusCode = 403
    return response.end('Forbidden')
  }
  try {
    const fileStats = await stat(filePath)
    if (fileStats.isDirectory()) filePath = path.join(filePath, 'index.html')
    const body = await readFile(filePath)
    const extension = path.extname(filePath)
    const contentType = ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon' })[extension] ?? 'application/octet-stream'
    response.setHeader('Content-Type', contentType)
    if (extension === '.html') response.setHeader('Cache-Control', 'no-cache')
    return response.end(body)
  } catch {
    response.statusCode = 404
    return response.end('Not found')
  }
}

export function startServer() {
  const port = Number(process.env.API_PORT ?? process.env.PORT ?? 8787)
  const server = createServer((request, response) => {
    if (request.url?.startsWith('/api/')) return handleApi(request, response)
    return serveStatic(request, response)
  })
  server.listen(port, '0.0.0.0', () => console.log(`Vastraa Node server listening on http://localhost:${port}`))
  return server
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) startServer()
