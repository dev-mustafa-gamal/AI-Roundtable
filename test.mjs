import {DatabaseSync} from 'node:sqlite'
import {readFileSync,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {handle} from './app/api/service.ts'
const sql=new DatabaseSync(':memory:')
for(const file of readdirSync('drizzle').filter(f=>f.endsWith('.sql')))sql.exec(readFileSync('drizzle/'+file,'utf8'))
const db={prepare(query){const st=sql.prepare(query);return {bind(...args){return {first:()=>st.get(...args),run:()=>query.startsWith('SELECT')?{results:st.all(...args)}:{meta:st.run(...args)}}}}},batch:ops=>ops.map(x=>x.run())}
async function request(token,action='read',extra={},status=200){
 const r=await handle(new Request('https://example.org/api',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({token,action,...extra})}),db)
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
