import express from 'express'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { Cart, Order, Payment, Product, Review, StoreReturn, Subscriber, User } from './models.mjs'
import { ensureDatabase } from './models.mjs'
import { handleCommerce } from './routes/commerce.mjs'
import { uploadProductImage } from './routes/upload.mjs'
import { sendMail } from './services/security.mjs'
import { paymentEventUpdate, processCapturedPayment, releaseExpiredReservations, requiredPublicBaseUrl } from './services/order-lifecycle.mjs'

const root=path.dirname(fileURLToPath(import.meta.url))
const distDirectory=path.resolve(root,'../frontend/dist')
const uploadDirectory=path.resolve(process.env.UPLOAD_DIR||path.join(root,'../frontend/public/sumitra/uploads'))
const app=express()
let reservationReaper
app.disable('x-powered-by')
app.set('trust proxy',1)

app.post('/api/payments/webhook',express.raw({type:'application/json',limit:'256kb'}),async(req,res)=>{
  try{
    if(process.env.PAYMENTS_ENABLED!=='true')return res.status(404).json({error:'Online payments are disabled.'})
    await ensureDatabase();const raw=req.body;const signature=req.get('x-razorpay-signature');const eventId=req.get('x-razorpay-event-id');const secret=process.env.RAZORPAY_WEBHOOK_SECRET
    if(!Buffer.isBuffer(raw))return res.status(400).json({error:'Invalid webhook payload.'})
    if(!secret||!signature||!eventId)return res.status(400).json({error:'Webhook verification is not configured.'})
    const expected=createHmac('sha256',secret).update(raw).digest();let received;try{received=Buffer.from(signature,'hex')}catch{received=Buffer.alloc(0)}
    if(expected.length!==received.length||!timingSafeEqual(expected,received))return res.status(400).json({error:'Invalid webhook signature.'})
    let event;try{event=JSON.parse(raw.toString('utf8'))}catch{return res.status(400).json({error:'Invalid webhook payload.'})}
    const providerPayment=event.payload?.payment?.entity
    if(providerPayment?.order_id&&['payment.captured','payment.failed'].includes(event.event)){
      const status=event.event==='payment.captured'?'captured':'failed'
      const eventUpdate=paymentEventUpdate([],eventId,status);const eventFilter={providerOrderId:providerPayment.order_id,amountPaise:providerPayment.amount,webhookEventIds:{$ne:eventId},status:{$nin:status==='failed'?['captured','refund_pending','refunded']:['refund_pending','refunded']}}
      const payment=eventUpdate&&await Payment.findOneAndUpdate(eventFilter,{$addToSet:{webhookEventIds:eventId},$set:{...eventUpdate.$set,providerPaymentId:providerPayment.id}},{new:true})
      if(payment&&status==='captured')await processCapturedPayment({payment,OrderModel:Order,ProductModel:Product,CartModel:Cart,UserModel:User,sendMailFn:sendMail,refundPayment:async record=>{const key=process.env.RAZORPAY_KEY_ID;const secret=process.env.RAZORPAY_KEY_SECRET;if(!key||!secret)throw new Error('Razorpay refund credentials are unavailable.');const response=await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(providerPayment.id)}/refund`,{method:'POST',headers:{Authorization:`Basic ${Buffer.from(`${key}:${secret}`).toString('base64')}`,'Content-Type':'application/json'},body:JSON.stringify({amount:record.amountPaise,notes:{sumitra_order_id:String(record.orderId),reason:'late_payment_after_stock_release'}})});if(!response.ok)throw new Error('Razorpay could not refund a late payment.');return response.json()}})
    }
    const refund=event.payload?.refund?.entity
    if(event.event==='refund.processed'&&refund?.id){await Payment.findOneAndUpdate({providerRefundId:refund.id,status:'refund_pending'},{$set:{status:'refunded'}},{new:true});const item=await StoreReturn.findOneAndUpdate({providerRefundId:refund.id,status:'refund_pending'},{$set:{status:'refunded'}},{new:true});if(item){const payment=await Payment.findOne({orderId:item.orderId});const totals=await StoreReturn.aggregate([{$match:{orderId:item.orderId,status:'refunded'}},{$group:{_id:null,total:{$sum:'$refundAmountPaise'}}}]);if(payment&&Number(totals[0]?.total||0)>=payment.amountPaise){payment.status='refunded';await payment.save();await Order.updateOne({_id:item.orderId},{$set:{paymentStatus:'refunded'}})}}}
    return res.status(200).json({received:true})
  }catch(error){console.error('Razorpay webhook error:',error);return res.status(503).json({error:'Webhook could not be processed.'})}
})

app.use(express.json({limit:'32kb',type:['application/json','application/*+json']}))
app.use('/api',async(req,res,next)=>{
  if(['POST','PATCH','PUT','DELETE'].includes(req.method)&&req.path!=='/payments/webhook'){
    const origin=req.get('origin');const expected=`${req.protocol}://${req.get('host')}`
    const trustedFrontend=process.env.NODE_ENV==='production'?process.env.PUBLIC_BASE_URL:null
    if(origin&&origin!==expected&&origin!==trustedFrontend)return res.status(403).json({error:'Cross-origin requests are not allowed.'})
  }
  try{await ensureDatabase();if(!reservationReaper){reservationReaper=setInterval(()=>{void releaseExpiredReservations({OrderModel:Order,ProductModel:Product}).catch(error=>console.error('Stock reservation cleanup failed:',error))},60_000);reservationReaper.unref?.()}return next()}catch(error){console.error('MongoDB connection error:',error.message);return res.status(503).json({error:'Store data is temporarily unavailable. Check MONGODB_URI and MongoDB status.'})}
})

function productView(product,rating=''){
  return{
    id:product._id,
    name:product.name,
    image:product.image,
    price:product.pricePaise/100,
    category:product.category,
    note:product.note,
    stock:product.stock,
    rating,
    description:product.description||'',
    material:product.material||'',
    color:product.color||'',
    careInstructions:product.careInstructions||'',
    blouseDetails:product.blouseDetails||'',
    occasion:product.occasion||'',
  }
}
async function ratingsFor(ids){
  const rows=await Review.aggregate([{$match:{productId:{$in:ids},isVisible:true}},{$group:{_id:'$productId',average:{$avg:'$rating'},count:{$sum:1}}}]);return new Map(rows.map(row=>[row._id,`${row.average.toFixed(1)} · ${row.count} reviews`]))
}
app.get('/api/health',(_req,res)=>res.json({ok:true,service:'sumitra-api',database:'mongodb',state:'connected'}))
app.get('/api/products',async(req,res,next)=>{
  try{const filter={isVisible:true};if(req.query.category&&req.query.category!=='All sarees')filter.category=String(req.query.category);const products=await Product.find(filter).sort({createdAt:1,_id:1}).lean();const ratings=await ratingsFor(products.map(item=>item._id));return res.json({products:products.map(item=>productView(item,ratings.get(item._id)||''))})}catch(error){return next(error)}
})
app.get('/api/products/:id',async(req,res,next)=>{
  try{const product=await Product.findOne({_id:req.params.id,isVisible:true}).lean();if(!product)return res.status(404).json({error:'Product not found.'});const rating=(await ratingsFor([product._id])).get(product._id)||'';return res.json({product:productView(product,rating)})}catch(error){if(error.name==='CastError')return res.status(404).json({error:'Product not found.'});return next(error)}
})
app.post('/api/newsletter',async(req,res,next)=>{
  try{const email=typeof req.body?.email==='string'?req.body.email.trim().toLowerCase():'';if(email.length>254||!/^\S+@\S+\.\S+$/.test(email))return res.status(400).json({error:'Enter a valid email address.'});await Subscriber.findOneAndUpdate({email},{$set:{status:'subscribed'},$unset:{unsubscribedAt:1},$setOnInsert:{email}},{upsert:true,new:true});return res.status(201).json({subscribed:true})}catch(error){return next(error)}
})

function readCartId(req){const id=req.get('x-cart-id');return typeof id==='string'&&/^[a-zA-Z0-9-]{8,80}$/.test(id)?id:null}
async function ensureCart(id){try{return await Cart.findOneAndUpdate({_id:id},{$set:{expiresAt:new Date(Date.now()+30*86400000)},$setOnInsert:{lines:[]}},{upsert:true,new:true})}catch(error){if(error.code===11000)return Cart.findById(id);throw error}}
async function cartView(id){
  const cart=await Cart.findById(id).lean();if(!cart)return{lines:[],itemCount:0,subtotal:0};const products=await Product.find({_id:{$in:cart.lines.map(line=>line.productId)},isVisible:true}).lean();const map=new Map(products.map(product=>[product._id,product]));const lines=cart.lines.flatMap(line=>{const product=map.get(line.productId);return product?[{id:`${line.productId}:${line.blouseOption}`,productId:line.productId,size:line.blouseOption,quantity:line.quantity,product:{id:product._id,name:product.name,image:product.image,price:product.pricePaise/100,category:product.category,note:product.note}}]:[]});return{lines,itemCount:lines.reduce((sum,line)=>sum+line.quantity,0),subtotal:lines.reduce((sum,line)=>sum+line.product.price*line.quantity,0)}
}
app.use('/api/cart',async(req,res,next)=>{
  try{
    const id=readCartId(req);if(!id)return res.status(400).json({error:'A valid X-Cart-Id header is required.'});await ensureCart(id)
    if(req.path==='/'&&req.method==='GET')return res.json({cart:await cartView(id)})
    if(req.path==='/items'&&req.method==='POST'){
      const {productId,size='Unstitched'}=req.body||{};if(typeof productId!=='string'||!/^[a-z0-9-]{1,80}$/.test(productId)||!['Unstitched','Ready to stitch'].includes(size))return res.status(400).json({error:'Choose a valid sari and blouse option.'})
      const product=await Product.findOne({_id:productId,isVisible:true}).select('stock').lean();if(!product)return res.status(404).json({error:'Product not found.'});if(product.stock<1)return res.status(409).json({error:'This sari is currently out of stock.'})
      const cart=await Cart.findById(id);const line=cart.lines.find(item=>item.productId===productId&&item.blouseOption===size);if(line){if(line.quantity>=Math.min(product.stock,20))return res.status(409).json({error:'You have reached the available quantity for this sari.'});line.quantity+=1}else cart.lines.push({productId,blouseOption:size,quantity:1});await cart.save();return res.json({cart:await cartView(id)})
    }
    if(req.path==='/items'&&req.method==='PATCH'){
      const {id:lineId,quantity}=req.body||{};if(typeof lineId!=='string'||!Number.isInteger(quantity)||quantity<0||quantity>20)return res.status(400).json({error:'Choose a valid cart item and quantity between 0 and 20.'});const split=lineId.lastIndexOf(':');const productId=lineId.slice(0,split);const size=lineId.slice(split+1);if(split<1||!['Unstitched','Ready to stitch'].includes(size))return res.status(400).json({error:'Cart item is invalid.'});const cart=await Cart.findById(id);const line=cart.lines.find(item=>item.productId===productId&&item.blouseOption===size);if(!line)return res.status(404).json({error:'Cart item not found.'});if(quantity===0)cart.lines=cart.lines.filter(item=>!(item.productId===productId&&item.blouseOption===size));else{const product=await Product.findById(productId).select('stock').lean();if(!product||quantity>product.stock)return res.status(409).json({error:'That quantity is currently unavailable.'});line.quantity=quantity}await cart.save();return res.json({cart:await cartView(id)})
    }
    return res.status(404).json({error:'Cart endpoint not found.'})
  }catch(error){return next(error)}
})

app.use('/api',async(req,res,next)=>{try{const handled=await handleCommerce(req,res);if(handled===false)return next()}catch(error){return next(error)}})
app.post('/api/admin/uploads',async(req,res,next)=>{try{await uploadProductImage(req,res)}catch(error){next(error)}})

async function serveStatic(req,res){
  let requestedPath;try{requestedPath=decodeURIComponent(new URL(req.url||'/', 'http://localhost').pathname)}catch{return res.status(400).send('Malformed URL')}
  const isUpload=requestedPath.startsWith('/sumitra/uploads/');const selectedRoot=isUpload?uploadDirectory:distDirectory;const relative=isUpload?requestedPath.slice('/sumitra/uploads/'.length):requestedPath==='/'?'index.html':`.${requestedPath}`;const filePath=path.resolve(selectedRoot,relative)
  if(!filePath.startsWith(`${selectedRoot}${path.sep}`))return res.status(403).send('Forbidden')
  try{const info=await stat(filePath);const actual=info.isDirectory()?path.join(filePath,'index.html'):filePath;const body=await readFile(actual);const extension=path.extname(actual);const type={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.avif':'image/avif','.webp':'image/webp','.ico':'image/x-icon'}[extension]||'application/octet-stream';res.set('Content-Type',type);if(extension==='.html')res.set('Cache-Control','no-cache');return res.send(body)}catch{if(/^\/(about|favorites|login|account|admin|checkout|create-account|reset-password|privacy|terms|shipping|refunds|contact|orders\/[0-9a-f-]+\/confirmation|products\/[a-z0-9-]+|collections\/[a-z0-9-]+)$/.test(requestedPath)){try{return res.set('Content-Type','text/html; charset=utf-8').set('Cache-Control','no-cache').send(await readFile(path.join(distDirectory,'index.html')))}catch{}}return res.status(404).send('Not found')}
}
app.use((req,res,next)=>{if(req.path.startsWith('/api/'))return next();return serveStatic(req,res)})
app.use((error,req,res,_next)=>{
  if(res.headersSent)return
  if(error instanceof SyntaxError&&'body' in error)return res.status(400).json({error:'Request body must be valid JSON.'})
  if(error.statusCode)return res.status(error.statusCode).json({error:error.message})
  console.error('Sumitra Collection API error:',error);return res.status(503).json({error:'Store data is temporarily unavailable.'})
})

export const handleApi=app
export function stopReservationReaper(){if(reservationReaper){clearInterval(reservationReaper);reservationReaper=undefined}}
export function startServer(){if(process.env.NODE_ENV==='production')process.env.PUBLIC_BASE_URL=requiredPublicBaseUrl(process.env.PUBLIC_BASE_URL,process.env.NODE_ENV);const port=Number(process.env.API_PORT||process.env.PORT||8787);return app.listen(port,'0.0.0.0',()=>console.log(`Sumitra Collection API listening on port ${port}`))}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))startServer()
