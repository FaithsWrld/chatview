import type {Msg} from './types'
const tok=(s:string)=>s.toLowerCase().match(/[\p{L}\p{N}']{3,}/gu)??[]
/** Infers replyTo/replyConf for messages that lack explicit reply data. Mutates msgs. */
export function detectReplies(msgs:Msg[],window=25){
  const unique=msgs.filter(m=>!m.overlapOf)
  const df=new Map<string,number>()
  unique.forEach(message=>new Set(tok(message.text)).forEach(t=>df.set(t,(df.get(t)||0)+1)))
  const idf=(t:string)=>Math.log(1+unique.length/(df.get(t)||1))
  const overlap=(a:Set<string>,b:Set<string>)=>{let i=0,u=0;a.forEach(t=>{const w=idf(t);u+=w;if(b.has(t))i+=w});b.forEach(t=>{if(!a.has(t))u+=idf(t)});return u?i/u:0}
  const tokenWindow=new Map<number,Set<string>>()
  for(let i=0;i<unique.length;i++){
    const m=unique[i],messageTokens=new Set(tok(m.text))
    tokenWindow.set(i,messageTokens)
    if(m.system||m.replyTo){if(i>=window)tokenWindow.delete(i-window);continue}
    let best=0,bi=-1
    for(let j=i-1;j>=0&&i-j<=window;j--){
      const c=unique[j];if(c.system||c.sender===m.sender)continue
      const gap=(m.ts-c.ts)/6e4;if(gap>1440)break
      const dist=i-j,ct=c.text.trim().toLowerCase(),mt=m.text.toLowerCase()
      let s=0
      if(ct.length>=8&&mt.includes(ct))s+=0.9
      if(c.text.trim().endsWith('?')&&gap<10)s+=0.4
      const first=c.sender.split(' ')[0].toLowerCase()
      if(first.length>2&&mt.includes('@'+first))s+=0.3
      const ov=overlap(messageTokens,tokenWindow.get(j)!);s+=Math.min(0.5,ov*1.5)
      if(dist>1&&ov>0.1)s+=0.15+Math.min(0.15,dist*0.02)
      if(dist===1)s-=0.25
      if(gap>60)s-=0.2
      s=Math.max(0,Math.min(1,s))
      if(s>best){best=s;bi=j}
    }
    if(bi>=0&&best>0.2){m.replyTo=unique[bi].id;m.replyConf=best}
    if(i>=window)tokenWindow.delete(i-window)
  }
}
