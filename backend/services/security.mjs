import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import bcrypt from 'bcryptjs'
import nodemailer from 'nodemailer'
import { AuthSession, User } from '../models.mjs'

const SESSION_COOKIE='sumitra_session'
const CSRF_COOKIE='sumitra_csrf'
const SESSION_DAYS=30
export const sha256=value=>createHash('sha256').update(value).digest('hex')
export const safeEqual=(left,right)=>{const a=Buffer.from(String(left??''));const b=Buffer.from(String(right??''));return a.length===b.length&&timingSafeEqual(a,b)}
export const hashPassword=password=>bcrypt.hash(password,12)
export const verifyPassword=(password,hash)=>bcrypt.compare(password,hash)

export function readCookies(request){const output={};for(const part of String(request.headers.cookie??'').split(';')){const index=part.indexOf('=');if(index<1)continue;try{output[part.slice(0,index).trim()]=decodeURIComponent(part.slice(index+1).trim())}catch{}}return output}
export async function createSession(response,userId){
  const token=randomBytes(32).toString('base64url');const csrfToken=randomBytes(32).toString('base64url');const expiresAt=new Date(Date.now()+SESSION_DAYS*86400000)
  await AuthSession.create({userId,tokenHash:sha256(token),csrfToken,expiresAt})
  const secure=process.env.NODE_ENV==='production'?'; Secure':'';const maxAge=SESSION_DAYS*86400
  response.setHeader('Set-Cookie',[`${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`,`${CSRF_COOKIE}=${encodeURIComponent(csrfToken)}; Path=/; SameSite=Lax; Max-Age=${maxAge}${secure}`])
}
export async function getSession(request){
  const token=readCookies(request)[SESSION_COOKIE];if(!token||token.length>128)return null
  const stored=await AuthSession.findOne({tokenHash:sha256(token),expiresAt:{$gt:new Date()}}).lean();if(!stored)return null
  await AuthSession.updateOne({_id:stored._id},{$set:{lastSeenAt:new Date()}})
  const user=await User.findById(stored.userId).select('email fullName phone role').lean();if(!user)return null
  return {sessionId:stored._id,csrfToken:stored.csrfToken,user:{id:String(user._id),email:user.email,fullName:user.fullName,phone:user.phone,role:user.role}}
}
export function verifyCsrf(request,session){if(!session)return false;const cookies=readCookies(request);return safeEqual(cookies[CSRF_COOKIE],session.csrfToken)&&safeEqual(request.headers['x-csrf-token'],session.csrfToken)}
export async function destroySession(request,response){const token=readCookies(request)[SESSION_COOKIE];if(token)await AuthSession.deleteOne({tokenHash:sha256(token)});const secure=process.env.NODE_ENV==='production'?'; Secure':'';response.setHeader('Set-Cookie',[`${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`,`${CSRF_COOKIE}=; Path=/; SameSite=Lax; Max-Age=0${secure}`])}

export async function sendMail({to,subject,text,html}){
  const {SMTP_HOST,SMTP_PORT,SMTP_USER,SMTP_PASSWORD,SMTP_FROM}=process.env
  if(!SMTP_HOST||!SMTP_FROM){if(process.env.NODE_ENV!=='production'){console.info(`Mail preview for ${to}: ${subject}\n${text}`);return {preview:true}}throw new Error('SMTP is not configured.')}
  const transport=nodemailer.createTransport({host:SMTP_HOST,port:Number(SMTP_PORT||587),secure:Number(SMTP_PORT)===465,auth:SMTP_USER?{user:SMTP_USER,pass:SMTP_PASSWORD}:undefined})
  return transport.sendMail({from:SMTP_FROM,to,subject,text,html})
}
export const passwordPolicy=value=>typeof value==='string'&&value.length>=10&&value.length<=128&&/[a-z]/.test(value)&&/[A-Z]/.test(value)&&/\d/.test(value)
export { SESSION_DAYS }
