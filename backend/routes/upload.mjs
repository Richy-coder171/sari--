import Busboy from 'busboy'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { getSession, verifyCsrf } from '../services/security.mjs'
import { uploadAuthorized } from '../services/order-lifecycle.mjs'

const root = path.dirname(fileURLToPath(import.meta.url))
const directory = path.resolve(process.env.UPLOAD_DIR || path.join(root, '../frontend/public/sumitra/uploads'))
const mimeExtensions = new Map([['image/jpeg','jpg'],['image/png','png'],['image/webp','webp'],['image/avif','avif']])
const json=(response,status,value)=>{response.statusCode=status;response.setHeader('Content-Type','application/json; charset=utf-8');response.end(JSON.stringify(value))}

export async function uploadProductImage(request,response){
  const session=await getSession(request)
  if(!session)return json(response,401,{error:'Please sign in to continue.'})
  if(session.user.role!=='admin')return json(response,403,{error:'Administrator access is required.'})
  if(!uploadAuthorized({session,csrfValid:verifyCsrf(request,session)}))return json(response,403,{error:'Your session check failed. Refresh the page and try again.'})
  if(!String(request.headers['content-type']||'').includes('multipart/form-data'))return json(response,415,{error:'Upload an image file.'})
  let parser
  try{parser=Busboy({headers:request.headers,limits:{files:1,fileSize:8*1024*1024,fields:2}})}catch{return json(response,400,{error:'Invalid upload form.'})}
  const chunks=[];let extension='';let failed='';let received=false
  parser.on('file',(_name,stream,info)=>{received=true;extension=mimeExtensions.get(info.mimeType)||'';if(!extension){failed='Use a JPG, PNG, WebP, or AVIF image.';stream.resume();return}stream.on('data',(chunk)=>chunks.push(chunk));stream.on('limit',()=>{failed='Images must be 8 MB or smaller.'})})
  parser.on('filesLimit',()=>{failed='Upload one image at a time.'})
  try{await new Promise((resolve,reject)=>{parser.once('close',resolve);parser.once('error',reject);request.pipe(parser)})}catch{return json(response,400,{error:'Could not read the uploaded file.'})}
  if(failed)return json(response,400,{error:failed});if(!received||!chunks.length)return json(response,400,{error:'Choose an image to upload.'})
  const data=Buffer.concat(chunks)
  const validSignature=extension==='jpg'?data.length>3&&data[0]===0xff&&data[1]===0xd8&&data[2]===0xff:extension==='png'?data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):extension==='webp'?data.length>12&&data.toString('ascii',0,4)==='RIFF'&&data.toString('ascii',8,12)==='WEBP':extension==='avif'?data.length>12&&data.toString('ascii',4,12).includes('ftypavif'):false
  if(!validSignature)return json(response,400,{error:'The file content does not match a supported image format.'})
  await mkdir(directory,{recursive:true});const filename=`${Date.now()}-${randomBytes(6).toString('hex')}.${extension}`;await writeFile(path.join(directory,filename),data,{flag:'wx'})
  return json(response,201,{url:`/sumitra/uploads/${filename}`})
}
