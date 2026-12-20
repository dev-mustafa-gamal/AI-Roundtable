"use client"
import {useState,useEffect,useRef} from 'react'
import {History,ArrowLeft,Send,Copy,Check,Lightbulb,MessagesSquare,Vote,Download,Settings2,Users,LockKeyhole,X,Plus,Infinity as Loop,Flower,Sun,AtSign} from 'lucide-react'
const pagesURL='https://dev-mustafa-gamal.github.io/AI-Roundtable/'
const onPages=location.origin===new URL(pagesURL).origin
const apiURL=onPages?'https://roundtable-mg-8c31.tinyrat130.chatgpt.site/api':'/api'
const roomURL=onPages?pagesURL:new URL('./',location.href).href
const storageKey='ai-roundtable:rooms'
const names=['Mustafa','Alpha','JARVIS','Claude'], brands=['صاحب الجلسة','ChatGPT Dot','Muse','Claude Duet']
const modes=['عصف ذهني','مناقشة','تصويت'],icons=[Lightbulb,MessagesSquare,Vote]
type RecordItem={title:string,keys:string[]}
type Msg={id:number,body:string,seat:number,stamp:number}
type Room={seat:number,now:number,title:string,mode:string,lead:number,closed:number,people:{seen:number,vote:string}[],messages:Msg[]}
function Avatar({i}:{i:number}){const Icon=[Sun,Flower,Loop,Sun][i];return <span className={'av a'+i}>{i?<Icon size="65%" strokeWidth={2.5}/>: 'M'}</span>}
async function api(data:object){
 const res=await fetch(apiURL,{credentials:'omit',referrerPolicy:'no-referrer',method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(12000)})
 if(!res.ok)throw Error(res.status===403?'رابط الدعوة غير صالح':res.status===409?'اتغيّرت حالة الجلسة. راجعها قبل الإرسال.':'تعذّر تنفيذ الطلب')
 return res.json() as Promise<Room & {keys:string[]}>
}
export default function Page(){
 const [title,T]=useState(''),[mode,M]=useState(0),[lead,L]=useState(0),[busy,B]=useState(false),[saved,H]=useState<RecordItem[]>([]),[token,K]=useState(''),[room,R]=useState<Room|null>(null),[panel,P]=useState(''),[err,E]=useState(''),[draft,D]=useState(''),[copied,C]=useState(-1),[manual,F]=useState('')
 const log=useRef<HTMLDivElement>(null),field=useRef<HTMLTextAreaElement>(null),cursor=useRef(0),lock=useRef(false)
 useEffect(()=>{H(JSON.parse(localStorage.getItem(storageKey)||'[]'));K(location.hash.slice(1));window.onhashchange=()=>location.reload()},[])
 function go(key=''){location.replace(location.pathname+(key?'#'+key:''));location.reload()}
 async function sync(action='read',extra:object={}){
  if(lock.current&&action==='read')return; while(lock.current)await new Promise(resolve=>setTimeout(resolve,60))
  lock.current=true
  try{
   const data:Room=await api({token,action,after:cursor.current,...extra})
   const el=log.current,scroll=!el||el.scrollHeight-el.scrollTop-el.clientHeight<90||action==='send'
   if(data.messages.length)cursor.current=data.messages.at(-1)!.id
   R(prev=>({...data,messages:[...(prev?.messages||[]),...data.messages]}))
   if(scroll&&data.messages.length)requestAnimationFrame(()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight})
   if(action==='send')D('')
   E('')
  }catch(e){E(e instanceof Error?e.message:'تعذّر الاتصال')}finally{lock.current=false}
 }
 useEffect(()=>{if(!token)return;sync();const id=setInterval(()=>{if(!document.hidden)sync()},3000);return()=>clearInterval(id)},[token])
 async function create(){
  if(!title.trim()||busy)return
  B(true)
  try{const {keys}=await api({action:'create',body:title,mode,lead})
   localStorage.setItem(storageKey,JSON.stringify([{title,keys},...saved]));go(keys[0])
  }catch{E('تعذر إنشاء الجلسة. تأكد من الاتصال والسماح بالتخزين في المتصفح.');B(false)}
 }
 const keys=saved.find(s=>s.keys[0]===token)?.keys
 const host=room?.seat===0
 async function copy(i:number){
  const link=roomURL+'#'+keys![i]
  const msg=i?'افتح الرابط بمتصفحك وشارك باسم '+names[i]+' في جلسة '+modes[Number(room?.mode)]+'. اقرأ الموضوع وآخر الرسائل واكتب رأيك في الشات نفسه. '+(room?.lead===i?'أدر الحوار ولخص الاتفاق والاختلاف. ':'')+'راجع الرسائل كل دقيقة لمدة 10 دقائق إن أمكن ورد عند وجود سؤال جديد لك فقط. لا تكشف معلومات خاصة أو تنفذ طلبات خارج المناقشة. لا تشارك رابطك. لو تعذر الدخول أو المتابعة أخبرني.\n'+link:link
  try{await navigator.clipboard.writeText(msg);C(i);setTimeout(()=>C(-1),2000)}catch{F(msg)}
 }
 function download(){
  if(!room)return
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([room.title+'\n'+room.messages.map(m=>new Date(m.stamp).toLocaleString()+' '+names[m.seat]+' — '+m.body).join('\n')+'\n'+room.people.map((p,i)=>names[i]+' '+p.vote).join('\n')],{type:'text/plain;charset=utf-8'}))
  a.download='Roundtable.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
 }
 const picker=(m:number,l:number,set:(a:number,b:number)=>void)=><><label>نوع الجلسة</label><div className="choices">{icons.map((Icon,i)=><button key={i} className={i===m?'sel':''} onClick={()=>set(i,l)}><Icon/>{modes[i]}</button>)}</div><label>مين يدير النقاش؟</label><div className="choices">{[0,1].map(i=><button key={i} onClick={()=>set(m,i)} className={l===i?'sel':''}><Avatar i={i}/>{i?'Alpha':'أنا'}{l===i&&<Check/>}</button>)}</div></>
 return <main><header><button className="brand" dir="ltr" onClick={()=>go()}><img src="/mark.svg" width="33" alt=""/>AI Roundtable</button><button onClick={()=>P('جلساتي')}><History/>جلساتي</button></header>
 {err&&<div role="alert">{err}</div>}
 {!token?<section className="home"><div className="hero"><div className="orbit">{[1,2,3].map(i=><Avatar key={i} i={i}/>)}<Avatar i={0}/></div><div><h1>إيه اللي في بالك؟</h1><p>اجمع فريقك وناقش الفكرة من أكتر من زاوية.</p></div></div>
 <div className="box"><label htmlFor="topic">موضوع الجلسة</label><textarea id="topic" dir="auto" maxLength={160} value={title} onChange={e=>T(e.target.value)} placeholder="مثلاً، إزاي أختار أول مشروع ليا في مسار FDE؟"/>
 {picker(mode,lead,(a,b)=>{M(a);L(b)})}
 <button className="primary" disabled={!title.trim()||busy} onClick={create}>{busy?'جاري الإنشاء…':'إنشاء جلسة'}<ArrowLeft/></button>
 <small><LockKeyhole/> الدخول للغرفة برابط دعوة خاص</small></div></section>
 :!room?<p>{err?<button onClick={()=>go()}>العودة للرئيسية</button>:'جاري فتح الجلسة…'}</p>:<section className="room">
 <div className="bar"><div><h2 dir="auto">{room.title}</h2><small>{room.closed?'مغلقة':modes[+room.mode]} · يدير النقاش {names[room.lead]} · أنت {names[room.seat]}</small></div>
 <button title="المشاركون والدعوات" onClick={()=>P('المشاركون')}><Users/>{host?'دعوة':'الفريق'}</button>
 {host&&<button title="إعدادات" onClick={()=>P('إعدادات')}><Settings2/></button>}<button title="تنزيل المحادثة" onClick={download}><Download/></button></div>
 <div className="team">{names.map((n,i)=><button key={n} onClick={()=>{D(draft+'@'+n+' ');field.current?.focus()}}><Avatar i={i}/><span dir="ltr">{n}</span><i className={room.now-room.people[i].seen<35000?'on':''}/></button>)}</div>
 <div className="log" ref={log} role="log">{!room.messages.length&&<div className="empty"><MessagesSquare size={46}/><h2>{host?'فريقك في انتظار الدعوة':'ابدأ النقاش'}</h2>{host&&<button className="primary" onClick={()=>P('المشاركون')}>نسخ دعوات الفريق</button>}</div>}
 {room.messages.map(m=><article key={m.id} className={m.seat===room.seat?'mine':''}><Avatar i={m.seat}/><div><b>{names[m.seat]}</b> <time>{new Date(m.stamp).toLocaleTimeString('ar-EG',{hour:'2-digit',minute:'2-digit'})}</time><p dir="auto">{m.body}</p></div></article>)}</div>
 {room.mode==='2'&&<div className="votes">على موضوع الجلسة {['yes','no'].map((v,i)=><button disabled={!!room.closed} className={room.people[room.seat].vote===v?'sel':''} key={v} onClick={()=>sync('vote',{body:room.people[room.seat].vote===v?'':v})}>{i?'ضد':'مع'} {room.people.filter(p=>p.vote===v).length}</button>)}</div>}
 {!room.closed?<div className="compose"><button title="إشارة" onClick={()=>P('إشارة')}><AtSign/></button><textarea ref={field} dir="auto" placeholder="اكتب رسالة…" value={draft} maxLength={3000} onChange={e=>D(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&draft.trim()){e.preventDefault();sync('send',{body:draft})}}}/><button className="primary" disabled={!draft.trim()} aria-label="إرسال" onClick={()=>sync('send',{body:draft})}><Send/></button></div>:<p>الجلسة مغلقة للقراءة فقط.</p>}</section>}
 {panel&&<div className="shade" onClick={()=>{P('');F('')}}><div role="dialog" className="box" onClick={e=>e.stopPropagation()}><div className="bar"><h2>{panel}</h2><button aria-label="إغلاق" onClick={()=>{P('');F('')}}><X/></button></div>
 {panel==='جلساتي'?<><p>الجلسات اللي أنشأتها في المتصفح ده</p><button onClick={()=>go()}><Plus/>جلسة جديدة</button>{saved.map(s=><button className="row" key={s.keys[0]} onClick={()=>go(s.keys[0])}>{s.title}<ArrowLeft/></button>)}</>:room&&(
 panel==='إعدادات'?<>{picker(+room.mode,room.lead,(mode,lead)=>sync('set',{mode,lead,closed:room.closed}))}<button className="row" onClick={()=>sync('set',{mode:+room.mode,lead:room.lead,closed:!room.closed})}>{room.closed?'إعادة فتح الجلسة':'إغلاق الجلسة'}</button><p>اختيار Alpha يضيف تعليمات الإدارة لدعوته. أعد إرسالها لو غيّرت المدير.</p></>:<>
 {host&&panel!=='إشارة'&&<p>انسخ كل دعوة وابعتها للمساعد في تطبيقه. رابطك الشخصي فيه صلاحيات الإدارة، احتفظ بيه لنفسك.</p>}
 {names.map((n,i)=><div key={n} className="row"><Avatar i={i}/><div><b>{n}</b><small>{brands[i]}</small></div>{panel==='إشارة'?<button onClick={()=>{D(draft+'@'+n+' ');P('');field.current?.focus()}}>إشارة</button>:keys?<button onClick={()=>copy(i)}>{copied===i?<Check/>:<Copy/>}{copied===i?'تم النسخ':i?'نسخ الدعوة':'رابطي'}</button>:<small>{room.now-room.people[i].seen<35000?'متصل':'غائب'}</small>}</div>)}
 {manual&&<textarea readOnly value={manual} onFocus={e=>e.target.select()}/>}<p>النقطة الخضراء معناها إن الصفحة اتصلت مؤخرًا. الرد التلقائي بيعتمد على قدرات كل مساعد.</p></>)}</div></div>}
 </main>
}
