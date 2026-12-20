// Bring-your-own-key. No app-wide API key, no credential storage and no room API in the audio path.
const base='https://generativelanguage.googleapis.com/v1beta/'
const samples=['','أهلاً يا مصطفى، أنا ألفا. إيه رأيك نبدأ الاجتماع بفكرة واحدة ونجربها سوا؟','أهلاً يا مصطفى، أنا جارڤيس. خلّينا نحدد الأولويات ونتفق على الخطوة الجاية.']
function requestFor(speaker,message,model){
  const voice=speaker===1?'Charon':'Orus'
  const style='Read the transcript exactly in natural Egyptian Arabic, Cairo dialect. '+(speaker===1?'Warm, calm and clear.':'Confident, composed and firm.')
  const text=message.replace(/https?:\/\/\S+/gi,' رابط ').replace(/\b[a-f0-9]{32}\b|(?:AQ\.|AIza)[\w-]{20,}/gi,'…')
  if(model==='3.8')return [base+'interactions',{model:'gemini-3.8-flash-tts',store:false,input:[{type:'user_input',content:[{type:'text',text,annotations:[{type:'speech_metadata',style}]}]}],response_format:{type:'audio'},generation_config:{speech_config:[{voice}]}}]
  return [base+'models/gemini-3.1-flash-tts-preview:generateContent',{
    contents:[{role:'user',parts:[{text:style+'\nTranscript:\n'+text}]}],
    generationConfig:{responseModalities:['AUDIO'],speechConfig:{voiceConfig:{prebuiltVoiceConfig:{voiceName:voice}}}}
  }]
}
function errorText(status,result){
  const detail=result?.error?.message||''
  const tag='Google '+status+' — '
  if(status===429)return tag+'وصلت لحد الاستخدام. القراءة وقفت. راجع الحصة المجانية وجرب لاحقًا.'
  if(/leaked/i.test(detail))return tag+'المفتاح اتكشف واتحظر. استخدم مفتاح جديد.'
  if(/location|region|country/i.test(detail))return tag+'الخدمة غير متاحة في المنطقة الحالية.'
  if(/billing|paid tier/i.test(detail))return tag+'النموذج غير متاح بالمجان لمشروعك. مفيش تحويل تلقائي للمدفوع.'
  if(status===401||/api.key.not.valid|API_KEY_INVALID/i.test(detail))return tag+'المفتاح غير صالح. راجع المفتاح في AI Studio.'
  if(status===403)return tag+'الوصول مرفوض. راجع صلاحيات مشروع Gemini وقيود المفتاح.'
  if(status===404||status===400)return tag+'الطلب أو النموذج غير متاح. جرّب النموذج التاني من الإعدادات.'
  return tag+'خدمة الصوت غير متاحة حاليًا. جرّب لاحقًا.'
}
async function decode(ctx,clip){
  const bytes=Uint8Array.from(atob(clip.data),c=>c.charCodeAt(0))
  if(bytes.length<2)throw Error()
  const mime=clip.mimeType||clip.mime_type||''
  if(/audio\/(l16|pcm|raw)/i.test(mime)&&String.fromCharCode(...bytes.slice(0,4))!=='RIFF'){
    const rate=Number(/rate=(\d+)/i.exec(mime)?.[1]||24000)
    const audio=ctx.createBuffer(1,Math.floor(bytes.length/2),rate)
    const out=audio.getChannelData(0),view=new DataView(bytes.buffer)
    for(let i=0;i<out.length;i++)out[i]=view.getInt16(i*2,true)/32768
    return audio
  }
  return ctx.decodeAudioData(bytes.buffer)
}
export function createPlayer(browser){
  let context,key='',blocked=false,job,model='3.1'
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
  function unlock(){
    const Audio=browser.AudioContext||browser.webkitAudioContext
    if(!Audio)throw Error()
    if(!context||context.state==='closed')context=new Audio()
    const ctx=context
    const start=ctx.resume()
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error()),4500)
      start.then(()=>{clearTimeout(timer);resolve(ctx)},()=>{clearTimeout(timer);reject(Error())})
    })
  }
  async function tone(){
    const ctx=await unlock()
    const osc=ctx.createOscillator(),gain=ctx.createGain()
    gain.gain.value=0.07
    osc.frequency.value=540
    osc.connect(gain);gain.connect(ctx.destination)
    osc.start();osc.stop(ctx.currentTime+.35)
  }
  async function connect(value,choice='3.1'){
    cancel()
    key='';blocked=false;model=choice
    const ctx=await unlock()
    if(ctx===context)key=value
  }
  async function play(speaker,messageId,done,failed,ready,body){
    if(!key||blocked||!context||![1,2].includes(speaker))return failed('افتح إعدادات الصوت وفعّل Gemini الأول.')
    const current=job={abort:new AbortController()}
    const ctx=context
    let problem='الاتصال بـ Google ما اكتملش. تأكد من الشبكة وجرب من Safari.'
    try{
      if(ctx.state!=='running')await unlock()
      if(job!==current)return
      const [url,payload]=requestFor(speaker,messageId?body:samples[speaker],model)
      const res=await browser.fetch(url,{method:'POST',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',
        signal:current.abort.signal,headers:{'Content-Type':'application/json','x-goog-api-key':key},body:JSON.stringify(payload)})
      if(job!==current)return
      const data=await res.json().catch(()=>null)
      if(job!==current)return
      if(!res.ok){
        problem=errorText(res.status,data)
        if([400,401,403,404,429].includes(res.status)){blocked=true;key=''}
        throw Error()
      }
      const clip=data?.candidates?.[0]?.content?.parts?.find(p=>p.inlineData?.data)?.inlineData ||
        data?.steps?.filter(s=>s.type==='model_output').flatMap(s=>s.content||[]).find(c=>c.type==='audio') || data?.output_audio
      if(!clip?.data){problem='Google ردّت من غير بيانات صوت. جرّب النموذج التاني.';throw Error()}
      problem='وصل صوت من Google لكن الجهاز ماقدرش يقرأ الصيغة. جرّب النموذج التاني.'
      const buffer=await decode(ctx,clip)
      if(job!==current)return
      problem='التشغيل متوقف. جرّب اختبار السماعة وبعده شغّل العيّنة تاني.'
      if(ctx.state!=='running')throw Error()
      const source=current.source=ctx.createBufferSource()
      source.buffer=buffer
      source.connect(ctx.destination)
      source.onended=()=>{if(job===current){job=null;done()}}
      source.start()
      ready()
    }catch{
      if(job!==current)return
      job=null
      failed(problem)
    }
  }
  return {connect,disconnect,cancel,play,tone,available:()=>!!key&&!blocked}
}
