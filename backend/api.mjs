import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ensureDatabase } from './db.mjs'

const root = path.dirname(fileURLToPath(import.meta.url))
const distDirectory = path.resolve(root, '../frontend/dist')

const sendJson = (response, status, value) => {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.setHeader('Cache-Control', 'no-store')
  response.end(JSON.stringify(value))
}

async function readBody(request) {
  let raw = ''
  for await (const chunk of request) {
    raw += chunk
    if (Buffer.byteLength(raw) > 16_384) {
      const error = new Error('Request body is too large')
      error.statusCode = 413
      throw error
    }
  }
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Request body must be a JSON object')
    return parsed
  } catch {
    const error = new Error('Request body must be valid JSON')
    error.statusCode = 400
    throw error
  }
}

function cartIdFromRequest(request) {
  const id = request.headers['x-cart-id']
  return typeof id === 'string' && /^[a-zA-Z0-9-]{8,80}$/.test(id) ? id : null
}

async function ensureCart(database, id) {
  await database.query(
    `INSERT INTO carts (id) VALUES ($1)
     ON CONFLICT (id) DO UPDATE SET updated_at = now(), expires_at = now() + interval '30 days'`,
    [id],
  )
}

async function cartResponse(database, id) {
  const { rows } = await database.query(
    `SELECT ci.product_id AS "productId", ci.blouse_option AS size, ci.quantity,
            p.name, p.image, p.price_paise / 100.0 AS price, p.category, p.note,
            COALESCE(s.quantity, 0) AS stock
       FROM cart_items ci
       JOIN products p ON p.id = ci.product_id AND p.is_visible
       LEFT JOIN stock s ON s.product_id = p.id
      WHERE ci.cart_id = $1
      ORDER BY ci.created_at`,
    [id],
  )
  const lines = rows.map((line) => ({
    id: `${line.productId}:${line.size}`,
    productId: line.productId,
    size: line.size,
    quantity: Number(line.quantity),
    product: { id: line.productId, name: line.name, image: line.image, price: Number(line.price), category: line.category, note: line.note },
  }))
  return {
    lines,
    itemCount: lines.reduce((sum, line) => sum + line.quantity, 0),
    subtotal: lines.reduce((sum, line) => sum + line.product.price * line.quantity, 0),
  }
}

function productSelect() {
  return `SELECT p.id, p.name, p.image, p.price_paise / 100.0 AS price, p.category, p.note,
                 COALESCE(s.quantity, 0) AS stock,
                 CASE WHEN count(r.id) = 0 THEN ''
                      ELSE to_char(avg(r.rating), 'FM9.0') || ' · ' || count(r.id)::text || ' reviews' END AS rating
            FROM products p
            LEFT JOIN stock s ON s.product_id = p.id
            LEFT JOIN reviews r ON r.product_id = p.id AND r.is_visible
           WHERE p.is_visible`
}

export async function handleApi(request, response, next = () => {}) {
  let url
  try { url = new URL(request.url ?? '/', 'http://localhost') } catch {
    return sendJson(response, 400, { error: 'Malformed request URL' })
  }
  if (!url.pathname.startsWith('/api/')) return next()
  try {
    if (request.method === 'OPTIONS') {
      response.statusCode = 204
      return response.end()
    }
    if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(request.method ?? '')) {
      const origin = request.headers.origin
      const protocol = request.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http'
      if (typeof origin === 'string' && origin !== `${protocol}://${request.headers.host}`) return sendJson(response, 403, { error: 'Cross-origin requests are not allowed' })
    }
    const database = await ensureDatabase()
    if (url.pathname === '/api/health' && request.method === 'GET') return sendJson(response, 200, { ok: true, service: 'vastraa-api', database: 'connected' })

    if (url.pathname === '/api/products' && request.method === 'GET') {
      const category = url.searchParams.get('category')
      const params = []
      const query = `${productSelect()}${category && category !== 'All sarees' ? ' AND p.category = $1' : ''} GROUP BY p.id, s.quantity ORDER BY p.created_at, p.id`
      if (category && category !== 'All sarees') params.push(category)
      const { rows } = await database.query(query, params)
      return sendJson(response, 200, { products: rows.map((product) => ({ ...product, price: Number(product.price), stock: Number(product.stock) })) })
    }
    const productMatch = url.pathname.match(/^\/api\/products\/([a-z0-9-]+)$/)
    if (productMatch && request.method === 'GET') {
      const { rows } = await database.query(`${productSelect()} AND p.id = $1 GROUP BY p.id, s.quantity`, [productMatch[1]])
      return rows[0] ? sendJson(response, 200, { product: { ...rows[0], price: Number(rows[0].price), stock: Number(rows[0].stock) } }) : sendJson(response, 404, { error: 'Product not found' })
    }

    if (url.pathname === '/api/newsletter' && request.method === 'POST') {
      const body = await readBody(request)
      const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
      if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return sendJson(response, 400, { error: 'Enter a valid email address.' })
      await database.query(`INSERT INTO subscribers (email) VALUES ($1) ON CONFLICT (email) DO UPDATE SET status = 'subscribed', unsubscribed_at = NULL`, [email])
      return sendJson(response, 201, { subscribed: true })
    }

    if (url.pathname.startsWith('/api/cart')) {
      const id = cartIdFromRequest(request)
      if (!id) return sendJson(response, 400, { error: 'A valid X-Cart-Id header is required' })
      await ensureCart(database, id)
      if (url.pathname === '/api/cart' && request.method === 'GET') return sendJson(response, 200, { cart: await cartResponse(database, id) })
      if (url.pathname === '/api/cart/items' && request.method === 'POST') {
        const body = await readBody(request)
        const { productId, size = 'Unstitched' } = body
        if (typeof productId !== 'string' || !/^[a-z0-9-]{1,80}$/.test(productId)) return sendJson(response, 400, { error: 'Choose a valid product' })
        if (!['Unstitched', 'Ready to stitch'].includes(size)) return sendJson(response, 400, { error: 'Choose a valid blouse option' })
        const { rows } = await database.query('SELECT s.quantity FROM products p JOIN stock s ON s.product_id = p.id WHERE p.id = $1 AND p.is_visible', [productId])
        if (!rows[0]) return sendJson(response, 404, { error: 'Product not found' })
        const stock = Number(rows[0].quantity)
        if (stock < 1) return sendJson(response, 409, { error: 'This sari is currently out of stock.' })
        const updated = await database.query(
          `INSERT INTO cart_items (cart_id, product_id, blouse_option, quantity)
           VALUES ($1, $2, $3, 1)
           ON CONFLICT (cart_id, product_id, blouse_option) DO UPDATE
             SET quantity = cart_items.quantity + 1, updated_at = now()
             WHERE cart_items.quantity < $4
           RETURNING quantity`,
          [id, productId, size, Math.min(stock, 20)],
        )
        if (updated.rowCount === 0) return sendJson(response, 409, { error: 'You have reached the available quantity for this sari.' })
        return sendJson(response, 200, { cart: await cartResponse(database, id) })
      }
      if (url.pathname === '/api/cart/items' && request.method === 'PATCH') {
        const body = await readBody(request)
        const { id: lineId, quantity } = body
        if (typeof lineId !== 'string' || !Number.isInteger(quantity) || quantity < 0 || quantity > 20) return sendJson(response, 400, { error: 'Choose a valid cart item and quantity between 0 and 20' })
        const separator = lineId.lastIndexOf(':')
        const productId = lineId.slice(0, separator)
        const size = lineId.slice(separator + 1)
        if (separator < 1 || !['Unstitched', 'Ready to stitch'].includes(size)) return sendJson(response, 400, { error: 'Cart item is invalid' })
        if (quantity === 0) await database.query('DELETE FROM cart_items WHERE cart_id = $1 AND product_id = $2 AND blouse_option = $3', [id, productId, size])
        else {
          const update = await database.query('UPDATE cart_items SET quantity = $4, updated_at = now() WHERE cart_id = $1 AND product_id = $2 AND blouse_option = $3 AND $4 <= (SELECT quantity FROM stock WHERE product_id = $2)', [id, productId, size, quantity])
          if (update.rowCount === 0) return sendJson(response, 409, { error: 'That quantity is currently unavailable.' })
        }
        return sendJson(response, 200, { cart: await cartResponse(database, id) })
      }
      return sendJson(response, 404, { error: 'Cart endpoint not found' })
    }
    return sendJson(response, 404, { error: 'API endpoint not found' })
  } catch (error) {
    if (error?.statusCode) return sendJson(response, error.statusCode, { error: error.message })
    console.error('Vastraa API error:', error)
    return sendJson(response, 503, { error: 'Store data is temporarily unavailable.' })
  }
}

async function serveStatic(request, response) {
  let requestedPath
  try { requestedPath = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname) } catch {
    response.statusCode = 400
    return response.end('Malformed URL')
  }
  if (requestedPath === '/') requestedPath = '/index.html'
  const filePath = path.resolve(distDirectory, `.${requestedPath}`)
  if (!filePath.startsWith(`${distDirectory}${path.sep}`)) {
    response.statusCode = 403
    return response.end('Forbidden')
  }
  try {
    const fileStats = await stat(filePath)
    const actualPath = fileStats.isDirectory() ? path.join(filePath, 'index.html') : filePath
    const body = await readFile(actualPath)
    const extension = path.extname(actualPath)
    const contentType = ({ '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.ico': 'image/x-icon' })[extension] ?? 'application/octet-stream'
    response.setHeader('Content-Type', contentType)
    if (extension === '.html') response.setHeader('Cache-Control', 'no-cache')
    return response.end(body)
  } catch {
    if (/^\/(about|favorites|products\/[a-z0-9-]+|collections\/[a-z0-9-]+)$/.test(requestedPath)) {
      try {
        const body = await readFile(path.join(distDirectory, 'index.html'))
        response.setHeader('Content-Type', 'text/html; charset=utf-8')
        response.setHeader('Cache-Control', 'no-cache')
        return response.end(body)
      } catch { /* The production frontend has not been built yet. */ }
    }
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
