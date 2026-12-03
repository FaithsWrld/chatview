import {parseFileDetailed} from '../parsers'
import type {ChatFile, ImportIssue, Msg, SourceSummary} from './types'
onmessage=e=>{
  const files=e.data as ChatFile[]
  const msgs:Msg[]=[]
  const sources:SourceSummary[]=[]
  const issues:ImportIssue[]=[]
  for(const file of files){
    try{
      const parsed=parseFileDetailed(file.name,file.text,file.ts)
      const messages=parsed.messages
      let start=Infinity,end=-Infinity
      const senders=new Set<string>()
      for(let index=0;index<messages.length;index++){
        const message=messages[index]
        const originalId=message.id
        message.id=`${file.id}:${originalId||index}`
        message.replyTo=message.replyTo?`${file.id}:${message.replyTo}`:undefined
        message.sourceId=file.id
        message.sourceName=file.name
        message.originalSender=message.sender
        if(!message.system){
          start=Math.min(start,message.ts)
          end=Math.max(end,message.ts)
          senders.add(message.sender)
        }
      }
      sources.push({
        id:file.id,
        name:file.name,
        start:start===Infinity?undefined:start,
        end:end===-Infinity?undefined:end,
        messages:messages.length,
        senders:[...senders],
        warnings:parsed.warnings
      })
      for(const message of messages)msgs.push(message)
    }catch(error){
      issues.push({id:file.id,name:file.name,error:error instanceof Error?error.message:String(error)})
    }
  }
  postMessage({msgs,sources,issues})
}
