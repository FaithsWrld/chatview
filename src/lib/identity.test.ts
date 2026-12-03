import {describe,it,expect} from 'vitest'
import {applyIdentities,identityKey} from './identity'
import type {Msg} from './types'

const msg=(id:string,sourceId:string,sender:string,ts:number):Msg=>({
  id,sourceId,sourceName:sourceId,originalSender:sender,sender,text:'same text',ts
})

describe('cross-source identities',()=>{
  it('groups mapped aliases and keeps original sender names for display',()=>{
    const messages=applyIdentities([
      msg('old','whatsapp','Faithswrld',1),
      msg('new','telegram','Shinn',2)
    ],{
      [identityKey('whatsapp','Faithswrld')]: 'Faithswrld',
      [identityKey('telegram','Shinn')]: 'Faithswrld'
    })
    expect(messages.map(m=>m.sender)).toEqual(['Faithswrld','Faithswrld'])
    expect(messages.map(m=>m.originalSender)).toEqual(['Faithswrld','Shinn'])
  })

  it('deduplicates matching messages after aliases are unified',()=>{
    const messages=applyIdentities([
      {...msg('a','whatsapp','Faithswrld',10),text:'hello'},
      {...msg('b','telegram','Shinn',10),text:'hello'}
    ],{
      [identityKey('whatsapp','Faithswrld')]: 'Faithswrld',
      [identityKey('telegram','Shinn')]: 'Faithswrld'
    })
    expect(messages).toHaveLength(1)
  })
})
