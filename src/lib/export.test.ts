import {describe,it,expect} from 'vitest'
import {createExportHtml,redactContactDetails} from './export'
import type {Msg} from './types'

const message:Msg={id:'1',ts:0,sender:'Faithswrld',originalSender:'Faithswrld',text:'Email me a@b.com or call +1 (202) 555-0199 <script>'}

describe('chat export',()=>{
  it('escapes message markup and can redact names and contact details',()=>{
    const html=createExportHtml([message],{hideNames:true,redactContactDetails:true})
    expect(html).toContain('Person 1')
    expect(html).toContain('[email hidden]')
    expect(html).toContain('[number hidden]')
    expect(html).toContain('&lt;script&gt;')
    expect(html).not.toContain('Faithswrld')
  })

  it('leaves normal text unchanged when redaction is enabled',()=>{
    expect(redactContactDetails('Meet at 8')).toBe('Meet at 8')
  })
})
