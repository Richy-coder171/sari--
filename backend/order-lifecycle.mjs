import { createHash } from 'node:crypto'

export const RESERVATION_TTL_MS=30*60*1000
export const reservationKey=(orderId,lineId)=>`${orderId}:${lineId}`
export function checkoutFingerprint({cartId,userId,email,address,lines}){
  const canonical={cartId,userId:String(userId||''),email:String(email||'').toLowerCase(),address:{recipientName:address.recipientName,phone:address.phone,line1:address.line1,line2:address.line2||'',city:address.city,state:address.state,postalCode:address.postalCode,countryCode:address.countryCode||'IN'},lines:[...lines].map(line=>({productId:line.productId,blouseOption:line.blouseOption,quantity:line.quantity})).sort((a,b)=>`${a.productId}:${a.blouseOption}`.localeCompare(`${b.productId}:${b.blouseOption}`))}
  return createHash('sha256').update(JSON.stringify(canonical)).digest('hex')
}
export function paymentEventUpdate(eventIds,eventId,status){
  const known=Array.isArray(eventIds)?eventIds:[]
  if(known.includes(eventId))return null
  return {$addToSet:{webhookEventIds:eventId},$set:{status}}
}
export function refundAmountForLine(line){
  if(!line||!Number.isSafeInteger(line.unitPricePaise)||!Number.isInteger(line.quantity)||line.unitPricePaise<0||line.quantity<1)return 0
  return line.unitPricePaise*line.quantity
}
export const canStartRefund=status=>status==='approved'
export const returnTransitionAllowed=(status,action)=>action==='refund'?status==='approved':action==='approved'||action==='rejected'?status==='requested':action==='received'?status==='approved':false
export const paymentCanCapture=status=>status!=='refunded'
export const canAttachVerifiedPhone=({verified,authenticated,csrfValid,phoneOwnedByAnother})=>Boolean(verified&&authenticated&&csrfValid&&!phoneOwnedByAnother)
export const uploadAuthorized=({session,csrfValid})=>Boolean(session?.user?.role==='admin'&&csrfValid)
export function requiredPublicBaseUrl(value,nodeEnv){
  if(nodeEnv!=='production')return value||''
  if(!value)throw new Error('PUBLIC_BASE_URL is required in production.')
  let url;try{url=new URL(value)}catch{throw new Error('PUBLIC_BASE_URL must be a valid HTTPS origin in production.')}
  if(url.protocol!=='https:'||url.username||url.password)throw new Error('PUBLIC_BASE_URL must be a valid HTTPS origin in production.')
  return url.origin
}
export async function sendOrderEmailSafely(sendMail,options,log=console.error){
  try{await sendMail(options);return true}catch(error){log('Order email delivery failed:',error instanceof Error?error.message:String(error));return false}
}

export async function processCapturedPayment({payment,OrderModel,ProductModel,CartModel,UserModel,sendMailFn,refundPayment,log=console.error}){
  if(!payment||!paymentCanCapture(payment.status))return {processed:false,reason:'payment_not_capturable'}
  const order=await OrderModel.findById(payment.orderId)
  if(!order)return {processed:false,reason:'order_missing'}
  let paidOrder=order
  if(order.status==='cancelled'&&order.cancellationReason==='payment_timeout'){
    if(order.stockReservationStatus==='releasing')await releaseOrderStock({orderId:order._id,reason:'payment_timeout',OrderModel,ProductModel})
    const reservation=await reserveReleasedOrder({orderId:order._id,OrderModel,ProductModel})
    if(!reservation.claimed){
      const current=await OrderModel.findById(order._id)
      if(!current||!['paid','processing','shipped','delivered'].includes(current.status))return {processed:false,reason:'reservation_in_progress'}
      paidOrder=current
    }else if(!reservation.reserved){
      const refund=await refundPayment(payment)
      if(refund?.id)payment.providerRefundId=refund.id
      payment.status='refund_pending';await payment.save()
      return {processed:true,refunded:true}
    }else paidOrder=reservation.order
  }else if(order.status==='pending'&&order.stockReservationStatus==='reserved'){
    paidOrder=await OrderModel.findOneAndUpdate({_id:order._id,status:'pending',stockReservationStatus:'reserved'},{$set:{status:'paid'}},{new:true})
    if(!paidOrder){const current=await OrderModel.findById(order._id);if(current?.status!=='paid')return {processed:false,reason:'order_transitioned'};paidOrder=current}
  }else if(order.status==='cancelled'){
    const refund=await refundPayment(payment)
    if(refund?.id)payment.providerRefundId=refund.id
    payment.status='refund_pending';await payment.save()
    return {processed:true,refunded:true}
  }else if(!['paid','processing','shipped','delivered'].includes(order.status))return {processed:false,reason:'order_not_payable'}
  await CartModel.updateOne({_id:paidOrder.cartId},{$set:{lines:[]}})
  const recipient=paidOrder.guestEmail||(await UserModel.findById(paidOrder.userId).select('email').lean())?.email
  if(recipient)await sendOrderEmailSafely(sendMailFn,{to:recipient,subject:`Vastraa order ${paidOrder.orderNumber} confirmed`,text:`Your payment is confirmed. Order ${paidOrder.orderNumber} is now being prepared.`},log)
  return {processed:true,order:paidOrder}
}

export async function releaseOrderStock({orderId,reason,OrderModel,ProductModel,now=new Date()}){
  const order=await OrderModel.findOneAndUpdate({_id:orderId,status:{$in:['pending','cancelled']},$or:[{stockReservationStatus:{$in:['reserving','reserved']},stockReleasedAt:{$exists:false}},{stockReservationStatus:'releasing'},{status:'cancelled',stockReservationStatus:'reserving',stockReleasedAt:{$exists:true}}]},{$set:{status:'cancelled',stockReservationStatus:'releasing',cancellationReason:reason}},{new:true})
  if(!order)return false
  for(const line of order.lines){const key=line.reservationKey||reservationKey(order._id,line._id);await ProductModel.findOneAndUpdate({_id:line.productId,reservationKeys:key},{$pull:{reservationKeys:key},$inc:{stock:line.quantity}},{new:true})}
  await OrderModel.updateOne({_id:order._id,stockReservationStatus:'releasing'},{$set:{stockReservationStatus:'released',stockReleasedAt:now}})
  return true
}

export async function releaseExpiredReservations({OrderModel,ProductModel,now=new Date(),ttlMs=RESERVATION_TTL_MS}){
  const stale=await OrderModel.find({status:'pending',stockReservationStatus:{$in:['reserving','reserved']},stockReleasedAt:{$exists:false},createdAt:{$lte:new Date(now.getTime()-ttlMs)}}).select('_id').lean()
  let released=0
  for(const item of stale)if(await releaseOrderStock({orderId:item._id,reason:'payment_timeout',OrderModel,ProductModel,now}))released++
  return released
}

export async function reserveReleasedOrder({orderId,OrderModel,ProductModel}){
  const order=await OrderModel.findOneAndUpdate({_id:orderId,status:'cancelled',cancellationReason:'payment_timeout',stockReservationStatus:'released'},{$set:{stockReservationStatus:'reserving'}},{new:true})
  if(!order)return {claimed:false,reserved:false}
  for(const line of order.lines){const key=line.reservationKey||reservationKey(order._id,line._id);const result=await ProductModel.findOneAndUpdate({_id:line.productId,stock:{$gte:line.quantity}},{$inc:{stock:-line.quantity},$addToSet:{reservationKeys:key}},{new:true});if(!result){await releaseOrderStock({orderId:order._id,reason:'payment_timeout',OrderModel,ProductModel});return {claimed:true,reserved:false}}}
  const paid=await OrderModel.findOneAndUpdate({_id:order._id,status:'cancelled',stockReservationStatus:'reserving'},{$set:{status:'paid',stockReservationStatus:'reserved'},$unset:{stockReleasedAt:1,cancellationReason:1}},{new:true})
  if(!paid){await releaseOrderStock({orderId:order._id,reason:'payment_timeout',OrderModel,ProductModel});return {claimed:true,reserved:false}}
  return {claimed:true,reserved:true,order:paid}
}
