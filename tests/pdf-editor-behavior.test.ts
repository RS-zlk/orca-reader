import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import { build } from 'esbuild'

type EventFn = (event:any)=>void
class Element {
  tagName:string; children:Element[]=[]; parentElement:Element|null=null; listeners:Record<string,EventFn[]>={}; dataset:Record<string,string>={}; style:Record<string,string>={}; attrs:Record<string,string>={}; className=''; textContent=''; value=''; checked=false; hidden=false; clientWidth=800; clientHeight=600; clientLeft=0; clientTop=0; scrollLeft=0; scrollTop=0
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
  getBoundingClientRect() {return {left:0,top:0,right:600,bottom:600,width:600,height:600}}
  scrollIntoView() {}
}
const tick=()=>new Promise<void>(r=>setImmediate(r))
function deferred<T>() {let resolve!:(v:T)=>void; const promise=new Promise<T>(r=>{resolve=r});return {promise,resolve}}

async function harness(dense=false) {
  const elements=new Map<string,Element>();const get=(id:string)=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id)!}
  get('filter').checked=true
  const doc=new Element();Object.assign(doc,{documentElement:new Element(),getElementById:get,createElement:(tag:string)=>new Element(tag),activeElement:null})
  const progress=deferred<any>();const calls:Array<{action:string;index?:number}>=[];let instance:any
  const item=(str:string,y:number)=>({str,transform:[1,0,0,10,40,y],width:60,height:10})
  const samplePages=[[item('页眉',195),item('第一页一段。',170),item('第一页二段。',125),item('1',102)],[item('页眉',195),item('第二页一段。',170),item('第二页二段。',125),item('2',102)]]
  if(dense) samplePages[0]=Array.from({length:15},(_,i)=>({str:`第${i}段。`,transform:[1,0,0,2,10+i*4,185-i*4],width:12,height:2}))
  const page=(i:number)=>({view:[0,100,300,200],getViewport:({scale}:{scale:number})=>({width:300*scale,height:100*scale,transform:[scale,0,0,-scale,0,200*scale]}),getTextContent:async()=>({items:samplePages[i]}),cleanup(){}})
  const host={ on:()=>({dispose(){}}), document:{onDidChange:(fn:EventFn)=>{fn({content:{kind:'bytes',bytes:new ArrayBuffer(3)}});return {dispose(){}}}},plugin:{on:()=>({dispose(){}}),request:(name:string)=>name==='progress.get'?progress.promise:name==='settings.read'?Promise.reject(Error('defaults')):Promise.resolve({})}}
  const pdf={GlobalWorkerOptions:{},Util:{transform:(a:number[],b:number[])=>[a[0],a[1],a[2],a[3],a[0]!*b[4]!+a[2]!*b[5]!+a[4]!,a[1]!*b[4]!+a[3]!*b[5]!+a[5]!]},getDocument:()=>({promise:Promise.resolve({numPages:2,getPage:async(n:number)=>page(n-1),destroy(){}})})}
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
  runInNewContext(bundle.outputFiles[0]!.text,{document:doc,window:{devicePixelRatio:1,addEventListener(){},getSelection:()=>null},orca:host,pdf,calls,setInstance:(p:any)=>{instance=p},Element,Node:Element,IntersectionObserver:class{observe(){} disconnect(){}},ResizeObserver:class{observe(){} disconnect(){}},requestAnimationFrame:()=>1,cancelAnimationFrame(){},setTimeout,clearTimeout,Uint8Array,ArrayBuffer,console})
  for(let i=0;i<5;i++)await tick()
  const buttons=()=>get('pages-stack').children.map(row=>row.children[0]!.children[0]!.children)
  return {get,doc,progress,calls,buttons,player:instance}
}

test('PDF paragraphs use page-local indices mapped to global queue; body and Space do not toggle',async()=>{
  const h=await harness();const buttons=h.buttons();assert.deepEqual(buttons.map(b=>b.length),[2,2]);assert.ok(Math.abs(parseFloat(buttons[0]![0]!.style.top)-20*(734/300))<0.01)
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
