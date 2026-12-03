import type {Msg} from './types'
/** Sends short excerpts of AMBIGUOUS messages (below threshold) to the Anthropic API. Only called on explicit user click. */
export async function aiAssist(key:string,msgs:Msg[],thr:number):Promise<Map<string,string>>{
  const items:{id:string;text:string;cands:{id:string;from:string;text:string}[]}[]=[]
  msgs.forEach((m,i)=>{
    if(m.system||m.replyConf==null||m.replyConf>=thr||items.length>=25)return
    const cands=[];for(let j=i-1;j>=0&&cands.length<6;j--){const c=msgs[j];if(!c.system&&c.sender!==m.sender)cands.push({id:c.id,from:c.sender,text:c.text.slice(0,120)})}
    if(cands.length>1)items.push({id:m.id,text:m.text.slice(0,160),cands})
  })
  const out=new Map<string,string>();if(!items.length)return out
  const r=await fetch('https://api.anthropic.com/v1/messages',{method:'POST',
    headers:{'content-type':'application/json','x-api-key':key,'anthropic-version':'2023-06-01','anthropic-dangerous-direct-browser-access':'true'},
    body:JSON.stringify({model:'claude-haiku-5-5',max_tokens:1500,messages:[{role:'user',content:'For each item pick the candidate message it most likely replies to, or null. Answer ONLY with JSON {"<item id>":"<candidate id or null>"}.\n'+JSON.stringify(items)}]})})
  if(!r.ok)throw new Error(`Anthropic API error ${r.status}`)
  const d=await r.json();const txt=(d.content??[]).map((b:{text?:string})=>b.text??'').join('')
  const parsed=JSON.parse(txt.replace(/```json|```/g,'').trim())
  for(const [k,v] of Object.entries(parsed))if(typeof v==='string'&&v!=='null')out.set(k,v)
  return out
}

export async function aiSummary(key:string,msgs:Msg[]):Promise<string>{
  const excerpts=msgs
    .filter(message=>!message.system&&!message.overlapOf)
    .slice(-500)
    .map(message=>`${new Date(message.ts).toISOString()} ${message.originalSender??message.sender}: ${message.text.slice(0,220)}`)
    .join('\n')
  if(!excerpts)return 'No conversational messages to summarize.'

  const response=await fetch('https://api.anthropic.com/v1/messages',{
    method:'POST',
    headers:{
      'content-type':'application/json',
      'x-api-key':key,
      'anthropic-version':'2023-06-01',
      'anthropic-dangerous-direct-browser-access':'true'
    },
    body:JSON.stringify({
      model:'claude-haiku-5-5',
      max_tokens:900,
      messages:[{
        role:'user',
        content:`Summarize this conversation in a warm, factual way. Include: 1) a 3-4 sentence overview, 2) important topics or moments, 3) relationship tone, and 4) notable dates or recurring themes. Keep it private and do not invent details.\n\n${excerpts}`
      }]
    })
  })
  if(!response.ok)throw new Error(`Anthropic API error ${response.status}`)
  const data=await response.json()
  return (data.content??[]).map((block:{text?:string})=>block.text??'').join('').trim()||'No summary was returned.'
}
