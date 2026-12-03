import {parseFile} from '../parsers'
import {detectReplies} from './replies'
import type {Msg} from './types'
onmessage=e=>{
  try{
    const all:Msg[]=(e.data as {name:string;text:string;ts?:number}[]).flatMap(f=>parseFile(f.name,f.text,f.ts))
    const seen=new Set<string>(),out:Msg[]=[]
    for(const m of all){const k=`${m.ts}|${m.sender}|${m.text}`;if(seen.has(k))continue;seen.add(k);out.push(m)}
    out.sort((a,b)=>a.ts-b.ts)
    out.forEach((m,i)=>{if(!m.id)m.id='w'+i})
    detectReplies(out)
    postMessage({msgs:out,senders:[...new Set(out.filter(m=>!m.system).map(m=>m.sender))]})
  }catch(err){postMessage({error:(err as Error).message})}
}
