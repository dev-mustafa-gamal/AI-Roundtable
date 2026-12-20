import assert from 'node:assert/strict'
import {createPlayer} from './app/gemini.js'
const placeholder='fake-test-key'
let status=200,format='3.1',tones=0
const browser={AudioContext:class {
 state='running'
 async resume(){}
 async close(){}
 createOscillator(){return {frequency:{},connect(){},start(){tones++},stop(){}}}
 createGain(){return {gain:{},connect(){}}}
 createBuffer(_,n,rate){assert.equal(rate,24000);return {getChannelData:()=>new Float32Array(n)}}
 async decodeAudioData(d){assert.equal(d.byteLength,4);return {}}
 createBufferSource(){return {connect(){},start(){},stop(){}}}
},fetch:async(url,opts)=>{
 assert.equal(new URL(url).hostname,'generativelanguage.googleapis.com')
 assert.equal(opts.headers['x-goog-api-key'],placeholder)
 assert.ok(!opts.body.includes(placeholder))
 if(status!==200)return Response.json({error:{message:placeholder}},{status})
 if(format==='3.8')return Response.json({steps:[{type:'model_output',content:[{type:'audio',data:'UklGRg=='}]}]})
 return Response.json({candidates:[{content:{parts:[{inlineData:{mimeType:'audio/L16;rate=24000',data:'AAAAAA=='}}]}}]})
}}
const p=createPlayer(browser)
await p.tone()
assert.equal(tones,1)
for(format of ['3.1','3.8']){
 await p.connect(placeholder,format)
 let started=false
 await p.play(1,0,()=>{},assert.fail,()=>started=true)
 assert.ok(started)
 p.cancel()
}
for(status of [400,401,403,404,429,502]){
 await p.connect(placeholder)
 let msg=''
 await p.play(2,1,()=>{},x=>msg=x,assert.fail,'test')
 assert.ok(msg.includes(String(status))&&!msg.includes(placeholder))
 if(status===429)assert.equal(p.available(),false)
}
p.disconnect()
console.log('PASS: tone, Google-only requests, PCM/WAV handling, error codes and secret redaction')
