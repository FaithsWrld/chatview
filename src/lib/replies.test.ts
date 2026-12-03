import {describe,it,expect} from 'vitest'
import {detectReplies} from './replies'
import type {Msg} from './types'
const m=(id:string,sender:string,text:string,min:number):Msg=>({id,sender,text,ts:min*6e4})
describe('detectReplies',()=>{
  it('links an answer to an older question it matches, across interleaving',()=>{
    const a=[m('1','A','Did you book the train tickets for Friday?',0),m('2','A','Also what time is dinner',1),m('3','B','Dinner is at 8',2),m('4','B','Yes, booked the train tickets for Friday',3)]
    detectReplies(a);expect(a[3].replyTo).toBe('1')
  })
  it('does not link plain back-and-forth',()=>{
    const a=[m('1','A','hello there',0),m('2','B','hi',1)];detectReplies(a);expect(a[1].replyTo).toBeUndefined()
  })
  it('detects verbatim quotes',()=>{
    const a=[m('1','A','meet at the station',0),m('2','A','x',1),m('3','B','"meet at the station" works for me',2)]
    detectReplies(a);expect(a[2].replyConf).toBeGreaterThan(0.8)
  })
})
