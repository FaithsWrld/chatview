import type {Msg,ParserPlugin,ParserWarning} from '../lib/types'
import {whatsapp} from './whatsapp'
import {telegram} from './telegram'
import {plaintext} from './plaintext'
// Order matters: specific formats first, generic .txt fallback last.
// Add Instagram / Messenger / Discord by inserting another ParserPlugin before plaintext.
export const PLUGINS:ParserPlugin[]=[telegram,whatsapp,plaintext]
export function parseFileDetailed(name:string,text:string,baseTs?:number):{messages:Msg[];warnings:ParserWarning[]}{
  const p=PLUGINS.find(p=>{try{return p.detect(name.toLowerCase(),text)}catch{return false}})
  if(!p)throw new Error(`"${name}" isn't a .txt chat export or Telegram result.json.`)
  const messages=p.parse(text,baseTs)
  if(!messages.length)throw new Error(`"${name}" contained no messages.`)
  return{messages,warnings:p.diagnose?.(text)??[]}
}
export function parseFile(name:string,text:string,baseTs?:number):Msg[]{
  return parseFileDetailed(name,text,baseTs).messages
}
