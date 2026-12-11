import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import { build } from 'esbuild'
import { DEFAULT_SETTINGS } from '../src/tts/types.ts'

type EventFn = (event:any)=>void
class Element {
  tagName:string; children:Element[]=[]; parentElement:Element|null=null; listeners:Record<string,EventFn[]>={}; dataset:Record<string,string>={}; style:Record<string,string>={}; attrs:Record<string,string>={}; className=''; textContent=''; value=''; checked=false; hidden=false; clientWidth=800; clientHeight=600; clientLeft=0; clientTop=0; scrollLeft=0; scrollTop=0; scrollWidth=1600; area:Element|null=null
  classes=new Set<string>();classList={toggle:(name:string,force?:boolean)=>{if(force??!this.classes.has(name))this.classes.add(name);else this.classes.delete(name)},add:()=>{},remove:()=>{}}
  constructor(tag='div') {this.tagName=tag.toUpperCase()}
  append(...items:Element[]) { for(const item of items) this.appendChild(item) }
  appendChild(item:Element) { item.parentElement=this;this.children.push(item);return item }
  replaceChildren(...items:Element[]) { this.children=[];this.append(...items) }
  addEventListener(name:string, fn:EventFn) {(this.listeners[name]??=[]).push(fn)}
  dispatch(name:string,event:any={}) {event.target??=this; event.stopPropagation??=()=>{};event.preventDefault??=()=>{};for(const fn of this.listeners[name]??[])fn(event);(this as any)['on'+name]?.(event)}
  setAttribute(name:string,value:string) {this.attrs[name]=value}
  closest(selector:string):Element|null {if(selector==='button, a' && ['BUTTON','A'].includes(this.tagName))return this;return this.parentElement?.closest(selector)??null}
  querySelectorAll() {return []}
  querySelector() {return null}
  getBoundingClientRect() {if(this.className==='or-pdf-page' && this.parentElement?.parentElement){const stack=this.parentElement.parentElement;const area=stack.area!;let top=-area.scrollTop;for(const row of stack.children){if(row===this.parentElement)break;top+=parseFloat(row.children[1]?.style.height||'0')+20}const height=parseFloat(this.style.height)||100,width=parseFloat(this.style.width)||300,left=-area.scrollLeft;return {left,top,right:left+width,bottom:top+height,width,height}}return {left:0,top:0,right:this.clientWidth,bottom:this.clientHeight,width:this.clientWidth,height:this.clientHeight}}
  getContext() {return {}}
  scrollIntoView() {}
}
const tick=()=>new Promise<void>(r=>setImmediate(r))
function deferred<T>() {let resolve!:(v:T)=>void; const promise=new Promise<T>(r=>{resolve=r});return {promise,resolve}}

async function harness(dense=false, views=new Map<string,any>(), delayedView?:ReturnType<typeof deferred<any>>) {
  const elements=new Map<string,Element>();const get=(id:string)=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id)!}
  get('filter').checked=true
  get('pages-stack').area=get('scroll-area')
  const doc=new Element();Object.assign(doc,{documentElement:new Element(),getElementById:get,createElement:(tag:string)=>new Element(tag),activeElement:null})
  const win=new Element();Object.assign(win,{devicePixelRatio:1,getSelection:()=>null})
  const progress=deferred<any>();const calls:Array<{action:string;index?:number}>=[];let instance:any, change:EventFn=()=>{}, resize:()=>void=()=>{}, loadCount=0
  const item=(str:string,y:number)=>({str,transform:[1,0,0,10,40,y],width:60,height:10})
  const samplePages=[[item('页眉',195),item('第一页一段。',170),item('第一页二段。',125),item('1',102)],[item('页眉',195),item('第二页一段。',170),item('第二页二段。',125),item('2',102)]]
  if(dense) samplePages[0]=Array.from({length:15},(_,i)=>({str:`第${i}段。`,transform:[1,0,0,2,10+i*4,185-i*4],width:12,height:2}))
  const zoomHistory:string[]=[]
  const renderedPages:number[]=[]
  const zoomEl=get('zoom');let zoomText='';Object.defineProperty(zoomEl,'textContent',{get(){return zoomText},set(v:string){zoomText=v;zoomHistory.push(v)}})
  const page=(i:number)=>({view:[0,100,300,200],getViewport:({scale}:{scale:number})=>({width:300*scale,height:100*scale,transform:[scale,0,0,-scale,0,200*scale]}),getTextContent:async()=>({items:samplePages[i]}),render:()=>{renderedPages.push(i+1);return {promise:Promise.resolve()}},cleanup(){}})
  const saves:Array<{docKey:string;view:any}>=[];let viewGets=0
  const pluginEvents=new Map<string,EventFn>()
  const host={ locale:'zh-CN', on:()=>({dispose(){}}), document:{onDidChange:(fn:EventFn)=>{change=fn;fn({content:{kind:'bytes',bytes:new ArrayBuffer(3)}});return {dispose(){}}}},plugin:{on:(name:string,fn:EventFn)=>{pluginEvents.set(name,fn);return {dispose(){}}},request:(name:string,input:any)=>name==='progress.get'?progress.promise:name==='settings.read'?Promise.reject(Error('defaults')):name==='pdf-view.get'?((viewGets++===0 && delayedView)?delayedView.promise:Promise.resolve({view:views.get(input.docKey)??null})):name==='pdf-view.save'?(saves.push(input),views.set(input.docKey,input.view),Promise.resolve({ok:true})):Promise.resolve({})}}
  const loadControls:{deferred?:ReturnType<typeof deferred<any>>;fail?:boolean}={}
  const pdf={GlobalWorkerOptions:{},Util:{transform:(a:number[],b:number[])=>[a[0],a[1],a[2],a[3],a[0]!*b[4]!+a[2]!*b[5]!+a[4]!,a[1]!*b[4]!+a[3]!*b[5]!+a[5]!]},getDocument:()=>{loadCount++;const loaded={numPages:2,getPage:async(n:number)=>page(n-1),destroy(){}};const pending=loadControls.deferred;delete loadControls.deferred;const fail=loadControls.fail;delete loadControls.fail;return {promise:fail?Promise.reject(Error('fake PDF failure')):pending?pending.promise.then(()=>loaded):Promise.resolve(loaded)} }}
  const bundle=await build({entryPoints:['editor/pdf/editor.ts'],bundle:true,write:false,platform:'browser',format:'iife',plugins:[{name:'fakes',setup(b){
    b.onResolve({filter:/^pdfjs-dist$/},()=>({path:'pdf',namespace:'fake'}));b.onLoad({filter:/^pdf$/,namespace:'fake'},()=>({loader:'js',contents:'export const GlobalWorkerOptions=pdf.GlobalWorkerOptions; export const Util=pdf.Util; export const getDocument=pdf.getDocument;'}))
    b.onResolve({filter:/shared\/audio-player\.ts$/},()=>({path:'player',namespace:'fake'}));b.onLoad({filter:/^player$/,namespace:'fake'},()=>({loader:'js',contents:`export class OrcaAudioPlayer {
      constructor(_s,cb){this.cb=cb;this.status='idle';this.index=0;this.version=0;this.sentences=[];setInstance(this)}
      emit(){this.cb.onStateChange({status:this.status,currentIndex:this.index,total:this.sentences.length})}
      load(s,i=0){this.version++;this.sentences=s;this.index=i;this.status='idle';this.emit()}
      getState(){return {status:this.status,currentIndex:this.index}} getInteractionVersion(){return this.version}
      jumpTo(i,play){this.version++;this.index=i;this.status=play?'playing':'idle';calls.push({action:play?'jump':'restore',index:i});this.emit();return Promise.resolve()}
      toggle(){this.version++;this.status=this.status==='playing'||this.status==='loading'?'paused':'playing';calls.push({action:'toggle'});this.emit()}
      stop(){this.version++;this.status='idle';calls.push({action:'stop'});this.emit()}
      play(){this.status='playing';this.version++} next(){} prev(){} setSpeed(){} setProviderOverrides(){} dispose(){}
    }`}))
  }}]})
  runInNewContext(bundle.outputFiles[0]!.text,{document:doc,window:win,orca:host,pdf,calls,setInstance:(p:any)=>{instance=p},Element,Node:Element,IntersectionObserver:class{observe(){} disconnect(){}},ResizeObserver:class{constructor(cb:()=>void){resize=cb} observe(){} disconnect(){}},requestAnimationFrame:()=>1,cancelAnimationFrame(){},setTimeout,clearTimeout,Uint8Array,ArrayBuffer,console})
  for(let i=0;i<5;i++)await tick()
  const buttons=()=>get('pages-stack').children.map(row=>row.children[0]!.children[0]!.children)
  return {get,doc,win,progress,calls,buttons,player:instance,pluginEvents,change,resize,saves,views,loadControls,loads:()=>loadCount,zoomHistory,renderedPages}
}

test('PDF language change preserves active playback, paragraph controls and view',async()=>{
 const h=await harness();const button=h.buttons()[0]![0]!;button.dispatch('click');assert.equal(h.player.status,'playing')
 h.get('scroll-area').scrollTop=42;const before=h.player.sentences;const zoom=h.get('zoom').textContent;const count=h.calls.length
 h.pluginEvents.get('settings.changed')!({settings:{...DEFAULT_SETTINGS,language:'en'}})
 assert.equal(h.get('play').attrs['aria-label'],'Pause');assert.equal(button.attrs['aria-label'],'Pause reading')
 assert.equal(h.player.status,'playing');assert.equal(h.player.sentences,before);assert.equal(h.buttons()[0]![0],button)
 assert.equal(h.get('scroll-area').scrollTop,42);assert.equal(h.get('zoom').textContent,zoom);assert.equal(h.calls.length,count)
 h.pluginEvents.get('settings.changed')!({settings:{...DEFAULT_SETTINGS,language:'zh-CN'}})
 assert.equal(h.get('play').attrs['aria-label'],'暂停');h.progress.resolve(null)
})

test('PDF paragraphs use page-local indices mapped to global queue; body and Space do not toggle',async()=>{
  const h=await harness();const buttons=h.buttons();assert.deepEqual(buttons.map(b=>b.length),[2,2]);assert.ok(Math.abs(parseFloat(buttons[0]![0]!.style.top)-20*(734/300))<0.01)
  const gutter=h.get('pages-stack').children[0]!.children[0]!;const initialLeft=parseFloat(gutter.style.left)
  assert.ok(initialLeft>0);assert.ok(initialLeft+30<40*(734/300))
  h.get('zoom-in').dispatch('click');assert.ok(parseFloat(gutter.style.left)>initialLeft)
  h.calls.length=0;h.get('pages-stack').dispatch('click');h.get('pages-stack').dispatch('dblclick');assert.equal(h.calls.length,0)
  buttons[1]![0]!.dispatch('click');assert.equal(h.calls.at(-1)?.action,'jump');assert.equal(h.calls.at(-1)?.index,2)
  buttons[1]![0]!.dispatch('click');assert.equal(h.player.status,'paused')
  h.get('pages-stack').dispatch('click');assert.equal(h.player.status,'paused')
  buttons[1]![0]!.dispatch('click');assert.equal(h.player.status,'playing')
  h.player.status='loading';buttons[1]![0]!.dispatch('click');assert.equal(h.player.status,'paused')
  const svg=new Element('svg');buttons[1]![0]!.append(svg);const before=h.calls.length
  h.doc.dispatch('keydown',{target:svg,code:'Space',key:' ',preventDefault(){throw Error('native activation intercepted')}});assert.equal(h.calls.length,before)
  h.get('filter').checked=false;h.get('filter').dispatch('change');const revised=h.buttons();const page2=revised[1]![0]!;page2.dispatch('click');assert.equal(h.calls.at(-1)?.index,h.player.sentences.findIndex((s:any)=>s.pageNumber===2))
  h.progress.resolve(null)
})

test('PDF dense paragraph track retains a separate reachable button for each paragraph',async()=>{
  const h=await harness(true);const buttons=h.buttons()[0]!;assert.equal(buttons.length,15)
  const gutter=h.get('pages-stack').children[0]!.children[0]!;assert.ok(gutter.classes.has('is-scrollable'))
  const positions=buttons.map(b=>parseFloat(b.style.top));for(let i=1;i<positions.length;i++)assert.ok(positions[i]!-positions[i-1]!>=26)
  for(let i=0;i<buttons.length;i++){buttons[i]!.dispatch('click');assert.equal(h.calls.at(-1)?.index,i)}
  h.progress.resolve(null)
})

for(const operation of ['play','pause','stop','none'] as const) test(`PDF delayed progress respects ${operation}`,async()=>{
  const h=await harness();h.calls.length=0
  if(operation!=='none'){h.buttons()[0]![0]!.dispatch('click');if(operation==='pause')h.buttons()[0]![0]!.dispatch('click');if(operation==='stop')h.get('stop').dispatch('click')}
  h.progress.resolve({progress:{sentenceIndex:2,page:2}});await tick();await tick()
  assert.equal(h.calls.some(c=>c.action==='restore'),operation==='none')
})


test('identical PDF events preserve player while changed bytes reload',async()=>{
 const h=await harness();h.progress.resolve(null);await tick();h.buttons()[1]![0]!.dispatch('click');const version=h.player.version
 h.get('zoom-in').dispatch('click');h.get('scroll-area').scrollTop=110;h.get('scroll-area').scrollLeft=90;const zoom=h.get('zoom').textContent
 h.change({content:{kind:'bytes',bytes:new ArrayBuffer(3)}});await tick();assert.equal(h.loads(),1);assert.equal(h.player.version,version);assert.equal(h.player.status,'playing');assert.equal(h.get('zoom').textContent,zoom);assert.equal(h.get('scroll-area').scrollTop,110);assert.equal(h.get('scroll-area').scrollLeft,90)
 h.change({content:{kind:'bytes',bytes:Uint8Array.from([0,1,0]).buffer}});await tick();await tick();assert.equal(h.loads(),2)
})

test('hidden and zero size resize does not change viewport',async()=>{
 const h=await harness();h.progress.resolve(null);await tick();const area=h.get('scroll-area');area.scrollTop=55;const zoom=h.get('zoom').textContent
 area.clientWidth=0;area.clientHeight=0;h.resize();area.clientWidth=800;area.clientHeight=600;(h.doc as any).hidden=true;h.resize();(h.doc as any).hidden=false;h.resize();await new Promise(r=>setTimeout(r,180));assert.equal(area.scrollTop,55);assert.equal(h.get('zoom').textContent,zoom)
})

test('manual view survives recreation and reading progress does not move it',async()=>{
 const views=new Map<string,any>();const first=await harness(false,views);first.progress.resolve(null);await tick()
 first.get('zoom-in').dispatch('click');const zoom=Number(first.get('zoom').textContent.replace('%',''))/100
 const area=first.get('scroll-area');area.scrollTop=100*zoom+20+25*zoom;area.scrollLeft=400;area.dispatch('scroll')
 assert.equal(first.saves.length,0);(first.doc as any).hidden=true;first.doc.dispatch('visibilitychange');await tick()
 assert.equal(first.saves.length,1);assert.equal(first.saves[0]!.view.viewPage,2);assert.equal(first.saves[0]!.view.zoomMode,'manual')
 const second=await harness(false,views);second.progress.resolve({progress:{sentenceIndex:0,page:1}});await tick();await tick()
 assert.equal(second.get('zoom').textContent,first.get('zoom').textContent);assert.ok(Math.abs(second.get('scroll-area').scrollTop-area.scrollTop)<1);assert.equal(second.get('scroll-area').scrollLeft,400);assert.equal(second.get('page').value,'2');assert.equal(second.calls.at(-1)?.action,'restore')
})

test('first view defaults to fit width and user changes beat delayed view',async()=>{
 const first=await harness();assert.equal(first.get('fit-width').attrs['aria-pressed'],'true');assert.equal(first.get('zoom').textContent,'245%');first.progress.resolve(null)
 const delayed=deferred<any>();const second=await harness(false,new Map(),delayed);second.get('zoom-in').dispatch('click');const selected=second.get('zoom').textContent
 delayed.resolve({view:{zoomMode:'manual',zoom:1,viewPage:2,pageOffsetRatio:.5,scrollLeftRatio:.5}});second.progress.resolve({progress:{sentenceIndex:2,page:2}});await tick();await tick();assert.equal(second.get('zoom').textContent,selected);assert.notEqual(second.get('page').value,'2');assert.equal(second.calls.some(c=>c.action==='restore'),false)
})

test('view saves are debounced and switching documents flushes the old key',async()=>{
 const h=await harness();h.progress.resolve(null);await tick();const area=h.get('scroll-area')
 area.scrollTop=100;area.dispatch('scroll');area.scrollTop=110;area.dispatch('scroll');assert.equal(h.saves.length,0)
 await new Promise(r=>setTimeout(r,300));assert.equal(h.saves.length,1)
 area.scrollTop=120;area.dispatch('scroll');h.change({content:{kind:'bytes',bytes:Uint8Array.from([1,2,3]).buffer}});await tick();await tick();assert.equal(h.saves.length,2);assert.equal(h.saves[0]!.docKey,h.saves[1]!.docKey)
 h.get('zoom-in').dispatch('click');await new Promise(r=>setTimeout(r,300));assert.notEqual(h.saves.at(-1)!.docKey,h.saves[0]!.docKey)
})

test('a change outside sampled key regions still reloads',async()=>{
 const h=await harness();h.progress.resolve(null);const a=new Uint8Array(10000);h.change({content:{kind:'bytes',bytes:a.buffer}});await tick();await tick();const count=h.loads();const b=a.slice();b[2000]=1;h.change({content:{kind:'bytes',bytes:b.buffer}});await tick();await tick();assert.equal(h.loads(),count+1)
})

test('duplicate during load is ignored and failed load can be retried',async()=>{
 const h=await harness();h.progress.resolve(null);const pending=deferred<void>();h.loadControls.deferred=pending
 const bytes=Uint8Array.from([3,4,5]).buffer;h.change({content:{kind:'bytes',bytes}});h.change({content:{kind:'bytes',bytes}});assert.equal(h.loads(),2);pending.resolve();await tick();await tick()
 h.loadControls.fail=true;const other=Uint8Array.from([5,4,3]).buffer;h.change({content:{kind:'bytes',bytes:other}});await tick();assert.equal(h.loads(),3);h.change({content:{kind:'bytes',bytes:other}});await tick();await tick();assert.equal(h.loads(),4)
})

for(const action of ['scroll','play'] as const) test(`delayed saved view respects user ${action}`,async()=>{
 const delayed=deferred<any>();const h=await harness(false,new Map(),delayed)
 if(action==='scroll'){h.get('scroll-area').scrollTop=180;h.get('scroll-area').dispatch('scroll')}else h.buttons()[0]![0]!.dispatch('click')
 const before=h.get('scroll-area').scrollTop;delayed.resolve({view:{zoomMode:'manual',zoom:1,viewPage:2,pageOffsetRatio:.4,scrollLeftRatio:.5}});h.progress.resolve({progress:{sentenceIndex:2,page:2}});await tick();await tick()
 assert.equal(h.get('scroll-area').scrollTop,before);assert.equal(h.get('zoom').textContent,'245%');assert.equal(h.calls.some(c=>c.action==='restore'),false)
 if(action==='play'){h.win.dispatch('pagehide');assert.equal(h.saves.length,0)}
})

test('late view for a replaced document cannot move or overwrite the current document',async()=>{
 const delayed=deferred<any>();const h=await harness(false,new Map(),delayed);h.progress.resolve(null)
 h.change({content:{kind:'bytes',bytes:Uint8Array.from([1,2,3]).buffer}});await tick();await tick();h.get('zoom-in').dispatch('click');const zoom=h.get('zoom').textContent
 delayed.resolve({view:{zoomMode:'manual',zoom:1,viewPage:2,pageOffsetRatio:.4,scrollLeftRatio:.5}});await tick();await tick();assert.equal(h.get('zoom').textContent,zoom);assert.notEqual(h.get('page').value,'2')
 h.win.dispatch('pagehide');assert.equal(h.saves.length,1);assert.equal(h.saves[0]!.view.zoomMode,'manual')
})

test('saved view waits for a hidden editor to have usable dimensions',async()=>{
 const delayed=deferred<any>();const h=await harness(false,new Map(),delayed);(h.doc as any).hidden=true;h.get('scroll-area').clientWidth=0;h.get('scroll-area').clientHeight=0
 delayed.resolve({view:{zoomMode:'manual',zoom:1.5,viewPage:2,pageOffsetRatio:.5,scrollLeftRatio:.5}});h.progress.resolve(null);await tick();assert.notEqual(h.get('zoom').textContent,'150%')
 ;(h.doc as any).hidden=false;h.get('scroll-area').clientWidth=800;h.get('scroll-area').clientHeight=600;h.doc.dispatch('visibilitychange');await tick();await tick();assert.equal(h.get('zoom').textContent,'150%');assert.equal(h.get('page').value,'2');assert.equal(h.get('scroll-area').scrollLeft,400)
})

test('saved manual view restores directly without flashing fit-width or rendering page 1',async()=>{
 const first=await harness();first.progress.resolve(null)
 const docKey=(first.saves[0]?.docKey) ?? (() => { first.get('zoom').dispatch('click'); first.win.dispatch('pagehide'); return first.saves[0]!.docKey })()
 const views=new Map([[docKey,{zoomMode:'manual',zoom:1.5,viewPage:2,pageOffsetRatio:.4,scrollLeftRatio:.25}]])
 const reopened=await harness(false,views);reopened.progress.resolve(null);await tick()
 assert.deepEqual(reopened.zoomHistory,['150%'])
 assert.deepEqual(reopened.renderedPages,[2])
 assert.equal(reopened.get('pages-stack').style.visibility,'')
 assert.equal(reopened.get('page').value,'2')
 assert.equal(reopened.get('fit-width').attrs['aria-pressed'],'false')
})
