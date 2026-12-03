import type {Msg,ParserPlugin} from '../lib/types'
const flat=(t:unknown):string=>typeof t==='string'?t:Array.isArray(t)?t.map(p=>typeof p==='string'?p:p.text).join(''):''
export const telegram:ParserPlugin={
  name:'telegram',
  detect:(f,t)=>f.endsWith('.json')&&t.includes('"messages"'),
  parse(text){
    const d=JSON.parse(text);const out:Msg[]=[]
    for(const m of d.messages??[]){
      const ts=(+m.date_unixtime||Date.parse(m.date)/1000)*1000
      if(m.type==='service')out.push({id:'tg'+m.id,ts,sender:'System',text:m.action??'',system:true})
      else out.push({id:'tg'+m.id,ts,sender:m.from??'Unknown',text:flat(m.text)||(m.media_type?`[${m.media_type}]`:''),media:!!(m.media_type||m.photo),
        replyTo:m.reply_to_message_id?'tg'+m.reply_to_message_id:undefined,replyConf:m.reply_to_message_id?1:undefined})
    }
    return out
  }
}
