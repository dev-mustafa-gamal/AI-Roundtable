const random=()=>crypto.randomUUID().replaceAll('-','')
async function digest(s:string){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
}
export async function handle(req:Request,db:D1Database){
 const fail=(status=400)=>Response.json({error:status},{status})
 if(!req.headers.get('content-type')?.startsWith('application/json'))return fail()
 const raw=await req.text()
 if(raw.length>12000)return fail()
 const input=await Promise.resolve().then(()=>JSON.parse(raw)).catch(()=>null)
 if(!input)return fail()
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
 const ops=[]
 if(action==='send'){
   if(!body||body.length>3000)return fail()
   ops.push(q('INSERT INTO messages(room,seat,body,stamp) SELECT id,?,?,? FROM rooms WHERE id=? AND closed=0',seat,body,now,room))
 }else if(action==='vote'){
   if(!['yes','no',''].includes(body))return fail()
   ops.push(q('UPDATE seats SET vote=? WHERE key=? AND room IN (SELECT id FROM rooms WHERE closed=0 AND mode=2)',body,key))
 }else if(action==='set'&&seat===0&&valid){
   ops.push(q('UPDATE rooms SET mode=?,lead=?,closed=? WHERE id=?',String(mode),lead,input.closed?1:0,room))
 }else if(action!=='read')return fail(403)
 if(now-who.seen>14000)ops.push(q('UPDATE seats SET seen=? WHERE key=?',now,key))
 const after=Number.isSafeInteger(input.after)?input.after:0
 const results=await db.batch([...ops,q('SELECT title,mode,lead,closed FROM rooms WHERE id=?',room),
 q('SELECT seen,seat,vote FROM seats WHERE room=? ORDER BY seat',room),
 q('SELECT id,seat,body,stamp FROM messages WHERE room=? AND id>? ORDER BY id LIMIT 100',room,after)])
 if(['send','vote'].includes(action)&&!results[0].meta.changes)return fail(409)
 const [r,s,m]=results.slice(-3)
 return Response.json({seat,now,...r.results[0] as object,people:s.results,messages:m.results},{headers:{'Cache-Control':'no-store'}})
}
