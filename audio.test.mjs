import assert from 'node:assert/strict'
import {speechSession} from './app/audio.js'
const played=[],sent=[],state={}
let mic,auto=false
class SpeechRecognition{
 constructor(){mic=this}
 start(){this.running=true}
 abort(){this.running=false;this.onend()}
 stop(){this.running=false;this.onend()}
 phrase(s,final=true){const result=[{transcript:s}];result.isFinal=final;this.onresult({results:[result]})}
}
const browser={SpeechRecognition,SpeechSynthesisUtterance:class{constructor(text){this.text=text}},
 speechSynthesis:{getVoices:()=>[{lang:'ar-EG',voiceURI:'one'},{lang:'ar-SA',voiceURI:'two'}],speak:u=>played.push(u),cancel:()=>{}}}
const audio=speechSession(browser,x=>Object.assign(state,x),async x=>{sent.push(x);return true},()=>({auto,voices:{}}))
audio.queue(3,'Claude')
audio.queue(0,'host')
assert.equal(played.length,0)
audio.queue(1,'الأول')
audio.queue(2,'الثاني')
assert.equal(played.length,1)
assert.equal(played[0].voice.voiceURI,'one')
played[0].onend()
assert.equal(played[1].voice.voiceURI,'two')
audio.listen()
played[1].onend()
assert.equal(state.listening,true)
mic.phrase('راجع')
audio.finish()
assert.equal(state.review,'راجع')
assert.deepEqual(sent,[])
auto=true
audio.listen()
mic.phrase('مؤقت',false)
audio.pause()
assert.deepEqual(sent,[])
audio.listen()
mic.phrase('متابعة')
audio.queue(2,'لاحقا')
assert.equal(played.length,2)
await mic.onend()
assert.deepEqual(sent,['متابعة'])
assert.equal(played.length,3)
audio.mute(true)
audio.queue(2,'صامت')
assert.equal(played.length,3)
audio.mute(false)
audio.listen(true)
audio.queue(1,'رد')
assert.equal(mic.running,false)
assert.equal(played.length,4)
audio.dispose()
played[3].onend()
assert.equal(mic.running,false)
console.log('PASS: speaker filtering, voice selection, sequential playback, interruption, review, microphone cancellation, auto-send, mute and cleanup')
