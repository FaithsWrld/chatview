import type {Msg, SourceSummary} from './types'

export const identityKey=(sourceId:string,sender:string)=>`${sourceId}\u0000${sender}`

export function applyIdentities(messages:Msg[],identities:Record<string,string>):Msg[]{
  const sorted:Msg[]=messages.map(message=>{
    const sender=message.originalSender??message.sender
    return {...message,sender:identities[identityKey(message.sourceId??'',sender)]??sender,overlapOf:undefined}
  }).sort((a,b)=>a.ts-b.ts)
  const merged:Msg[]=[]
  const seen=new Map<string,Msg>()
  for(const message of sorted){
    const key=`${message.ts}\u0000${message.sender}\u0000${message.text}\u0000${!!message.system}`
    const existing=seen.get(key)
    if(existing)message.overlapOf=existing.id
    else seen.set(key,message)
    merged.push(message)
  }
  return merged
}

export function sourceDateLabel(source:SourceSummary):string{
  if(source.start==null)return 'No dated messages'
  const start=new Date(source.start).toLocaleDateString()
  const end=source.end==null?start:new Date(source.end).toLocaleDateString()
  return start===end?start:`${start} – ${end}`
}
