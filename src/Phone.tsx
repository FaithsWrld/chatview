import {useMemo,useRef,useState} from 'react'
import {motion} from 'framer-motion'
import {useVirtualizer} from '@tanstack/react-virtual'
import type {Msg} from './lib/types'
export const fp=(m:Msg)=>`${m.ts}|${m.sender}|${m.text.slice(0,40)}`
export type Theme='dark'|'light'
export type Bubble='whatsapp'|'imessage'|'neutral'
const COLORS=['#f59e0b','#34d399','#60a5fa','#f472b6','#a78bfa','#fb7185']
const URL_RE=/(https?:\/\/[^\s]+)/
const hhmm=(t:number)=>new Date(t).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})
const day=(t:number)=>new Date(t).toLocaleDateString([],{weekday:'short',day:'numeric',month:'short',year:'numeric'})
const PAL={dark:{bg:'#0b141a',bar:'#202c33',pill:'#182229',fg:'#f4f1ea',sub:'rgba(255,255,255,.55)',them:'#202c33',me:'#005c4b'},
  light:{bg:'#efeae2',bar:'#f0f2f5',pill:'#ffffff',fg:'#111',sub:'rgba(0,0,0,.5)',them:'#ffffff',me:'#d9fdd3'}}
function bubbleStyle(b:Bubble,t:Theme,mine:boolean):React.CSSProperties{
  const p=PAL[t]
  if(b==='imessage')return{background:mine?'#0a84ff':t==='dark'?'#26262a':'#e9e9eb',color:mine?'#fff':p.fg,borderRadius:18}
  if(b==='neutral')return{background:mine?'#f59e0b':t==='dark'?'#2a2a2e':'#e5e5e5',color:mine?'#111':p.fg,borderRadius:10}
  return{background:mine?p.me:p.them,color:p.fg,borderRadius:12,[mine?'borderTopRightRadius':'borderTopLeftRadius']:0}
}
function render(text:string,q:string){
  const re=q?new RegExp(`(${q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')})`,'ig'):null
  return text.split(URL_RE).map((p,i)=><span key={i}>{i%2?<a href={p} target="_blank" rel="noreferrer" className="underline text-sky-400">{p}</a>:
    re?p.split(re).map((s,k)=>k%2?<mark key={k} className="bg-yellow-300 text-black rounded">{s}</mark>:s):p}</span>)
}
interface Props{msgs:Msg[];me:string;thr:number;senders:string[];theme:Theme;bubble:Bubble;
  ov:Record<string,string|null>;ai:Map<string,string>;onOverride:(key:string,v:string|null|undefined)=>void}
export default function Phone({msgs,me,thr,senders,theme,bubble,ov,ai,onOverride}:Props){
  const P=PAL[theme],ref=useRef<HTMLDivElement>(null),timer=useRef<number>()
  const [flash,setFlash]=useState(''),[frac,setFrac]=useState(0),[q,setQ]=useState(''),[sOpen,setSOpen]=useState(false)
  const [pos,setPos]=useState(0),[menu,setMenu]=useState<string|null>(null),[picking,setPicking]=useState<string|null>(null)
  const idx=useMemo(()=>new Map(msgs.map((m,i)=>[m.id,i])),[msgs])
  const byFp=useMemo(()=>new Map(msgs.map((m,i)=>[fp(m),i])),[msgs])
  const matches=useMemo(()=>{const s=q.trim().toLowerCase();return s?msgs.flatMap((m,i)=>m.text.toLowerCase().includes(s)?[i]:[]):[]},[q,msgs])
  const group=senders.length>2
  const v=useVirtualizer({count:msgs.length,getScrollElement:()=>ref.current,estimateSize:()=>64,overscan:12})
  const color=(s:string)=>COLORS[Math.max(0,senders.indexOf(s))%COLORS.length]
  const jump=(id:string)=>{const i=idx.get(id);if(i==null)return;v.scrollToIndex(i,{align:'center',behavior:'smooth'});setFlash(id);setTimeout(()=>setFlash(''),1300)}
  const replyOf=(m:Msg):{t?:Msg;conf:number}=>{
    const o=ov[fp(m)]
    if(o===null)return{conf:0}
    if(o!==undefined){const i=byFp.get(o);return i==null?{conf:0}:{t:msgs[i],conf:1}}
    const a=ai.get(m.id),ai_i=a?idx.get(a):undefined
    if(ai_i!=null)return{t:msgs[ai_i],conf:.8}
    const j=m.replyTo?idx.get(m.replyTo):undefined
    return j!=null&&(m.replyConf??0)>=thr?{t:msgs[j],conf:m.replyConf!}:{conf:0}
  }
  const go=(d:number)=>{if(!matches.length)return;const n=(pos+d+matches.length)%matches.length;setPos(n);v.scrollToIndex(matches[n],{align:'center'})}
  const scrub=(e:React.PointerEvent<HTMLDivElement>)=>{
    if(e.type==='pointermove'&&!e.buttons)return
    const r=e.currentTarget.getBoundingClientRect();const f=Math.min(1,Math.max(0,(e.clientY-r.top)/r.height))
    v.scrollToIndex(Math.round(f*(msgs.length-1)),{align:'start'})
  }
  const pickDate=(val:string)=>{if(!val)return;const t=new Date(val+'T00:00').getTime();const i=msgs.findIndex(m=>m.ts>=t);v.scrollToIndex(i<0?msgs.length-1:i,{align:'start'})}
  const menuMsg=menu!=null?msgs[idx.get(menu)!]:undefined
  return(
    <motion.div initial={{scale:.96,opacity:0}} animate={{scale:1,opacity:1}} transition={{type:'spring',stiffness:140,damping:16}}
      className="order-1 lg:order-2 mx-auto w-full max-w-[390px] max-sm:fixed max-sm:inset-0 max-sm:max-w-none z-10">
      <div className="relative h-[780px] max-sm:h-full rounded-[54px] max-sm:rounded-none border-[10px] max-sm:border-0 border-neutral-800 overflow-hidden shadow-2xl flex flex-col" style={{background:P.bg,color:P.fg}}>
        <div className="absolute top-2 left-1/2 -translate-x-1/2 h-7 w-28 rounded-full bg-black z-20 max-sm:hidden"/>
        <div className="flex justify-between px-8 pt-3 pb-1 text-xs" style={{background:P.bar,color:P.sub}}><span>9:41</span><span>5G ▮▮▮</span></div>
        <div className="px-4 py-2 flex items-center gap-2" style={{background:P.bar}}>
          <span className="font-semibold flex-1 truncate">{senders.filter(s=>s!==me).join(', ')||'Chat'}</span>
          <input type="date" aria-label="Jump to date" onChange={e=>pickDate(e.target.value)} className="w-8 bg-transparent text-xs opacity-70" title="Jump to date"/>
          <button aria-label="Search" onClick={()=>setSOpen(o=>!o)}>🔍</button>
        </div>
        {sOpen&&<div className="px-3 py-1.5 flex gap-2 items-center text-sm" style={{background:P.bar}}>
          <input autoFocus value={q} onChange={e=>{setQ(e.target.value);setPos(0)}} placeholder="Search" className="flex-1 rounded-md px-2 py-1 bg-black/20 outline-none"/>
          <span className="text-xs" style={{color:P.sub}}>{matches.length?`${pos+1}/${matches.length}`:'0'}</span>
          <button aria-label="Previous match" onClick={()=>go(-1)}>▲</button><button aria-label="Next match" onClick={()=>go(1)}>▼</button></div>}
        {picking&&<div className="px-3 py-1.5 text-xs flex justify-between bg-amber-500 text-black">Tap the message it replies to<button onClick={()=>setPicking(null)}>Cancel</button></div>}
        <div ref={ref} onScroll={e=>{const el=e.currentTarget;setFrac(el.scrollTop/Math.max(1,el.scrollHeight-el.clientHeight))}} className="flex-1 overflow-auto px-2 pr-5">
          <div style={{height:v.getTotalSize(),position:'relative'}}>
            {v.getVirtualItems().map(r=>{
              const m=msgs[r.index],prev=msgs[r.index-1],mine=m.sender===me,newDay=!prev||day(prev.ts)!==day(m.ts)
              const {t:qm,conf}=replyOf(m),low=!!qm&&conf<0.75
              return(
                <div key={m.id} data-index={r.index} ref={v.measureElement} style={{position:'absolute',top:0,left:0,right:0,transform:`translateY(${r.start}px)`}}
                  onClick={()=>{if(picking&&picking!==m.id){const src=msgs[idx.get(picking)!];onOverride(fp(src),fp(m));setPicking(null)}}}>
                  {newDay&&<div className="text-center my-2"><span className="text-[11px] px-3 py-1 rounded-full" style={{background:P.pill,color:P.sub}}>{day(m.ts)}</span></div>}
                  {m.system?<div className="text-center text-[11px] my-1 px-6" style={{color:P.sub}}>{m.text}</div>:
                  <div className={`flex ${mine?'justify-end':'justify-start'} ${prev&&prev.sender===m.sender&&!newDay?'mt-0.5':'mt-2'}`}>
                    <div className={`max-w-[80%] px-2.5 py-1.5 text-[14px] select-none ${flash===m.id?'flash':''}`} style={bubbleStyle(bubble,theme,mine)}
                      onPointerDown={()=>{timer.current=window.setTimeout(()=>setMenu(m.id),500)}}
                      onPointerUp={()=>clearTimeout(timer.current)} onPointerLeave={()=>clearTimeout(timer.current)} onPointerMove={()=>clearTimeout(timer.current)}>
                      {group&&!mine&&<div className="text-xs font-semibold" style={{color:color(m.sender)}}>{m.sender}</div>}
                      {qm&&<button onClick={e=>{e.stopPropagation();jump(qm.id)}} aria-label="Jump to original message"
                        className={`block w-full text-left mb-1 rounded-md bg-black/20 px-2 py-1 text-xs border-l-4 ${low?'border-dotted':''}`} style={{borderColor:color(qm.sender)}}>
                        <div className="font-semibold" style={{color:color(qm.sender)}}>{qm.sender}</div><div className="truncate opacity-70">{qm.text.slice(0,80)}</div></button>}
                      <span className="whitespace-pre-wrap break-words">{m.media?'🖼️ '+(m.text&&!m.text.startsWith('<')?m.text:'Media omitted'):render(m.text,q.trim())}</span>
                      <span className="float-right ml-2 mt-1 text-[10px] opacity-60">{m.edited&&'edited · '}{hhmm(m.ts)}{mine&&' ✓✓'}</span>
                    </div>
                  </div>}
                </div>)
            })}
          </div>
        </div>
        <div aria-hidden className="absolute right-1 top-28 bottom-4 w-4 touch-none rounded-full bg-black/10" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);scrub(e)}} onPointerMove={scrub}>
          <div className="absolute left-0.5 w-3 h-8 rounded-full bg-amber-500/80" style={{top:`calc(${frac*100}% - ${frac*32}px)`}}/>
        </div>
        {menuMsg&&<div className="absolute inset-0 z-30 bg-black/50 grid items-end" onClick={()=>setMenu(null)}>
          <div className="rounded-t-3xl p-4 grid gap-2 text-sm" style={{background:P.bar}} onClick={e=>e.stopPropagation()}>
            <button className="py-2" onClick={()=>{setPicking(menuMsg.id);setMenu(null)}}>Choose / change original…</button>
            <button className="py-2" onClick={()=>{onOverride(fp(menuMsg),null);setMenu(null)}}>Remove reply</button>
            <button className="py-2" onClick={()=>{onOverride(fp(menuMsg),undefined);setMenu(null)}}>Reset to automatic</button>
            <button className="py-2 opacity-60" onClick={()=>setMenu(null)}>Cancel</button></div></div>}
      </div>
    </motion.div>)
}
