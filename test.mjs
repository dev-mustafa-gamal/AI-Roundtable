import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {handle} from './app/api/service.ts'
const sql=new DatabaseSync(':memory:')
for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')))sql.exec(readFileSync('drizzle/'+file,'utf8'))
const db={prepare(query){const st=sql.prepare(query);return {bind(...args){return {first:()=>st.get(...args),run:()=>query.startsWith('SELECT')?{results:st.all(...args)}:{meta:st.run(...args)}}}}},batch:ops=>ops.map(x=>x.run())}
const objects=new Map()
const bucket={put:(k,v)=>objects.set(k,v),get:k=>objects.has(k)?{text:()=>objects.get(k)}:null,delete:k=>objects.delete(k)}
async function request(token,action='read',extra={},status=200){
 const r=await handle(new Request('https://example.org/api',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token,action,...extra})}),db,bucket)
 assert.equal(r.status,status);return r.json()
}
const create=()=>request(null,'create',{body:'Test',mode:2,lead:1})
const {keys}=await create()
for(const [i,k] of keys.entries()){
 assert.equal((await request(k)).seat,i)
 await request(k,'send',{body:'Message '+i})
 await request(k,'vote',{body:'yes'})
}
for(const k of keys){
 const r=await request(k)
 assert.deepEqual(r.messages.map(m=>m.seat),[0,1,2,3])
 assert.equal(r.people.filter(p=>p.vote==='yes').length,4)
 assert.equal(JSON.stringify(r).includes(k),false)
}
assert.equal((await request((await create()).keys[0])).messages.length,0)
await request('0'.repeat(32),'read',{},403)
const change={closed:true,lead:0,mode:1}
await request(keys[2],'set',change,403)
await request(keys[0],'set',change)
await request(keys[1],'send',{body:'blocked'},409)
await request(keys[0],'set',{...change,closed:false})
assert.equal((await request(keys[2],'send',{body:'again',after:4})).messages.length,1)
console.log('PASS: 4 roles, chat, isolation, votes, permissions, close, reopen, cursor')
await request(keys[1],'typing',{active:true})
assert.ok((await request(keys[2])).people[1].typing>Date.now())
await request(keys[1],'send',{body:'done'})
assert.equal((await request(keys[2])).people[1].typing,0)
const data=btoa('Shared draft')
const file=(await request(keys[1],'upload',{body:'draft.txt',data})).messages.at(-1)
assert.equal(file.bytes,12)
assert.equal((await request(keys[2],'file',{id:file.id})).data,data)
await request((await create()).keys[0],'file',{id:file.id},404)
await request(keys[2],'upload',{body:'x.html',data},400)
await request(keys[2],'notes',{body:'private note'})
assert.equal((await request(keys[1])).notes,'')
assert.equal((await request(keys[2])).notes,'private note')
await request(keys[2],'summary',{body:'not allowed'},403)
await request(keys[0],'summary',{body:'agreed'})
const {revision}=await request(keys[0],'set',change)
await request(keys[3],'upload',{body:'blocked.txt',data},409)
await request(keys[1],'ack',{revision})
assert.equal((await request(keys[0])).people[1].ack,revision)
await request(keys[0],'summary',{body:'updated'})
await request(keys[1],'ack',{revision},409)
console.log('PASS: typing, attachment isolation, closed rooms, private notes and revision checks')
