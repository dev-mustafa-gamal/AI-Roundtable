import {createServer} from 'node:http'
import {readFileSync,readdirSync,mkdirSync,writeFileSync,rmSync,existsSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {handle} from './app/api/service.ts'
const sql=new DatabaseSync('roundtable.sqlite')
const migrations=readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort()
for(let i=sql.prepare('PRAGMA user_version').get().user_version;i<migrations.length;i++){
 sql.exec('BEGIN')
 sql.exec(readFileSync('drizzle/'+migrations[i],'utf8'))
 sql.exec('PRAGMA user_version='+(i+1)+';COMMIT')
}
mkdirSync('.uploads',{recursive:true,mode:0o700})
function pathFor(key){
 if(!/^[a-f0-9]{32}[/][a-f0-9]{32}$/.test(key))throw Error('Invalid key')
 return '.uploads/'+key.replace('/','-')
}
const bucket={
 put:(key,data)=>writeFileSync(pathFor(key),data,{mode:0o600}),
 get:key=>existsSync(pathFor(key))?{text:()=>readFileSync(pathFor(key),'utf8')}:null,
 delete:key=>rmSync(pathFor(key),{force:true})
}
const db={
 prepare(query){
  const st=sql.prepare(query)
  return {bind(...args){return {first:()=>st.get(...args),run:()=>query.startsWith('SELECT')?{results:st.all(...args)}:{meta:st.run(...args)}}}}
 },
 batch(ops){
  sql.exec('BEGIN')
  try{const result=ops.map(x=>x.run());sql.exec('COMMIT');return result}
  catch(e){sql.exec('ROLLBACK');throw e}
 }
}
const files=new Set(readdirSync('dist',{recursive:true,withFileTypes:true}).filter(x=>x.isFile()).map(x=>('/'+x.parentPath.slice(4)+'/'+x.name).replaceAll('\\','/').replace(/^\/+/,'/')))
const types={html:'text/html;charset=utf-8',js:'text/javascript',css:'text/css',svg:'image/svg+xml',webmanifest:'application/manifest+json'}
createServer(async(req,res)=>{
 try{
  const path=new URL(req.url,'http://localhost').pathname
  if(path==='/api'&&req.method==='POST'){
   let body=''
   req.setEncoding('utf8')
   for await(const part of req){body+=part;if(body.length>7000000)return res.writeHead(413).end()}
   const result=await handle(new Request('http://localhost/api',{method:'POST',headers:{'content-type':req.headers['content-type']||''},body}),db,bucket)
   return res.writeHead(result.status,{'Content-Type':'application/json','Cache-Control':'no-store'}).end(await result.text())
  }
  const file=path==='/'?'/index.html':path
  if(!files.has(file))return res.writeHead(404).end()
  const content=readFileSync('dist'+file)
  res.writeHead(200,{'Content-Type':types[file.split('.').pop()]||'application/octet-stream'}).end(content)
 }catch{res.writeHead(500).end()}
}).listen(Number(process.env.PORT||3000),process.env.HOST||'127.0.0.1')
