import {describe,it,expect} from 'vitest'
import {parseFile,parseFileDetailed} from './index'
describe('parsers',()=>{
  it('handles BOM, en dash and 2-digit year',()=>{
    const r=parseFile('a.txt','\ufeff05/01/26, 14:05 – Cara: hi\n05/01/26, 14:06 – Me: hey\nmore');expect(r).toHaveLength(2);expect(r[1].text).toBe('hey\nmore')})
  it('handles ISO dates and iOS brackets with narrow nbsp AM/PM',()=>{
    const r=parseFile('b.txt','[2026-01-05, 2:05:33\u202fPM] Cara: hi');expect(r[0].sender).toBe('Cara');expect(new Date(r[0].ts).getHours()).toBe(14)})
  it('falls back to plain text for any .txt',()=>{
    const r=parseFile('c.txt','just a note\nCara: hello',1000);expect(r.map(m=>m.sender)).toEqual(['Unknown','Cara'])})
  it('parses iOS export with CRLF, LRM marks, attachments and system notice',()=>{
    const t='[1/27/24, 10:56:36\u202fPM] Sora 🖤: \u200eMessages and calls are end-to-end encrypted.\r\n[1/27/24, 10:56:40\u202fPM] Faith’s Wrld: Hiii\r\n\u200e[1/27/24, 11:03:10\u202fPM] Sora 🖤: \u200e<attached: 00000007-STICKER-2024-01-27-23-03-11.webp>\r\n'
    const r=parseFile('_chat.txt',t)
    expect(r.map(m=>m.sender)).toEqual(['System','Faith’s Wrld','Sora 🖤'])
    expect(r[0].system).toBe(true);expect(r[2].media).toBe(true);expect(r[2].text).toBe('Sticker')
    expect(new Date(r[0].ts).getDate()).toBe(27)
  })
  it('reports unrecognized WhatsApp export header lines',()=>{
    const parsed=parseFileDetailed('a.txt','Export from WhatsApp\n05/01/26, 14:05 - Cara: hi\n05/01/26, 14:06 - Me: hey')
    expect(parsed.warnings).toEqual([{line:1,message:'Unrecognized text before the first chat message.'}])
  })
  it('parses WhatsApp exports of at least 10 MiB',()=>{
    const line=`05/01/26, 14:05 - Cara: ${'A'.repeat(60)}\n`
    const text=line.repeat(Math.ceil(10*1024*1024/line.length))
    const parsed=parseFile('large.txt',text)
    expect(text.length).toBeGreaterThanOrEqual(10*1024*1024)
    expect(parsed).toHaveLength(Math.ceil(10*1024*1024/line.length))
    expect(parsed[0].sender).toBe('Cara')
  })
})
