// Keep credentials in this transient closure. Requests never include the transcript.
export function createPlayer(browser, endpoint, token){
  let context, key='', blocked=false, job
  function cancel(){
    const old=job
    job=null
    old?.abort.abort()
    old?.source?.stop()
  }
  function disconnect(){
    cancel()
    key=''
    blocked=false
    context?.close().catch(()=>{})
    context=null
  }
  function connect(value){
    disconnect()
    const Audio=browser.AudioContext||browser.webkitAudioContext
    if(!Audio)throw Error('الصوت غير متاح. افتح الموقع في Safari.')
    context=new Audio()
    key=value
    return context.resume()
  }
  async function play(speaker,messageId,done,failed,ready){
    if(!key||blocked||!context)return failed('افتح إعدادات الصوت وفعّل Gemini الأول.')
    const current=job={abort:new AbortController()}
    const ctx=context
    try{
      const res=await browser.fetch(endpoint,{
        method:'POST',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',
        signal:current.abort.signal,headers:{'Content-Type':'application/json'},
        body:JSON.stringify({token,action:'speech',speaker,messageId,credential:key})
      })
      if(job!==current)return
      if(!res.ok){
        if(res.status===429){blocked=true;throw Error('وصلت لحد الاستخدام. القراءة وقفت. كمّل كتابة وجرّب التفعيل بعدين.')}
        if([400,403].includes(res.status)){blocked=true;throw Error('Google رفضت الطلب. راجع المفتاح وصلاحية الموديل.')}
        throw Error('تعذّر توليد الصوت. راجع الاتصال أو جرّب رد أقصر.')
      }
      const {data}=await res.json()
      if(job!==current)return
      const samples=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
      const buffer=await ctx.decodeAudioData(samples.buffer)
      if(job!==current)return
      if(ctx.state!=='running')throw Error('Safari أوقف الصوت. افتح الإعدادات وفعّل الصوت تاني.')
      const source=current.source=ctx.createBufferSource()
      source.buffer=buffer
      source.connect(ctx.destination)
      source.onended=()=>{if(job===current){job=null;done()}}
      source.start()
      ready()
    }catch(e){
      if(job!==current)return
      job=null
      failed(e.name==='Error'?e.message:'تعذّر تشغيل الصوت. جرّب تاني من الإعدادات.')
    }
  }
  return {connect,disconnect,cancel,play,available:()=>!!key&&!blocked}
}
