import type {Msg,ParserPlugin} from '../lib/types'
import {lines} from './lines'
/** Fallback for ANY .txt: one message per non-empty line ("Name: text" if present, else sender "Unknown").
 *  No dates exist, so order is the file's own order, anchored at the file's last-modified time. */
export const plaintext:ParserPlugin={
  name:'plain text',
  detect:f=>f.endsWith('.txt'),
  parse(text,baseTs=Date.now()){
    const out:Msg[]=[]
    for(const line of lines(text)){
      const l=line.trim();if(!l)continue
      const i=l.indexOf(': ');const named=i>0&&i<=30
      out.push({id:'',ts:baseTs+out.length*1000,sender:named?l.slice(0,i):'Unknown',text:named?l.slice(i+2):l})
    }
    return out
  }
}
