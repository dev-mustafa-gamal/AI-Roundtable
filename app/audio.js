// Only finalized speech is eligible for transmission. Each turn owns its callbacks.
export function speechSession(browser, update, send, prefs) {
  const synth = browser.speechSynthesis
  const Recognition = browser.SpeechRecognition || browser.webkitSpeechRecognition
  let input = null, output = null, pending = [], muted = false, live = true
  let loop = false, restart, watchdog, silence, busy = false
  const emit = change => { if(live) update(change) }
  const clearLoop = () => {
    clearTimeout(restart)
    loop = false
    emit({loop:false})
  }
  function interrupt(){
    clearTimeout(watchdog)
    pending = []
    if(output){const active=output; output=null; if(active.player)active.player.cancel();else synth?.cancel()}
    emit({speaker:-1,caption:''})
  }
  function stopInput(){
    clearTimeout(silence)
    const rec=input
    input=null
    rec?.abort()
    emit({listening:false,partial:''})
  }
  function pause(){
    clearLoop()
    stopInput()
    interrupt()
  }
  function pump(){
    if(!live || input || output || busy)return
    clearTimeout(restart)
    if(!pending.length || muted || (!synth&&!prefs().player)){
      if(loop)restart=setTimeout(()=>listen(true),450)
      return
    }
    const {seat,text,messageId}=pending.shift()
    const player=prefs().player
    if(player){
      const ticket=output={player}
      emit({speaker:seat,caption:'جاري تجهيز الصوت…',warning:''})
      const failed=warning=>{
        if(output!==ticket)return
        pause()
        emit({warning})
      }
      watchdog=setTimeout(()=>failed('انتهت مهلة تجهيز الصوت.'),65000)
      player.play(seat,messageId,()=>{
        if(output!==ticket)return
        clearTimeout(watchdog)
        output=null
        emit({speaker:-1,caption:''})
        pump()
      },failed,()=>{
        if(output!==ticket)return
        clearTimeout(watchdog)
        emit({caption:text.slice(0,170)})
      },text)
      return
    }
    const u=new browser.SpeechSynthesisUtterance(text)
    const voices=synth.getVoices()
    const ar=voices.filter(v=>/^ar([-_]|$)/i.test(v.lang))
    const chosen=voices.find(v=>v.voiceURI===prefs().voices[seat]) || ar[seat-1] || ar[0]
    if(chosen)u.voice=chosen
    u.lang=chosen?.lang || 'ar-EG'
    u.pitch=seat===1?1.06:0.88
    u.rate=seat===1?1:0.96
    output=u
    emit({speaker:seat,caption:text,warning:''})
    u.onend=()=>{
      if(output!==u)return
      clearTimeout(watchdog)
      output=null
      emit({speaker:-1,caption:''})
      pump()
    }
    u.onerror=()=>{
      if(output!==u)return
      pause()
      emit({warning:'الصوت ما اشتغلش. اختار صوت عربي واضغط تجربة أو إعادة الرد.'})
    }
    watchdog=setTimeout(()=>u.onerror(),45000)
    try{synth.speak(u)}catch{u.onerror()}
  }
  function queue(seat,body,messageId=0){
    if(!live || muted || (prefs().player?!prefs().player.available():!synth) || ![1,2].includes(seat))return
    const text=body.replace(/https?:\/\/\S+/gi,' رابط ').replace(/[`*_#]/g,' ').trim()
    if(!text)return
    const chunks=prefs().player?[text]:((seat===1?'ألفا. ':'جارڤيس. ')+text).match(/.{1,150}(?:\s+|$)|.{1,150}/gu)||[]
    for(const part of chunks)pending.push({seat,text:part,messageId})
    // Yield an idle open microphone to the next reply, never cut off a user's turn.
    if(loop && input && !input.hasSpeech)stopInput()
    pump()
  }
  function listen(continuous=false){
    clearTimeout(restart)
    if(!live || busy || input || !Recognition)return
    interrupt()
    loop=continuous
    const auto=continuous || prefs().auto
    let rec
    try{rec=new Recognition()}catch{clearLoop();emit({warning:'استخدم إملاء الكيبورد بدل المايك.'});return}
    input=rec
    rec.lang='ar-EG'
    rec.continuous=false
    rec.interimResults=true
    let finalText=''
    emit({listening:true,loop,partial:'',warning:''})
    rec.onspeechstart=()=>{if(input===rec)rec.hasSpeech=true}
    rec.onresult=e=>{
      if(input!==rec)return
      let phrase='',confirmed=''
      for(const r of Array.from(e.results)){
        phrase+=r[0].transcript+' '
        if(r.isFinal)confirmed+=r[0].transcript+' '
      }
      rec.hasSpeech=true
      finalText=confirmed.trim()
      emit({partial:phrase.trim()})
    }
    rec.onerror=e=>{
      if(input!==rec)return
      clearLoop()
      stopInput()
      emit({warning:['not-allowed','service-not-allowed'].includes(e.error)?'اسمح بالمايك والتعرّف على الكلام من إعدادات المتصفح أو استخدم إملاء الكيبورد.':'التعرّف على الكلام وقف. اضغط المايك تاني أو استخدم إملاء الكيبورد.'})
      pump()
    }
    rec.onend=async()=>{
      if(input!==rec)return
      clearTimeout(silence)
      input=null
      emit({listening:false,partial:''})
      if(!finalText){
        clearLoop()
        emit({warning:'ما سمعتش جملة كاملة. اضغط المايك عشان تحاول تاني.'})
      }else if(!auto || finalText.length>3000){
        clearLoop()
        emit({review:finalText})
      }else{
        busy=true
        emit({busy:true})
        let ok=false
        try{ok=await send(finalText)}catch{}
        busy=false
        emit({busy:false})
        if(!ok){
          clearLoop()
          emit({review:finalText,warning:'تعذّر تأكيد الإرسال. راجع الشات قبل ما تعيد المحاولة.'})
        }
      }
      pump()
    }
    silence=setTimeout(()=>{if(rec===input)rec.onerror({error:'timeout'})},60000)
    try{rec.start()}catch{rec.onerror({error:'unavailable'})}
  }
  return {
    queue,listen,pause,interrupt,
    finish(){clearLoop();if(input)input.stop()},
    mute(value){muted=value;if(value)interrupt();emit({muted});pump()},
    skip(){interrupt();pump()},
    dispose(){live=false;pause()}
  }
}
