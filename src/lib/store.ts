// Manual reply corrections, keyed by message fingerprint so they survive re-imports/merges.
const open=()=>new Promise<IDBDatabase>((res,rej)=>{const r=indexedDB.open('chatview',1);r.onupgradeneeded=()=>r.result.createObjectStore('links');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)})
export async function loadLinks():Promise<Record<string,string|null>>{
  try{const db=await open();return await new Promise(res=>{const o:Record<string,string|null>={};const c=db.transaction('links').objectStore('links').openCursor()
    c.onsuccess=()=>{const cur=c.result;if(cur){o[cur.key as string]=cur.value;cur.continue()}else res(o)};c.onerror=()=>res(o)})}catch{return{}}
}
/** value: target fingerprint = relink, null = remove reply, undefined = reset to auto */
export async function saveLink(key:string,v:string|null|undefined){
  try{const db=await open();const s=db.transaction('links','readwrite').objectStore('links');v===undefined?s.delete(key):s.put(v,key)}catch{}
}
