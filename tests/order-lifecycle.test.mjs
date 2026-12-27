import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { StoreReturn } from '../backend/models.mjs'
import { verifyCsrf } from '../backend/services/security.mjs'
import {
  canAttachVerifiedPhone,
  checkoutFingerprint,
  paymentCanCapture,
  paymentEventUpdate,
  processCapturedPayment,
  refundAmountForLine,
  releaseExpiredReservations,
  releaseOrderStock,
  requiredPublicBaseUrl,
  returnTransitionAllowed,
  sendOrderEmailSafely,
  uploadAuthorized,
} from '../backend/services/order-lifecycle.mjs'

function memoryStore(initialOrder, initialProduct) {
  const order = structuredClone(initialOrder)
  const product = structuredClone(initialProduct)
  const OrderModel = {
    async findOneAndUpdate(filter, update) {
      if (filter.cancellationReason === 'payment_timeout' && filter.stockReservationStatus === 'released') {
        if (order.status !== 'cancelled' || order.cancellationReason !== 'payment_timeout' || order.stockReservationStatus !== 'released') return null
      } else if (filter.status === 'cancelled' && filter.stockReservationStatus === 'reserving') {
        if (order.status !== 'cancelled' || order.stockReservationStatus !== 'reserving') return null
      } else if (filter.status?.$in) {
        const eligibleStatus = filter.status.$in.includes(order.status)
        const eligibleReservation = order.stockReservationStatus === 'releasing'
          || (['reserving', 'reserved'].includes(order.stockReservationStatus) && !order.stockReleasedAt)
          || (order.status === 'cancelled' && order.stockReservationStatus === 'reserving' && Boolean(order.stockReleasedAt))
        if (!eligibleStatus || !eligibleReservation) return null
      }
      if (update.$set) Object.assign(order, update.$set)
      if (update.$unset) for (const key of Object.keys(update.$unset)) delete order[key]
      return structuredClone(order)
    },
    async updateOne(_filter, update) { Object.assign(order, update.$set); return { modifiedCount: 1 } },
    async findById() { return order },
    find(filter) {
      return {
        select() { return this },
        async lean() { return order.status === filter.status && (filter.paymentMethod.$ne !== order.paymentMethod) && order.createdAt <= filter.createdAt.$lte ? [{ _id: order._id }] : [] },
      }
    },
  }
  const ProductModel = {
    async findOneAndUpdate(filter, update) {
      if (filter._id !== product._id) return null
      if (filter.reservationKeys && !product.reservationKeys.includes(filter.reservationKeys)) return null
      if (filter.stock && product.stock < filter.stock.$gte) return null
      if (update.$pull) product.reservationKeys = product.reservationKeys.filter((key) => key !== update.$pull.reservationKeys)
      if (update.$addToSet && !product.reservationKeys.includes(update.$addToSet.reservationKeys)) product.reservationKeys.push(update.$addToSet.reservationKeys)
      if (update.$inc) product.stock += update.$inc.stock
      return structuredClone(product)
    },
  }
  return { order, product, OrderModel, ProductModel }
}

const makeOrder = (overrides = {}) => ({
  _id: 'order-1', status: 'pending', paymentMethod: 'razorpay', stockReservationStatus: 'reserved', createdAt: new Date('2026-12-26T00:00:00Z'),
  lines: [{ _id: 'line-1', productId: 'sari-1', quantity: 2, unitPricePaise: 125000, reservationKey: 'order-1:line-1' }],
  cartId: 'cart-1', guestEmail: 'buyer@example.com', orderNumber: 'VS-1', totalPaise: 250000, ...overrides,
})
const makeProduct = (overrides = {}) => ({ _id: 'sari-1', stock: 3, reservationKeys: ['order-1:line-1'], ...overrides })

test('1. timeout and cancellation release reserved stock once; late payment reacquires it or triggers a refund', async (t) => {
  await t.test('the timeout reaper returns each reservation exactly once', async () => {
    const { order, product, OrderModel, ProductModel } = memoryStore(makeOrder(), makeProduct())
    const now = new Date('2026-12-27T00:00:00Z')
    assert.equal(await releaseExpiredReservations({ OrderModel, ProductModel, now, ttlMs: 30 * 60_000 }), 1)
    assert.equal(product.stock, 5)
    assert.equal(order.cancellationReason, 'payment_timeout')
    assert.equal(order.stockReservationStatus, 'released')
    assert.equal(await releaseExpiredReservations({ OrderModel, ProductModel, now, ttlMs: 30 * 60_000 }), 0)
    assert.equal(product.stock, 5)
  })
  await t.test('the 30-minute payment reaper ignores Cash on Delivery orders', async () => {
    const { order, product, OrderModel, ProductModel } = memoryStore(makeOrder({ paymentMethod: 'cod' }), makeProduct())
    assert.equal(await releaseExpiredReservations({ OrderModel, ProductModel, now: new Date('2026-12-27T00:00:00Z'), ttlMs: 30 * 60_000 }), 0)
    assert.equal(order.status, 'pending')
    assert.equal(product.stock, 3)
  })
  await t.test('explicit cancellation returns stock and late captured payment reserves it again', async () => {
    const { order, product, OrderModel, ProductModel } = memoryStore(makeOrder(), makeProduct())
    assert.equal(await releaseOrderStock({ orderId: order._id, reason: 'admin_cancelled', OrderModel, ProductModel }), true)
    assert.equal(product.stock, 5)
    const refundCalls = []
    const payment = { orderId: order._id, amountPaise: 250000, status: 'captured', async save() {} }
    const result = await processCapturedPayment({ payment, OrderModel, ProductModel, CartModel: { async updateOne() {} }, UserModel: {}, sendMailFn: async () => {}, refundPayment: async (record) => refundCalls.push(record) })
    assert.equal(result.refunded, true)
    assert.equal(refundCalls.length, 1)
  })
  await t.test('a timeout payment can reclaim available stock after release', async () => {
    const { order, product, OrderModel, ProductModel } = memoryStore(makeOrder({ status: 'cancelled', stockReservationStatus: 'released', stockReleasedAt: new Date(), cancellationReason: 'payment_timeout' }), makeProduct({ stock: 4, reservationKeys: [] }))
    const payment = { orderId: order._id, amountPaise: 250000, status: 'captured', async save() {} }
    const result = await processCapturedPayment({ payment, OrderModel, ProductModel, CartModel: { async updateOne() {} }, UserModel: {}, sendMailFn: async () => {}, refundPayment: async () => assert.fail('should reserve, not refund') })
    assert.equal(result.order.status, 'paid')
    assert.equal(product.stock, 2)
    assert.equal(product.reservationKeys.length, 1)
  })
  await t.test('a capture racing the timeout release completes the release before reclaiming stock', async () => {
    const { order, product, OrderModel, ProductModel } = memoryStore(makeOrder({ status: 'cancelled', stockReservationStatus: 'releasing', cancellationReason: 'payment_timeout' }), makeProduct())
    const payment = { orderId: order._id, amountPaise: 250000, status: 'captured', async save() {} }
    const result = await processCapturedPayment({ payment, OrderModel, ProductModel, CartModel: { async updateOne() {} }, UserModel: {}, sendMailFn: async () => {}, refundPayment: async () => assert.fail('should reclaim reserved stock') })
    assert.equal(result.order.status, 'paid')
    assert.equal(product.stock, 3)
    assert.deepEqual(product.reservationKeys, ['order-1:line-1'])
  })
})

test('2. checkout fingerprint changes when cart lines or delivery address changes', () => {
  const base = { cartId: 'cart-a', userId: 'user-a', email: 'buyer@example.com', address: { recipientName: 'A', phone: '+919876543210', line1: '1 Main St', city: 'Pune', state: 'MH', postalCode: '411001' }, lines: [{ productId: 'sari-a', blouseOption: 'Unstitched', quantity: 1 }] }
  const fingerprint = checkoutFingerprint(base)
  assert.equal(checkoutFingerprint({ ...base, lines: [{ ...base.lines[0], quantity: 2 }] }) === fingerprint, false)
  assert.equal(checkoutFingerprint({ ...base, address: { ...base.address, line1: '2 Main St' } }) === fingerprint, false)
  assert.equal(checkoutFingerprint({ ...base, lines: [...base.lines].reverse() }), fingerprint)
})

test('3. payment.captured is accepted after payment.failed and provider events deduplicate', () => {
  let status = 'created'
  let eventIds = []
  for (const [id, next] of [['evt-failed', 'failed'], ['evt-captured', 'captured']]) {
    const update = paymentEventUpdate(eventIds, id, next)
    assert.ok(update)
    eventIds.push(update.$addToSet.webhookEventIds)
    status = update.$set.status
  }
  assert.equal(status, 'captured')
  assert.equal(paymentEventUpdate(eventIds, 'evt-captured', 'captured'), null)
  assert.equal(paymentCanCapture('failed'), true)
  assert.equal(paymentCanCapture('refunded'), false)
})

test('4. one return is indexed per order item; refund waits for approval and uses item quantity', () => {
  assert.equal(StoreReturn.schema.path('orderItemId').options.unique, true)
  assert.equal(returnTransitionAllowed('requested', 'refund'), false)
  assert.equal(returnTransitionAllowed('requested', 'approved'), true)
  assert.equal(returnTransitionAllowed('approved', 'refund'), true)
  assert.equal(returnTransitionAllowed('refund_pending', 'refund'), false)
  assert.equal(refundAmountForLine({ unitPricePaise: 125000, quantity: 3 }), 375000)
  assert.equal(refundAmountForLine({ unitPricePaise: 125000, quantity: 0 }), 0)
})

test('5. a phone can attach only after OTP verification, sign-in, CSRF, and uniqueness checks', () => {
  assert.equal(canAttachVerifiedPhone({ verified: false, authenticated: true, csrfValid: true, phoneOwnedByAnother: false }), false)
  assert.equal(canAttachVerifiedPhone({ verified: true, authenticated: false, csrfValid: true, phoneOwnedByAnother: false }), false)
  assert.equal(canAttachVerifiedPhone({ verified: true, authenticated: true, csrfValid: false, phoneOwnedByAnother: false }), false)
  assert.equal(canAttachVerifiedPhone({ verified: true, authenticated: true, csrfValid: true, phoneOwnedByAnother: true }), false)
  assert.equal(canAttachVerifiedPhone({ verified: true, authenticated: true, csrfValid: true, phoneOwnedByAnother: false }), true)
})

test('6. product uploads require an admin session and valid CSRF; route uses Express request/response arguments', async () => {
  assert.equal(uploadAuthorized({ session: { user: { role: 'admin' } }, csrfValid: true }), true)
  assert.equal(uploadAuthorized({ session: { user: { role: 'admin' } }, csrfValid: false }), false)
  assert.equal(uploadAuthorized({ session: { user: { role: 'customer' } }, csrfValid: true }), false)
  const route = await readFile(new URL('../backend/routes/upload.mjs', import.meta.url), 'utf8')
  assert.match(route, /uploadProductImage\(request,response\)/)
  assert.match(route, /getSession\(request\)/)
  assert.match(route, /uploadAuthorized\(/)
})

test('7. account and admin routes share the login page and both API clients use the same CSRF cookie token', async () => {
  const app = await readFile(new URL('../frontend/src/App.tsx', import.meta.url), 'utf8')
  const routes = await readFile(new URL('../frontend/src/storefront/routes.ts', import.meta.url), 'utf8')
  const api = await readFile(new URL('../frontend/src/lib/api.ts', import.meta.url), 'utf8')
  assert.match(app, /screen === \"Account\" && !user[\s\S]*?return loginPage/)
  assert.match(app, /screen === \"Admin\"[\s\S]*?<AdminPage[\s\S]*?: loginPage/)
  assert.match(routes, /Account:\s*"\/account"/)
  assert.match(routes, /Admin:\s*"\/admin"/)
  assert.match(api, /let csrfToken = ""/)
  const session = { csrfToken: 'same-token' }
  assert.equal(verifyCsrf({ headers: { cookie: 'sumitra_csrf=same-token', 'x-csrf-token': 'same-token' } }, session), true)
  assert.equal(verifyCsrf({ headers: { cookie: 'sumitra_csrf=other', 'x-csrf-token': 'same-token' } }, session), false)
})

test('8. a failed email delivery does not fail payment processing', async () => {
  const logs = []
  const sent = await sendOrderEmailSafely(async () => { throw new Error('SMTP down') }, { to: 'buyer@example.com' }, (...args) => logs.push(args))
  assert.equal(sent, false)
  assert.equal(logs.length, 1)
})

test('9. login uses Sumitra Collection branding, working social options, and policy links', async () => {
  const login = await readFile(new URL('../frontend/src/pages/auth/LoginPage.tsx', import.meta.url), 'utf8')
  const brand = await readFile(new URL('../frontend/src/config/brand.ts', import.meta.url), 'utf8')
  assert.match(login, /brand\.name/)
  assert.match(brand, /Sumitra Collection/)
  assert.match(login, /Continue with WhatsApp/)
  assert.match(login, /Continue with Google/)
  assert.match(login, /Continue with Apple/)
  assert.match(login, /onSocialAuth/)
  assert.match(login, /whatsappHref/)
  assert.match(login, /onPolicy\?\.\("terms"\)/)
  assert.match(login, /onPolicy\?\.\("privacy"\)/)
})

test('10. production requires a secure public base URL', () => {
  assert.throws(() => requiredPublicBaseUrl('', 'production'), /PUBLIC_BASE_URL is required/)
  assert.throws(() => requiredPublicBaseUrl('http://shop.example', 'production'), /HTTPS origin/)
  assert.equal(requiredPublicBaseUrl('https://shop.example/path', 'production'), 'https://shop.example')
  assert.equal(requiredPublicBaseUrl('', 'development'), '')
})

test('11. COD admin actions require delivery and confirmed return receipt', async () => {
  const admin = await readFile(new URL('../frontend/src/pages/admin/AdminPage.tsx', import.meta.url), 'utf8')
  assert.match(admin, /order\.paymentMethod === "cod" && order\.status === "delivered" && order\.paymentStatus === "due"/)
  assert.match(admin, /order\.paymentMethod === "cod" && order\.status === "shipped" && !order\.deliveryRefusedAt/)
  assert.match(admin, /window\.confirm\(`Confirm that the refused parcel/)
  assert.match(admin, /JSON\.stringify\(\{ action: "delivery_refused", confirmed: true \}\)/)
})
