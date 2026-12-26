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
  await test('COD delivery refusal restores stock once and collection requires delivery', async () => {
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
      let verificationCookie = otpVerify.headers.getSetCookie().find((cookie) => cookie.startsWith('sumitra_guest_phone=')).split(';')[0]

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
      const adminPatch = (orderId, body) => request(`/api/admin/orders/${orderId}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Cookie: cookies, 'X-CSRF-Token': csrfToken }, body: JSON.stringify(body) })
      const adminOrdersResponse = await request('/api/admin/orders', { headers: { Cookie: cookies, 'X-CSRF-Token': csrfToken } })
      assert.equal(adminOrdersResponse.status, 200)
      const adminOrder = (await adminOrdersResponse.json()).orders.find((order) => order.id === placed.order.id)
      assert.equal(adminOrder.customerName, 'Test Buyer')
      assert.equal(adminOrder.phone, '+919876543210')
      assert.deepEqual(adminOrder.address, { recipientName: 'Test Buyer', phone: '+919876543210', line1: '1 Test Road', line2: '', city: 'Pune', state: 'Maharashtra', postalCode: '411001', countryCode: 'IN' })
      assert.equal(adminOrder.deliveryFee, 0)
      assert.equal(adminOrder.discount, 0)
      assert.equal(adminOrder.total, 5000)
      assert.deepEqual(adminOrder.items[0], { id: adminOrder.items[0].id, productName: 'Test Kanjivaram', image: '/test.webp', quantity: 2, blouseOption: 'Unstitched' })
      const collectBeforeDelivery = await adminPatch(placed.order.id, { paymentStatus: 'collected' })
      assert.equal(collectBeforeDelivery.status, 409)
      assert.equal((await Order.findById(placed.order.id).lean()).paymentStatus, 'due')

      for (const status of ['confirmed', 'processing', 'shipped']) {
        const response = await adminPatch(placed.order.id, { status })
        assert.equal(response.status, 200)
      }
      const refuseWithoutConfirmation = await adminPatch(placed.order.id, { action: 'delivery_refused' })
      assert.equal(refuseWithoutConfirmation.status, 400)
      assert.equal((await Order.findById(placed.order.id).lean()).status, 'shipped')
      assert.equal((await Product.findById('cod-test-sari').lean()).stock, 2)
      const deliveryRefused = () => adminPatch(placed.order.id, { action: 'delivery_refused', confirmed: true })
      const refusedResponse = await deliveryRefused()
      assert.equal(refusedResponse.status, 200)
      const refusedOrder = await Order.findById(placed.order.id).lean()
      assert.equal(refusedOrder.status, 'returned')
      assert.equal(refusedOrder.stockReservationStatus, 'released')
      assert.ok(refusedOrder.deliveryRefusedAt)
      product = await Product.findById('cod-test-sari').lean()
      assert.equal(product.stock, 4)
      assert.deepEqual(product.reservationKeys, [])

      const repeatedRefusal = await deliveryRefused()
      assert.equal(repeatedRefusal.status, 409)
      assert.equal((await Product.findById('cod-test-sari').lean()).stock, 4)

      const deliveredCartId = 'cod-test-cart-0002'
      await Cart.create({ _id: deliveredCartId, lines: [{ productId: 'cod-test-sari', blouseOption: 'Ready to stitch', quantity: 1 }] })
      const verifyPhoneAgain = async () => {
        otpCode = ''
        const requested = await request('/api/auth/otp/request', { method: 'POST', ...json({ phone }) })
        assert.equal(requested.status, 200)
        assert.ok(otpCode)
        const verified = await request('/api/auth/otp/verify', { method: 'POST', ...json({ phone, code: otpCode, purpose: 'guest_checkout' }) })
        assert.equal(verified.status, 200)
        return verified.headers.getSetCookie().find((cookie) => cookie.startsWith('sumitra_guest_phone=')).split(';')[0]
      }
      const placeAdditionalOrder = (cartId, checkoutKey, phoneCookie) => request('/api/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Cart-Id': cartId, Cookie: phoneCookie },
        body: JSON.stringify({ ...checkoutInput, checkoutKey }),
      })
      verificationCookie = await verifyPhoneAgain()
      const deliveredResponse = await placeAdditionalOrder(deliveredCartId, 'cod-test-checkout-key-002', verificationCookie)
      assert.equal(deliveredResponse.status, 201)
      const deliveredOrder = (await deliveredResponse.json()).order
      assert.equal((await adminPatch(deliveredOrder.id, { paymentStatus: 'collected' })).status, 409)
      for (const status of ['confirmed', 'processing', 'shipped', 'delivered']) {
        const response = await adminPatch(deliveredOrder.id, { status })
        assert.equal(response.status, 200)
      }
      const collectDelivered = await adminPatch(deliveredOrder.id, { paymentStatus: 'collected' })
      assert.equal(collectDelivered.status, 200)
      assert.equal((await Order.findById(deliveredOrder.id).lean()).paymentStatus, 'collected')
      assert.equal((await adminPatch(deliveredOrder.id, { paymentStatus: 'collected' })).status, 409)

      const cancelledCartId = 'cod-test-cart-0003'
      await Cart.create({ _id: cancelledCartId, lines: [{ productId: 'cod-test-sari', blouseOption: 'Unstitched', quantity: 1 }] })
      verificationCookie = await verifyPhoneAgain()
      const cancelledResponse = await placeAdditionalOrder(cancelledCartId, 'cod-test-checkout-key-003', verificationCookie)
      assert.equal(cancelledResponse.status, 201)
      const cancelledOrder = (await cancelledResponse.json()).order
      assert.equal((await adminPatch(cancelledOrder.id, { status: 'cancelled' })).status, 200)
      assert.equal((await adminPatch(cancelledOrder.id, { paymentStatus: 'collected' })).status, 409)
      assert.equal((await Order.findById(cancelledOrder.id).lean()).paymentStatus, 'due')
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
