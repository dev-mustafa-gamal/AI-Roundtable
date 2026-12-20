// The host supplies a personal key for one request. Never persist credentials or proxy error bodies.
const demo = [
  '', 'أهلاً يا مصطفى، أنا ألفا. إيه رأيك نبدأ الاجتماع بفكرة واحدة ونجربها سوا؟',
  'أهلاً يا مصطفى، أنا جارڤيس. خلّينا نحدد الأولويات ونتفق على الخطوة الجاية.'
]
export async function renderSpeech(input:any, room:string, db:D1Database){
  const fail=(status:number)=>Response.json({error:status},{status,headers:{'Cache-Control':'no-store'}})
  const {credential, speaker, messageId}=input
  if(typeof credential!=='string'||!/^[-_A-Za-z0-9.]{20,256}$/.test(credential)||![1,2].includes(speaker))return fail(400)
  if(!await db.prepare('SELECT id FROM rooms WHERE id=? AND closed=0').bind(room).first())return fail(409)
  let text=demo[speaker]
  if(messageId!==0){
    if(!Number.isSafeInteger(messageId))return fail(400)
    const row=await db.prepare('SELECT body FROM messages WHERE room=? AND id=? AND seat=? AND file IS NULL').bind(room,messageId,speaker).first<{body:string}>()
    if(!row)return fail(404)
    text=row.body.replace(/https?:\/\/\S+/gi,' رابط ').replace(/\b[\da-f]{32}\b/gi,'…').replace(/[`*_#]/g,' ').trim()
    if(!text)return fail(400)
  }
  const voice=speaker===1?'Charon':'Orus'
  const style='Speak naturally in conversational Egyptian Arabic, Cairo dialect. '+(speaker===1?'Warm, calm and clear, explaining to a colleague.':'Confident, composed and firm with a lower tone.')
  try{
    const response=await fetch('https://generativelanguage.googleapis.com/v1beta/interactions',{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(55000),
      headers:{'Content-Type':'application/json','x-goog-api-key':credential},
      body:JSON.stringify({model:'gemini-3.8-flash-tts',store:false,
        input:[{type:'user_input',content:[{type:'text',text,annotations:[{type:'speech_metadata',style}]}]}],
        response_format:{type:'audio'},generation_config:{speech_config:[{voice}]}})
    })
    if(!response.ok)return fail(response.status===429?429:[401,403].includes(response.status)?403:response.status===400?400:502)
    const result:any=await response.json()
    const audio=result.steps?.filter((s:any)=>s.type==='model_output').flatMap((s:any)=>s.content||[]).filter((c:any)=>c.type==='audio').at(-1)
    if(!audio?.data)return fail(502)
    return Response.json({data:audio.data},{headers:{'Cache-Control':'no-store'}})
  }catch{return fail(502)}
}
