import {useEffect,useMemo,useRef,useState} from 'react'
import {motion} from 'framer-motion'
import type {Bookmark,ChatFile,ImportIssue,Msg,SavedChat,SourceSummary,TimelineMarker} from './lib/types'
import {DEMO} from './lib/demo'
import ParseWorker from './lib/worker?worker&inline'
import Phone,{type Theme,type Bubble} from './Phone'
import {loadBookmarks,loadChats,loadLinks,loadMarkers,saveBookmark,saveChat,saveLink,saveMarker,deleteChat} from './lib/store'
import {aiAssist,aiSummary} from './lib/ai'
import {applyIdentities,identityKey,sourceDateLabel} from './lib/identity'
import {downloadExport,printExport} from './lib/export'
import {detectReplies} from './lib/replies'

const COLORS=['#f59e0b','#34d399','#60a5fa','#f472b6','#a78bfa','#fb7185']
const URL_RE=/https?:\/\/[^\s]+/
const STOP_WORDS=new Set(['about','after','again','been','before','being','could','from','have','here','just','more','really','some','that','their','there','they','this','what','when','where','which','with','would','your','youre','will','were','then','them','than','into','okay','yeah','like','know','love','going','dont','dont','well'])
const keyFor=(m:Msg)=>`${m.ts}|${m.originalSender??m.sender}|${m.text.slice(0,40)}`
const newId=()=>globalThis.crypto?.randomUUID?.()??`${Date.now()}-${Math.random().toString(36).slice(2)}`
const formatDuration=(minutes:number)=>{
  if(minutes<60)return `${Math.round(minutes)} min`
  if(minutes<1440)return `${(minutes/60).toFixed(1)} hr`
  return `${(minutes/1440).toFixed(1)} days`
}

interface WorkerResult {
  msgs:Msg[]
  sources:SourceSummary[]
  issues:ImportIssue[]
}

export default function App(){
  const [rawMsgs,setRawMsgs]=useState<Msg[]>([])
  const [senders,setSenders]=useState<string[]>([])
  const [me,setMe]=useState<string[]>([])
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
  const [summary,setSummary]=useState('')
  const [summaryMsg,setSummaryMsg]=useState('')
  const [markers,setMarkers]=useState<Record<string,TimelineMarker>>({})
  const [files,setFiles]=useState<ChatFile[]>([])
  const [sources,setSources]=useState<SourceSummary[]>([])
  const [issues,setIssues]=useState<ImportIssue[]>([])
  const [identities,setIdentities]=useState<Record<string,string>>({})
  const [bookmarks,setBookmarks]=useState<Record<string,Bookmark>>({})
  const [savedChats,setSavedChats]=useState<SavedChat[]>([])
  const [filterPerson,setFilterPerson]=useState('')
  const [mediaOnly,setMediaOnly]=useState(false)
  const [linksOnly,setLinksOnly]=useState(false)
  const [bookmarkedOnly,setBookmarkedOnly]=useState(false)
  const [hideOverlaps,setHideOverlaps]=useState(false)
  const [hideNames,setHideNames]=useState(false)
  const [redactContacts,setRedactContacts]=useState(true)
  const [saveName,setSaveName]=useState('')
  const [storageMessage,setStorageMessage]=useState('')
  const [statsOpen,setStatsOpen]=useState(false)
  const [settingsOpen,setSettingsOpen]=useState(false)
  const workerRef=useRef<Worker|null>(null)

  useEffect(()=>{
    Promise.all([loadLinks(),loadBookmarks(),loadChats(),loadMarkers()]).then(([links,savedMarks,chats,savedMarkers])=>{
      setOv(links)
      setBookmarks(savedMarks)
      setSavedChats(chats)
      setMarkers(savedMarkers)
    }).catch(error=>setStorageMessage((error as Error).message))
  },[])

  const msgs=useMemo(()=>{
    const merged=applyIdentities(rawMsgs,identities)
    detectReplies(merged)
    return merged
  },[rawMsgs,identities])

  useEffect(()=>{
    const names=[...new Set(msgs.filter(m=>!m.system).map(m=>m.sender))]
    setSenders(names)
    setMe(current=>{
      const selected=current.filter(name=>names.includes(name))
      return selected.length?selected:names.slice(0,1)
    })
  },[msgs])

  const stats=useMemo(()=>{
    if(!msgs.length)return null
    const days=new Map<number,number>(),words=new Map<string,number>(),people=new Map<string,number>(),hours=new Array(24).fill(0)
    let responseGaps:number[]=[]
    const conversational=msgs.filter(m=>!m.system&&!m.overlapOf)
    conversational.forEach((m,index)=>{
      const date=new Date(m.ts)
      const day=new Date(date.getFullYear(),date.getMonth(),date.getDate()).getTime()
      days.set(day,(days.get(day)||0)+1)
      people.set(m.sender,(people.get(m.sender)||0)+1)
      hours[date.getHours()]++
      m.text.toLowerCase().match(/[\p{L}']{4,}/gu)?.forEach(word=>{
        if(!STOP_WORDS.has(word))words.set(word,(words.get(word)||0)+1)
      })
      const previous=conversational[index-1]
      if(previous&&previous.sender!==m.sender){
        const gap=(m.ts-previous.ts)/60000
        if(gap>0&&gap<=1440)responseGaps.push(gap)
      }
    })
    responseGaps=responseGaps.sort((a,b)=>a-b)
    const midpoint=Math.floor(responseGaps.length/2)
    const median=responseGaps.length?(responseGaps.length%2?responseGaps[midpoint]:(responseGaps[midpoint-1]+responseGaps[midpoint])/2):undefined
    const busiest=[...days].sort((a,b)=>b[1]-a[1])[0]
    return{
      count:conversational.length,
      busiest:busiest?[new Date(busiest[0]).toLocaleDateString([],{weekday:'short',day:'numeric',month:'short',year:'numeric'}),busiest[1]] as [string,number]:undefined,
      top:[...words].sort((a,b)=>b[1]-a[1]).slice(0,5).map(x=>x[0]),
      people:[...people].sort((a,b)=>b[1]-a[1]),
      activeHour:hours.indexOf(Math.max(...hours)),
      median
    }
  },[msgs])

  const overlapCount=useMemo(()=>msgs.filter(message=>message.overlapOf).length,[msgs])

  const effectiveIdentities=useMemo(()=>{
    const result=new Set<string>()
    rawMsgs.filter(m=>!m.system).forEach(m=>{
      const original=m.originalSender??m.sender
      result.add(identities[identityKey(m.sourceId??'',original)]??original)
    })
    return [...result]
  },[rawMsgs,identities])
  const exportMsgs=useMemo(()=>msgs.filter(message=>
    (!filterPerson||message.sender===filterPerson)&&
    (!mediaOnly||!!message.media)&&
    (!linksOnly||URL_RE.test(message.text))&&
    (!hideOverlaps||!message.overlapOf)&&
    (!bookmarkedOnly||!!bookmarks[keyFor(message)])
  ),[msgs,filterPerson,mediaOnly,linksOnly,bookmarkedOnly,hideOverlaps,bookmarks])

  const run=(nextFiles:ChatFile[],nextIdentities:Record<string,string>,appendFiles?:ChatFile[])=>{
    const appending=appendFiles!==undefined
    workerRef.current?.terminate()
    const worker=new ParseWorker()
    workerRef.current=worker
    setFiles(nextFiles)
    setBusy(true)
    setErr('')
    worker.onmessage=(event:MessageEvent<WorkerResult>)=>{
      worker.terminate()
      workerRef.current=null
      setBusy(false)
      const result=event.data
      setRawMsgs(previous=>appending?[...previous,...result.msgs]:result.msgs)
      setSources(previous=>appending?[...previous,...result.sources]:result.sources)
      setIssues(previous=>appending?[...previous,...result.issues]:result.issues)
      setIdentities(nextIdentities)
      if(!result.msgs.length)setErr(result.issues.map(issue=>`${issue.name}: ${issue.error}`).join('\n')||'No messages were found in those files.')
    }
    worker.onerror=event=>{
      worker.terminate()
      workerRef.current=null
      setBusy(false)
      setErr(`Could not parse the selected files: ${event.message}`)
    }
    worker.postMessage(appendFiles??nextFiles)
  }

  const onFiles=async(fileList:FileList|null,append=false)=>{
    if(!fileList?.length)return
    try{
      const added=await Promise.all([...fileList].map(async file=>({
        id:newId(),
        name:file.name,
        text:await file.text(),
        ts:file.lastModified
      })))
      run(append?[...files,...added]:added,append?identities:{},append?added:undefined)
    }catch(error){
      setErr(`Could not read the selected file: ${(error as Error).message}`)
    }
  }

  const onOverride=(fingerprint:string,value:string|null|undefined)=>{
    setOv(previous=>{
      const next={...previous}
      if(value===undefined)delete next[fingerprint]
      else next[fingerprint]=value
      return next
    })
    saveLink(fingerprint,value).catch(error=>setStorageMessage((error as Error).message))
  }

  const onBookmark=(fingerprint:string,note:string|null)=>{
    const value=note===null?undefined:{note,updatedAt:Date.now()}
    setBookmarks(previous=>{
      const next={...previous}
      if(value)next[fingerprint]=value
      else delete next[fingerprint]
      return next
    })
    saveBookmark(fingerprint,value).catch(error=>setStorageMessage((error as Error).message))
  }

  const onMarker=(fingerprint:string,label:string|null)=>{
    if(label===null){
      setMarkers(previous=>{
        const next={...previous}
        delete next[fingerprint]
        return next
      })
      saveMarker(fingerprint,undefined).catch(error=>setStorageMessage((error as Error).message))
      return
    }
    const message=msgs.find(item=>keyFor(item)===fingerprint)
    if(!message)return
    const marker:TimelineMarker={label:label.trim(),ts:message.ts,messageKey:fingerprint,updatedAt:Date.now()}
    setMarkers(previous=>({...previous,[fingerprint]:marker}))
    saveMarker(fingerprint,marker).catch(error=>setStorageMessage((error as Error).message))
  }

  const runAi=async()=>{
    setAiMsg('Sending short excerpts to Anthropic…')
    try{
      const result=await aiAssist(key,msgs.filter(message=>!message.overlapOf),thr)
      setAi(result)
      setAiMsg(`Resolved ${result.size} ambiguous replies.`)
    }catch(error){setAiMsg((error as Error).message)}
  }

  const runSummary=async()=>{
    setSummaryMsg('Creating conversation summary…')
    try{
      const result=await aiSummary(key,msgs)
      setSummary(result)
      setSummaryMsg('Summary ready.')
    }catch(error){setSummaryMsg((error as Error).message)}
  }

  const setIdentity=(sourceId:string,sender:string,person:string)=>{
    const identity=identityKey(sourceId,sender)
    setIdentities(previous=>({...previous,[identity]:person}))
  }

  const saveCurrentChat=async()=>{
    const name=saveName.trim()||files.map(file=>file.name).slice(0,2).join(' + ')||'Saved chat'
    const saved:SavedChat={id:newId(),name,files,identities,savedAt:Date.now()}
    try{
      await saveChat(saved)
      setSavedChats(previous=>[saved,...previous])
      setStorageMessage('Saved on this device only.')
    }catch(error){setStorageMessage((error as Error).message)}
  }

  const removeSavedChat=async(id:string)=>{
    try{
      await deleteChat(id)
      setSavedChats(previous=>previous.filter(chat=>chat.id!==id))
      setStorageMessage('Saved chat deleted from this device.')
    }catch(error){setStorageMessage((error as Error).message)}
  }

  const restoreChat=(chat:SavedChat)=>run(chat.files,chat.identities)

  if(!msgs.length)return(
    <main className="grain min-h-screen grid place-items-center p-6">
      <motion.div initial={{opacity:0,y:20}} animate={{opacity:1,y:0}} transition={{type:'spring',stiffness:120,damping:18}}
        onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();onFiles(event.dataTransfer.files)}}
        className="glass max-w-3xl w-full p-8 sm:p-10">
        <div className="text-center">
          <h1 className="text-5xl font-extrabold tracking-tight" style={{fontVariationSettings:'"wght" 800'}}>Read your chats <span style={{color:'#f59e0b'}}>again.</span></h1>
          <p className="mt-4 text-white/60">Combine WhatsApp and Telegram exports into one private, date-sorted timeline. Files stay in your browser unless you explicitly save them on this device.</p>
          <div className="mt-8 flex flex-wrap gap-3 justify-center">
            <label className="cursor-pointer rounded-full px-6 py-3 font-semibold text-black" style={{background:'#f59e0b'}}>
              {busy?'Parsing…':'Choose chat exports'}<input type="file" accept=".txt,.json" multiple hidden onChange={event=>{onFiles(event.target.files);event.target.value=''}}/>
            </label>
            <button className="rounded-full px-6 py-3 border border-white/20" onClick={()=>run([{id:newId(),name:'demo.txt',text:DEMO}],{})}>Try demo</button>
          </div>
          {err&&<p role="alert" className="mt-6 whitespace-pre-line text-rose-300">{err}</p>}
        </div>
        {savedChats.length>0&&<section className="mt-8 border-t border-white/10 pt-6">
          <h2 className="text-sm uppercase tracking-widest text-white/50">Saved on this device</h2>
          <ul className="mt-3 grid gap-2">
            {savedChats.map(chat=><li key={chat.id} className="flex items-center gap-3 rounded-xl bg-black/20 p-3">
              <button className="flex-1 text-left" onClick={()=>restoreChat(chat)}>{chat.name}<span className="block text-xs text-white/50">{chat.files.length} file{chat.files.length===1?'':'s'} · {new Date(chat.savedAt).toLocaleDateString()}</span></button>
              <button className="text-xs text-rose-300" onClick={()=>removeSavedChat(chat.id)}>Delete</button>
            </li>)}
          </ul>
        </section>}
        {storageMessage&&<p role="status" className="mt-4 text-xs text-amber-200">{storageMessage}</p>}
      </motion.div>
    </main>)

  return(
    <main className="grain min-h-screen p-4 sm:p-6 2xl:p-8 max-sm:overflow-hidden max-sm:p-0">
      {(statsOpen||settingsOpen)&&<button aria-label="Close panel" className="fixed inset-0 z-40 bg-black/65 backdrop-blur-sm sm:hidden" onClick={()=>{setStatsOpen(false);setSettingsOpen(false)}}/>}
      <div className="mx-auto grid max-w-[2200px] items-start gap-5 xl:grid-cols-[minmax(250px,0.8fr)_minmax(480px,1.6fr)_minmax(300px,0.9fr)] 2xl:grid-cols-[minmax(330px,1fr)_minmax(700px,2fr)_minmax(360px,1fr)]">
        <aside id="stats-panel" className={`glass order-2 grid gap-5 p-5 xl:order-1 ${statsOpen?'max-sm:fixed max-sm:inset-3 max-sm:z-50 max-sm:overflow-y-auto mobile-panel':'max-sm:hidden'}`}>
          <button className={`${statsOpen?'block':'hidden'} justify-self-end text-sm text-amber-300`} onClick={()=>setStatsOpen(false)}>Close stats ×</button>
          <section className="grid gap-3">
            <h2 className="text-xs uppercase tracking-widest text-white/50">Conversation stats</h2>
            <div className="text-4xl font-extrabold">{stats?.count.toLocaleString()}<span className="text-base font-normal text-white/50"> messages</span></div>
            {stats?.busiest&&<div><span className="text-white/50">Busiest day</span><br/>{stats.busiest[0]} ({stats.busiest[1]})</div>}
            <div><span className="text-white/50">Most active around</span><br/>{stats?`${String(stats.activeHour).padStart(2,'0')}:00`:''}</div>
            {stats?.median!=null&&<div><span className="text-white/50">Typical reply gap*</span><br/>{formatDuration(stats.median)}</div>}
            <div><span className="text-white/50">Top words</span><br/>{stats?.top.join(', ')}</div>
            <p className="text-[11px] text-white/40">*Median time between consecutive senders, under 24 hours.</p>
          </section>

          <section className="grid gap-3 border-t border-white/10 pt-4">
            <h2 className="text-xs uppercase tracking-widest text-white/50">Messages by person</h2>
            {stats?.people.map(([person,count],index)=><div key={person}>
              <div className="flex justify-between gap-2 text-sm"><span className="truncate">{person}</span><span>{count}</span></div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full" style={{width:`${100*count/(stats.count||1)}%`,background:COLORS[index%COLORS.length]}}/></div>
            </div>)}
          </section>

          <section className="grid gap-3 border-t border-white/10 pt-4">
            <h2 className="text-xs uppercase tracking-widest text-white/50">Filters</h2>
            <label className="grid gap-1 text-sm">Person
              <select value={filterPerson} onChange={event=>setFilterPerson(event.target.value)} className="rounded-lg bg-black/40 p-2">
                <option value="">Everyone</option>{senders.map(sender=><option key={sender}>{sender}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={mediaOnly} onChange={event=>setMediaOnly(event.target.checked)}/>Media only</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={linksOnly} onChange={event=>setLinksOnly(event.target.checked)}/>Messages with links</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={bookmarkedOnly} onChange={event=>setBookmarkedOnly(event.target.checked)}/>Bookmarked only</label>
            <label className={`flex items-center gap-2 text-sm ${overlapCount?'':'opacity-50'}`}><input type="checkbox" disabled={!overlapCount} checked={hideOverlaps} onChange={event=>setHideOverlaps(event.target.checked)}/>Hide overlapping copies ({overlapCount})</label>
            {(filterPerson||mediaOnly||linksOnly||bookmarkedOnly||hideOverlaps)&&<button className="text-left text-xs text-amber-300" onClick={()=>{setFilterPerson('');setMediaOnly(false);setLinksOnly(false);setBookmarkedOnly(false);setHideOverlaps(false)}}>Clear filters</button>}
          </section>

          <section className="grid gap-3 border-t border-white/10 pt-4">
            <h2 className="text-xs uppercase tracking-widest text-white/50">Timeline markers</h2>
            {Object.entries(markers).sort(([,a],[,b])=>a.ts-b.ts).map(([key,marker])=><div key={key} className="flex items-start gap-2 text-sm">
              <span className="mt-1 text-amber-400">●</span>
              <div className="min-w-0 flex-1"><b className="block truncate">{marker.label}</b><span className="text-xs text-white/50">{new Date(marker.ts).toLocaleString()}</span></div>
              <button aria-label={`Remove ${marker.label}`} className="text-xs text-rose-300" onClick={()=>onMarker(key,null)}>Remove</button>
            </div>)}
            {!Object.keys(markers).length&&<p className="text-xs text-white/50">Long-press a message to mark an important moment.</p>}
          </section>
        </aside>

        <Phone msgs={msgs} me={me} thr={thr} senders={senders} theme={theme} bubble={bubble} ov={ov} ai={ai} onOverride={onOverride}
          filterPerson={filterPerson} mediaOnly={mediaOnly} linksOnly={linksOnly} bookmarkedOnly={bookmarkedOnly} hideOverlaps={hideOverlaps} bookmarks={bookmarks} onBookmark={onBookmark}
          markers={markers} onMarker={onMarker}
          onOpenStats={()=>{
            if(window.matchMedia('(max-width: 639px)').matches){setSettingsOpen(false);setStatsOpen(true)}
            else document.getElementById('stats-panel')?.scrollIntoView({behavior:'smooth',block:'start'})
          }}
          onOpenSettings={()=>{
            if(window.matchMedia('(max-width: 639px)').matches){setStatsOpen(false);setSettingsOpen(true)}
            else document.getElementById('settings-panel')?.scrollIntoView({behavior:'smooth',block:'start'})
          }}/>

        <aside id="settings-panel"         className={`glass order-3 grid gap-5 p-5 ${settingsOpen?'max-sm:fixed max-sm:inset-3 max-sm:z-50 max-sm:overflow-y-auto mobile-panel':'max-sm:hidden'}`}>
          <button className={`${settingsOpen?'block':'hidden'} justify-self-end text-sm text-amber-300`} onClick={()=>setSettingsOpen(false)}>Close settings ×</button>
          <section className="grid gap-3">
            <h2 className="text-xs uppercase tracking-widest text-white/50">Settings</h2>
            <fieldset className="grid gap-2 text-sm">
              <legend>Which people are “me”?</legend>
              {senders.map(sender=><label key={sender} className="flex items-center gap-2"><input type="checkbox" checked={me.includes(sender)} onChange={event=>setMe(current=>event.target.checked?[...current,sender]:current.filter(name=>name!==sender))}/>{sender}</label>)}
            </fieldset>
            <label className="grid gap-1 text-sm">Reply confidence: {thr.toFixed(2)}
              <input type="range" min={0.2} max={1} step={0.05} value={thr} onChange={event=>setThr(+event.target.value)}/>
            </label>
            <label className="grid gap-1 text-sm">Phone theme
              <select value={theme} onChange={event=>setTheme(event.target.value as Theme)} className="rounded-lg bg-black/40 p-2"><option value="dark">Dark</option><option value="light">Light</option></select>
            </label>
            <label className="grid gap-1 text-sm">Bubble style
              <select value={bubble} onChange={event=>setBubble(event.target.value as Bubble)} className="rounded-lg bg-black/40 p-2"><option value="whatsapp">WhatsApp-like</option><option value="imessage">iMessage-like</option><option value="neutral">Neutral</option></select>
            </label>
            <p className="text-xs text-white/50">Long-press a message to add, change or remove its reply link. Corrections stay in this browser.</p>
          </section>

          <section className="grid gap-3 border-t border-white/10 pt-4">
            <h2 className="text-xs uppercase tracking-widest text-white/50">Match people across exports</h2>
            <p className="text-xs text-white/50">Each export’s date range is its timeline period. Choose the same person for renamed accounts; original names stay visible on messages.</p>
            {sources.map(source=><div key={source.id} className="rounded-xl bg-black/20 p-3">
              <div className="mb-2 truncate text-xs font-semibold">{source.name}<span className="block font-normal text-white/45">{sourceDateLabel(source)} · {source.messages} messages</span></div>
              {source.senders.map(sender=>{
                const current=identities[identityKey(source.id,sender)]??sender
                return <label key={sender} className="mt-2 grid gap-1 text-xs">{sender}
                  <select value={current} onChange={event=>setIdentity(source.id,sender,event.target.value)} className="rounded-lg bg-black/40 p-2 text-sm">
                    {[...new Set([...effectiveIdentities,sender])].map(person=><option key={person}>{person}</option>)}
                  </select>
                </label>
              })}
              {source.warnings.map(warning=><p key={warning.line} className="mt-2 text-xs text-amber-200">Line {warning.line}: {warning.message}</p>)}
            </div>)}
          </section>

          <section className="grid gap-3 border-t border-white/10 pt-4">
            <h2 className="text-xs uppercase tracking-widest text-white/50">Imports</h2>
            <p className="text-xs text-white/50">{sources.length} of {files.length} files parsed · {stats?.count??0} unique messages · {overlapCount} overlapping copies detected.</p>
            {issues.map(issue=><p key={issue.id} role="alert" className="rounded-lg bg-rose-950/50 p-2 text-xs text-rose-200"><b>{issue.name}</b>: {issue.error}</p>)}
            <label className="cursor-pointer rounded-full py-2 text-center font-semibold text-black" style={{background:'#f59e0b'}}>{busy?'Parsing…':'Add more exports'}
              <input type="file" accept=".txt,.json" multiple hidden onChange={event=>{onFiles(event.target.files,true);event.target.value=''}}/>
            </label>
            <button className="rounded-full border border-white/20 py-2" onClick={()=>{workerRef.current?.terminate();setRawMsgs([]);setFiles([]);setSources([]);setIssues([]);setIdentities({});setErr('')}}>Load another chat</button>
          </section>

          <section className="grid gap-3 border-t border-white/10 pt-4">
            <h2 className="text-xs uppercase tracking-widest text-white/50">Save & export</h2>
            <p className="text-xs text-white/50">Saving stores the original export files in this browser on this device only. Nothing is uploaded.</p>
            <input value={saveName} onChange={event=>setSaveName(event.target.value)} placeholder="Name this saved chat" className="rounded-lg bg-black/40 p-2 text-sm"/>
            <button className="rounded-full border border-white/20 py-2" onClick={saveCurrentChat}>Save on this device</button>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={hideNames} onChange={event=>setHideNames(event.target.checked)}/>Hide names in export</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={redactContacts} onChange={event=>setRedactContacts(event.target.checked)}/>Hide phone numbers and emails</label>
            <button className="rounded-full border border-white/20 py-2" onClick={()=>downloadExport(exportMsgs,{hideNames,redactContactDetails:redactContacts})}>Download HTML transcript</button>
            <button className="rounded-full border border-white/20 py-2" onClick={()=>{if(!printExport(exportMsgs,{hideNames,redactContactDetails:redactContacts}))setStorageMessage('Allow pop-ups to print or save this transcript as PDF.')}}>Print / Save as PDF</button>
          </section>

          <section className="grid gap-3 border-t border-white/10 pt-4">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={aiOn} onChange={event=>setAiOn(event.target.checked)}/>AI-assist (optional)</label>
            {aiOn&&<div className="grid gap-2 text-xs">
              <p className="text-amber-300">When you click resolve, short excerpts of ambiguous messages are sent to Anthropic using your key. The key stays in this browser.</p>
              <input type="password" value={key} placeholder="Anthropic API key" onChange={event=>{setKey(event.target.value);localStorage.setItem('chatview.aikey',event.target.value)}} className="rounded-lg bg-black/40 p-2"/>
              <button disabled={!key} onClick={runAi} className="rounded-full border border-white/20 py-2 disabled:opacity-40">Resolve ambiguous replies</button>
              <button disabled={!key} onClick={runSummary} className="rounded-full border border-amber-400/40 py-2 text-amber-200 disabled:opacity-40">Create conversation summary</button>
              {summary&&<article className="grid gap-2 rounded-xl bg-black/25 p-3 text-sm leading-relaxed">
                <h3 className="text-xs font-semibold uppercase tracking-widest text-amber-300">Conversation summary</h3>
                <p className="whitespace-pre-wrap">{summary}</p>
              </article>}
              <span role="status">{aiMsg}</span>
              <span role="status">{summaryMsg}</span>
            </div>}
          </section>
          {storageMessage&&<p role="status" className="text-xs text-amber-200">{storageMessage}</p>}
          {err&&<p role="alert" className="whitespace-pre-line text-xs text-rose-300">{err}</p>}
        </aside>
      </div>
    </main>)
}
