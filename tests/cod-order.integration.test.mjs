import assert from 'node:assert/strict'
import test from 'node:test'
import { MongoMemoryServer } from 'mongodb-memory-server'

const mongod = await MongoMemoryServer.create({ instance: { dbName: 'sumitra_cod_test' } })
process.env.MONGODB_URI = mongod.getUri('sumitra_cod_test')
process.env.NODE_ENV = 'test'
process.env.PUBLIC_BASE_URL = 'http://localhost:8443'
process.env.PAYMENTS_ENABLED = 'false'
process.env.TWILIO_ACCOUNT_SID = ''
process.env.TWILIO_AUTH_TOKEN = ''
process.env.TWILIO_FROM = ''

const [{ handleApi, stopReservationReaper }, models, security] = await Promise.all([
  import('../backend/api.mjs'),
  import('../backend/models.mjs'),
  import('../backend/services/security.mjs'),
])
const { Cart, Order, Product, User, closeDatabase } = models
await models.ensureDatabase()
const server = handleApi.listen(0, '127.0.0.1')
await new Promise((resolve) => server.once('listening', resolve))
const origin = `http://127.0.0.1:${server.address().port}`
const request = (route, options = {}) => fetch(`${origin}${route}`, options)
const json = (value) => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) })

try {
  await test('places a COD order once, clears its bag once, and restores stock once on cancellation', async () => {
    const cartId = 'cod-test-cart-0001'
    const checkoutKey = 'cod-test-checkout-key-001'
    await Product.create({ _id: 'cod-test-sari', name: 'Test Kanjivaram', image: '/test.webp', pricePaise: 250000, category: 'Kanjivaram', stock: 4 })
    await Cart.create({ _id: cartId, lines: [{ productId: 'cod-test-sari', blouseOption: 'Unstitched', quantity: 2 }] })
    await User.create({ email: 'cod-admin@example.com', fullName: 'COD Admin', passwordHash: await security.hashPassword('SecurePass1234'), role: 'admin' })

    let otpCode = ''
    let confirmationEmailCount = 0
    const originalInfo = console.info
    console.info = (...args) => {
      const line = args.join(' ')
      const code = line.match(/Sumitra Collection development OTP for .*: (\d{6})/)
      if (code) otpCode = code[1]
      if (line.startsWith('Mail preview for cod-customer@example.com: Sumitra Collection order')) confirmationEmailCount += 1
    }
    try {
      const phone = '+919876543210'
      const otpRequest = await request('/api/auth/otp/request', { method: 'POST', ...json({ phone }) })
      assert.equal(otpRequest.status, 200)
      assert.ok(otpCode)
      const otpVerify = await request('/api/auth/otp/verify', { method: 'POST', ...json({ phone, code: otpCode, purpose: 'guest_checkout' }) })
      assert.equal(otpVerify.status, 200)
      const verificationCookie = otpVerify.headers.getSetCookie().find((cookie) => cookie.startsWith('sumitra_guest_phone=')).split(';')[0]

      const checkoutInput = { checkoutKey, email: 'cod-customer@example.com', address: { recipientName: 'Test Buyer', phone, line1: '1 Test Road', city: 'Pune', state: 'Maharashtra', postalCode: '411001' } }
      const place = () => request('/api/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Cart-Id': cartId, Cookie: verificationCookie }, body: JSON.stringify(checkoutInput) })
      const placedResponse = await place()
      assert.equal(placedResponse.status, 201)
      const placed = await placedResponse.json()
      assert.equal(placed.order.status, 'placed')
      assert.equal(placed.paymentMethod, 'cod')
      assert.equal(placed.paymentStatus, 'due')

      let product = await Product.findById('cod-test-sari').lean()
      let cart = await Cart.findById(cartId).lean()
      assert.equal(product.stock, 2)
      assert.equal(product.reservationKeys.length, 1)
      assert.deepEqual(cart.lines, [])
      assert.equal(await Order.countDocuments({ cartId }), 1)
      assert.equal(confirmationEmailCount, 1)

      const duplicateResponse = await place()
      assert.equal(duplicateResponse.status, 200)
      assert.equal((await duplicateResponse.json()).alreadyPlaced, true)
      assert.equal(await Order.countDocuments({ cartId }), 1)
      assert.equal((await Product.findById('cod-test-sari').lean()).stock, 2)
      assert.equal(confirmationEmailCount, 1)

      const loginResponse = await request('/api/auth/login', { method: 'POST', ...json({ email: 'cod-admin@example.com', password: 'SecurePass1234' }) })
      assert.equal(loginResponse.status, 200)
      const cookies = loginResponse.headers.getSetCookie().map((cookie) => cookie.split(';')[0]).join('; ')
      const identityResponse = await request('/api/auth/me', { headers: { Cookie: cookies } })
      const { csrfToken } = await identityResponse.json()
      const collectResponse = await request(`/api/admin/orders/${placed.order.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Cookie: cookies, 'X-CSRF-Token': csrfToken }, body: JSON.stringify({ paymentStatus: 'collected' }) })
      assert.equal(collectResponse.status, 200)
      assert.equal((await Order.findById(placed.order.id).lean()).paymentStatus, 'collected')

      const cancel = () => request(`/api/admin/orders/${placed.order.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Cookie: cookies, 'X-CSRF-Token': csrfToken }, body: JSON.stringify({ status: 'cancelled' }) })
      const cancelledResponse = await cancel()
      assert.equal(cancelledResponse.status, 200)
      const cancelled = await Order.findById(placed.order.id).lean()
      assert.equal(cancelled.status, 'cancelled')
      assert.equal(cancelled.stockReservationStatus, 'released')
      product = await Product.findById('cod-test-sari').lean()
      assert.equal(product.stock, 4)
      assert.deepEqual(product.reservationKeys, [])

      const repeatedCancel = await cancel()
      assert.equal(repeatedCancel.status, 409)
      assert.equal((await Product.findById('cod-test-sari').lean()).stock, 4)
    } finally {
      console.info = originalInfo
    }
  })
} finally {
  await new Promise((resolve) => server.close(resolve))
  stopReservationReaper()
  await closeDatabase()
  await mongod.stop()
}
