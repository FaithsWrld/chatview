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
      const messages=parsed.messages.map((m,i)=>({
        ...m,
        id:`${file.id}:${m.id||i}`,
        replyTo:m.replyTo?`${file.id}:${m.replyTo}`:undefined,
        sourceId:file.id,
        sourceName:file.name,
        originalSender:m.sender
      }))
      const dates=messages.filter(m=>!m.system).map(m=>m.ts)
      sources.push({
        id:file.id,
        name:file.name,
        start:dates.length?dates.reduce((min,date)=>Math.min(min,date),Infinity):undefined,
        end:dates.length?dates.reduce((max,date)=>Math.max(max,date),-Infinity):undefined,
        messages:messages.length,
        senders:[...new Set(messages.filter(m=>!m.system).map(m=>m.sender))],
        warnings:parsed.warnings
      })
      for(const message of messages)msgs.push(message)
    }catch(error){
      issues.push({id:file.id,name:file.name,error:error instanceof Error?error.message:String(error)})
    }
  }
  postMessage({msgs,sources,issues})
}
