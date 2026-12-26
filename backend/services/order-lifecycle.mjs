import { createHash } from 'node:crypto'

export const RESERVATION_TTL_MS = 30 * 60 * 1000

export const ORDER_STATUS_TRANSITIONS = Object.freeze({
  pending: ['cancelled'],
  placed: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'shipped', 'cancelled'],
  paid: ['processing'],
  processing: ['shipped'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
  return_requested: [],
  returned: [],
  refund_pending: [],
  refunded: [],
})

export const orderStatusTransitionAllowed = (from, to) => Boolean(ORDER_STATUS_TRANSITIONS[from]?.includes(to))

export const reservationKey = (orderId, lineId) => `${orderId}:${lineId}`

export function checkoutFingerprint({ cartId, userId, email, address, lines, promoCode }) {
  const canonical = {
    cartId,
    userId: String(userId || ''),
    email: String(email || '').toLowerCase(),
    promoCode: String(promoCode || '').toUpperCase(),
    address: {
      recipientName: address.recipientName,
      phone: address.phone,
      line1: address.line1,
      line2: address.line2 || '',
      city: address.city,
      state: address.state,
      postalCode: address.postalCode,
      countryCode: address.countryCode || 'IN',
    },
    lines: [...lines]
      .map((line) => ({ productId: line.productId, blouseOption: line.blouseOption, quantity: line.quantity }))
      .sort((a, b) => `${a.productId}:${a.blouseOption}`.localeCompare(`${b.productId}:${b.blouseOption}`)),
  }
  return createHash('sha256').update(JSON.stringify(canonical)).digest('hex')
}

export function paymentEventUpdate(eventIds, eventId, status) {
  const known = Array.isArray(eventIds) ? eventIds : []
  if (known.includes(eventId)) return null
  return { $addToSet: { webhookEventIds: eventId }, $set: { status } }
}

export function refundAmountForLine(line) {
  if (!line || !Number.isSafeInteger(line.unitPricePaise) || !Number.isInteger(line.quantity) || line.unitPricePaise < 0 || line.quantity < 1) return 0
  return line.unitPricePaise * line.quantity
}

export const canStartRefund = (status) => ['approved', 'received'].includes(status)
export const returnTransitionAllowed = (status, action) => {
  if (action === 'refund') return ['approved', 'received'].includes(status)
  if (action === 'approved' || action === 'rejected') return status === 'requested'
  if (action === 'received') return status === 'approved'
  return false
}
export const paymentCanCapture = (status) => !['refund_pending', 'refunded'].includes(status)
export const canAttachVerifiedPhone = ({ verified, authenticated, csrfValid, phoneOwnedByAnother }) => Boolean(verified && authenticated && csrfValid && !phoneOwnedByAnother)
export const uploadAuthorized = ({ session, csrfValid }) => Boolean(session?.user?.role === 'admin' && csrfValid)

export function requiredPublicBaseUrl(value, nodeEnv) {
  if (nodeEnv !== 'production') return value || ''
  if (!value) throw new Error('PUBLIC_BASE_URL is required in production.')
  let url
  try {
    url = new URL(value)
  } catch {
    throw new Error('PUBLIC_BASE_URL must be a valid HTTPS origin in production.')
  }
  if (url.protocol !== 'https:' || url.username || url.password) throw new Error('PUBLIC_BASE_URL must be a valid HTTPS origin in production.')
  return url.origin
}

export async function sendOrderEmailSafely(sendMail, options, log = console.error) {
  try {
    await sendMail(options)
    return true
  } catch (error) {
    log('Order email delivery failed:', error instanceof Error ? error.message : String(error))
    return false
  }
}

export async function sendOrderConfirmationOnce({ orderId, OrderModel, recipient, orderNumber, sendMailFn, now = new Date(), log = console.error }) {
  if (!recipient) return false
  const claimed = await OrderModel.findOneAndUpdate(
    { _id: orderId, status: 'placed', confirmationEmailClaimedAt: { $exists: false } },
    { $set: { confirmationEmailClaimedAt: now } },
    { new: true },
  )
  if (!claimed) return false
  return sendOrderEmailSafely(
    sendMailFn,
    {
      to: recipient,
      subject: `Sumitra Collection order ${orderNumber} confirmed`,
      text: `Your Cash on Delivery order ${orderNumber} has been placed. We’ll send delivery updates by email.`,
    },
    log,
  )
}

async function sendPaymentConfirmationOnce({ order, OrderModel, UserModel, sendMailFn, now, log }) {
  if (!order?._id) return false
  const recipient = order.guestEmail || (order.userId && UserModel?.findById ? (await UserModel.findById(order.userId).select('email').lean())?.email : '')
  if (!recipient) return false
  const claimed = await OrderModel.findOneAndUpdate(
    {
      _id: order._id,
      status: { $in: ['paid', 'processing', 'shipped', 'delivered'] },
      confirmationEmailClaimedAt: { $exists: false },
    },
    { $set: { confirmationEmailClaimedAt: now } },
    { new: true },
  )
  if (!claimed) return false
  return sendOrderEmailSafely(
    sendMailFn,
    {
      to: recipient,
      subject: `Sumitra Collection order ${order.orderNumber} confirmed`,
      text: `Your payment is confirmed. Order ${order.orderNumber} is now being prepared.`,
    },
    log,
  )
}

async function refundCapturedPayment({ payment, order, refundPayment, OrderModel }) {
  const refund = await refundPayment(payment)
  if (refund?.id) payment.providerRefundId = refund.id
  payment.status = 'refund_pending'
  await payment.save()
  if (order?._id) await OrderModel.updateOne({ _id: order._id }, { $set: { paymentStatus: 'refund_pending' } })
  return { processed: true, refunded: true, order }
}

export async function processCapturedPayment({
  payment,
  OrderModel,
  ProductModel,
  CartModel,
  UserModel,
  sendMailFn,
  refundPayment,
  log = console.error,
  now = new Date(),
}) {
  if (!payment || !paymentCanCapture(payment.status)) return { processed: false, reason: 'payment_not_capturable' }
  let order = await OrderModel.findById(payment.orderId)
  if (!order) return { processed: false, reason: 'order_missing' }

  let paidOrder = null
  let alreadyProcessed = false

  if (order.status === 'pending' && order.stockReservationStatus === 'reserved') {
    paidOrder = await OrderModel.findOneAndUpdate(
      { _id: order._id, status: 'pending', stockReservationStatus: 'reserved' },
      { $set: { status: 'paid', paymentStatus: 'paid' } },
      { new: true },
    )
    if (!paidOrder) {
      order = await OrderModel.findById(payment.orderId)
      if (!order) return { processed: false, reason: 'order_missing' }
    }
  }

  if (!paidOrder) {
    if (['paid', 'processing', 'shipped', 'delivered'].includes(order.status)) {
      alreadyProcessed = true
      paidOrder = order
    } else if (order.status === 'pending') {
      return { processed: false, reason: order.stockReservationStatus === 'reserving' ? 'reservation_in_progress' : 'order_not_payable' }
    } else if (order.status === 'cancelled' && order.cancellationReason === 'payment_timeout') {
      if (order.stockReservationStatus === 'releasing' || (order.stockReservationStatus === 'reserved' && !order.stockReleasedAt)) {
        await releaseOrderStock({ orderId: order._id, reason: 'payment_timeout', OrderModel, ProductModel, now })
      } else if (order.stockReservationStatus === 'reserving') {
        return { processed: false, reason: 'reservation_in_progress' }
      }
      const reservation = await reserveReleasedOrder({ orderId: order._id, OrderModel, ProductModel })
      if (!reservation.claimed) {
        const current = await OrderModel.findById(order._id)
        if (current && ['paid', 'processing', 'shipped', 'delivered'].includes(current.status)) {
          alreadyProcessed = true
          paidOrder = current
        } else {
          return { processed: false, reason: 'reservation_in_progress' }
        }
      } else if (!reservation.reserved) {
        const current = (await OrderModel.findById(order._id)) || order
        return refundCapturedPayment({ payment, order: current, refundPayment, OrderModel })
      } else {
        paidOrder = reservation.order
      }
    } else if (order.status === 'cancelled') {
      return refundCapturedPayment({ payment, order, refundPayment, OrderModel })
    } else {
      return { processed: false, reason: 'order_not_payable' }
    }
  }

  if (alreadyProcessed) {
    await sendPaymentConfirmationOnce({ order: paidOrder, OrderModel, UserModel, sendMailFn, now, log })
    return { processed: false, reason: 'already_processed', order: paidOrder }
  }

  if (paidOrder.cartId) await CartModel.updateOne({ _id: paidOrder.cartId }, { $set: { lines: [] } })
  await sendPaymentConfirmationOnce({ order: paidOrder, OrderModel, UserModel, sendMailFn, now, log })
  return { processed: true, order: paidOrder }
}

export async function releaseOrderStock({ orderId, reason, OrderModel, ProductModel, now = new Date() }) {
  const order = await OrderModel.findOneAndUpdate(
    {
      _id: orderId,
      status: { $in: ['pending', 'placed', 'confirmed', 'cancelled'] },
      $or: [
        { stockReservationStatus: { $in: ['reserving', 'reserved'] }, stockReleasedAt: { $exists: false } },
        { stockReservationStatus: 'releasing' },
        { status: 'cancelled', stockReservationStatus: 'reserving', stockReleasedAt: { $exists: true } },
      ],
    },
    { $set: { status: 'cancelled', stockReservationStatus: 'releasing', cancellationReason: reason } },
    { new: true },
  )
  if (!order) return false
  for (const line of order.lines) {
    const key = line.reservationKey || reservationKey(order._id, line._id)
    await ProductModel.findOneAndUpdate({ _id: line.productId, reservationKeys: key }, { $pull: { reservationKeys: key }, $inc: { stock: line.quantity } }, { new: true })
  }
  await OrderModel.updateOne({ _id: order._id, stockReservationStatus: 'releasing' }, { $set: { stockReservationStatus: 'released', stockReleasedAt: now } })
  return true
}

export async function releaseRefusedDeliveryStock({ orderId, OrderModel, ProductModel, now = new Date() }) {
  let order = await OrderModel.findOneAndUpdate(
    {
      _id: orderId,
      status: 'shipped',
      paymentMethod: 'cod',
      stockReservationStatus: 'reserved',
      stockReleasedAt: { $exists: false },
      deliveryRefusedAt: { $exists: false },
    },
    { $set: { status: 'returned', stockReservationStatus: 'releasing', deliveryRefusedAt: now } },
    { new: true },
  )
  if (!order) {
    order = await OrderModel.findById(orderId)
    if (!order || order.status !== 'returned' || !order.deliveryRefusedAt || order.stockReservationStatus !== 'releasing') return false
  }

  for (const line of order.lines) {
    const key = line.reservationKey || reservationKey(order._id, line._id)
    await ProductModel.findOneAndUpdate(
      { _id: line.productId, reservationKeys: key },
      { $pull: { reservationKeys: key }, $inc: { stock: line.quantity } },
      { new: true },
    )
  }

  const released = await OrderModel.findOneAndUpdate(
    { _id: order._id, status: 'returned', stockReservationStatus: 'releasing' },
    { $set: { stockReservationStatus: 'released', stockReleasedAt: now } },
    { new: true },
  )
  return Boolean(released)
}

export async function releaseExpiredReservations({ OrderModel, ProductModel, now = new Date(), ttlMs = RESERVATION_TTL_MS }) {
  const stale = await OrderModel.find({
    status: 'pending',
    paymentMethod: { $ne: 'cod' },
    stockReservationStatus: { $in: ['reserving', 'reserved'] },
    stockReleasedAt: { $exists: false },
    createdAt: { $lte: new Date(now.getTime() - ttlMs) },
  })
    .select('_id')
    .lean()
  let released = 0
  for (const item of stale) {
    if (await releaseOrderStock({ orderId: item._id, reason: 'payment_timeout', OrderModel, ProductModel, now })) released++
  }
  return released
}

export async function reserveReleasedOrder({ orderId, OrderModel, ProductModel }) {
  const order = await OrderModel.findOneAndUpdate(
    { _id: orderId, status: 'cancelled', cancellationReason: 'payment_timeout', stockReservationStatus: 'released' },
    { $set: { stockReservationStatus: 'reserving' } },
    { new: true },
  )
  if (!order) return { claimed: false, reserved: false }
  for (const line of order.lines) {
    const key = line.reservationKey || reservationKey(order._id, line._id)
    const result = await ProductModel.findOneAndUpdate(
      { _id: line.productId, stock: { $gte: line.quantity } },
      { $inc: { stock: -line.quantity }, $addToSet: { reservationKeys: key } },
      { new: true },
    )
    if (!result) {
      await releaseOrderStock({ orderId: order._id, reason: 'payment_timeout', OrderModel, ProductModel })
      return { claimed: true, reserved: false }
    }
  }
  const paid = await OrderModel.findOneAndUpdate(
    { _id: order._id, status: 'cancelled', stockReservationStatus: 'reserving' },
    { $set: { status: 'paid', stockReservationStatus: 'reserved', paymentStatus: 'paid' }, $unset: { stockReleasedAt: 1, cancellationReason: 1 } },
    { new: true },
  )
  if (!paid) {
    await releaseOrderStock({ orderId: order._id, reason: 'payment_timeout', OrderModel, ProductModel })
    return { claimed: true, reserved: false }
  }
  return { claimed: true, reserved: true, order: paid }
}

export async function synchronizeOrderRefundState({ orderId, OrderModel, PaymentModel, StoreReturnModel }) {
  const order = await OrderModel.findById(orderId)
  if (!order) return null
  const [payment, returns] = await Promise.all([
    PaymentModel.findOne({ orderId: order._id }),
    StoreReturnModel.find({ orderId: order._id }).lean(),
  ])
  const itemTotal = order.lines.reduce((sum, line) => sum + (Number(line.unitPricePaise) || 0) * (Number(line.quantity) || 0), 0)
  const refundedTotal = returns.filter((item) => item.status === 'refunded').reduce((sum, item) => sum + (Number(item.refundAmountPaise) || 0), 0)
  const pendingRefund = returns.some((item) => item.status === 'refund_pending')
  const allRefunded = itemTotal > 0 && refundedTotal >= itemTotal
  const update = {}
  if (allRefunded) {
    update.paymentStatus = 'refunded'
    if (order.status !== 'cancelled') update.status = 'refunded'
    if (payment && payment.status !== 'refunded') {
      payment.status = 'refunded'
      await payment.save()
    }
  } else {
    update.paymentStatus = pendingRefund ? 'refund_pending' : order.paymentMethod === 'cod' ? 'collected' : 'paid'
    if (payment?.status === 'refund_pending') {
      payment.status = 'captured'
      await payment.save()
    }
  }
  await OrderModel.updateOne({ _id: order._id }, { $set: update })
  return { allRefunded, paymentStatus: update.paymentStatus }
}
