import type {Bookmark, SavedChat, TimelineMarker} from './types'

const open=()=>new Promise<IDBDatabase>((resolve,reject)=>{
  const request=indexedDB.open('chatview',3)
  request.onupgradeneeded=()=>{
    const db=request.result
    if(!db.objectStoreNames.contains('links'))db.createObjectStore('links')
    if(!db.objectStoreNames.contains('bookmarks'))db.createObjectStore('bookmarks')
    if(!db.objectStoreNames.contains('chats'))db.createObjectStore('chats',{keyPath:'id'})
    if(!db.objectStoreNames.contains('markers'))db.createObjectStore('markers')
  }
  request.onsuccess=()=>resolve(request.result)
  request.onerror=()=>reject(request.error??new Error('Could not open local chat storage.'))
  request.onblocked=()=>reject(new Error('Local chat storage is blocked by another open tab.'))
})

function readStore<T>(name:string):Promise<Record<string,T>>{
  return open().then(db=>new Promise((resolve,reject)=>{
    const result:Record<string,T>={}
    const transaction=db.transaction(name,'readonly')
    const cursor=transaction.objectStore(name).openCursor()
    cursor.onsuccess=()=>{
      const current=cursor.result
      if(current){result[String(current.key)]=current.value as T;current.continue()}
      else resolve(result)
    }
    cursor.onerror=()=>reject(cursor.error??new Error(`Could not read ${name}.`))
    transaction.onabort=()=>reject(transaction.error??new Error(`Could not read ${name}.`))
    transaction.oncomplete=()=>db.close()
  }))
}

function write<T>(storeName:string,key:string,value:T|undefined):Promise<void>{
  return open().then(db=>new Promise((resolve,reject)=>{
    const transaction=db.transaction(storeName,'readwrite')
    const store=transaction.objectStore(storeName)
    if(value===undefined)store.delete(key)
    else store.put(value,key)
    transaction.oncomplete=()=>{db.close();resolve()}
    transaction.onerror=()=>reject(transaction.error??new Error(`Could not save to ${storeName}.`))
    transaction.onabort=()=>reject(transaction.error??new Error(`Could not save to ${storeName}.`))
  }))
}

export async function loadLinks():Promise<Record<string,string|null>>{
  return readStore<string|null>('links')
}

export function saveLink(key:string,value:string|null|undefined):Promise<void>{
  return write('links',key,value)
}

export async function loadBookmarks():Promise<Record<string,Bookmark>>{
  return readStore<Bookmark>('bookmarks')
}

export async function loadMarkers():Promise<Record<string,TimelineMarker>>{
  return readStore<TimelineMarker>('markers')
}

export function saveMarker(key:string,value:TimelineMarker|undefined):Promise<void>{
  return write('markers',key,value)
}

export function saveBookmark(key:string,value:Bookmark|undefined):Promise<void>{
  return write('bookmarks',key,value)
}

export async function loadChats():Promise<SavedChat[]>{
  const chats=await readStore<SavedChat>('chats')
  return Object.values(chats).sort((a,b)=>b.savedAt-a.savedAt)
}

export function saveChat(chat:SavedChat):Promise<void>{
  return open().then(db=>new Promise((resolve,reject)=>{
    const transaction=db.transaction('chats','readwrite')
    transaction.objectStore('chats').put(chat)
    transaction.oncomplete=()=>{db.close();resolve()}
    transaction.onerror=()=>reject(transaction.error??new Error('Could not save this chat on the device.'))
    transaction.onabort=()=>reject(transaction.error??new Error('Could not save this chat on the device.'))
  }))
}

export function deleteChat(id:string):Promise<void>{
  return open().then(db=>new Promise((resolve,reject)=>{
    const transaction=db.transaction('chats','readwrite')
    transaction.objectStore('chats').delete(id)
    transaction.oncomplete=()=>{db.close();resolve()}
    transaction.onerror=()=>reject(transaction.error??new Error('Could not delete the saved chat.'))
    transaction.onabort=()=>reject(transaction.error??new Error('Could not delete the saved chat.'))
  }))
}
