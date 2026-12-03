export function* lines(text:string):IterableIterator<string>{
  let start=text.charCodeAt(0)===0xfeff?1:0
  let endedWithBreak=false
  for(let index=start;index<text.length;index++){
    const code=text.charCodeAt(index)
    if(code===10||code===13){
      yield text.slice(start,index)
      if(code===13&&text.charCodeAt(index+1)===10)index++
      start=index+1
      endedWithBreak=true
    }else{
      endedWithBreak=false
    }
  }
  if(start<text.length)yield text.slice(start)
  else if(endedWithBreak)yield ''
}
