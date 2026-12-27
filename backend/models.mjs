import dotenv from 'dotenv'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import mongoose from 'mongoose'
import { requiredPublicBaseUrl } from './services/order-lifecycle.mjs'

const backendDirectory = path.dirname(fileURLToPath(import.meta.url))
dotenv.config({ path: path.join(backendDirectory, '.env') })

const { Schema, model, models } = mongoose
const addressSchema = new Schema(
  {
    recipientName: { type: String, required: true },
    phone: { type: String, required: true },
    line1: { type: String, required: true },
    line2: { type: String, default: '' },
    city: { type: String, required: true },
    state: { type: String, required: true },
    postalCode: { type: String, required: true },
    countryCode: { type: String, default: 'IN' },
    isDefault: { type: Boolean, default: false },
  },
  { _id: true },
)

const productSchema = new Schema(
  {
    _id: { type: String, required: true },
    name: { type: String, required: true },
    image: { type: String, required: true },
    images: { type: [String], default: [] },
    pricePaise: { type: Number, min: 0, required: true },
    category: { type: String, required: true },
    note: { type: String, default: '' },
    sku: String,
    description: { type: String, default: '' },
    material: { type: String, default: '' },
    color: { type: String, default: '' },
    careInstructions: { type: String, default: '' },
    blouseDetails: { type: String, default: '' },
    occasion: { type: String, default: '' },
    stock: { type: Number, min: 0, default: 0 },
    reservationKeys: { type: [String], default: [] },
    isVisible: { type: Boolean, default: true },
  },
  { timestamps: true, versionKey: false, collection: 'products' },
)
productSchema.index({ category: 1, isVisible: 1 })

const userSchema = new Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true, unique: true },
    passwordHash: { type: String, required: true },
    fullName: { type: String, default: '' },
    phone: { type: String, unique: true, sparse: true },
    role: { type: String, enum: ['customer', 'admin'], default: 'customer' },
    addresses: { type: [addressSchema], default: [] },
    wishlist: { type: [String], default: [] },
  },
  { timestamps: true, versionKey: false, collection: 'users' },
)

const cartLineSchema = new Schema(
  {
    productId: { type: String, required: true },
    blouseOption: { type: String, enum: ['Unstitched', 'Ready to stitch'], default: 'Unstitched' },
    quantity: { type: Number, min: 1, max: 20, required: true },
  },
  { _id: false },
)
const cartSchema = new Schema(
  {
    _id: { type: String, required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    lines: { type: [cartLineSchema], default: [] },
    expiresAt: { type: Date, default: () => new Date(Date.now() + 30 * 86400000), expires: 0 },
  },
  { timestamps: true, versionKey: false, collection: 'carts' },
)

const sessionSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    csrfToken: { type: String, required: true },
    expiresAt: { type: Date, required: true, expires: 0 },
    lastSeenAt: { type: Date, default: Date.now },
  },
  { timestamps: true, versionKey: false, collection: 'auth_sessions' },
)
const resetSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true, expires: 0 },
    usedAt: Date,
  },
  { timestamps: true, versionKey: false, collection: 'password_resets' },
)
const otpSchema = new Schema(
  {
    phone: { type: String, required: true, index: true },
    codeHash: { type: String, required: true },
    expiresAt: { type: Date, required: true, expires: 0 },
    attempts: { type: Number, default: 0 },
    consumedAt: Date,
  },
  { timestamps: true, versionKey: false, collection: 'auth_otps' },
)
const guestPhoneVerificationSchema = new Schema(
  {
    tokenHash: { type: String, required: true, unique: true },
    phone: { type: String, required: true, index: true },
    expiresAt: { type: Date, required: true, expires: 0 },
    usedAt: Date,
  },
  { timestamps: true, versionKey: false, collection: 'guest_phone_verifications' },
)
const rateLimitSchema = new Schema(
  { _id: String, windowStartedAt: { type: Date, required: true }, attempts: { type: Number, default: 1 } },
  { versionKey: false, collection: 'auth_rate_limits' },
)

const orderLineSchema = new Schema({
  productId: String,
  productName: { type: String, required: true },
  productImage: { type: String, required: true },
  unitPricePaise: { type: Number, required: true },
  quantity: { type: Number, min: 1, max: 20, required: true },
  blouseOption: { type: String, enum: ['Unstitched', 'Ready to stitch'], required: true },
  reservationKey: String,
}, { timestamps: true })

const orderSchema = new Schema(
  {
    orderNumber: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    guestEmail: { type: String, default: null },
    addressSnapshot: { type: Schema.Types.Mixed, required: true },
    subtotalPaise: { type: Number, required: true },
    discountPaise: { type: Number, min: 0, default: 0 },
    promoCode: { type: String, default: '' },
    deliveryPaise: { type: Number, required: true },
    totalPaise: { type: Number, required: true },
    status: {
      type: String,
      enum: [
        'pending', 'placed', 'confirmed', 'paid', 'processing', 'shipped', 'delivered',
        'cancelled', 'return_requested', 'returned', 'refund_pending', 'refunded',
      ],
      default: 'pending',
      index: true,
    },
    paymentMethod: { type: String, enum: ['cod', 'razorpay'], default: 'razorpay' },
    paymentStatus: {
      type: String,
      enum: ['due', 'collected', 'paid', 'refund_pending', 'refunded'],
      default: 'due',
    },
    courierName: String,
    trackingCode: String,
    deliveredAt: Date,
    deliveryRefusedAt: Date,
    checkoutKey: { type: String, unique: true, sparse: true },
    checkoutFingerprint: String,
    confirmationEmailClaimedAt: Date,
    customerPhone: String,
    cartId: String,
    stockReservationStatus: {
      type: String,
      enum: ['reserving', 'reserved', 'releasing', 'released'],
      default: 'reserving',
    },
    stockReleasedAt: Date,
    cancellationReason: String,
    lines: { type: [orderLineSchema], default: [] },
    statusEvents: {
      type: [new Schema({
        fromStatus: String,
        toStatus: { type: String, required: true },
        note: { type: String, default: '' },
        createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
        createdAt: { type: Date, default: Date.now },
      }, { _id: false })],
      default: [],
    },
  },
  { timestamps: true, versionKey: false, collection: 'orders' },
)
orderSchema.index({ userId: 1, createdAt: -1 })

const paymentSchema = new Schema(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    provider: { type: String, default: 'razorpay' },
    providerOrderId: { type: String, unique: true, sparse: true },
    providerPaymentId: { type: String, unique: true, sparse: true },
    providerRefundId: { type: String, unique: true, sparse: true },
    amountPaise: { type: Number, required: true },
    currency: { type: String, default: 'INR' },
    status: {
      type: String,
      enum: ['created', 'authorized', 'captured', 'failed', 'refund_pending', 'refunded'],
      default: 'created',
    },
    signatureVerifiedAt: Date,
    webhookEventIds: { type: [String], default: [] },
    providerOrderPayload: Schema.Types.Mixed,
    failureCode: String,
  },
  { timestamps: true, versionKey: false, collection: 'payments' },
)
const reviewSchema = new Schema(
  {
    productId: { type: String, required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    orderItemId: { type: Schema.Types.ObjectId, required: true, unique: true },
    rating: { type: Number, min: 1, max: 5, required: true },
    title: { type: String, default: '' },
    body: { type: String, default: '' },
    isVisible: { type: Boolean, default: true },
  },
  { timestamps: true, versionKey: false, collection: 'reviews' },
)
const returnSchema = new Schema(
  {
    orderId: { type: Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    orderItemId: { type: Schema.Types.ObjectId, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User' },
    reason: { type: String, required: true },
    status: {
      type: String,
      enum: ['requested', 'approved', 'rejected', 'received', 'refund_pending', 'refunded'],
      default: 'requested',
    },
    refundMethod: { type: String, enum: ['manual', 'razorpay'] },
    refundAmountPaise: Number,
    providerRefundId: { type: String, unique: true, sparse: true },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: Date,
  },
  { timestamps: true, versionKey: false, collection: 'returns' },
)
const subscriberSchema = new Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true, unique: true },
    status: { type: String, enum: ['subscribed', 'unsubscribed'], default: 'subscribed' },
    unsubscribedAt: Date,
  },
  { timestamps: true, versionKey: false, collection: 'subscribers' },
)

export const Product = models.Product || model('Product', productSchema)
export const User = models.User || model('User', userSchema)
export const Cart = models.Cart || model('Cart', cartSchema)
export const AuthSession = models.AuthSession || model('AuthSession', sessionSchema)
export const PasswordReset = models.PasswordReset || model('PasswordReset', resetSchema)
export const AuthOtp = models.AuthOtp || model('AuthOtp', otpSchema)
export const GuestPhoneVerification = models.GuestPhoneVerification || model('GuestPhoneVerification', guestPhoneVerificationSchema)
export const AuthRateLimit = models.AuthRateLimit || model('AuthRateLimit', rateLimitSchema)
export const Order = models.Order || model('Order', orderSchema)
export const Payment = models.Payment || model('Payment', paymentSchema)
export const Review = models.Review || model('Review', reviewSchema)
export const StoreReturn = models.StoreReturn || model('StoreReturn', returnSchema)
export const Subscriber = models.Subscriber || model('Subscriber', subscriberSchema)

const seedProducts = [
  {
    id: 'temple-maroon',
    name: 'Temple Border Kanjivaram',
    image: 'maroon',
    pricePaise: 1850000,
    category: 'Kanjivaram',
    note: 'Pure silk · Handwoven zari',
    stock: 8,
    material: 'Pure Kanjivaram silk',
    color: 'Deep maroon',
    occasion: 'Wedding & Bridal',
    description: 'A traditional Kanjivaram woven in pure mulberry silk with a temple border and handwoven gold zari. Made for weddings, family ceremonies and the moments you pass down.',
    careInstructions: 'Dry clean only. Store wrapped in soft muslin away from direct sunlight, and air once a year.',
    blouseDetails: 'Unstitched blouse piece in matching maroon silk with a woven zari border.',
  },
  {
    id: 'ivory-banarasi',
    name: 'Antique Gold Banarasi',
    image: 'ivory',
    pricePaise: 2290000,
    category: 'Banarasi',
    note: 'Silk brocade · Floral butis',
    stock: 6,
    material: 'Banarasi silk brocade',
    color: 'Ivory & antique gold',
    occasion: 'Festive Wear',
    description: 'An ivory Banarasi silk saree woven with delicate floral butis and an antique gold pallu. Its soft lustre makes it a graceful choice for engagements and festive evenings.',
    careInstructions: 'Dry clean only. Fold along different lines after wear and keep in a muslin cover.',
    blouseDetails: 'Unstitched ivory silk blouse piece with matching brocade border.',
  },
  {
    id: 'emerald-organza',
    name: 'Emerald Garden Organza',
    image: 'emerald',
    pricePaise: 1120000,
    category: 'Organza',
    note: 'Lightweight · Woven border',
    stock: 10,
    material: 'Silk organza',
    color: 'Emerald green',
    occasion: 'Festive Wear',
    description: 'Airy silk organza in a deep emerald hue, edged with a fine handwoven border. Lightweight and luminous, it is made for long celebrations and intimate festive gatherings.',
    careInstructions: 'Dry clean only. Steam lightly on low heat and store flat or on a padded hanger.',
    blouseDetails: 'Unstitched emerald silk blouse piece with a matching woven edge.',
  },
  {
    id: 'rose-chiffon',
    name: 'Rosewater Chiffon',
    image: 'rose',
    pricePaise: 960000,
    category: 'Chiffon',
    note: 'Soft drape · Fine zari edge',
    stock: 12,
    material: 'Pure georgette chiffon',
    color: 'Rose blush',
    occasion: 'Daily Elegance',
    description: 'A soft rosewater chiffon saree with a fine zari edge that drapes effortlessly. A quietly elegant piece for daytime gatherings, brunches and everyday celebrations.',
    careInstructions: 'Dry clean recommended. Gentle hand wash in cold water with a mild detergent; dry in shade.',
    blouseDetails: 'Unstitched rose chiffon blouse piece with a fine gold-toned edge.',
  },
  {
    id: 'mustard-silk',
    name: 'Sunlit Check Silk',
    image: 'mustard',
    pricePaise: 1575000,
    category: 'Kanjivaram',
    note: 'Mulberry silk · Checked weave',
    stock: 7,
    material: 'Mulberry silk',
    color: 'Sunlit mustard',
    occasion: 'Festive Wear',
    description: 'Sunlit mustard mulberry silk woven in a fine checked pattern with a contrast zari border. A warm, luminous drape for haldi, festive pujas and family portraits.',
    careInstructions: 'Dry clean only. Avoid perfume directly on the zari and store in breathable fabric.',
    blouseDetails: 'Unstitched contrast blouse piece in deep maroon silk with zari border.',
  },
  {
    id: 'teal-peacock',
    name: 'Peacock Teal Kanjivaram',
    image: 'teal',
    pricePaise: 1920000,
    category: 'Kanjivaram',
    note: 'Pure silk · Traditional motifs',
    stock: 5,
    material: 'Pure Kanjivaram silk',
    color: 'Peacock teal',
    occasion: 'Wedding & Bridal',
    description: 'A peacock teal Kanjivaram with traditional motifs and a rich contrast pallu, woven in pure silk by skilled hands. A statement heirloom for weddings and grand festivities.',
    careInstructions: 'Dry clean only. Store in muslin with a soft fold and keep away from moisture.',
    blouseDetails: 'Unstitched contrast blouse piece in deep gold silk with woven motifs.',
  },
  {
    id: 'bridal-ivory',
    name: 'Ivory Heirloom Bridal',
    image: 'bridal',
    pricePaise: 3290000,
    category: 'Bridal',
    note: 'Ceremonial silk · Gold zari',
    stock: 4,
    material: 'Ceremonial silk',
    color: 'Ivory & gold',
    occasion: 'Wedding & Bridal',
    description: 'Our ceremonial bridal saree in luminous ivory silk, richly worked with gold zari for the muhurat and the years of memories that follow. A heritage drape for the modern bride.',
    careInstructions: 'Dry clean only by a specialist. Store flat in a muslin cloth with acid-free tissue.',
    blouseDetails: 'Unstitched ivory bridal blouse piece with elaborate gold zari border and sleeves.',
  },
  {
    id: 'rust-silk',
    name: 'Sundried Rust Silk',
    image: 'rust',
    pricePaise: 1640000,
    category: 'Kanjivaram',
    note: 'Handloom silk · Temple border',
    stock: 9,
    material: 'Handloom silk',
    color: 'Sundried rust',
    occasion: 'Daily Elegance',
    description: 'Earthy sundried rust handloom silk with a subtle temple border. A warm, understated saree that moves easily from day ceremonies to evening dinners.',
    careInstructions: 'Dry clean only. Air after each wear and store folded in soft cotton fabric.',
    blouseDetails: 'Unstitched rust silk blouse piece with a matching temple border.',
  },
  {
    id: 'indigo-handloom',
    name: 'Indigo Handloom Cotton',
    image: 'teal',
    pricePaise: 385000,
    category: 'Handloom',
    note: 'Handloom cotton · Natural indigo',
    stock: 14,
    material: 'Handloom cotton',
    color: 'Indigo teal',
    occasion: 'Daily Elegance',
    description: 'A breathable handloom cotton saree dyed in natural indigo, finished with a quiet woven border. Made for everyday grace, work days and long summer afternoons.',
    careInstructions: 'Gentle hand wash separately in cold water with mild soap. Dry in shade and iron on medium heat.',
    blouseDetails: 'Unstitched matching handloom cotton blouse piece.',
  },
]

let connectPromise
let embeddedDatabase
async function resolveDatabaseUri() {
  const configured = process.env.MONGODB_URI || process.env.MONGO_URI
  if (configured) return configured
  if (process.env.NODE_ENV === 'production') throw new Error('MONGODB_URI is required in production. Set it in your environment.')
  if (embeddedDatabase) return embeddedDatabase.getUri('sumitra')
  try {
    const { MongoMemoryServer } = await import('mongodb-memory-server')
    embeddedDatabase = await MongoMemoryServer.create()
    console.warn('MONGODB_URI is not set — starting an in-memory MongoDB for local development. Data resets when the server stops; add MONGODB_URI to backend/.env for persistent data.')
    return embeddedDatabase.getUri('sumitra')
  } catch {
    throw new Error('MONGODB_URI is required. Copy backend/.env.example to backend/.env and start MongoDB.')
  }
}
export async function ensureDatabase() {
  process.env.PUBLIC_BASE_URL = requiredPublicBaseUrl(process.env.PUBLIC_BASE_URL, process.env.NODE_ENV)
  const uri = await resolveDatabaseUri()
  if (mongoose.connection.readyState === 1) return mongoose
  if (!connectPromise || mongoose.connection.readyState === 0) {
    connectPromise = mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 }).catch((error) => {
      connectPromise = undefined
      throw error
    })
  }
  await connectPromise
  await Promise.all([
    Product.init(), User.init(), Cart.init(), AuthSession.init(), PasswordReset.init(), AuthOtp.init(),
    GuestPhoneVerification.init(), AuthRateLimit.init(), Order.init(), Payment.init(), Review.init(),
    StoreReturn.init(), Subscriber.init(),
  ])
  for (const item of seedProducts) {
    await Product.updateOne(
      { _id: item.id },
      {
        $setOnInsert: {
          name: item.name,
          image: item.image,
          pricePaise: item.pricePaise,
          category: item.category,
          note: item.note,
          stock: item.stock,
          material: item.material,
          color: item.color,
          occasion: item.occasion,
          description: item.description,
          careInstructions: item.careInstructions,
          blouseDetails: item.blouseDetails,
          isVisible: true,
        },
      },
      { upsert: true },
    )
  }
  return mongoose
}
export async function closeDatabase() {
  connectPromise = undefined
  await mongoose.disconnect()
  if (embeddedDatabase) {
    const instance = embeddedDatabase
    embeddedDatabase = undefined
    await instance.stop().catch(() => {})
  }
}
