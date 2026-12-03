import {useMemo,useRef,useState} from 'react'
import {motion} from 'framer-motion'
import {useVirtualizer} from '@tanstack/react-virtual'
import type {Bookmark,Msg} from './lib/types'

export const fp=(m:Msg)=>`${m.ts}|${m.originalSender??m.sender}|${m.text.slice(0,40)}`
export type Theme='dark'|'light'
export type Bubble='whatsapp'|'imessage'|'neutral'
const COLORS=['#f59e0b','#34d399','#60a5fa','#f472b6','#a78bfa','#fb7185']
const URL_RE=/(https?:\/\/[^\s]+)/
const HAS_LINK=/https?:\/\//i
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
  return text.split(URL_RE).map((part,index)=><span key={index}>{index%2?<a href={part} target="_blank" rel="noreferrer" className="underline text-sky-400">{part}</a>:
    re?part.split(re).map((piece,key)=>key%2?<mark key={key} className="rounded bg-yellow-300 text-black">{piece}</mark>:piece):part}</span>)
}

interface Props {
  msgs:Msg[]
  me:string[]
  thr:number
  senders:string[]
  theme:Theme
  bubble:Bubble
  ov:Record<string,string|null>
  ai:Map<string,string>
  onOverride:(key:string,value:string|null|undefined)=>void
  filterPerson:string
  mediaOnly:boolean
  linksOnly:boolean
  bookmarkedOnly:boolean
  hideOverlaps:boolean
  bookmarks:Record<string,Bookmark>
  onBookmark:(key:string,note:string|null)=>void
  onOpenStats:()=>void
  onOpenSettings:()=>void
}

export default function Phone({msgs,me,thr,senders,theme,bubble,ov,ai,onOverride,filterPerson,mediaOnly,linksOnly,bookmarkedOnly,hideOverlaps,bookmarks,onBookmark,onOpenStats,onOpenSettings}:Props){
  const P=PAL[theme],ref=useRef<HTMLDivElement>(null),timer=useRef<number>()
  const [flash,setFlash]=useState(''),[frac,setFrac]=useState(0),[q,setQ]=useState(''),[sOpen,setSOpen]=useState(false)
  const [pos,setPos]=useState(0),[menu,setMenu]=useState<string|null>(null),[picking,setPicking]=useState<string|null>(null),[noteDraft,setNoteDraft]=useState('')
  const idx=useMemo(()=>new Map(msgs.map((message,index)=>[message.id,index])),[msgs])
  const visibleMsgs=useMemo(()=>msgs.filter(message=>
    (!filterPerson||message.sender===filterPerson)&&
    (!mediaOnly||!!message.media)&&
    (!linksOnly||HAS_LINK.test(message.text))&&
    (!hideOverlaps||!message.overlapOf)&&
    (!bookmarkedOnly||!!bookmarks[fp(message)])
  ),[msgs,filterPerson,mediaOnly,linksOnly,bookmarkedOnly,hideOverlaps,bookmarks])
  const visibleIdx=useMemo(()=>new Map(visibleMsgs.map((message,index)=>[message.id,index])),[visibleMsgs])
  const byFp=useMemo(()=>new Map(msgs.map((message,index)=>[fp(message),index])),[msgs])
  const matches=useMemo(()=>{const search=q.trim().toLowerCase();return search?visibleMsgs.flatMap((message,index)=>message.text.toLowerCase().includes(search)?[index]:[]):[]},[q,visibleMsgs])
  const group=senders.length>2
  const hasAliases=msgs.some(message=>message.originalSender&&message.originalSender!==message.sender)
  const v=useVirtualizer({count:visibleMsgs.length,getScrollElement:()=>ref.current,estimateSize:()=>64,overscan:12})
  const color=(sender:string)=>COLORS[Math.max(0,senders.indexOf(sender))%COLORS.length]
  const jump=(id:string)=>{const index=visibleIdx.get(id);if(index==null)return;v.scrollToIndex(index,{align:'center',behavior:'smooth'});setFlash(id);setTimeout(()=>setFlash(''),1300)}
  const replyOf=(message:Msg):{t?:Msg;conf:number}=>{
    const override=ov[fp(message)]
    if(override===null)return{conf:0}
    if(override!==undefined){const index=byFp.get(override);return index==null?{conf:0}:{t:msgs[index],conf:1}}
    const aiId=ai.get(message.id),aiIndex=aiId?idx.get(aiId):undefined
    if(aiIndex!=null)return{t:msgs[aiIndex],conf:.8}
    const replyIndex=message.replyTo?idx.get(message.replyTo):undefined
    return replyIndex!=null&&(message.replyConf??0)>=thr?{t:msgs[replyIndex],conf:message.replyConf!}:{conf:0}
  }
  const go=(direction:number)=>{if(!matches.length)return;const next=(pos+direction+matches.length)%matches.length;setPos(next);v.scrollToIndex(matches[next],{align:'center'})}
  const scrub=(event:React.PointerEvent<HTMLDivElement>)=>{
    if(event.type==='pointermove'&&!event.buttons)return
    if(!visibleMsgs.length)return
    const rect=event.currentTarget.getBoundingClientRect()
    const fraction=Math.min(1,Math.max(0,(event.clientY-rect.top)/rect.height))
    v.scrollToIndex(Math.round(fraction*(visibleMsgs.length-1)),{align:'start'})
  }
  const pickDate=(value:string)=>{
    if(!value||!visibleMsgs.length)return
    const timestamp=new Date(value+'T00:00').getTime()
    const index=visibleMsgs.findIndex(message=>message.ts>=timestamp)
    v.scrollToIndex(index<0?visibleMsgs.length-1:index,{align:'start'})
  }
  const openMenu=(message:Msg)=>{
    setNoteDraft(bookmarks[fp(message)]?.note??'')
    setMenu(message.id)
  }
  const menuMsg=menu!=null?msgs[idx.get(menu)!]:undefined

  return(
    <motion.div initial={{scale:.98,opacity:0}} animate={{scale:1,opacity:1}} transition={{type:'spring',stiffness:140,damping:16}}
      className="order-1 mx-auto w-full max-w-[390px] xl:order-2 xl:max-w-none">
      <div className="relative flex h-[780px] flex-col overflow-hidden rounded-[44px] border-[10px] border-neutral-800 shadow-2xl max-sm:fixed max-sm:inset-0 max-sm:h-full max-sm:max-w-none max-sm:rounded-none max-sm:border-0 xl:h-[88vh] xl:max-h-[1100px] xl:rounded-[28px] xl:border-[8px]" style={{background:P.bg,color:P.fg}}>
        <div className="absolute left-1/2 top-2 z-20 hidden h-7 w-28 -translate-x-1/2 rounded-full bg-black xl:block"/>
        <div className="flex justify-between px-8 pt-3 pb-1 text-xs" style={{background:P.bar,color:P.sub}}><span>9:41</span><span>5G ▮▮▮</span></div>
        <div className="flex items-center gap-2 px-4 py-2" style={{background:P.bar}}>
          <span className="min-w-0 flex-1 truncate font-semibold">{senders.filter(sender=>!me.includes(sender)).join(', ')||'Chat'}</span>
          <label className="date-jump" title="Jump to date"><span aria-hidden>🗓️</span><input type="date" aria-label="Jump to date" onChange={event=>pickDate(event.target.value)}/></label>
          <button className="header-action" aria-label="Search" aria-expanded={sOpen} aria-controls="message-search" title="Search" onClick={()=>setSOpen(open=>!open)}>🔍</button>
          <button className="header-action" aria-label="Conversation stats" title="Conversation stats" onClick={onOpenStats}>📊</button>
          <button className="header-action" aria-label="Settings" title="Settings" onClick={onOpenSettings}>⚙</button>
        </div>
        {sOpen&&<div id="message-search" className="flex items-center gap-2 px-3 py-1.5 text-sm" style={{background:P.bar}}>
          <input autoFocus value={q} onChange={event=>{setQ(event.target.value);setPos(0)}} placeholder="Search messages" className="flex-1 rounded-md bg-black/20 px-2 py-1 outline-none"/>
          <span className="text-xs" style={{color:P.sub}}>{matches.length?`${pos+1}/${matches.length}`:'0'}</span>
          <button aria-label="Previous match" onClick={()=>go(-1)}>▲</button><button aria-label="Next match" onClick={()=>go(1)}>▼</button>
        </div>}
        {picking&&<div className="flex justify-between bg-amber-500 px-3 py-1.5 text-xs text-black">Tap the message it replies to<button onClick={()=>setPicking(null)}>Cancel</button></div>}
        <div ref={ref} onScroll={event=>{const el=event.currentTarget;setFrac(el.scrollTop/Math.max(1,el.scrollHeight-el.clientHeight))}} className="flex-1 overflow-auto px-2 pr-5">
          {!visibleMsgs.length?<p className="p-8 text-center text-sm opacity-60">No messages match these filters.</p>:
          <div style={{height:v.getTotalSize(),position:'relative'}}>
            {v.getVirtualItems().map(row=>{
              const message=visibleMsgs[row.index],previous=visibleMsgs[row.index-1],mine=me.includes(message.sender),newDay=!previous||day(previous.ts)!==day(message.ts)
              const {t:quotedMessage,conf}=replyOf(message),low=!!quotedMessage&&conf<0.75
              const bookmarkKey=fp(message),bookmark=bookmarks[bookmarkKey],displayName=message.originalSender??message.sender
              return(
                <div key={message.id} data-index={row.index} ref={v.measureElement} style={{position:'absolute',top:0,left:0,right:0,transform:`translateY(${row.start}px)`}}
                  onClick={()=>{if(picking&&picking!==message.id){const source=msgs[idx.get(picking)!];onOverride(fp(source),fp(message));setPicking(null)}}}>
                  {newDay&&<div className="my-2 text-center"><span className="rounded-full px-3 py-1 text-[11px]" style={{background:P.pill,color:P.sub}}>{day(message.ts)}</span></div>}
                  {message.system?<div className="my-1 px-6 text-center text-[11px]" style={{color:P.sub}}>{message.overlapOf&&<span className="mr-1 text-amber-400" title={`Overlapping copy from ${message.sourceName??'another export'}`}>⧉</span>}{message.text}</div>:
                  <div className={`flex ${mine?'justify-end':'justify-start'} ${previous&&previous.sender===message.sender&&!newDay?'mt-0.5':'mt-2'}`}>
                    <div className={`max-w-[80%] select-none px-2.5 py-1.5 text-[14px] ${flash===message.id?'flash':''}`} style={bubbleStyle(bubble,theme,mine)}
                      onPointerDown={()=>{timer.current=window.setTimeout(()=>openMenu(message),500)}}
                      onPointerUp={()=>clearTimeout(timer.current)} onPointerLeave={()=>clearTimeout(timer.current)} onPointerMove={()=>clearTimeout(timer.current)}>
                      {(group||hasAliases)&&!mine&&<div className="text-xs font-semibold" style={{color:color(message.sender)}}>{displayName}</div>}
                      {message.overlapOf&&<div className="mb-1 text-[10px] text-amber-300" title={`Also found in ${message.sourceName??'another export'}`}>Overlap copy{message.sourceName?` · ${message.sourceName}`:''}</div>}
                      {quotedMessage&&<button onClick={event=>{event.stopPropagation();jump(quotedMessage.id)}} aria-label="Jump to original message"
                        className={`mb-1 block w-full rounded-md border-l-4 bg-black/20 px-2 py-1 text-left text-xs ${low?'border-dotted':''}`} style={{borderColor:color(quotedMessage.sender)}}>
                        <div className="font-semibold" style={{color:color(quotedMessage.sender)}}>{quotedMessage.originalSender??quotedMessage.sender}</div><div className="truncate opacity-70">{quotedMessage.text.slice(0,80)}</div>
                      </button>}
                      <span className="whitespace-pre-wrap break-words">{message.media?'🖼️ '+(message.text&&!message.text.startsWith('<')?message.text:'Media omitted'):render(message.text,q.trim())}</span>
                      <span className="float-right ml-2 mt-1 flex items-center gap-1 text-[10px] opacity-60">
                        {message.edited&&'edited · '}{hhmm(message.ts)}{mine&&' ✓✓'}
                        <button aria-label={bookmark?'Remove bookmark':'Bookmark message'} title={bookmark?'Remove bookmark':'Bookmark message'} className="ml-1 text-sm leading-none" onClick={event=>{event.stopPropagation();onBookmark(bookmarkKey,bookmark?null:'')}}>{bookmark?'★':'☆'}</button>
                      </span>
                    </div>
                  </div>}
                </div>)
            })}
          </div>}
        </div>
        <div role="slider" aria-label="Conversation position" aria-orientation="vertical" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(frac*100)} aria-valuetext={`${Math.round(frac*100)}% through conversation`} tabIndex={visibleMsgs.length?0:-1}
          className="conversation-scrubber absolute right-1 top-28 bottom-4 w-4 touch-none rounded-full"
          onKeyDown={event=>{
            const step=event.key==='PageUp'||event.key==='PageDown'?0.1:0.03
            let next:number|undefined
            if(event.key==='Home')next=0
            else if(event.key==='End')next=1
            else if(event.key==='ArrowDown'||event.key==='ArrowRight')next=Math.min(1,frac+step)
            else if(event.key==='ArrowUp'||event.key==='ArrowLeft')next=Math.max(0,frac-step)
            if(next!==undefined){event.preventDefault();v.scrollToIndex(Math.round(next*(visibleMsgs.length-1)),{align:'start'})}
          }}
          onPointerDown={event=>{event.currentTarget.setPointerCapture(event.pointerId);scrub(event)}} onPointerMove={scrub}>
          <div className="conversation-scrubber-thumb absolute left-0.5 h-8 w-3 rounded-full" style={{top:`calc(${frac*100}% - ${frac*32}px)`}}/>
        </div>
        {menuMsg&&<div className="absolute inset-0 z-30 grid items-end bg-black/50" onClick={()=>setMenu(null)}>
          <div className="grid gap-2 rounded-t-3xl p-4 text-sm" style={{background:P.bar}} onClick={event=>event.stopPropagation()}>
            <button className="py-2" onClick={()=>{setPicking(menuMsg.id);setMenu(null)}}>Choose / change original…</button>
            <button className="py-2" onClick={()=>{onOverride(fp(menuMsg),null);setMenu(null)}}>Remove reply</button>
            <button className="py-2" onClick={()=>{onOverride(fp(menuMsg),undefined);setMenu(null)}}>Reset to automatic</button>
            <label className="grid gap-1 text-xs">Bookmark note
              <textarea value={noteDraft} onChange={event=>setNoteDraft(event.target.value)} rows={2} placeholder="Add a note (optional)" className="rounded-lg bg-black/30 p-2 text-sm"/>
            </label>
            <button className="rounded-lg bg-amber-500 py-2 font-semibold text-black" onClick={()=>{onBookmark(fp(menuMsg),noteDraft);setMenu(null)}}>Save bookmark / note</button>
            {bookmarks[fp(menuMsg)]&&<button className="py-1 text-rose-300" onClick={()=>{onBookmark(fp(menuMsg),null);setMenu(null)}}>Remove bookmark</button>}
            <button className="py-2 opacity-60" onClick={()=>setMenu(null)}>Cancel</button>
          </div>
        </div>}
      </div>
    </motion.div>)
}
