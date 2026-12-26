import { createHmac, randomBytes } from 'node:crypto'
import { AuthOtp, AuthRateLimit, AuthSession, Cart, GuestPhoneVerification, Order, PasswordReset, Payment, Product, Review, StoreReturn, User } from '../models.mjs'
import { createSession, destroySession, getSession, hashPassword, passwordPolicy, readCookies, safeEqual, sendMail, sha256, verifyCsrf, verifyPassword } from '../services/security.mjs'
import { canAttachVerifiedPhone, canStartRefund, checkoutFingerprint, orderStatusTransitionAllowed, paymentEventUpdate, processCapturedPayment, refundAmountForLine, releaseOrderStock, releaseRefusedDeliveryStock, returnTransitionAllowed, sendOrderConfirmationOnce, sendOrderEmailSafely } from '../services/order-lifecycle.mjs'

const send=(res,status,value)=>res.status(status).set('Cache-Control','no-store').json(value)
const clean=(value,max=160)=>typeof value==='string'?value.trim().slice(0,max):''
const validEmail=value=>typeof value==='string'&&value.length<=254&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
const PROMO_CODE='SUMITRA10'
const PROMO_PERCENT=10
const paymentsEnabled=()=>process.env.PAYMENTS_ENABLED==='true'
const checkoutConfig=()=>({paymentsEnabled:paymentsEnabled(),paymentMethod:paymentsEnabled()?'razorpay':'cod',freeDeliveryThreshold:5000,deliveryFee:99,promoCode:PROMO_CODE,promoPercent:PROMO_PERCENT})
const normalizePhone=value=>{const phone=clean(value,20).replace(/[\s()-]/g,'');if(/^\+91[6-9]\d{9}$/.test(phone))return phone;if(/^[6-9]\d{9}$/.test(phone))return `+91${phone}`;return ''}
const userView=user=>({id:String(user._id),email:user.email,fullName:user.fullName,phone:user.phone,role:user.role})

async function requireUser(req,res,admin=false){
  const session=await getSession(req)
  if(!session){send(res,401,{error:'Please sign in to continue.'});return null}
  if(!verifyCsrf(req,session)){send(res,403,{error:'Your session check failed. Refresh the page and try again.'});return null}
  if(admin&&session.user.role!=='admin'){send(res,403,{error:'Administrator access is required.'});return null}
  return session
}
async function limited(key,max=8){
  const now=new Date();const cutoff=new Date(now.getTime()-15*60000)
  let current=await AuthRateLimit.findOneAndUpdate({_id:key,windowStartedAt:{$gt:cutoff}},{$inc:{attempts:1}},{new:true})
  if(!current){try{current=await AuthRateLimit.findOneAndUpdate({_id:key},{$set:{windowStartedAt:now,attempts:1}},{new:true,upsert:true})}catch(error){if(error.code!==11000)throw error;current=await AuthRateLimit.findOneAndUpdate({_id:key},{$inc:{attempts:1}},{new:true})}}
  return current.attempts<=max
}
async function razorpay(path,payload,method='POST'){
  const key=process.env.RAZORPAY_KEY_ID;const secret=process.env.RAZORPAY_KEY_SECRET
  if(!key||!secret||((process.env.RAZORPAY_MODE||'test')==='test'&&!key.startsWith('rzp_test_')))throw Object.assign(new Error('Razorpay test credentials are not configured.'),{statusCode:503})
  const result=await fetch(`https://api.razorpay.com/v1${path}`,{method,headers:{Authorization:`Basic ${Buffer.from(`${key}:${secret}`).toString('base64')}`,'Content-Type':'application/json'},...(payload?{body:JSON.stringify(payload)}:{})})
  const value=await result.json();if(!result.ok)throw Object.assign(new Error(value.error?.description||'Payment provider request failed.'),{statusCode:502});return value
}
const resultError=(res,error)=>send(res,error.statusCode||503,{error:error.statusCode?error.message:'Store data is temporarily unavailable.'})

export async function handleCommerce(req,res){
  const route=`${req.baseUrl||''}${req.path}`;const method=req.method;const input=req.body||{}
  try{
    if(route==='/api/checkout/config'&&method==='GET')return send(res,200,checkoutConfig())
    if(route==='/api/auth/register'&&method==='POST'){
      const email=clean(input.email,254).toLowerCase();const fullName=clean(input.fullName);const phone=clean(input.phone,20)
      if(!validEmail(email)||fullName.length<2||!passwordPolicy(input.password))return send(res,400,{error:'Enter your name, a valid email, and a password with 10+ characters, upper/lowercase letters, and a number.'})
      if(phone)return send(res,400,{error:'Create the account first, then verify your phone from account settings.'})
      if(!await limited(`register:${email}`,5))return send(res,429,{error:'Too many attempts. Try again in 15 minutes.'})
      const user=await User.create({email,passwordHash:await hashPassword(input.password),fullName});await createSession(res,user._id);return send(res,201,{user:userView(user)})
    }
    if(route==='/api/auth/login'&&method==='POST'){
      const email=clean(input.email,254).toLowerCase();if(!validEmail(email)||typeof input.password!=='string')return send(res,400,{error:'Enter a valid email and password.'})
      if(!await limited(`login:${email}`,8))return send(res,429,{error:'Too many sign-in attempts. Try again in 15 minutes.'})
      const user=await User.findOne({email});if(!user||!await verifyPassword(input.password,user.passwordHash))return send(res,401,{error:'Email or password is incorrect.'})
      await createSession(res,user._id);return send(res,200,{user:userView(user)})
    }
    if(route==='/api/auth/me'&&method==='GET'){const session=await getSession(req);return send(res,200,{user:session?.user??null,csrfToken:session?.csrfToken??null})}
    if(route==='/api/auth/logout'&&method==='POST'){
      const session=await getSession(req);if(!session||!verifyCsrf(req,session))return send(res,403,{error:'Your session check failed.'});await destroySession(req,res);return send(res,200,{loggedOut:true})
    }
    if(route==='/api/auth/password-reset'&&method==='POST'){
      const email=clean(input.email,254).toLowerCase();if(!validEmail(email))return send(res,400,{error:'Enter a valid email address.'});if(!await limited(`reset:${email}`,4))return send(res,429,{error:'Too many requests. Try again later.'})
      const user=await User.findOne({email});if(user){const token=randomBytes(32).toString('base64url');await PasswordReset.create({userId:user._id,tokenHash:sha256(token),expiresAt:new Date(Date.now()+30*60000)});const link=`${process.env.PUBLIC_BASE_URL||`http://${req.headers.host}`}/reset-password?token=${encodeURIComponent(token)}`;await sendMail({to:email,subject:'Reset your Sumitra Collection password',text:`Use this link within 30 minutes: ${link}`})}
      return send(res,200,{message:'If the account exists, a reset link has been sent.'})
    }
    if(route==='/api/auth/password-reset/complete'&&method==='POST'){
      if(typeof input.token!=='string'||input.token.length>128||!passwordPolicy(input.password))return send(res,400,{error:'Choose a valid reset link and a stronger password.'})
      const reset=await PasswordReset.findOneAndUpdate({tokenHash:sha256(input.token),usedAt:{$exists:false},expiresAt:{$gt:new Date()}},{$set:{usedAt:new Date()}},{new:true})
      if(!reset)return send(res,400,{error:'This reset link has expired or was already used.'})
      await User.updateOne({_id:reset.userId},{$set:{passwordHash:await hashPassword(input.password)}});await AuthSession.deleteMany({userId:reset.userId});return send(res,200,{reset:true})
    }
    if(route==='/api/auth/otp/request'&&method==='POST'){
      const phone=clean(input.phone,16).replace(/\s/g,'');if(!/^\+91[6-9]\d{9}$/.test(phone))return send(res,400,{error:'Enter a valid Indian mobile number.'});if(!await limited(`otp:${phone}`,4))return send(res,429,{error:'Too many code requests. Try again later.'})
      const code=String(randomBytes(4).readUInt32BE(0)%1000000).padStart(6,'0');await AuthOtp.create({phone,codeHash:sha256(code),expiresAt:new Date(Date.now()+5*60000)})
      if(process.env.TWILIO_ACCOUNT_SID&&process.env.TWILIO_AUTH_TOKEN&&process.env.TWILIO_FROM){const auth=Buffer.from(`${process.env.TWILIO_ACCOUNT_SID}:${process.env.TWILIO_AUTH_TOKEN}`).toString('base64');const payload=new URLSearchParams({To:phone,From:process.env.TWILIO_FROM,Body:`Your Sumitra Collection verification code is ${code}. It expires in 5 minutes.`});const sent=await fetch(`https://api.twilio.com/2010-04-01/Accounts/${process.env.TWILIO_ACCOUNT_SID}/Messages.json`,{method:'POST',headers:{Authorization:`Basic ${auth}`,'Content-Type':'application/x-www-form-urlencoded'},body:payload});if(!sent.ok)return send(res,502,{error:'We could not send your code. Try again shortly.'})}else if(process.env.NODE_ENV==='production')return send(res,503,{error:'Mobile verification is not configured yet.'});else console.info(`Sumitra Collection development OTP for ${phone}: ${code}`)
      return send(res,200,{sent:true,expiresIn:300})
    }
    if(route==='/api/auth/otp/verify'&&method==='POST'){
      const phone=clean(input.phone,16).replace(/\s/g,'');const code=clean(input.code,6);if(!/^\+91[6-9]\d{9}$/.test(phone)||!/^\d{6}$/.test(code))return send(res,400,{error:'Enter the 6-digit code sent to your phone.'})
      const attaching=input.attachToAccount===true;const session=attaching?await requireUser(req,res):null;if(attaching&&!session)return
      const otp=await AuthOtp.findOne({phone,consumedAt:{$exists:false},expiresAt:{$gt:new Date()},attempts:{$lt:5}}).sort({createdAt:-1})
      if(!otp||!safeEqual(otp.codeHash,sha256(code))){if(otp)await AuthOtp.updateOne({_id:otp._id},{$inc:{attempts:1}});return send(res,401,{error:'That code is incorrect or has expired.'})}
      const consumed=await AuthOtp.findOneAndUpdate({_id:otp._id,consumedAt:{$exists:false}},{$set:{consumedAt:new Date()}},{new:true});if(!consumed)return send(res,401,{error:'That code is incorrect or has expired.'})
      if(attaching){const owned=await User.exists({phone,_id:{$ne:session.user.id}});if(!canAttachVerifiedPhone({verified:true,authenticated:true,csrfValid:true,phoneOwnedByAnother:Boolean(owned)}))return send(res,409,{error:'This phone number is already attached to another account.'});try{const user=await User.findByIdAndUpdate(session.user.id,{$set:{phone}},{new:true});return send(res,200,{user:userView(user),phoneVerified:true})}catch(error){if(error.code===11000)return send(res,409,{error:'This phone number is already attached to another account.'});throw error}}
      if(input.purpose==='guest_checkout'){const token=randomBytes(32).toString('base64url');await GuestPhoneVerification.create({tokenHash:sha256(token),phone,expiresAt:new Date(Date.now()+15*60000)});const secure=process.env.NODE_ENV==='production'?'; Secure':'';res.append('Set-Cookie',`sumitra_guest_phone=${encodeURIComponent(token)}; Path=/api/checkout; HttpOnly; SameSite=Lax; Max-Age=900${secure}`);return send(res,200,{verified:true,expiresIn:900})}
      let user=await User.findOne({phone});if(!user)user=await User.create({email:`phone-${phone.replace(/\D/g,'')}@accounts.sumitra.local`,passwordHash:'otp-only',phone})
      await createSession(res,user._id);return send(res,200,{user:userView(user)})
    }
    if(route==='/api/addresses'&&method==='GET'){
      const session=await getSession(req);if(!session)return send(res,401,{error:'Please sign in to continue.'});const user=await User.findById(session.user.id).select('addresses').lean();const addresses=(user?.addresses||[]).sort((a,b)=>Number(b.isDefault)-Number(a.isDefault)).map(a=>({id:String(a._id),recipientName:a.recipientName,phone:a.phone,line1:a.line1,line2:a.line2||'',city:a.city,state:a.state,postalCode:a.postalCode,countryCode:a.countryCode||'IN',isDefault:Boolean(a.isDefault)}));return send(res,200,{addresses})
    }
    if(route==='/api/addresses'&&method==='POST'){
      const session=await requireUser(req,res);if(!session)return
      const address={recipientName:clean(input.recipientName),phone:clean(input.phone,20),line1:clean(input.line1),line2:clean(input.line2),city:clean(input.city),state:clean(input.state),postalCode:clean(input.postalCode,10),countryCode:'IN'}
      if(Object.entries(address).some(([key,value])=>key!=='line2'&&key!=='countryCode'&&!value)||!/^\d{6}$/.test(address.postalCode))return send(res,400,{error:'Complete the address and enter a valid 6-digit Indian PIN code.'})
      const user=await User.findById(session.user.id);user.addresses.push(address);await user.save();return send(res,201,{id:String(user.addresses.at(-1)._id)})
    }
    if(route==='/api/wishlist'&&method==='GET'){
      const session=await getSession(req);if(!session)return send(res,200,{productIds:[]});const user=await User.findById(session.user.id).select('wishlist').lean();return send(res,200,{productIds:user?.wishlist||[]})
    }
    if(route==='/api/wishlist'&&method==='PUT'){
      const session=await requireUser(req,res);if(!session)return;if(typeof input.productId!=='string'||!await Product.exists({_id:input.productId}))return send(res,400,{error:'Choose a valid sari.'})
      await User.updateOne({_id:session.user.id},input.saved?{$addToSet:{wishlist:input.productId}}:{$pull:{wishlist:input.productId}});return send(res,200,{saved:Boolean(input.saved)})
    }
    if(route==='/api/orders'&&method==='GET'){
      const session=await getSession(req);if(!session)return send(res,401,{error:'Sign in to see order history.'})
      const orders=await Order.find({userId:session.user.id}).sort({createdAt:-1}).lean();const ids=orders.flatMap(order=>order.lines.map(line=>line._id));const [reviews,returns]=await Promise.all([Review.find({userId:session.user.id,orderItemId:{$in:ids}}).select('orderItemId').lean(),StoreReturn.find({userId:session.user.id,orderItemId:{$in:ids}}).select('orderItemId status createdAt').sort({createdAt:-1}).lean()]);const reviewIds=new Set(reviews.map(item=>String(item.orderItemId)));const returnByItem=new Map(returns.map(item=>[String(item.orderItemId),item.status]))
      return send(res,200,{orders:orders.map(order=>({id:String(order._id),orderNumber:order.orderNumber,status:order.status,total:order.totalPaise/100,paymentMethod:order.paymentMethod,paymentStatus:order.paymentStatus||'due',createdAt:order.createdAt,courier:order.courierName,tracking:order.trackingCode,deliveredAt:order.deliveredAt,items:order.lines.map(line=>({id:String(line._id),productName:line.productName,quantity:line.quantity,blouseOption:line.blouseOption,returnStatus:returnByItem.get(String(line._id))||null,reviewed:reviewIds.has(String(line._id))}))}))})
    }
    if(route==='/api/checkout'&&method==='POST'){
      const session=await getSession(req)
      if(session&&!verifyCsrf(req,session))return send(res,403,{error:'Your session check failed. Refresh the page and try again.'})
      const onlinePaymentsEnabled=paymentsEnabled()
      if(onlinePaymentsEnabled&&(!process.env.RAZORPAY_KEY_ID||!process.env.RAZORPAY_KEY_SECRET||((process.env.RAZORPAY_MODE||'test')==='test'&&!process.env.RAZORPAY_KEY_ID.startsWith('rzp_test_'))))return send(res,503,{error:'Razorpay test credentials are not configured.'})
      const cartId=clean(req.get('x-cart-id'),80);if(!/^[a-zA-Z0-9-]{8,80}$/.test(cartId)||typeof input.checkoutKey!=='string'||!/^[a-zA-Z0-9-]{12,80}$/.test(input.checkoutKey))return send(res,400,{error:'Choose a delivery address and retry checkout.'})
      const guestEmail=clean(input.email,254).toLowerCase()
      if(!session&&!validEmail(guestEmail))return send(res,400,{error:'Enter an email for your order confirmation.'})
      const promoCode=clean(input.promoCode,32).toUpperCase()
      if(promoCode&&promoCode!==PROMO_CODE)return send(res,400,{error:'That promo code is not valid for Sumitra Collection.'})
      const prior=await Order.findOne({checkoutKey:input.checkoutKey})
      if(prior&&prior.cartId===cartId&&prior.paymentMethod==='cod'&&['placed','confirmed','processing','shipped','delivered'].includes(prior.status)&&((session&&String(prior.userId)===session.user.id)||(!session&&!prior.userId&&prior.guestEmail===guestEmail)))return send(res,200,{order:{id:String(prior._id),orderNumber:prior.orderNumber,total:prior.totalPaise/100,status:prior.status},checkoutKey:input.checkoutKey,paymentMethod:'cod',paymentStatus:prior.paymentStatus,alreadyPlaced:true})
      const cart=await Cart.findById(cartId).lean();if(!cart?.lines.length)return send(res,400,{error:'Your bag is empty.'})
      let address
      if(session){const user=await User.findById(session.user.id).lean();address=user?.addresses.find(item=>String(item._id)===String(input.addressId))}
      else{const a=input.address||{};address={recipientName:clean(a.recipientName),phone:clean(a.phone,20),line1:clean(a.line1),line2:clean(a.line2),city:clean(a.city),state:clean(a.state),postalCode:clean(a.postalCode,10),countryCode:'IN'};if(!address.recipientName||!normalizePhone(address.phone)||!address.line1||!address.city||!address.state||!/^(?:\d{6})$/.test(address.postalCode))return send(res,400,{error:'Complete the Indian delivery address and valid 6-digit PIN code.'})}
      if(!address)return send(res,400,{error:'Choose a saved delivery address.'})
      const phone=normalizePhone(address.phone)
      if(!phone)return send(res,400,{error:'Enter a valid Indian delivery phone number.'})
      if(session&&normalizePhone(session.user.phone)!==phone)return send(res,409,{error:'Use the phone number verified in your account for this delivery address.'})
      const ids=cart.lines.map(line=>line.productId);const products=await Product.find({_id:{$in:ids},isVisible:true}).lean();const byId=new Map(products.map(product=>[product._id,product]));if(products.length!==new Set(ids).size)return send(res,409,{error:'A sari in your bag is no longer available.'})
      const lines=cart.lines.map(line=>{const product=byId.get(line.productId);return{productId:product._id,productName:product.name,productImage:product.image,unitPricePaise:product.pricePaise,quantity:line.quantity,blouseOption:line.blouseOption}});const subtotalPaise=lines.reduce((sum,line)=>sum+line.unitPricePaise*line.quantity,0);const discountPaise=promoCode?Math.round(subtotalPaise*PROMO_PERCENT/100):0;const deliveryPaise=subtotalPaise>=500000?0:9900
      const fingerprint=checkoutFingerprint({cartId,userId:session?.user.id,email:session?.user.email||guestEmail,address,lines:cart.lines,promoCode})
      let checkoutKey=input.checkoutKey;let order=await Order.findOne({checkoutKey})
      if(order&&order.paymentMethod!==(onlinePaymentsEnabled?'razorpay':'cod')){if(order.status==='pending')await releaseOrderStock({orderId:order._id,reason:'payment_mode_changed',OrderModel:Order,ProductModel:Product});order=null;checkoutKey=randomBytes(24).toString('base64url')}
      if(order&&order.checkoutFingerprint!==fingerprint){if(order.status==='pending')await releaseOrderStock({orderId:order._id,reason:'checkout_changed',OrderModel:Order,ProductModel:Product});order=null;checkoutKey=randomBytes(24).toString('base64url')}
      if(order&&order.status!=='pending'){
        if(order.paymentMethod==='cod'&&order.cartId===cartId&&order.checkoutFingerprint===fingerprint&&['placed','confirmed','processing','shipped','delivered'].includes(order.status))return send(res,200,{order:{id:String(order._id),orderNumber:order.orderNumber,total:order.totalPaise/100,status:order.status},checkoutKey,paymentMethod:'cod',paymentStatus:order.paymentStatus,alreadyPlaced:true})
        order=null;checkoutKey=randomBytes(24).toString('base64url')
      }
      if(!order){
        if(!onlinePaymentsEnabled){
          if(!await limited(`orders:${phone}`,4))return send(res,429,{error:'Too many recent orders for this phone. Please wait before placing another.'})
          if(!session){const token=readCookies(req).sumitra_guest_phone;if(!token)return send(res,401,{error:'Verify your phone number with OTP before placing the order.'});const proof=await GuestPhoneVerification.findOneAndUpdate({tokenHash:sha256(token),phone,usedAt:{$exists:false},expiresAt:{$gt:new Date()}},{$set:{usedAt:new Date()}},{new:true});if(!proof)return send(res,401,{error:'Your phone verification expired. Request a new code.'})}
        }
        order=await Order.create({orderNumber:`SC-${Date.now().toString(36).toUpperCase()}-${randomBytes(3).toString('hex').toUpperCase()}`,userId:session?.user.id||null,guestEmail:session?session.user.email:guestEmail,addressSnapshot:address.toObject?address.toObject():address,subtotalPaise,discountPaise,promoCode,deliveryPaise,totalPaise:subtotalPaise-discountPaise+deliveryPaise,checkoutKey,checkoutFingerprint:fingerprint,customerPhone:phone,cartId,lines,stockReservationStatus:'reserving',paymentMethod:onlinePaymentsEnabled?'razorpay':'cod',paymentStatus:'due'})
        for(const line of order.lines)line.reservationKey=`${order._id}:${line._id}`
        await order.save()
        let reserved=true
        for(const line of order.lines){const changed=await Product.updateOne({_id:line.productId,stock:{$gte:line.quantity}},{$inc:{stock:-line.quantity},$addToSet:{reservationKeys:line.reservationKey}});if(!changed.modifiedCount){reserved=false;break}}
        if(!reserved){await releaseOrderStock({orderId:order._id,reason:'stock_unavailable',OrderModel:Order,ProductModel:Product});return send(res,409,{error:'A sari in your bag no longer has that quantity.'})}
        order.stockReservationStatus='reserved';await order.save()
      }
      if(!onlinePaymentsEnabled){
        const placed=await Order.findOneAndUpdate({_id:order._id,status:'pending',stockReservationStatus:'reserved',paymentMethod:'cod'},{$set:{status:'placed',paymentStatus:'due'}},{new:true})
        if(!placed){const current=await Order.findById(order._id);if(!current||current.paymentMethod!=='cod'||!['placed','confirmed','processing','shipped','delivered'].includes(current.status))return send(res,409,{error:'This order changed while being placed.'});return send(res,200,{order:{id:String(current._id),orderNumber:current.orderNumber,total:current.totalPaise/100,status:current.status},checkoutKey,paymentMethod:'cod',paymentStatus:current.paymentStatus,alreadyPlaced:true})}
        await Cart.updateOne({_id:cartId},{$set:{lines:[]}})
        const recipient=placed.guestEmail||(await User.findById(placed.userId).select('email').lean())?.email
        await sendOrderConfirmationOnce({orderId:placed._id,OrderModel:Order,recipient,orderNumber:placed.orderNumber,sendMailFn:sendMail})
        return send(res,201,{order:{id:String(placed._id),orderNumber:placed.orderNumber,total:placed.totalPaise/100,status:placed.status},checkoutKey,paymentMethod:'cod',paymentStatus:'due'})
      }
      let payment=await Payment.findOne({orderId:order._id,status:'created'}).sort({createdAt:-1});let providerOrder=payment?.providerOrderPayload
      if(!providerOrder){try{providerOrder=await razorpay('/orders',{amount:order.totalPaise,currency:'INR',receipt:order.orderNumber,notes:{sumitra_order_id:String(order._id)}});payment=await Payment.create({orderId:order._id,providerOrderId:providerOrder.id,amountPaise:order.totalPaise,providerOrderPayload:providerOrder})}catch(error){await releaseOrderStock({orderId:order._id,reason:'payment_setup_failed',OrderModel:Order,ProductModel:Product});throw error}}
      return send(res,201,{order:{id:String(order._id),orderNumber:order.orderNumber,total:order.totalPaise/100},checkoutKey,paymentMethod:'razorpay',payment:{orderId:providerOrder.id,keyId:process.env.RAZORPAY_KEY_ID,amount:providerOrder.amount,currency:providerOrder.currency}})
    }
    if(route==='/api/payments/verify'&&method==='POST'){
      if(process.env.PAYMENTS_ENABLED!=='true')return send(res,404,{error:'Online payments are disabled.'})
      if(!['orderId','razorpay_order_id','razorpay_payment_id','razorpay_signature'].every(key=>typeof input[key]==='string'&&input[key].length<=160))return send(res,400,{error:'Payment details are incomplete.'})
      const order=await Order.findById(input.orderId);const payment=await Payment.findOne({orderId:input.orderId,providerOrderId:input.razorpay_order_id});const session=await getSession(req)
      if(!order||!payment||(order.userId&&String(order.userId)!==session?.user.id))return send(res,404,{error:'Order not found.'})
      if(['refund_pending','refunded'].includes(payment.status))return send(res,409,{error:'This payment is already being refunded or refunded.'})
      if(session&&!verifyCsrf(req,session))return send(res,403,{error:'Your session check failed. Refresh the page and try again.'})
      const expected=createHmac('sha256',process.env.RAZORPAY_KEY_SECRET||'').update(`${input.razorpay_order_id}|${input.razorpay_payment_id}`).digest('hex');if(!process.env.RAZORPAY_KEY_SECRET||!safeEqual(expected,input.razorpay_signature))return send(res,400,{error:'Payment verification failed.'})
      payment.providerPaymentId=input.razorpay_payment_id;payment.status='captured';payment.signatureVerifiedAt=new Date();await payment.save();await processCapturedPayment({payment,OrderModel:Order,ProductModel:Product,CartModel:Cart,UserModel:User,sendMailFn:sendMail,refundPayment:async record=>{const refund=await razorpay(`/payments/${encodeURIComponent(record.providerPaymentId)}/refund`,{amount:record.amountPaise,notes:{sumitra_order_id:String(record.orderId),reason:'late_payment_after_stock_release'}});return refund}})
      return send(res,200,{paid:true,orderNumber:order.orderNumber})
    }
    if(route==='/api/admin/products'&&method==='GET'){
      const session=await requireUser(req,res,true);if(!session)return;const products=await Product.find().sort({createdAt:-1}).lean();return send(res,200,{products:products.map(p=>({id:p._id,name:p.name,image:p.image,price:p.pricePaise/100,category:p.category,note:p.note,description:p.description,material:p.material,color:p.color,careInstructions:p.careInstructions,blouseDetails:p.blouseDetails,occasion:p.occasion||'',visible:p.isVisible,stock:p.stock}))})
    }
    if(route==='/api/admin/products'&&method==='POST'){
      const session=await requireUser(req,res,true);if(!session)return
      const id=clean(input.id,80).toLowerCase();const name=clean(input.name);const category=clean(input.category,80);const image=clean(input.image,500);const price=Number(input.price);const stock=Number(input.stock)
      if(!/^[a-z0-9-]{2,80}$/.test(id)||!name||!category||!image||!Number.isSafeInteger(Math.round(price*100))||price<=0||!Number.isInteger(stock)||stock<0||stock>100000)return send(res,400,{error:'Enter a product name, valid price, category, image URL, and stock.'})
      await Product.findOneAndUpdate({_id:id},{$set:{name,image,pricePaise:Math.round(price*100),category,note:clean(input.note,200),description:clean(input.description,3000),material:clean(input.material,120),color:clean(input.color,80),occasion:clean(input.occasion,120),careInstructions:clean(input.careInstructions,1000),blouseDetails:clean(input.blouseDetails,500),isVisible:input.visible!==false,stock}},{upsert:true,new:true});return send(res,200,{saved:true})
    }
    const productMatch=route.match(/^\/api\/admin\/products\/([a-z0-9-]+)$/)
    if(productMatch&&method==='PATCH'){
      const session=await requireUser(req,res,true);if(!session)return;if(typeof input.visible!=='boolean')return send(res,400,{error:'Choose product visibility.'});const product=await Product.findByIdAndUpdate(productMatch[1],{$set:{isVisible:input.visible}});return product?send(res,200,{updated:true}):send(res,404,{error:'Product not found.'})
    }
    if(route==='/api/admin/orders'&&method==='GET'){
      const session=await requireUser(req,res,true);if(!session)return;const orders=await Order.find().sort({createdAt:-1}).limit(200).lean();return send(res,200,{orders:orders.map(o=>({id:String(o._id),orderNumber:o.orderNumber,status:o.status,total:o.totalPaise/100,subtotal:o.subtotalPaise/100,deliveryFee:o.deliveryPaise/100,discount:o.discountPaise/100,email:o.guestEmail,customerName:o.addressSnapshot?.recipientName||'',phone:o.customerPhone,address:o.addressSnapshot,courier:o.courierName,tracking:o.trackingCode,paymentMethod:o.paymentMethod,paymentStatus:o.paymentStatus||'due',deliveryRefusedAt:o.deliveryRefusedAt,createdAt:o.createdAt,items:o.lines.map(line=>({id:String(line._id),productName:line.productName,image:line.productImage,quantity:line.quantity,blouseOption:line.blouseOption}))}))})
    }
    const statusMatch=route.match(/^\/api\/admin\/orders\/([0-9a-f]{24})$/i)
    if(statusMatch&&method==='PATCH'){
      const session=await requireUser(req,res,true);if(!session)return
      const order=await Order.findById(statusMatch[1]);if(!order)return send(res,404,{error:'Order not found.'})
      if(input.action==='delivery_refused'){
        if(input.confirmed!==true)return send(res,400,{error:'Confirm that the refused parcel has returned before restoring stock.'})
        if(order.paymentMethod!=='cod'||order.status!=='shipped')return send(res,409,{error:'Only a shipped Cash on Delivery order can be marked delivery refused.'})
        const released=await releaseRefusedDeliveryStock({orderId:order._id,OrderModel:Order,ProductModel:Product})
        if(!released)return send(res,409,{error:'This parcel was already returned or the order changed.'})
        await Order.updateOne({_id:order._id,status:'returned'},{$push:{statusEvents:{fromStatus:'shipped',toStatus:'returned',note:'Delivery refused; parcel confirmed received back',createdBy:session.user.id}}})
        return send(res,200,{updated:true,status:'returned',stockReleased:true})
      }
      if(input.paymentStatus!==undefined){if(input.paymentStatus!=='collected'||order.paymentMethod!=='cod')return send(res,400,{error:'Only a Cash on Delivery payment can be marked collected.'});if(order.status!=='delivered')return send(res,409,{error:'Cash on Delivery can be marked collected only after delivery.'});const updated=await Order.findOneAndUpdate({_id:order._id,status:'delivered',paymentStatus:'due'},{$set:{paymentStatus:'collected'}},{new:true});if(!updated)return send(res,409,{error:'This payment is already collected.'});return send(res,200,{updated:true,paymentStatus:updated.paymentStatus})}
      if(!['confirmed','processing','shipped','delivered','cancelled'].includes(input.status))return send(res,400,{error:'Choose a valid order status.'})
      const previous=order.status
      if(!orderStatusTransitionAllowed(order.status,input.status))return send(res,409,{error:'This order cannot move to that status.'})
      if(input.status==='cancelled'){const released=await releaseOrderStock({orderId:order._id,reason:'admin_cancelled',OrderModel:Order,ProductModel:Product});if(!released)return send(res,409,{error:'The order changed while cancellation was being processed.'})}
      order.status=input.status;order.courierName=clean(input.courier,100)||undefined;order.trackingCode=clean(input.tracking,120)||undefined;if(input.status==='delivered')order.deliveredAt=new Date();order.statusEvents.push({fromStatus:previous,toStatus:input.status,note:clean(input.note,500),createdBy:session.user.id});await order.save();const recipient=order.guestEmail||(await User.findById(order.userId).select('email').lean())?.email;if(recipient)await sendOrderEmailSafely(sendMail,{to:recipient,subject:`Sumitra Collection order ${order.orderNumber} update`,text:`Your order is now ${input.status}.${order.trackingCode?` Tracking: ${order.trackingCode}`:''}`});return send(res,200,{updated:true})
    }
    if(route==='/api/admin/returns'&&method==='GET'){
      const session=await requireUser(req,res,true);if(!session)return;const returns=await StoreReturn.find().sort({createdAt:-1}).lean();const orders=await Order.find({_id:{$in:returns.map(item=>item.orderId)}}).lean();const orderMap=new Map(orders.map(order=>[String(order._id),order]));return send(res,200,{returns:returns.map(item=>{const order=orderMap.get(String(item.orderId));const line=order?.lines.find(entry=>String(entry._id)===String(item.orderItemId));return{id:String(item._id),reason:item.reason,status:item.status,refundMethod:item.refundMethod,refund:item.refundAmountPaise/100,createdAt:item.createdAt,orderNumber:order?.orderNumber,paymentMethod:order?.paymentMethod,product:line?.productName,price:line?.unitPricePaise/100}})})
    }
    const returnMatch=route.match(/^\/api\/admin\/returns\/([0-9a-f]{24})$/i)
    if(returnMatch&&method==='PATCH'){
      const session=await requireUser(req,res,true);if(!session)return;if(!['approved','rejected','received','refund'].includes(input.action))return send(res,400,{error:'Choose an allowed return action.'});const item=await StoreReturn.findById(returnMatch[1]);if(!item)return send(res,404,{error:'Return request not found.'})
      if(input.action==='refund'){const order=await Order.findById(item.orderId);const line=order?.lines.id(item.orderItemId);if(!order||!line)return send(res,409,{error:'The order item could not be found.'});const amount=refundAmountForLine(line);if(!amount)return send(res,409,{error:'The return quantity has no refundable amount.'});if(order.paymentMethod==='cod'){if(item.status!=='received')return send(res,409,{error:'Mark the returned sari as received before recording a manual refund.'});if(order.paymentStatus!=='collected')return send(res,409,{error:'Mark the Cash on Delivery payment as collected before refunding it.'});const claimed=await StoreReturn.findOneAndUpdate({_id:item._id,status:'received',providerRefundId:{$exists:false}},{$set:{status:'refunded',refundMethod:'manual',refundAmountPaise:amount,reviewedBy:session.user.id,reviewedAt:new Date()}},{new:true});if(!claimed)return send(res,409,{error:'This return was already refunded or is being processed.'});await Order.updateOne({_id:order._id},{$set:{paymentStatus:'refunded'}});return send(res,200,{refunded:true,method:'manual',amountPaise:amount})}if(!canStartRefund(item.status))return send(res,409,{error:'Approve this return before issuing its refund.'});const payment=await Payment.findOne({orderId:item.orderId,status:'captured'});if(!payment?.providerPaymentId)return send(res,409,{error:'This order has no captured Razorpay payment.'});const claimed=await StoreReturn.findOneAndUpdate({_id:item._id,status:item.status,providerRefundId:{$exists:false}},{$set:{status:'refund_pending',refundMethod:'razorpay',refundAmountPaise:amount,reviewedBy:session.user.id,reviewedAt:new Date()}},{new:true});if(!claimed)return send(res,409,{error:'This return was already refunded or is being processed.'});let refund;try{refund=await razorpay(`/payments/${encodeURIComponent(payment.providerPaymentId)}/refund`,{amount,notes:{sumitra_return_id:String(item._id),quantity:String(line.quantity)}})}catch(error){await StoreReturn.updateOne({_id:item._id,status:'refund_pending',providerRefundId:{$exists:false}},{$set:{status:item.status},$unset:{refundAmountPaise:1,refundMethod:1,reviewedBy:1,reviewedAt:1}});throw error}claimed.providerRefundId=refund.id;await claimed.save();await Order.updateOne({_id:order._id},{$set:{paymentStatus:'refund_pending'}});return send(res,200,{refunded:true,refundId:refund.id,amountPaise:amount})}
      if(!returnTransitionAllowed(item.status,input.action))return send(res,409,{error:'This return cannot move to that status.'});const changed=await StoreReturn.findOneAndUpdate({_id:item._id,status:item.status},{$set:{status:input.action,reviewedBy:session.user.id,reviewedAt:new Date()}},{new:true});if(!changed)return send(res,409,{error:'This return was already updated.'});return send(res,200,{updated:true})
    }
    if(route==='/api/reviews'&&method==='POST'){
      const session=await requireUser(req,res);if(!session)return;if(typeof input.orderItemId!=='string'||!Number.isInteger(input.rating)||input.rating<1||input.rating>5)return send(res,400,{error:'Choose a rating for an eligible purchase.'});const order=await Order.findOne({_id:input.orderId,userId:session.user.id,status:{$in:['paid','processing','shipped','delivered']}});const line=order?.lines.id(input.orderItemId);if(!line)return send(res,403,{error:'Reviews are available after purchasing this sari.'});try{const review=await Review.create({productId:line.productId,userId:session.user.id,orderItemId:line._id,rating:input.rating,title:clean(input.title,120),body:clean(input.body,2000)});return send(res,201,{reviewId:String(review._id)})}catch(error){if(error.code===11000)return send(res,409,{error:'You have already reviewed this purchase.'});throw error}
    }
    if(route==='/api/returns'&&method==='POST'){
      const session=await requireUser(req,res);if(!session)return;if(typeof input.orderItemId!=='string'||clean(input.reason,1000).length<8)return send(res,400,{error:'Tell us why you are returning the item.'});const order=await Order.findOne({_id:input.orderId,userId:session.user.id,status:'delivered',deliveredAt:{$gte:new Date(Date.now()-7*86400000)}});if(!order?.lines.id(input.orderItemId))return send(res,400,{error:'Returns can be requested within 7 days of delivery.'});try{const item=await StoreReturn.create({orderId:order._id,orderItemId:input.orderItemId,userId:session.user.id,reason:clean(input.reason,1000)});return send(res,201,{returnId:String(item._id),status:item.status})}catch(error){if(error.code===11000)return send(res,409,{error:'A return was already requested for this item.'});throw error}
    }
    return false
  }catch(error){if(error.code===11000)return send(res,409,{error:'That record already exists.'});return resultError(res,error)}
}
