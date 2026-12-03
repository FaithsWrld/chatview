import type {Msg, SourceSummary} from './types'

export const identityKey=(sourceId:string,sender:string)=>`${sourceId}\u0000${sender}`

export function applyIdentities(messages:Msg[],identities:Record<string,string>):Msg[]{
  const sorted=messages.map(message=>{
    const sender=message.originalSender??message.sender
    return {...message,sender:identities[identityKey(message.sourceId??'',sender)]??sender}
  }).sort((a,b)=>a.ts-b.ts)
  const unique:Msg[]=[]
  const seen=new Map<string,Msg>()
  const redirects=new Map<string,string>()
  for(const message of sorted){
    const key=`${message.ts}\u0000${message.sender}\u0000${message.text}\u0000${!!message.system}`
    const existing=seen.get(key)
    if(existing){redirects.set(message.id,existing.id);continue}
    seen.set(key,message)
    unique.push(message)
  }
  unique.forEach(message=>{
    let target=message.replyTo
    while(target&&redirects.has(target))target=redirects.get(target)
    message.replyTo=target
  })
  return unique
}

export function sourceDateLabel(source:SourceSummary):string{
  if(source.start==null)return 'No dated messages'
  const start=new Date(source.start).toLocaleDateString()
  const end=source.end==null?start:new Date(source.end).toLocaleDateString()
  return start===end?start:`${start} – ${end}`
}
