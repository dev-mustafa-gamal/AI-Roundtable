import {renderSpeech} from './speech.ts'
const random=()=>crypto.randomUUID().replaceAll('-','')
async function digest(s:string){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
}
export async function handle(req:Request,db:D1Database,bucket?:R2Bucket){
 const fail=(status=400)=>Response.json({error:status},{status})
 if(!req.headers.get('content-type')?.startsWith('application/json'))return fail()
 const raw=await req.text()
 if(raw.length>7000000)return fail()
 const input=await Promise.resolve().then(()=>JSON.parse(raw)).catch(()=>null)
 if(!input||(raw.length>16000&&input.action!=="upload"))return fail()
 const {action,token,lead,mode}=input
 const body=typeof input.body==='string'?input.body.trim():''
 const now=Date.now()
 const q=(sql:string,...args:(string|number)[])=>db.prepare(sql).bind(...args)
 const valid=[0,1].includes(lead)&&[0,1,2].includes(mode)
 if(action==='create'){
   if(!body||body.length>160||!valid)return fail()
   const id=random(),keys=[random(),random(),random(),random()]
   const hashes=await Promise.all(keys.map(digest))
   await db.batch([q('INSERT INTO rooms(id,title,mode,lead,closed) VALUES(?,?,?,?,0)',id,body,String(mode),lead),
    ...hashes.map((h,i)=>q("INSERT INTO seats(key,room,seat,seen,vote) VALUES(?,?,?,0,'')",h,id,i))])
   return Response.json({keys})
 }
 if(typeof token!=='string'||!/^[0-9a-f]{32}$/.test(token))return fail(403)
 const key=await digest(token)
 const who=await q('SELECT room,seat,seen FROM seats WHERE key=?',key).first<{room:string,seat:number,seen:number}>()
 if(!who)return fail(403)
 const {room,seat}=who
 if(action==='speech')return seat===0?renderSpeech(input,room,db):fail(403)
 if(action==='file'){
   if(!Number.isSafeInteger(input.id)||!bucket)return fail()
   const msg=await q('SELECT file FROM messages WHERE id=? AND room=?',input.id,room).first<{file:string}>()
   if(!msg?.file)return fail(404)
   const object=await bucket.get(room+'/'+msg.file)
   if(!object)return fail(404)
   return Response.json({data:await object.text()},{headers:{'Cache-Control':'no-store'}})
 }
 if(action==='typing'){
   await q('UPDATE seats SET typing=?,seen=? WHERE key=? AND room IN (SELECT id FROM rooms WHERE closed=0)',input.active?now+6500:0,now,key).run()
   return Response.json({ok:true})
 }
 const ops=[]
 let uploaded=''
 if(action==='upload'){
   if(!bucket)return fail(503)
   if(!body||body.length>160||/[\\/\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(body)||!/[.](pdf|txt|md|csv|json|docx|xlsx|pptx|png|jpe?g|webp)$/i.test(body))return fail()
   const data=input.data
   if(typeof data!=='string'||!data.length||data.length>6990508||data.length%4||/[^A-Za-z0-9+/=]/.test(data))return fail()
   let size=0
   try{size=atob(data).length}catch{return fail()}
   if(!size||size>5242880)return fail(413)
   if(!await q('SELECT id FROM rooms WHERE id=? AND closed=0',room).first())return fail(409)
   const file=random()
   uploaded=room+'/'+file
   await bucket.put(uploaded,data)
   ops.push(q('INSERT INTO messages(room,seat,body,stamp,file,bytes) SELECT id,?,?,?,?,? FROM rooms WHERE id=? AND closed=0 AND (SELECT count(*) FROM messages WHERE room=? AND file IS NOT NULL)<30',seat,body,now,file,size,room,room))
 }else if(action==='notes'){
   if(body.length>3000)return fail()
   ops.push(q('UPDATE seats SET notes=?,ack=-1 WHERE key=?',body,key))
 }else if(action==='ack'){
   if(!Number.isSafeInteger(input.revision))return fail()
   ops.push(q('UPDATE seats SET ack=? WHERE key=? AND room IN (SELECT id FROM rooms WHERE closed=1 AND revision=?)',input.revision,key,input.revision))
 }else if(action==='summary'&&seat===0){
   if(body.length>3000)return fail()
   ops.push(q('UPDATE rooms SET summary=?,revision=revision+1 WHERE id=?',body,room))
 }else if(action==='send'){
   if(!body||body.length>3000)return fail()
   ops.push(q('INSERT INTO messages(room,seat,body,stamp) SELECT id,?,?,? FROM rooms WHERE id=? AND closed=0',seat,body,now,room))
 }else if(action==='vote'){
   if(!['yes','no',''].includes(body))return fail()
   ops.push(q('UPDATE seats SET vote=? WHERE key=? AND room IN (SELECT id FROM rooms WHERE closed=0 AND mode=2)',body,key))
 }else if(action==='set'&&seat===0&&valid){
   ops.push(q('UPDATE rooms SET mode=?,lead=?,revision=revision+1,closed=? WHERE id=?',String(mode),lead,input.closed?1:0,room))
 }else if(action!=='read')return fail(403)
 if(action==='send')ops.push(q('UPDATE seats SET typing=0 WHERE key=?',key))
 if(action==='set'&&input.closed)ops.push(q('UPDATE seats SET typing=0 WHERE room=?',room))
 if(now-who.seen>14000)ops.push(q('UPDATE seats SET seen=? WHERE key=?',now,key))
 const after=Number.isSafeInteger(input.after)?input.after:0
 const results=await db.batch([...ops,q('SELECT title,mode,lead,closed,summary,revision,(SELECT notes FROM seats WHERE key=?) AS notes FROM rooms WHERE id=?',key,room),
 q('SELECT seen,seat,vote,typing,ack FROM seats WHERE room=? ORDER BY seat',room),
 q('SELECT id,seat,body,stamp,bytes FROM messages WHERE room=? AND id>? ORDER BY id LIMIT 100',room,after)])
 if(['send','vote','upload','ack'].includes(action)&&!results[0].meta.changes){
   if(uploaded)await bucket!.delete(uploaded)
   return fail(409)
 }
 const [r,s,m]=results.slice(-3)
 return Response.json({seat,now,...r.results[0] as object,people:s.results,messages:m.results},{headers:{'Cache-Control':'no-store'}})
}
