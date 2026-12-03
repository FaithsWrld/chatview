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

  it('marks matching messages after aliases are unified without deleting either copy',()=>{
    const messages=applyIdentities([
      {...msg('a','whatsapp','Faithswrld',10),text:'hello'},
      {...msg('b','telegram','Shinn',10),text:'hello'}
    ],{
      [identityKey('whatsapp','Faithswrld')]: 'Faithswrld',
      [identityKey('telegram','Shinn')]: 'Faithswrld'
    })
    expect(messages).toHaveLength(2)
    expect(messages[0].overlapOf).toBeUndefined()
    expect(messages[1].overlapOf).toBe('a')
  })

  it('does not mark identical text at different timestamps as an overlap',()=>{
    const messages=applyIdentities([
      {...msg('a','one','Faithswrld',10),text:'hello'},
      {...msg('b','two','Faithswrld',11),text:'hello'}
    ],{})
    expect(messages.every(message=>message.overlapOf===undefined)).toBe(true)
  })
})
