import dotenv from 'dotenv'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import mongoose from 'mongoose'
import { requiredPublicBaseUrl } from './order-lifecycle.mjs'

const backendDirectory=path.dirname(fileURLToPath(import.meta.url))
dotenv.config({path:path.join(backendDirectory,'.env')})

const { Schema, model, models } = mongoose
const addressSchema = new Schema({ recipientName:{type:String,required:true},phone:{type:String,required:true},line1:{type:String,required:true},line2:{type:String,default:''},city:{type:String,required:true},state:{type:String,required:true},postalCode:{type:String,required:true},countryCode:{type:String,default:'IN'},isDefault:{type:Boolean,default:false} },{_id:true})

const productSchema = new Schema({
  _id:{type:String,required:true},name:{type:String,required:true},image:{type:String,required:true},images:{type:[String],default:[]},pricePaise:{type:Number,min:0,required:true},category:{type:String,required:true},note:{type:String,default:''},sku:String,description:{type:String,default:''},material:{type:String,default:''},color:{type:String,default:''},careInstructions:{type:String,default:''},blouseDetails:{type:String,default:''},stock:{type:Number,min:0,default:0},reservationKeys:{type:[String],default:[]},isVisible:{type:Boolean,default:true},
},{timestamps:true,versionKey:false,collection:'products'})
productSchema.index({category:1,isVisible:1})

const userSchema = new Schema({email:{type:String,required:true,lowercase:true,trim:true,unique:true},passwordHash:{type:String,required:true},fullName:{type:String,default:''},phone:{type:String,unique:true,sparse:true},role:{type:String,enum:['customer','admin'],default:'customer'},addresses:{type:[addressSchema],default:[]},wishlist:{type:[String],default:[]}}, {timestamps:true,versionKey:false,collection:'users'})

const cartLineSchema = new Schema({productId:{type:String,required:true},blouseOption:{type:String,enum:['Unstitched','Ready to stitch'],default:'Unstitched'},quantity:{type:Number,min:1,max:20,required:true}},{_id:false})
const cartSchema = new Schema({_id:{type:String,required:true},userId:{type:Schema.Types.ObjectId,ref:'User',default:null},lines:{type:[cartLineSchema],default:[]},expiresAt:{type:Date,default:()=>new Date(Date.now()+30*86400000),expires:0}},{timestamps:true,versionKey:false,collection:'carts'})

const sessionSchema = new Schema({userId:{type:Schema.Types.ObjectId,ref:'User',required:true,index:true},tokenHash:{type:String,required:true,unique:true},csrfToken:{type:String,required:true},expiresAt:{type:Date,required:true,expires:0},lastSeenAt:{type:Date,default:Date.now}},{timestamps:true,versionKey:false,collection:'auth_sessions'})
const resetSchema = new Schema({userId:{type:Schema.Types.ObjectId,ref:'User',required:true,index:true},tokenHash:{type:String,required:true,unique:true},expiresAt:{type:Date,required:true,expires:0},usedAt:Date},{timestamps:true,versionKey:false,collection:'password_resets'})
const otpSchema = new Schema({phone:{type:String,required:true,index:true},codeHash:{type:String,required:true},expiresAt:{type:Date,required:true,expires:0},attempts:{type:Number,default:0},consumedAt:Date},{timestamps:true,versionKey:false,collection:'auth_otps'})
const rateLimitSchema = new Schema({_id:String,windowStartedAt:{type:Date,required:true},attempts:{type:Number,default:1}},{versionKey:false,collection:'auth_rate_limits'})

const orderLineSchema = new Schema({productId:String,productName:{type:String,required:true},productImage:{type:String,required:true},unitPricePaise:{type:Number,required:true},quantity:{type:Number,min:1,max:20,required:true},blouseOption:{type:String,enum:['Unstitched','Ready to stitch'],required:true},reservationKey:String},{timestamps:true})
const orderSchema = new Schema({orderNumber:{type:String,required:true,unique:true},userId:{type:Schema.Types.ObjectId,ref:'User',default:null,index:true},guestEmail:{type:String,default:null},addressSnapshot:{type:Schema.Types.Mixed,required:true},subtotalPaise:{type:Number,required:true},deliveryPaise:{type:Number,required:true},totalPaise:{type:Number,required:true},status:{type:String,enum:['pending','paid','processing','shipped','delivered','cancelled','return_requested','returned','refund_pending','refunded'],default:'pending',index:true},courierName:String,trackingCode:String,deliveredAt:Date,checkoutKey:{type:String,unique:true,sparse:true},checkoutFingerprint:String,customerPhone:String,cartId:String,stockReservationStatus:{type:String,enum:['reserving','reserved','releasing','released'],default:'reserving'},stockReleasedAt:Date,cancellationReason:String,lines:{type:[orderLineSchema],default:[]},statusEvents:{type:[new Schema({fromStatus:String,toStatus:{type:String,required:true},note:{type:String,default:''},createdBy:{type:Schema.Types.ObjectId,ref:'User'},createdAt:{type:Date,default:Date.now}},{_id:false})],default:[]}},{timestamps:true,versionKey:false,collection:'orders'})
orderSchema.index({userId:1,createdAt:-1})

const paymentSchema = new Schema({orderId:{type:Schema.Types.ObjectId,ref:'Order',required:true,index:true},provider:{type:String,default:'razorpay'},providerOrderId:{type:String,unique:true,sparse:true},providerPaymentId:{type:String,unique:true,sparse:true},providerRefundId:{type:String,unique:true,sparse:true},amountPaise:{type:Number,required:true},currency:{type:String,default:'INR'},status:{type:String,enum:['created','authorized','captured','failed','refund_pending','refunded'],default:'created'},signatureVerifiedAt:Date,webhookEventIds:{type:[String],default:[]},providerOrderPayload:Schema.Types.Mixed,failureCode:String},{timestamps:true,versionKey:false,collection:'payments'})
const reviewSchema = new Schema({productId:{type:String,required:true,index:true},userId:{type:Schema.Types.ObjectId,ref:'User',required:true},orderItemId:{type:Schema.Types.ObjectId,required:true,unique:true},rating:{type:Number,min:1,max:5,required:true},title:{type:String,default:''},body:{type:String,default:''},isVisible:{type:Boolean,default:true}},{timestamps:true,versionKey:false,collection:'reviews'})
const returnSchema = new Schema({orderId:{type:Schema.Types.ObjectId,ref:'Order',required:true,index:true},orderItemId:{type:Schema.Types.ObjectId,required:true,unique:true},userId:{type:Schema.Types.ObjectId,ref:'User'},reason:{type:String,required:true},status:{type:String,enum:['requested','approved','rejected','received','refund_pending','refunded'],default:'requested'},refundAmountPaise:Number,providerRefundId:{type:String,unique:true,sparse:true},reviewedBy:{type:Schema.Types.ObjectId,ref:'User'},reviewedAt:Date},{timestamps:true,versionKey:false,collection:'returns'})
const subscriberSchema = new Schema({email:{type:String,required:true,lowercase:true,trim:true,unique:true},status:{type:String,enum:['subscribed','unsubscribed'],default:'subscribed'},unsubscribedAt:Date},{timestamps:true,versionKey:false,collection:'subscribers'})

export const Product=models.Product||model('Product',productSchema)
export const User=models.User||model('User',userSchema)
export const Cart=models.Cart||model('Cart',cartSchema)
export const AuthSession=models.AuthSession||model('AuthSession',sessionSchema)
export const PasswordReset=models.PasswordReset||model('PasswordReset',resetSchema)
export const AuthOtp=models.AuthOtp||model('AuthOtp',otpSchema)
export const AuthRateLimit=models.AuthRateLimit||model('AuthRateLimit',rateLimitSchema)
export const Order=models.Order||model('Order',orderSchema)
export const Payment=models.Payment||model('Payment',paymentSchema)
export const Review=models.Review||model('Review',reviewSchema)
export const StoreReturn=models.StoreReturn||model('StoreReturn',returnSchema)
export const Subscriber=models.Subscriber||model('Subscriber',subscriberSchema)

const seedProducts=[
  ['temple-maroon','Temple Border Kanjivaram','maroon',1850000,'Kanjivaram','Pure silk · Handwoven zari',8],
  ['ivory-banarasi','Antique Gold Banarasi','ivory',2290000,'Banarasi','Silk brocade · Floral butis',6],
  ['emerald-organza','Emerald Garden Organza','emerald',1120000,'Organza','Lightweight · Woven border',10],
  ['rose-chiffon','Rosewater Chiffon','rose',960000,'Chiffon','Soft drape · Fine zari edge',12],
  ['mustard-silk','Sunlit Check Silk','mustard',1575000,'Kanjivaram','Mulberry silk · Checked weave',7],
  ['teal-peacock','Peacock Teal Kanjivaram','teal',1920000,'Kanjivaram','Pure silk · Traditional motifs',5],
  ['bridal-ivory','Ivory Heirloom Bridal','bridal',3290000,'Bridal','Ceremonial silk · Gold zari',4],
  ['rust-silk','Sundried Rust Silk','rust',1640000,'Kanjivaram','Handloom silk · Temple border',9],
]

let connectPromise
export async function ensureDatabase(){
  process.env.PUBLIC_BASE_URL=requiredPublicBaseUrl(process.env.PUBLIC_BASE_URL,process.env.NODE_ENV)
  const uri=process.env.MONGODB_URI||process.env.MONGO_URI
  if(!uri)throw new Error('MONGODB_URI is required. Copy backend/.env.example to backend/.env and start MongoDB.')
  if(mongoose.connection.readyState===1)return mongoose
  if(!connectPromise||mongoose.connection.readyState===0)connectPromise=mongoose.connect(uri,{serverSelectionTimeoutMS:8000}).catch(error=>{connectPromise=undefined;throw error})
  await connectPromise
  await Promise.all([Product.init(),User.init(),Cart.init(),AuthSession.init(),PasswordReset.init(),AuthOtp.init(),AuthRateLimit.init(),Order.init(),Payment.init(),Review.init(),StoreReturn.init(),Subscriber.init()])
  for(const [id,name,image,pricePaise,category,note,stock] of seedProducts)await Product.updateOne({_id:id},{$setOnInsert:{name,image,pricePaise,category,note,stock,isVisible:true}},{upsert:true})
  return mongoose
}
export async function closeDatabase(){connectPromise=undefined;await mongoose.disconnect()}
