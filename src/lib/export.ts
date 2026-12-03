import type {Msg} from './types'

export interface ExportOptions {
  hideNames:boolean
  redactContactDetails:boolean
}

function escapeHtml(text:string):string{
  return text.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]!))
}

export function redactContactDetails(text:string):string{
  return text
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi,'[email hidden]')
    .replace(/(^|[^\w])(\+?\d(?:[\d\s().-]{5,}\d))(?=$|[^\w])/g,'$1[number hidden]')
}

export function createExportHtml(messages:Msg[],options:ExportOptions):string{
  const anonymousNames=new Map<string,string>()
  const rows=messages.map(message=>{
    if(options.hideNames&&!message.system&&!anonymousNames.has(message.sender))anonymousNames.set(message.sender,`Person ${anonymousNames.size+1}`)
    const sender=message.system?'System':options.hideNames?anonymousNames.get(message.sender)??'Contact':message.originalSender??message.sender
    const text=options.redactContactDetails?redactContactDetails(message.text):message.text
    const time=new Date(message.ts).toLocaleString()
    return `<article><header>${escapeHtml(sender)} · ${escapeHtml(time)}</header><p>${escapeHtml(text)}</p></article>`
  }).join('\n')
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Chat export</title><style>body{font:16px/1.5 system-ui,sans-serif;max-width:760px;margin:2rem auto;padding:0 1rem;color:#222}article{padding:.75rem 1rem;margin:.75rem 0;border-radius:12px;background:#f3f4f6;break-inside:avoid}header{font-size:.8rem;color:#555}p{white-space:pre-wrap;overflow-wrap:anywhere;margin:.35rem 0 0}@media print{body{margin:0 auto}}</style><h1>Chat export</h1>${rows}</html>`
}

export function downloadExport(messages:Msg[],options:ExportOptions):void{
  const blob=new Blob([createExportHtml(messages,options)],{type:'text/html;charset=utf-8'})
  const url=URL.createObjectURL(blob)
  const anchor=document.createElement('a')
  anchor.href=url
  anchor.download='chat-export.html'
  anchor.click()
  window.setTimeout(()=>URL.revokeObjectURL(url),1000)
}

export function printExport(messages:Msg[],options:ExportOptions):boolean{
  const printWindow=window.open('','_blank')
  if(!printWindow)return false
  printWindow.document.open()
  printWindow.document.write(createExportHtml(messages,options))
  printWindow.document.close()
  printWindow.setTimeout(()=>printWindow.print(),250)
  return true
}
