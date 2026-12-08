import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { OrcaWorkerApi } from 'orca/worker'
import activate from '../src/worker.ts'

test('worker serializes PDF view writes, limits LRU to 50, and preserves legacy progress', async () => {
 const values=new Map<string,any>()
 const handlers=new Map<string,(input:any)=>Promise<any>>()
 const host={
  settings:{get:async()=>({}),onDidChange(){}},
  storage:{get:async(key:string)=>{await new Promise(r=>setImmediate(r));return values.get(key)??null},set:async(key:string,value:any)=>{await new Promise(r=>setImmediate(r));values.set(key,structuredClone(value))}},
  panels:{handle:(name:string,fn:(input:any)=>Promise<any>)=>handlers.set(name,fn),post(){}},
  host:{has:()=>false},events:{on(){}},commands:{register(){}},log(){}
 }
 await activate(host as unknown as OrcaWorkerApi)
 const invoke=(name:string,input:any)=>handlers.get(name)!(input)
 const view={zoomMode:'manual',zoom:1.5,viewPage:2,pageOffsetRatio:.3,scrollLeftRatio:.6}
 const key=(i:number)=>`pdf-100-${i.toString(16)}`
 values.set(`progress:${key(0)}`,{docKey:key(0),sentenceIndex:7,page:3,updatedAt:123})
 await Promise.all(Array.from({length:50},(_,i)=>invoke('pdf-view.save',{docKey:key(i),view})))
 assert.equal((await invoke('pdf-view.get',{docKey:key(0)})).view.zoom,1.5)
 await invoke('pdf-view.save',{docKey:key(50),view})
 assert.equal((values.get('pdf-views:v1') as any[]).length,50)
 assert.equal((await invoke('pdf-view.get',{docKey:key(1)})).view,null)
 assert.equal((await invoke('pdf-view.get',{docKey:key(0)})).view.viewPage,2)
 assert.equal((await invoke('progress.get',{docKey:key(0)})).progress.sentenceIndex,7)
 await invoke('progress.save',{docKey:key(0),sentenceIndex:9,page:4})
 assert.equal((await invoke('pdf-view.get',{docKey:key(0)})).view.viewPage,2)
 await invoke('pdf-view.save',{docKey:key(2),view:{...view,zoom:100,viewPage:-1,pageOffsetRatio:5,scrollLeftRatio:-1}})
 assert.deepEqual((await invoke('pdf-view.get',{docKey:key(2)})).view,{...view,zoom:3,viewPage:1,pageOffsetRatio:1,scrollLeftRatio:0})
 await assert.rejects(invoke('pdf-view.save',{docKey:'/private/file.pdf',view}))
 await assert.rejects(invoke('pdf-view.save',{docKey:key(2),view:{...view,zoom:NaN}}))
 values.set('pdf-views:v1',[{docKey:key(4),view:{...view,zoom:'broken'}},null,{docKey:'/path',view}])
 assert.equal((await invoke('pdf-view.get',{docKey:key(4)})).view,null)
})
