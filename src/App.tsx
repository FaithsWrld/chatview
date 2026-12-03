import {useEffect,useState,useMemo} from 'react'
import {motion} from 'framer-motion'
import {useVirtualizer} from '@tanstack/react-virtual'
import type {Msg} from './lib/types'
import {DEMO} from './lib/demo'
import ParseWorker from './lib/worker?worker&inline'
import Phone,{type Theme,type Bubble} from './Phone'
import {loadLinks,saveLink} from './lib/store'
import {aiAssist} from './lib/ai'
const COLORS=['#f59e0b','#34d399','#60a5fa','#f472b6','#a78bfa','#fb7185']
const URL_RE=/(https?:\/\/[^\s]+)/g
const hhmm=(t:number)=>new Date(t).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})
const day=(t:number)=>new Date(t).toLocaleDateString([],{weekday:'short',day:'numeric',month:'short',year:'numeric'})

export default function App(){
  const [msgs,setMsgs]=useState<Msg[]|null>(null)
  const [senders,setSenders]=useState<string[]>([])
  const [me,setMe]=useState('')
  const [thr,setThr]=useState(0.55)
  const [err,setErr]=useState('')
  const [busy,setBusy]=useState(false)
  const [theme,setTheme]=useState<Theme>('dark')
  const [bubble,setBubble]=useState<Bubble>('whatsapp')
  const [ov,setOv]=useState<Record<string,string|null>>({})
  const [ai,setAi]=useState<Map<string,string>>(new Map())
  const [aiOn,setAiOn]=useState(false)
  const [key,setKey]=useState(()=>localStorage.getItem('chatview.aikey')??'')
  const [aiMsg,setAiMsg]=useState('')
  useEffect(()=>{loadLinks().then(setOv)},[])
  const onOverride=(k:string,v:string|null|undefined)=>{setOv(o=>{const n={...o};if(v===undefined)delete n[k];else n[k]=v;return n});saveLink(k,v)}
  const runAi=async()=>{setAiMsg('Sending excerpts to Anthropic…');try{const r=await aiAssist(key,msgs!,thr);setAi(r);setAiMsg(`Resolved ${r.size} ambiguous replies.`)}catch(e){setAiMsg((e as Error).message)}}
  type F={name:string;text:string;ts?:number}
  const [files,setFiles]=useState<F[]>([])
  const run=(fs:F[],append=false)=>{
    const prev=files
    const all=append?[...files.filter(o=>!fs.some(n=>n.name===o.name)),...fs]:fs
    setFiles(all);setBusy(true);setErr('')
    const w=new ParseWorker()
    w.onmessage=e=>{setBusy(false);w.terminate()
      if(e.data.error){setErr(e.data.error);setFiles(prev)}
      else{setMsgs(e.data.msgs);setSenders(e.data.senders);setMe(m=>e.data.senders.includes(m)?m:(e.data.senders[0]??''))}}
    w.postMessage(all)
  }
  const onFiles=async(fl:FileList|null,append=false)=>{if(fl?.length)run(await Promise.all([...fl].map(async f=>({name:f.name,text:await f.text(),ts:f.lastModified}))),append)}
  const stats=useMemo(()=>{
    if(!msgs)return null
    const days=new Map<string,number>();const words=new Map<string,number>()
    msgs.forEach(m=>{if(m.system)return;const d=day(m.ts);days.set(d,(days.get(d)||0)+1)
      m.text.toLowerCase().match(/[\p{L}']{4,}/gu)?.forEach(w=>words.set(w,(words.get(w)||0)+1))})
    return{count:msgs.length,busiest:[...days].sort((a,b)=>b[1]-a[1])[0],top:[...words].sort((a,b)=>b[1]-a[1]).slice(0,5).map(x=>x[0])}
  },[msgs])

  if(!msgs)return(
    <main className="grain min-h-screen grid place-items-center p-6">
      <motion.div initial={{opacity:0,y:20}} animate={{opacity:1,y:0}} transition={{type:'spring',stiffness:120,damping:18}}
        onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();onFiles(e.dataTransfer.files)}}
        className="glass max-w-xl w-full p-10 text-center">
        <h1 className="text-5xl font-extrabold tracking-tight" style={{fontVariationSettings:'"wght" 800'}}>Read your chats <span style={{color:'#f59e0b'}}>again.</span></h1>
        <p className="mt-4 text-white/60">Drop WhatsApp .txt or Telegram result.json files. Everything is parsed in your browser — nothing is uploaded. <span className="opacity-60">(build 4)</span></p>
        <div className="mt-8 flex gap-3 justify-center">
          <label className="cursor-pointer rounded-full px-6 py-3 font-semibold text-black" style={{background:'#f59e0b'}}>
            {busy?'Parsing…':'Choose files'}<input type="file" multiple hidden onChange={e=>{onFiles(e.target.files);e.target.value=''}}/></label>
          <button className="rounded-full px-6 py-3 border border-white/20" onClick={()=>run([{name:'demo.txt',text:DEMO}])}>Try demo</button>
        </div>
        {err&&<p role="alert" className="mt-6 text-rose-300">{err}</p>}
      </motion.div>
    </main>)

  return(
    <main className="grain min-h-screen p-4 sm:p-8 grid gap-6 lg:grid-cols-[1fr_auto_1fr] items-start justify-center">
      <section className="glass p-6 grid gap-4 order-2 lg:order-1">
        <h2 className="text-xs uppercase tracking-widest text-white/50">Stats</h2>
        <div className="text-5xl font-extrabold">{stats!.count.toLocaleString()}<span className="text-base font-normal text-white/50"> messages</span></div>
        <div><span className="text-white/50">Busiest day</span><br/>{stats!.busiest?.[0]} ({stats!.busiest?.[1]})</div>
        <div><span className="text-white/50">Top words</span><br/>{stats!.top.join(', ')}</div>
      </section>
      <Phone msgs={msgs} me={me} thr={thr} senders={senders} theme={theme} bubble={bubble} ov={ov} ai={ai} onOverride={onOverride}/>
      <section className="glass p-6 grid gap-4 order-3">
        <h2 className="text-xs uppercase tracking-widest text-white/50">Settings</h2>
        <label className="grid gap-1 text-sm">Which sender is “me”?
          <select value={me} onChange={e=>setMe(e.target.value)} className="bg-black/40 rounded-lg p-2">{senders.map(s=><option key={s}>{s}</option>)}</select></label>
        <label className="grid gap-1 text-sm">Reply confidence threshold: {thr.toFixed(2)}
          <input type="range" min={0.2} max={1} step={0.05} value={thr} onChange={e=>setThr(+e.target.value)}/></label>
        <label className="grid gap-1 text-sm">Phone theme
          <select value={theme} onChange={e=>setTheme(e.target.value as Theme)} className="bg-black/40 rounded-lg p-2"><option value="dark">Dark</option><option value="light">Light</option></select></label>
        <label className="grid gap-1 text-sm">Bubble style
          <select value={bubble} onChange={e=>setBubble(e.target.value as Bubble)} className="bg-black/40 rounded-lg p-2"><option value="whatsapp">WhatsApp-like</option><option value="imessage">iMessage-like</option><option value="neutral">Neutral</option></select></label>
        <p className="text-xs text-white/50">Long-press a message to add, change or remove its reply link. Corrections are saved in this browser.</p>
        <label className="flex gap-2 text-sm items-center"><input type="checkbox" checked={aiOn} onChange={e=>setAiOn(e.target.checked)}/>AI-assist (optional)</label>
        {aiOn&&<div className="grid gap-2 text-xs">
          <p className="text-amber-300">This sends short excerpts of ambiguous messages to the Anthropic API using your key. The key is stored only in this browser.</p>
          <input type="password" value={key} placeholder="Anthropic API key" onChange={e=>{setKey(e.target.value);localStorage.setItem('chatview.aikey',e.target.value)}} className="bg-black/40 rounded-lg p-2"/>
          <button disabled={!key} onClick={runAi} className="rounded-full border border-white/20 py-2 disabled:opacity-40">Resolve ambiguous replies</button>
          <span role="status">{aiMsg}</span></div>}
        <p className="text-xs text-white/50">{files.length} file{files.length===1?'':'s'} merged and sorted by date.</p>
        <label className="cursor-pointer text-center rounded-full py-2 text-black font-semibold" style={{background:'#f59e0b'}}>{busy?'Parsing…':'Add more files'}
          <input type="file" multiple hidden onChange={e=>{onFiles(e.target.files,true);e.target.value=''}}/></label>
        {err&&<p role="alert" className="text-xs text-rose-300">{err}</p>}
        <button className="rounded-full border border-white/20 py-2" onClick={()=>{setMsgs(null);setFiles([])}}>Load another chat</button>
      </section>
    </main>)
}
