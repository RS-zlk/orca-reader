import { applyI18nToDom, resolveLocale, t, translateExistingMessage, type Locale } from "../../shared/i18n.ts"
import { TextCMapReaderFactory } from '../../shared/pdf-cmaps.ts'
import { docKeyForPdfBytes } from '../../shared/doc-key.ts'
import '../../src/protocol.ts'
import * as pdfjsLib from 'pdfjs-dist'
import type { PDFDocumentProxy, PDFPageProxy, TextItem } from 'pdfjs-dist/types/src/display/api.js'
import { OrcaAudioPlayer } from '../../shared/audio-player.ts'
import { HEADPHONES, paragraphPositions, setParagraphButton } from '../../shared/paragraph-buttons.ts'
import { setupOptionsPopover } from '../../shared/options-popover.ts'
import { splitIntoSentences } from '../../src/text/splitter.ts'
import { DEFAULT_SETTINGS, type ReaderSettings, type TtsProviderId } from '../../src/tts/types.ts'
import type { PdfView } from '../../src/protocol.ts'
import { parsePdfView } from '../../src/pdf-view-store.ts'
import { extractSingleColumnChinesePage, normalizePdfStr, type PdfSentence, type PdfTextItemLike, type PdfCharSpanRef, type PdfParagraph } from './pdf-text.ts'

pdfjsLib.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.min.mjs'
const el = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const stack=el<HTMLDivElement>('pages-stack'), scrollArea=el<HTMLDivElement>('scroll-area'), notice=el<HTMLDivElement>('notice')
const pageInput=el<HTMLInputElement>('page'), filter=el<HTMLInputElement>('filter'), invert=el<HTMLInputElement>('invert'), autoScroll=el<HTMLInputElement>('scroll')
const speed=el<HTMLSelectElement>('speed'), provider=el<HTMLSelectElement>('provider'), popover=el<HTMLDivElement>('popover')
setupOptionsPopover(el<HTMLButtonElement>('options-toggle'), el<HTMLElement>('options-panel'))
let locale: Locale = resolveLocale("auto", orca.locale)
let pdf: PDFDocumentProxy | null=null, pages: Page[] = [], sentences: PdfSentence[] = [], docKey='', generation=0, zoom=1, selectionMode=false, selectedText='', selectedIndex=0
let observer: IntersectionObserver | null=null
let zoomMode: 'manual' | 'fit-width' | 'fit-page' = 'fit-width'
let zoomTimer: ReturnType<typeof setTimeout> | undefined, resizeTimer: ReturnType<typeof setTimeout> | undefined
let scrollFrame=0
let requestedBytes: Uint8Array | null = null, loadedBytes: Uint8Array | null = null
let viewReady=false, viewRevision=0, restoringView=false, viewDirty=false
let expectedScroll: {left:number;top:number} | null = null
const visibilityWaiters=new Set<()=>void>()
function wakeVisibilityWaiters(){for(const wake of visibilityWaiters)wake()}
function waitForLayout(revision:number):Promise<void> {
 if(revision!==generation || (!document.hidden && scrollArea.clientWidth>0 && scrollArea.clientHeight>0))return Promise.resolve()
 return new Promise(resolve=>{const wake=()=>{if(revision!==generation || (!document.hidden && scrollArea.clientWidth>0 && scrollArea.clientHeight>0)){visibilityWaiters.delete(wake);resolve()}};visibilityWaiters.add(wake)})
}
let viewTimer: ReturnType<typeof setTimeout> | undefined
let pendingView: {docKey:string; view:PdfView} | null = null
const clampRatio=(n:number)=>Math.max(0,Math.min(1,n))
function captureView(): PdfView | null {
 if(document.hidden || scrollArea.clientWidth<=0 || scrollArea.clientHeight<=0 || !pages.length)return null
 const area=scrollArea.getBoundingClientRect(), top=area.top+scrollArea.clientTop
 const p=pages.reduce<Page|undefined>((best,current)=>{
  const r=current.element.getBoundingClientRect(), d=top<r.top?r.top-top:top>r.bottom?top-r.bottom:0
  if(!best)return current
  const b=best.element.getBoundingClientRect(), bd=top<b.top?b.top-top:top>b.bottom?top-b.bottom:0
  return d<bd?current:best
 },undefined)
 if(!p)return null
 const rect=p.element.getBoundingClientRect(), maxX=scrollArea.scrollWidth-scrollArea.clientWidth
 if(!Number.isFinite(rect.height) || rect.height<=0 || !Number.isFinite(scrollArea.scrollTop) || !Number.isFinite(scrollArea.scrollLeft))return null
 return {zoomMode,zoom,viewPage:p.number,pageOffsetRatio:clampRatio((top-rect.top)/rect.height),scrollLeftRatio:maxX>0?clampRatio(scrollArea.scrollLeft/maxX):0}
}
function flushView() {
 clearTimeout(viewTimer);viewTimer=undefined
 const captured=viewReady && viewDirty?captureView():null
 if(captured && docKey)pendingView={docKey,view:captured}
 const snapshot=pendingView;pendingView=null;if(snapshot)viewDirty=false
 if(snapshot)void orca.plugin.request('pdf-view.save',snapshot).catch(()=>{})
}
function scheduleView() {
 viewDirty=true
 if(restoringView || (!viewReady && viewRevision===0))return
 const captured=captureView();if(!captured || !docKey)return
 pendingView={docKey,view:captured};clearTimeout(viewTimer)
 if(!viewReady)return
 viewTimer=setTimeout(()=>{const snapshot=pendingView;pendingView=null;viewTimer=undefined;if(snapshot){viewDirty=false;void orca.plugin.request('pdf-view.save',snapshot).catch(()=>{})}},250)
}
function sameBytes(a:Uint8Array|null,b:Uint8Array):boolean { if(!a || a.length!==b.length)return false; for(let i=0;i<a.length;i++)if(a[i]!==b[i])return false; return true }
const MAX_RENDERED_PAGES=10
let clock=0, noticeTimer: ReturnType<typeof setTimeout> | undefined
function showNotice(msg:string,isError=false) { clearTimeout(noticeTimer); notice.textContent=msg; if(msg) noticeTimer=setTimeout(()=>{notice.textContent=''},isError?6000:2500) }
function evictPages(protectedPage?:Page) {
  const active=sentences[player.getState().currentIndex]?.pageNumber
  const rendered=pages.filter(p=>p.rendered)
  while(rendered.length>MAX_RENDERED_PAGES) {
    const candidates=rendered.filter(p=>p.number!==active && !p.intersecting && p!==protectedPage).sort((a,b)=>a.used-b.used)
    const old=candidates[0]; if(!old)break
    old.rendered=false;old.element.replaceChildren();old.page.cleanup();rendered.splice(rendered.indexOf(old),1)
  }
}
interface Page { number:number; page:PDFPageProxy; items: PdfTextItemLike[]; element:HTMLDivElement; row:HTMLDivElement; gutter:HTMLDivElement; paragraphs: Array<{ para: PdfParagraph; start:number; end:number; button:HTMLButtonElement }>; rendered:boolean; renderedZoom:number; rendering:Promise<void>|null; intersecting:boolean; used:number }
function updateParagraphButtons(status:string,index:number) { for(const p of pages) for(const item of p.paragraphs) setParagraphButton(item.button,status,!selectionMode && index>=item.start && index<=item.end,locale) }
const report = (status: 'idle'|'loading'|'playing'|'paused', index:number,total:number) => { void orca.plugin.request('playback.report',{status,sourceTitle:'PDF',currentIndex:index,totalSentences:total,surface:'pdf-reader'}).catch(()=>{}) }
type IconStatus = 'idle'|'loading'|'playing'|'paused'
const ICON_PLAY=`<svg width="15" height="15" viewBox="0 0 15 15" fill="currentColor" aria-hidden="true"><path d="M4 2.9 a .7 .7 0 0 1 1.06 -.6 l 7.1 4.4 a .7 .7 0 0 1 0 1.2 l -7.1 4.4 A .7 .7 0 0 1 4 12.1 V2.9 Z"/></svg>`
const ICON_PAUSE=`<svg width="15" height="15" viewBox="0 0 15 15" fill="currentColor" aria-hidden="true"><rect x="3" y="2.5" width="3.4" height="10" rx="0.7"/><rect x="8.6" y="2.5" width="3.4" height="10" rx="0.7"/></svg>`
const ICON_LOADING=`<svg width="15" height="15" viewBox="0 0 15 15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="7.5" cy="7.5" r="5.1" stroke-dasharray="24 32"><animateTransform attributeName="transform" type="rotate" from="0 7.5 7.5" to="360 7.5 7.5" dur="0.8s" repeatCount="indefinite"/></circle></svg>`
function setPlayIcon(button:HTMLButtonElement,status:IconStatus) {
  const [icon,label]=status==='loading'?[ICON_LOADING,t(locale,'loading')]:status==='playing'?[ICON_PAUSE,t(locale,'pause')]:status==='paused'?[ICON_PLAY,t(locale,'resume')]:[ICON_PLAY,t(locale,'play')]
  button.innerHTML=icon
  button.title=label
  button.setAttribute('aria-label',label)
}
const player=new OrcaAudioPlayer((text,overrides,signal)=>orca.plugin.request('tts.synthesize',{
  text,
  ...(overrides?.provider ? { provider: overrides.provider } : {}),
  ...(overrides?.voice ? { voice: overrides.voice } : {}),
  ...(overrides?.model ? { model: overrides.model } : {}),
  ...(typeof overrides?.speed === 'number' ? { speed: overrides.speed } : {})
},signal ? { signal } : undefined),{
  onStateChange: ({status,currentIndex,total,error})=>{ updateParagraphButtons(status,currentIndex); el('status').dataset.status=status; setPlayIcon(el<HTMLButtonElement>('play'),status); el('counter').textContent=`${total ? currentIndex+1 : 0}/${total}`; if(error) showNotice(error,true); report(status,currentIndex,total) },
  onSentenceStart: (index)=>{ if(selectionMode) return; const sentence=sentences[index]; if(!sentence)return; pageInput.value=String(sentence.pageNumber); void showSentence(sentence,true); void orca.plugin.request('progress.save',{docKey,page:sentence.pageNumber,sentenceIndex:index}).catch(()=>{}) },
  onFinish: ()=>{ if(selectionMode){ selectionMode=false; player.load(sentences,selectedIndex) } }
})
let settingsSignature=''
function applySettings(settings:ReaderSettings) {
 const previousLocale=locale;locale=resolveLocale(settings.language,orca.locale);notice.textContent=translateExistingMessage(notice.textContent??'',previousLocale,locale);document.documentElement.lang=locale;applyI18nToDom(locale);const current=player.getState();setPlayIcon(el<HTMLButtonElement>('play'),current.status);updateParagraphButtons(current.status,current.currentIndex)
 provider.value=settings.provider; speed.value=String(settings.speed); filter.checked=settings.filterPdfHeaderFooter; if(current.speed!==settings.speed)player.setSpeed(settings.speed)
 const voice=settings.provider==='fish-audio'?settings.fishReferenceId:settings.provider==='edge-tts'?settings.edgeVoice:settings.provider==='openai-compat'?settings.openaiVoice:settings.macosVoice
 const model=settings.provider==='fish-audio'?settings.fishModel:settings.provider==='openai-compat'?settings.openaiModel:undefined
 const baseUrl=settings.provider==='fish-audio'?settings.fishBaseUrl:settings.provider==='openai-compat'?settings.openaiBaseUrl:undefined
 const signature=JSON.stringify([settings.provider,voice,model,baseUrl]);const changed=settingsSignature && signature!==settingsSignature;settingsSignature=signature
  const overrides={provider:settings.provider,voice,model,baseUrl};player.setProviderOverrides(overrides)
  void changed
}
function updateSettings(patch:Partial<ReaderSettings>) { void orca.plugin.request('settings.update',{patch}).catch(e=>{showNotice(String(e),true)}) }
function rebuildSentences(start=0) { sentences=[]; for(const p of pages) { const result=extractSingleColumnChinesePage(p.items,{pageNumber:p.number,pageHeight:p.page.view[3]!-p.page.view[1]!,pageBottom:p.page.view[1] ?? 0,filterHeaderFooter:filter.checked}); const base=sentences.length; for(const s of result.sentences)sentences.push({...s,id:sentences.length}); const track=document.createElement('div');track.className='or-pdf-track';p.gutter.replaceChildren(track); p.paragraphs=result.paragraphs.map(para=>{const button=document.createElement('button');button.type='button';button.className='or-paragraph-button';button.innerHTML=HEADPHONES;const first=base+para.firstSentenceIndex,last=base+para.lastSentenceIndex;button.addEventListener('click',event=>{event.stopPropagation();const state=player.getState();if(!selectionMode && state.currentIndex>=first && state.currentIndex<=last && state.status!=='idle')void player.toggle();else fullPlayback(first)});track.append(button);return {para,start:first,end:last,button}});layoutPage(p) } selectionMode=false; player.load(sentences,start) }
function layoutPage(p:Page) { const vp=p.page.getViewport({scale:zoom}); p.element.style.width=`${vp.width}px`;p.element.style.height=`${vp.height}px`;p.gutter.style.height=`${vp.height}px`;const leftEdges=p.paragraphs.map(({para})=>pdfjsLib.Util.transform(vp.transform,[1,0,0,1,para.minX,para.anchorY])[4]!).filter(Number.isFinite).sort((a,b)=>a-b);const bodyLeft=leftEdges[Math.floor((leftEdges.length-1)*0.2)] ?? 30;p.gutter.style.left=`${Math.max(0,Math.min(vp.width-30,bodyLeft-34))}px`;p.element.classList.toggle('is-inverted',invert.checked); for(const child of Array.from(p.element.children) as HTMLElement[]){child.style.transformOrigin='0 0';child.style.transform=`scale(${zoom/p.renderedZoom})`} const ordered=p.paragraphs.map(item=>({item,top:pdfjsLib.Util.transform(vp.transform,[1,0,0,1,item.para.anchorX,item.para.anchorY])[5]!-item.para.anchorHeight*zoom})).sort((a,b)=>a.top-b.top); const layout=paragraphPositions(ordered.map(x=>x.top),vp.height);p.gutter.classList.toggle('is-scrollable',layout.trackHeight>vp.height);ordered.forEach((x,i)=>{x.item.button.style.top=`${layout.positions[i]}px`}) }
async function renderPage(p:Page) {
 p.used=++clock; if(p.rendered && p.renderedZoom===zoom)return; if(p.rendering){await p.rendering; if(!p.rendered || p.renderedZoom!==zoom)return renderPage(p); return}
 const revision=generation; const currentZoom=zoom
 p.rendering=(async()=>{ const viewport=p.page.getViewport({scale:currentZoom}); const canvas=document.createElement('canvas');canvas.className='or-pdf-canvas'; const ratio=window.devicePixelRatio||1;canvas.width=Math.ceil(viewport.width*ratio);canvas.height=Math.ceil(viewport.height*ratio);canvas.style.width=`${viewport.width}px`;canvas.style.height=`${viewport.height}px`
 const ctx=canvas.getContext('2d');if(!ctx)throw new Error(t(locale,'pdfCanvasError'))
 await p.page.render({canvasContext:ctx,viewport,transform:[ratio,0,0,ratio,0,0]}).promise
 if(revision!==generation || currentZoom!==zoom)return
 const highlights=document.createElement('div'); highlights.className='or-pdf-highlight-layer';const layer=document.createElement('div');layer.className='or-pdf-text-layer'
 for(let i=0;i<p.items.length;i++){const item=p.items[i];if(!item || typeof item.str!=='string'||!item.str)continue; const tx=pdfjsLib.Util.transform(viewport.transform,item.transform);const height=Math.hypot(tx[2],tx[3]);const angle=Math.atan2(tx[1],tx[0]);const span=document.createElement('span');span.dataset.itemIndex=String(i);span.textContent=item.str;span.style.left=`${tx[4]}px`;span.style.top=`${tx[5]-height}px`;span.style.fontSize=`${height}px`;span.style.transform=`rotate(${angle}rad)`;layer.append(span) }
 for(const child of [highlights,layer]){child.style.width=`${viewport.width}px`;child.style.height=`${viewport.height}px`;child.style.right='auto';child.style.bottom='auto'}
 p.element.replaceChildren(canvas,highlights,layer);p.rendered=true;p.renderedZoom=currentZoom;p.used=++clock;evictPages(p)
 // Width measurements require a connected layer.
 for(const span of Array.from(layer.querySelectorAll<HTMLSpanElement>('span'))) {const item=p.items[Number(span.dataset.itemIndex)]!;const width=span.getBoundingClientRect().width;if(width && item.width)span.style.transform+=` scaleX(${item.width*currentZoom/width})`}
 })().finally(()=>{p.rendering=null});return p.rendering
}
function draw(pageNumber:number,refs:PdfCharSpanRef[],className:string) { for(const p of pages) p.element.querySelectorAll(`.${className}`).forEach(e=>e.remove());const p=pages[pageNumber-1];if(!p)return;const layer=p.element.querySelector<HTMLDivElement>('.or-pdf-highlight-layer');if(!layer)return;const base=layer.getBoundingClientRect(), scale=zoom/p.renderedZoom;for(const ref of refs){const span=p.element.querySelector<HTMLSpanElement>(`[data-item-index="${ref.itemIndex}"]`);const node=span?.firstChild;if(!node || node.nodeType!==Node.TEXT_NODE)continue;const range=document.createRange();range.setStart(node,Math.min(ref.startInItem,node.textContent?.length??0));range.setEnd(node,Math.min(ref.endInItem,node.textContent?.length??0));for(const rect of Array.from(range.getClientRects())){const box=document.createElement('div');box.className=className;Object.assign(box.style,{left:`${(rect.left-base.left)/scale}px`,top:`${(rect.top-base.top)/scale}px`,width:`${rect.width/scale}px`,height:`${rect.height/scale}px`});layer.append(box)}} }
async function showSentence(sentence:PdfSentence,shouldScroll:boolean) {const p=pages[sentence.pageNumber-1];if(!p)return;await renderPage(p);if(sentences[player.getState().currentIndex]!==sentence || selectionMode)return;draw(sentence.pageNumber,sentence.spans,'or-pdf-sentence-box');if(shouldScroll && autoScroll.checked)(p.element.querySelector('.or-pdf-sentence-box')??p.element).scrollIntoView({behavior:'smooth',block:'center',inline:'nearest'})}
function fullPlayback(index:number) { if(!sentences.length)return; if(selectionMode){selectionMode=false;player.load(sentences,index)} void player.jumpTo(index,true) }
function indexFor(node:Node|null, offset=0):number {const element=node instanceof Element?node:node?.parentElement;const span=element?.closest<HTMLElement>('[data-item-index]');const page=span?.closest<HTMLElement>('[data-page]');if(!span||!page)return -1;const item=Number(span.dataset.itemIndex), num=Number(page.dataset.page);const idx=sentences.findIndex(s=>s.pageNumber===num&&s.spans.some(r=>r.itemIndex===item&&offset>=r.startInItem&&offset<r.endInItem));return idx>=0?idx:sentences.findIndex(s=>s.pageNumber===num&&s.spans.some(r=>r.itemIndex===item)) }
async function load(bytes:ArrayBuffer) { flushView();const revision=++generation;wakeVisibilityWaiters();viewReady=false;viewRevision=0;restoringView=false;viewDirty=false;expectedScroll=null;selectionMode=false;pageInput.value='1';player.stop();observer?.disconnect();pages=[];sentences=[];stack.replaceChildren();stack.style.visibility='hidden';showNotice(t(locale,'pdfLoading')); const data=new Uint8Array(bytes.slice(0));docKey=docKeyForPdfBytes(data);const currentKey=docKey;zoomMode='fit-width';zoom=1;let viewSettled=false, settledView:PdfView|null=null;const viewPromise=orca.plugin.request('pdf-view.get',{docKey:currentKey}).catch(()=>null);void viewPromise.then(r=>{viewSettled=true;settledView=parsePdfView(r?.view)});const progressPromise=orca.plugin.request('progress.get',{docKey:currentKey}).catch(()=>null);const observePages=()=>{if(!observer)return;for(const p of pages)observer.observe(p.element)};const revealStack=()=>{if(revision===generation)stack.style.visibility=''};try {const loaded=await pdfjsLib.getDocument({data,isEvalSupported:false,cMapUrl:'./vendor/cmaps/',cMapPacked:true,CMapReaderFactory:TextCMapReaderFactory,useWorkerFetch:false}).promise;if(revision!==generation){void loaded.destroy();return} const prev=pdf;pdf=loaded;void prev?.destroy();el('pages').textContent=String(loaded.numPages);pageInput.max=String(loaded.numPages);observer=new IntersectionObserver(entries=>{for(const entry of entries){const p=pages[Number((entry.target as HTMLElement).dataset.page)-1];if(!p)continue;p.intersecting=entry.isIntersecting;if(entry.isIntersecting)void renderPage(p).catch(e=>showNotice(String(e),true))}evictPages()},{root:scrollArea,rootMargin:'800px'});
 for(let n=1;n<=loaded.numPages;n++){const page=await loaded.getPage(n);const content=await page.getTextContent();if(revision!==generation)return;const element=document.createElement('div');element.className='or-pdf-page';element.dataset.page=String(n);const items=content.items.map(item=>'str' in item ? item as TextItem : ({str:'',transform:[1,0,0,1,0,0],width:0,height:0}));const row=document.createElement('div');row.className='or-pdf-page-row';const gutter=document.createElement('div');gutter.className='or-pdf-gutter';row.append(gutter,element);const p:Page={number:n,page,items,element,row,gutter,paragraphs:[],rendered:false,renderedZoom:zoom,rendering:null,intersecting:false,used:0};pages.push(p);layoutPage(p);stack.append(row)}
 const applySavedView=async(view:PdfView,canRestore:()=>boolean)=>{
  restoringView=true
  try{
   const target=pages[Math.min(pages.length,view.viewPage)-1]
   applyZoom(view.zoomMode==='manual'?view.zoom:computeFitZoom(view.zoomMode,target),{mode:view.zoomMode,internal:true,skipRender:true})
   if(target){await waitForLayout(revision);if(canRestore() && !document.hidden && scrollArea.clientWidth>0 && scrollArea.clientHeight>0){const area=scrollArea.getBoundingClientRect(), rect=target.element.getBoundingClientRect();scrollArea.scrollTop+=rect.top+view.pageOffsetRatio*rect.height-(area.top+scrollArea.clientTop);scrollArea.scrollLeft=view.scrollLeftRatio*Math.max(0,scrollArea.scrollWidth-scrollArea.clientWidth);expectedScroll={left:scrollArea.scrollLeft,top:scrollArea.scrollTop};pageInput.value=String(target.number)}await renderPage(target)}
  }finally{if(revision===generation)restoringView=false}
 }
 rebuildSentences();loadedBytes=requestedBytes?.slice()??null;showNotice(sentences.length?'':t(locale,'pdfEmpty'));const interactionVersion=player.getInteractionVersion(), initialViewRevision=0
 const canRestore=()=>revision===generation && viewRevision===initialViewRevision && player.getInteractionVersion()===interactionVersion && !selectionMode && player.getState().status==='idle'
 let view:PdfView|null
 if(viewSettled && settledView){
  view=settledView
  await waitForLayout(revision);if(revision!==generation)return
  if(canRestore() && !document.hidden && scrollArea.clientWidth>0 && scrollArea.clientHeight>0)await applySavedView(view,canRestore)
  if(revision!==generation)return
  observePages();revealStack()
 }else{
  if(pages.length && viewRevision===0 && !document.hidden && scrollArea.clientWidth>0 && scrollArea.clientHeight>0)applyZoom(computeFitZoom('fit-width'),{mode:'fit-width',debounceRenderMs:0,internal:true});
  observePages();revealStack()
  const viewResult=await viewPromise;if(revision!==generation)return
  view=parsePdfView(viewResult?.view)
  await waitForLayout(revision);if(revision!==generation)return
  if(!view && canRestore() && zoomMode==='fit-width')applyZoom(computeFitZoom('fit-width'),{mode:'fit-width',debounceRenderMs:0,internal:true})
  if(view && canRestore() && !document.hidden && scrollArea.clientWidth>0 && scrollArea.clientHeight>0)await applySavedView(view,canRestore)
 }
 if(revision!==generation)return
 viewReady=true;if(viewRevision!==initialViewRevision)scheduleView()
 const result=await progressPromise;if(!canRestore())return
 if(result?.progress && sentences.length){const index=Math.max(0,Math.min(sentences.length-1,result.progress.sentenceIndex));await player.jumpTo(index,false);if(revision!==generation || viewRevision!==initialViewRevision)return;const progressVersion=player.getInteractionVersion();if(!view){const target=pages[(result.progress.page??sentences[index]!.pageNumber)-1];if(target){await renderPage(target);if(revision===generation && viewRevision===initialViewRevision && player.getInteractionVersion()===progressVersion)target.element.scrollIntoView({block:'center'})}}showNotice(t(locale,'pdfRestored'))}
 }catch(e){if(revision===generation){requestedBytes=null;loadedBytes=null;revealStack();showNotice(t(locale,'pdfFailed',{error:String(e)}),true)}}}
void orca.plugin.request('locale.report',{locale:orca.locale || (typeof navigator !== 'undefined' ? navigator.language : '')}).catch(()=>{})
const disposables=[orca.on('theme',({colorScheme})=>{document.documentElement.classList.toggle('dark',colorScheme==='dark');document.documentElement.classList.toggle('light',colorScheme==='light')})]
const documentDisposable=orca.document?.onDidChange(doc=>{if(doc.content.kind!=='bytes')return;const bytes=new Uint8Array(doc.content.bytes);if(sameBytes(requestedBytes,bytes) || (!requestedBytes && sameBytes(loadedBytes,bytes)))return;requestedBytes=bytes.slice();void load(doc.content.bytes)});if(documentDisposable)disposables.push(documentDisposable)
void orca.plugin.request('settings.read',{}).then(({settings})=>{const old=filter.checked;applySettings(settings);if(old!==filter.checked && pages.length)rebuildSentences(player.getState().currentIndex)}).catch(()=>{applySettings(DEFAULT_SETTINGS)})
disposables.push(orca.plugin.on('settings.changed',({settings})=>{const old=filter.checked;applySettings(settings);if(old!==filter.checked)rebuildSentences(player.getState().currentIndex)}))
disposables.push(orca.plugin.on('transport.command',({action})=>{if(action==='toggle')void player.toggle();else transport(action)}))
function transport(action:'stop'|'next'|'prev') { if(selectionMode){selectionMode=false;player.load(sentences,selectedIndex)} if(action==='stop')player.stop();else if(action==='next')void player.next();else void player.prev() }
el('play').onclick=()=>void player.toggle();el('stop').onclick=()=>transport('stop');el('prev').onclick=()=>transport('prev');el('next').onclick=()=>transport('next')
speed.onchange=()=>{const value=Number(speed.value);player.setSpeed(value);updateSettings({speed:value})};provider.onchange=()=>{const value=provider.value as TtsProviderId;player.setProviderOverrides({provider:value});updateSettings({provider:value})}
filter.onchange=()=>{rebuildSentences(player.getState().currentIndex);updateSettings({filterPdfHeaderFooter:filter.checked})};invert.onchange=()=>pages.forEach(layoutPage)
function visiblePage():Page|undefined {
 const rect=scrollArea.getBoundingClientRect(), target=rect.top+scrollArea.clientHeight/3
 return pages.reduce<Page|undefined>((best,p)=>{const r=p.element.getBoundingClientRect();const distance=target<r.top?r.top-target:target>r.bottom?target-r.bottom:0;if(!best)return p;const br=best.element.getBoundingClientRect();const bestDistance=target<br.top?br.top-target:target>br.bottom?target-br.bottom:0;return distance<bestDistance?p:best},undefined)
}
function computeFitZoom(mode:'fit-width'|'fit-page',target?:Page):number {
 const p=target??visiblePage()??pages[0];if(!p)return zoom
 const vp=p.page.getViewport({scale:1}), availW=Math.max(240,scrollArea.clientWidth-66), availH=Math.max(240,scrollArea.clientHeight-36)
 return Math.max(.5,Math.min(3,mode==='fit-width'?availW/vp.width:Math.min(availW/vp.width,availH/vp.height)))
}
function applyZoom(nextZoom:number,options:{mode?:'manual'|'fit-width'|'fit-page';debounceRenderMs?:number;anchorClientX?:number;anchorClientY?:number;internal?:boolean;skipRender?:boolean}={}) {
 if(!options.internal)viewRevision++
 const rect=scrollArea.getBoundingClientRect(), x=(options.anchorClientX??rect.left+scrollArea.clientWidth/2)-rect.left-scrollArea.clientLeft, y=(options.anchorClientY??rect.top+scrollArea.clientHeight/2)-rect.top-scrollArea.clientTop
 // Anchor to a page rather than the whole stack, whose fixed gaps do not scale.
 const anchor=pages.find(p=>{const r=p.element.getBoundingClientRect();return rect.top+scrollArea.clientTop+y>=r.top && rect.top+scrollArea.clientTop+y<=r.bottom})??visiblePage()
 const oldRect=anchor?.element.getBoundingClientRect(), ratioX=oldRect?(rect.left+scrollArea.clientLeft+x-oldRect.left)/oldRect.width:0, ratioY=oldRect?(rect.top+scrollArea.clientTop+y-oldRect.top)/oldRect.height:0
 const oldZoom=zoom;zoom=Math.max(.5,Math.min(3,nextZoom));zoomMode=options.mode??'manual'
 el('zoom').textContent=`${Math.round(zoom*100)}%`;el('fit-width').setAttribute('aria-pressed',String(zoomMode==='fit-width'));el('fit-page').setAttribute('aria-pressed',String(zoomMode==='fit-page'))
 for(const p of pages)layoutPage(p)
 if(anchor && oldRect){const newRect=anchor.element.getBoundingClientRect();scrollArea.scrollLeft+=newRect.left+ratioX*newRect.width-(rect.left+scrollArea.clientLeft+x);scrollArea.scrollTop+=newRect.top+ratioY*newRect.height-(rect.top+scrollArea.clientTop+y)}
 expectedScroll={left:scrollArea.scrollLeft,top:scrollArea.scrollTop}
 if(!options.internal)scheduleView()
 clearTimeout(zoomTimer)
 if(options.skipRender || (oldZoom===zoom && pages.every(p=>!p.rendered || p.renderedZoom===zoom)))return
 const rerender=()=>{zoomTimer=undefined;const area=scrollArea.getBoundingClientRect();for(const p of pages){const r=p.element.getBoundingClientRect();if(r.bottom<area.top-800||r.top>area.bottom+800)continue;void renderPage(p).then(()=>{const active=selectionMode?undefined:sentences[player.getState().currentIndex];if(active?.pageNumber===p.number)draw(p.number,active.spans,'or-pdf-sentence-box')}).catch(e=>showNotice(String(e),true))}}
 if(options.debounceRenderMs===0)rerender();else zoomTimer=setTimeout(rerender,options.debounceRenderMs??0)
}
el('zoom-in').onclick=()=>applyZoom(zoom+.25,{mode:'manual',debounceRenderMs:0});el('zoom-out').onclick=()=>applyZoom(zoom-.25,{mode:'manual',debounceRenderMs:0})
el('zoom').onclick=()=>applyZoom(1,{mode:'manual',debounceRenderMs:0})
el('fit-width').onclick=()=>applyZoom(computeFitZoom('fit-width'),{mode:'fit-width',debounceRenderMs:0});el('fit-page').onclick=()=>applyZoom(computeFitZoom('fit-page'),{mode:'fit-page',debounceRenderMs:0})
scrollArea.addEventListener('wheel',event=>{if(!event.ctrlKey&&!event.metaKey)return;event.preventDefault();const clampedDelta=Math.max(-60,Math.min(60,event.deltaY));const factor=Math.exp(-clampedDelta*.01);applyZoom(zoom*factor,{mode:'manual',debounceRenderMs:120,anchorClientX:event.clientX,anchorClientY:event.clientY})},{passive:false})
scrollArea.addEventListener('scroll',()=>{const expected=expectedScroll && Math.abs(expectedScroll.left-scrollArea.scrollLeft)<1 && Math.abs(expectedScroll.top-scrollArea.scrollTop)<1;expectedScroll=null;if(!expected && !document.hidden && scrollArea.clientWidth>0 && scrollArea.clientHeight>0){viewRevision++;scheduleView()}if(scrollFrame)return;scrollFrame=requestAnimationFrame(()=>{scrollFrame=0;if(player.getState().status==='playing'||document.activeElement===pageInput)return;const p=visiblePage();if(p)pageInput.value=String(p.number)})},{passive:true})
let lastWidth=scrollArea.clientWidth,lastHeight=scrollArea.clientHeight
const resizeObserver=new ResizeObserver(()=>{const width=scrollArea.clientWidth,height=scrollArea.clientHeight;if(document.hidden || width<=0 || height<=0){clearTimeout(resizeTimer);return}wakeVisibilityWaiters();if(Math.abs(width-lastWidth)<=4&&Math.abs(height-lastHeight)<=4)return;lastWidth=width;lastHeight=height;clearTimeout(resizeTimer);if(zoomMode!=='manual')resizeTimer=setTimeout(()=>{if(!document.hidden && scrollArea.clientWidth>0 && scrollArea.clientHeight>0 && zoomMode!=='manual')applyZoom(computeFitZoom(zoomMode),{mode:zoomMode,debounceRenderMs:120,internal:true})},150)})
resizeObserver.observe(scrollArea)
pageInput.onchange=()=>{viewRevision++;const n=Math.max(1,Math.min(pages.length,Number(pageInput.value)||1));pageInput.value=String(n);const p=pages[n-1];if(p){void renderPage(p);p.element.scrollIntoView({behavior:'smooth',block:'start'})}}
document.addEventListener('keydown',event=>{const tag=(event.target as HTMLElement|null)?.tagName;if(tag==='INPUT'||tag==='SELECT'||tag==='TEXTAREA'||(event.target as HTMLElement|null)?.isContentEditable||(event.target as Element|null)?.closest?.('button, a'))return;if((event.metaKey||event.ctrlKey)&&!event.altKey){if(event.key==='+'||event.key==='='||event.code==='Equal'||event.code==='NumpadAdd'){event.preventDefault();applyZoom(zoom*1.15,{mode:'manual',debounceRenderMs:0})}else if(event.key==='-'||event.code==='Minus'||event.code==='NumpadSubtract'){event.preventDefault();applyZoom(zoom/1.15,{mode:'manual',debounceRenderMs:0})}else if(event.key==='0'||event.code==='Digit0'||event.code==='Numpad0'){event.preventDefault();applyZoom(computeFitZoom('fit-width'),{mode:'fit-width',debounceRenderMs:0})}return}if(event.metaKey||event.ctrlKey||event.altKey)return;if(event.code==='Space'||event.key===' '){event.preventDefault();void player.toggle()}else if(event.key==='ArrowLeft'){event.preventDefault();transport('prev')}else if(event.key==='ArrowRight'){event.preventDefault();transport('next')}else if(event.key==='Escape'){if(!popover.hidden){popover.hidden=true}else{transport('stop')}}else if(event.key==='+'||event.key==='='){event.preventDefault();applyZoom(zoom+.25,{mode:'manual',debounceRenderMs:0})}else if(event.key==='-'){event.preventDefault();applyZoom(zoom-.25,{mode:'manual',debounceRenderMs:0})}})
document.addEventListener('mouseup',()=>{setTimeout(()=>{const sel=window.getSelection();const text=sel?.toString().trim()??'';if(!sel||!text||!sel.rangeCount){popover.hidden=true;return}const range=sel.getRangeAt(0);const index=indexFor(range.startContainer,range.startOffset);if(index<0){popover.hidden=true;return}selectedText=text;selectedIndex=index;const rect=range.getBoundingClientRect();popover.hidden=false;const popW=popover.offsetWidth,popH=popover.offsetHeight;popover.style.left=`${Math.max(8,Math.min(rect.left,window.innerWidth-popW-8))}px`;popover.style.top=`${rect.top<popH+12?rect.bottom+8:rect.top-popH-8}px`},0)})
popover.addEventListener('mousedown',event=>event.preventDefault());el('selection-play').onclick=()=>{selectionMode=true;player.load(splitIntoSentences(normalizePdfStr(selectedText)));popover.hidden=true;window.getSelection()?.removeAllRanges();void player.play()};el('selection-from').onclick=()=>{popover.hidden=true;window.getSelection()?.removeAllRanges();fullPlayback(selectedIndex)}
document.addEventListener('visibilitychange',()=>{if(document.hidden)flushView();else wakeVisibilityWaiters()})
window.addEventListener('pagehide',flushView)
window.addEventListener('beforeunload',()=>{flushView();player.dispose();observer?.disconnect();resizeObserver.disconnect();clearTimeout(zoomTimer);clearTimeout(resizeTimer);cancelAnimationFrame(scrollFrame);for(const disposable of disposables)disposable.dispose();clearTimeout(noticeTimer);void pdf?.destroy()})
