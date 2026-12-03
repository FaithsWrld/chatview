import type {Msg,ParserPlugin} from '../lib/types'
import {lines} from './lines'
const LEAD='^[\\u200e\\u200f\\u202a-\\u202e\\ufeff]*\\[?'
const TIME='(\\d{1,2}):(\\d{2})(?::(\\d{2}))?(?:\\s?([AaPp])\\.?[Mm]\\.?)?\\]?\\s*(?:[-–—]\\s*)?(.*)$'
// day/month/year in any order of d/m, 2- or 4-digit year, separators / . -
const NUM=new RegExp(LEAD+'(\\d{1,2})[\\/.\\-](\\d{1,2})[\\/.\\-](\\d{2,4}),?\\s*'+TIME)
// ISO-style year first
const ISO=new RegExp(LEAD+'(\\d{4})[\\/.\\-](\\d{1,2})[\\/.\\-](\\d{1,2}),?\\s*'+TIME)
interface Raw{p1:number;p2:number;y:number;iso:boolean;h:number;mi:number;s:number;body:string}
function matchLine(line:string):Raw|null{
  let m=ISO.exec(line),iso=true
  if(!m){m=NUM.exec(line);iso=false}
  if(!m)return null
  let h=+m[4];const ap=m[7]?.toLowerCase()
  if(ap==='p'&&h<12)h+=12;if(ap==='a'&&h===12)h=0
  let y=iso?+m[1]:+m[3];if(y<100)y+=2000
  return{p1:iso?+m[2]:+m[1],p2:iso?+m[3]:+m[2],y,iso,h,mi:+m[5],s:+(m[6]??0),body:m[8]}
}
export const whatsapp:ParserPlugin={
  name:'whatsapp',
  detect(f,t){
    if(!f.endsWith('.txt'))return false
    let checked=0,matched=0
    for(const line of lines(t)){
      if(!line.trim())continue
      checked++
      if(matchLine(line))matched++
      if(checked===40)break
    }
    return matched>=Math.min(2,checked)
  },
  diagnose(text){
    const warnings:{line:number;message:string}[]=[]
    let lineNumber=0
    for(const line of lines(text)){
      lineNumber++
      if(matchLine(line))break
      if(line.trim())warnings.push({line:lineNumber,message:'Unrecognized text before the first chat message.'})
    }
    return warnings
  },
  parse(text){
    const raws:Raw[]=[]
    for(const line of lines(text)){
      const r=matchLine(line)
      if(r)raws.push(r);else if(raws.length)raws[raws.length-1].body+='\n'+line
    }
    // auto-detect DD/MM vs MM/DD by scanning every non-ISO date
    const num=raws.filter(r=>!r.iso)
    const mdy=!num.some(r=>r.p1>12)&&num.some(r=>r.p2>12)
    return raws.map((r):Msg=>{
      const [d,mo]=r.iso?[r.p2,r.p1]:mdy?[r.p2,r.p1]:[r.p1,r.p2]
      const ts=new Date(r.y,mo-1,d,r.h,r.mi,r.s).getTime()
      const i=r.body.indexOf(': ')
      const clean=(s:string)=>s.replace(/[\u200e\u200f\u202a-\u202e]/g,'')
      if(i<0||i>40)return{id:'',ts,sender:'System',text:clean(r.body),system:true}
      const rawText=r.body.slice(i+2)
      const att=/<attached:\s*[^>]*?-(\w+)-[^>]*>/i.exec(rawText)
      if(rawText.startsWith('\u200e')&&!att&&!/^\u200e?\s*<attached:/.test(rawText))return{id:'',ts,sender:'System',text:clean(rawText).trim(),system:true}
      if(att||/<attached:/.test(rawText)){
        const k=(att?.[1]??'').toUpperCase()
        const label=k==='STICKER'?'Sticker':k==='VIDEO'||k==='GIF'?'Video':k==='PHOTO'||k==='IMAGE'?'Photo':k==='AUDIO'||k==='PTT'?'Voice message':'Attachment'
        return{id:'',ts,sender:clean(r.body.slice(0,i)),text:label,media:true}
      }
      let text=clean(rawText);const edited=/<This message was edited>/.test(text)
      text=text.replace(/\s*<This message was edited>/,'')
      const media=/<Media omitted>|(image|video|sticker|audio) omitted/i.test(text)
      if(/^(This message was deleted|You deleted this message)$/.test(text))text='🚫 '+text
      return{id:'',ts,sender:clean(r.body.slice(0,i)),text,media,edited}
    })
  }
}
