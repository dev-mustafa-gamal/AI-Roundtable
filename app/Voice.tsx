import {useState,useRef,useEffect} from 'react'
import {Mic,MicOff,PhoneOff,Volume2,VolumeX,Square,RotateCcw,AudioLines,Settings2,Send} from 'lucide-react'
import {speechSession} from './audio'
import {createPlayer} from './gemini'
import './voice.css'

type Message={id:number,seat:number,body:string,stamp:number,bytes?:number}
type Props={messages:Message[],now:number,send:(text:string)=>Promise<boolean|undefined>,leave:()=>void,seen:number[],error:string}
const labels=['Mustafa','Alpha','JARVIS']
const recognition='SpeechRecognition' in window || 'webkitSpeechRecognition' in window
const synth=window.speechSynthesis

export default function Voice({messages,now,send,leave,seen,error}:Props){
 const [state,set]=useState({speaker:-1,caption:'',partial:'',warning:'',listening:false,muted:false,review:'',loop:false,busy:false})
 const [options,settings]=useState(true)
 const [player]=useState(()=>createPlayer(window))
 const [model,setModel]=useState('3.1')
 const [progress,report]=useState('')
 const [connecting,wait]=useState(false)
 const keyInput=useRef<HTMLInputElement>(null)
 const consent=useRef<HTMLInputElement>(null)
 const [online,enable]=useState(false)
 const [device,useDevice]=useState(false)
 const cloud=!device
 const usable=cloud?online&&player.available():!!synth
 function off(){
   session.current?.pause()
   player.disconnect()
   enable(false)
   if(keyInput.current)keyInput.current.value=''
   report('');patch({warning:''})
 }
 async function activate(){
   const value=keyInput.current?.value.trim()||''
   if(!consent.current?.checked||!/^[-_A-Za-z0-9.]{20,256}$/.test(value)){
     patch({warning:'أدخل مفتاح صحيح وأكّد إن المشروع مجاني.'});return
   }
   off()
   try{
     wait(true);report('جاري فتح الصوت…')
     await player.connect(value,model)
     report('تم تجهيز المشغّل. لو مفيش صوت، جرّب اختبار السماعة.')
     enable(true)
     session.current?.mute(false)
     session.current?.queue(1,'عيّنة Charon')
   }catch{off();patch({warning:'تعذّر تشغيل الصوت. افتح الموقع في Safari.'})}finally{wait(false)}
 }
 const [voices,list]=useState<SpeechSynthesisVoice[]>([])
 const [prefs,choose]=useState<{auto:boolean,voices:Record<number,string>}>({auto:false,voices:{}})
 const cloudRef=useRef(cloud)
 cloudRef.current=cloud
 const config=useRef(prefs)
 config.current=prefs
 const session=useRef<ReturnType<typeof speechSession>|null>(null)
 const started=useRef(now),last=useRef(messages.at(-1)?.id||0)
 const scroll=useRef<HTMLDivElement>(null)
 const patch=(change:Partial<typeof state>)=>set(prev=>({...prev,...change}))
 useEffect(()=>{
   const audio=speechSession(window,patch,send,()=>({...config.current,player:cloudRef.current?player:null}))
   session.current=audio
   const refresh=()=>list(synth?.getVoices()||[])
   const hide=()=>{if(document.hidden)audio.pause()}
   refresh()
   synth?.addEventListener?.('voiceschanged',refresh)
   document.addEventListener('visibilitychange',hide)
   window.addEventListener('pagehide',audio.pause)
   return ()=>{
     audio.dispose();player.disconnect()
     synth?.removeEventListener?.('voiceschanged',refresh)
     document.removeEventListener('visibilitychange',hide)
     window.removeEventListener('pagehide',audio.pause)
   }
 },[])
 useEffect(()=>{
   for(const m of messages){
     if(m.id<=last.current)continue
     last.current=m.id
     if(!options&&!m.bytes&&m.stamp>=started.current&&!document.hidden)session.current?.queue(m.seat,m.body,m.id)
   }
   if(scroll.current)scroll.current.scrollTop=options?0:scroll.current.scrollHeight
 },[messages.length,options])
 const active=state.listening?0:state.speaker
 const blocked=!!state.review||state.busy
 const mic=()=>{
   if(state.listening)session.current?.finish()
   else if(state.loop)session.current?.pause()
   else session.current?.listen(false)
 }
 const reviewSend=async()=>{
   if(state.busy||!state.review.trim())return
   patch({busy:true})
   const ok=await send(state.review.trim())
   patch(ok?{busy:false,review:'',warning:''}:{busy:false,warning:'تعذّر الإرسال. راجع الاتصال.'})
 }
 return <div className="voice" role="dialog" aria-label="اجتماع صوتي">
 <div className="stage">
 <div className="voiceHead"><button aria-label="إعدادات الصوت" onClick={()=>{session.current?.pause();settings(!options)}}><Settings2/></button><b>الاجتماع الصوتي</b><button className="hang" onClick={()=>{session.current?.pause();leave()}}><PhoneOff/>رجوع للشات</button></div>
 <div className="tiles">{labels.map((name,i)=><div key={name} className={active===i?'tile talking':'tile'}>
 <span className={'av a'+i}>{active===i?<AudioLines/>:name[0]}</span><b>{name}</b>
 <small>{active===i?(i?'قراءة الرد':'المايك مفتوح'):i===0?'المايك مقفول':now-seen[i]<35000?'متصل مؤخرًا':'غير متصل'}</small></div>)}</div>
 <div className="vbody" ref={scroll}>
 {options?<div className="voptions">
 <div><button className={cloud?'sel':''} onClick={()=>{off();useDevice(false)}}>Gemini</button><button className={device?'sel':''} onClick={()=>{off();useDevice(true)}}>صوت الجهاز</button></div>
 {cloud?<section className="gsetup"><h3>Alpha · Charon &nbsp; / &nbsp; JARVIS · Orus</h3>
 <button disabled={connecting} onClick={async()=>{session.current?.pause();patch({warning:''});report('جاري الاختبار…');try{await player.tone();report('شغّلت نغمة قصيرة. لو مسمعتهاش راجع مستوى الصوت ومخرج السماعة.')}catch{report('الجهاز منع تشغيل الصوت. جرب Safari وتأكد إن وضع الصامت مقفول.')}}}>اختبار السماعة بدون مفتاح</button>
 <div className="voiceResult" role="alert">{state.warning||state.caption||progress||'الاختبار بيشغّل نغمة قصيرة على جهازك.'}</div>
 {!usable&&<select aria-label="نموذج الصوت" value={model} disabled={connecting} onChange={e=>setModel(e.target.value)}><option value="3.1">Gemini 3.1 Flash TTS</option><option value="3.8">Gemini 3.8 Flash TTS</option></select>}
 {usable?<><p>المفتاح متاح للجلسة دي بس. جرّب الصوتين قبل الرجوع للاجتماع.</p>
 <div className="samples">{[1,2].map(i=><button key={i} onClick={()=>{session.current?.pause();session.current?.mute(false);report("لو مسمعتش العيّنة جرّب اختبار السماعة.");session.current?.queue(i,'تجربة '+labels[i])}}>جرّب {labels[i]}</button>)}</div>
 <button onClick={off}>إزالة المفتاح</button></>:<>
 <a href="https://aistudio.google.com/apikey" rel="noopener noreferrer" target="_blank">إنشاء مفتاح من Google AI Studio ↗</a>
 <p>استخدم مشروع Free Tier من غير فوترة. المفتاح والرد المطلوب بيتبعتوا مباشرة من جهازك لـ Google. الموقع مش بيحفظ المفتاح. Google ممكن تستخدم نص الردود لتحسين خدماتها. تجنّب الكلام السري.</p>
 <input aria-label="Gemini API key" type="password" dir="ltr" autoComplete="off" placeholder="Gemini API key" ref={keyInput}/>
 <label><input type="checkbox" ref={consent}/> مشروعي من غير فوترة وبوافق على إرسال الردود لـ Google</label>
 <button className="primary" disabled={connecting} onClick={activate}>تفعيل وتجربة Alpha</button>
 {online&&<button onClick={off}>إزالة المفتاح</button>}</>}
 </section>:<><h3>أصوات الجهاز</h3>
 {[1,2].map(i=><div key={i}><label htmlFor={'speaker'+i}>{labels[i]}</label>
 <select id={'speaker'+i} value={prefs.voices[i]||''} onChange={e=>choose({...prefs,voices:{...prefs.voices,[i]:e.target.value}})}>
 <option value="">تلقائي · عربي</option>{voices.map((v,j)=><option key={j} value={v.voiceURI}>{v.name} · {v.lang}</option>)}</select>
 <button disabled={!synth||state.muted} onClick={()=>{session.current?.interrupt();session.current?.queue(i,'أهلًا يا مصطفى، ده صوتي في الاجتماع.')}}>تجربة</button></div>)}
 <p>اختلاف الصوت حسب الأصوات المتاحة على جهازك. المتصفح ممكن يعالج الكلام عند مزوّد الخدمة. الموقع بيحفظ النص المرسل فقط.</p></>}
 <div>{state.speaker>0&&<button onClick={()=>session.current?.pause()}>إيقاف العيّنة</button>}<button onClick={()=>{session.current?.pause();settings(false)}}>{usable?'دخول الاجتماع':'متابعة بدون قراءة'}</button></div></div>:
 <><p className="voiceInfo">{usable?(cloud?'Gemini بيقرأ ردود Alpha وJARVIS الجديدة.':'قراءة الردود بصوت الجهاز.'):'القراءة متوقفة. افتح الترس للتفعيل.'} Claude كتابي فقط. كلامك المرسل بيظهر لكل الغرفة.</p>
 {messages.filter(m=>!m.bytes&&m.seat<3).slice(-12).map(m=><div key={m.id} className="turn"><b>{labels[m.seat]}</b>
 {m.seat>0&&<button title="إعادة الرد" aria-label={'إعادة رد '+labels[m.seat]} disabled={!usable||state.muted||state.listening} onClick={()=>{session.current?.pause();session.current?.queue(m.seat,m.body,m.id)}}><RotateCcw/></button>}<p dir="auto">{m.body}</p></div>)}</>}
 </div>
 <div className="vfoot">
 <div role="status">{error||state.warning||(options?(state.caption||'اختار طريقة قراءة الردود'):!recognition?'استخدم مايك الكيبورد للإملاء في الشات.':state.partial||state.caption||(state.busy?'جاري الإرسال…':state.review?'راجع النص قبل إرساله':state.listening?'اتكلم دلوقتي…':'اضغط المايك عشان تتكلم'))}</div>
 {state.review&&<div className="review"><textarea dir="auto" value={state.review} disabled={state.busy} onChange={e=>patch({review:e.target.value})}/><button disabled={state.busy||!state.review.trim()||state.review.length>3000} onClick={reviewSend}><Send/>إرسال</button><button disabled={state.busy} onClick={()=>patch({review:''})}>إلغاء</button></div>}
 {!options&&<><div className="vcontrols">
 <button aria-label={state.muted?"تشغيل قراءة الردود":"كتم قراءة الردود"} aria-pressed={state.muted} disabled={!usable} onClick={()=>session.current?.mute(!state.muted)}>{state.muted?<VolumeX/>:<Volume2/>}{state.muted?'تشغيل':'كتم'}</button>
 <button className={state.listening?'hot':'primary'} disabled={!recognition||blocked} onClick={mic}>{state.listening?<Square/>:<Mic/>}{state.listening?'إنهاء الجملة':state.loop?'وقف التلقائي':state.speaker>0?'قاطع واتكلم':'اتكلم'}</button>
 <button onClick={()=>session.current?.pause()}><MicOff/>إيقاف</button></div>
 <div className="vauto"><label><input type="checkbox" checked={prefs.auto} disabled={state.listening||state.loop} onChange={e=>choose({...prefs,auto:e.target.checked})}/> إرسال تلقائي بعد الكلام</label>
 {prefs.auto&&<button disabled={blocked||!recognition||state.listening||state.loop} onClick={()=>session.current?.listen(true)}>متابعة بالمايك</button>}</div>
 <small>المايك ممكن يعالج الصوت عند مزوّد المتصفح. إيقاف يلغي الكلام الجاري.</small></>}
 </div></div></div>
}
