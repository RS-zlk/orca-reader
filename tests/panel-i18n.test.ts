import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import { build } from 'esbuild'
import { DEFAULT_SETTINGS } from '../src/tts/types.ts'

class Element {
  children: Element[] = []; dataset: Record<string,string> = {}; attrs: Record<string,string> = {}; listeners = new Map<string, Function[]>()
  style: Record<string,string> = {}; className = ''; textContent = ''; value: string | number = ''; max = 1; open = false; checked = false; hidden = false; disabled = false; title = ''; tabIndex = 0
  files: Array<{ name: string; arrayBuffer(): Promise<ArrayBuffer> }> = []
  classList = { toggle() {}, add() {}, remove() {} }
  private html = ''
  get innerHTML() { return this.html }
  set innerHTML(value: string) { this.html = value; this.children = [] }
  get options() { return this.children }
  addEventListener(name: string, fn: Function) { this.listeners.set(name, [...(this.listeners.get(name) ?? []), fn]) }
  dispatch(name: string, event: Record<string, unknown> = {}) { for (const fn of this.listeners.get(name) ?? []) fn({ target: this, preventDefault() {}, stopPropagation() {}, ...event }) }
  appendChild(child: Element) { if (child.className === 'fragment') this.children.push(...child.children); else this.children.push(child); return child }
  setAttribute(name: string, value: string) { this.attrs[name] = value }
  querySelector(selector: string) { return selector === '.or-empty' ? this.children.find(item => item.className === 'or-empty') ?? null : null }
  querySelectorAll(_selector: string): Element[] { return [] }
  scrollIntoView() {} focus() {} click() { this.dispatch('click') }
}

test('panel language events preserve input and playback while translating counters and controls', async () => {
  const elements = new Map<string, Element>()
  const get = (id: string) => { if (!elements.has(id)) elements.set(id, new Element()); return elements.get(id)! }
  const document = new Element() as Element & Record<string, unknown>
  document.documentElement = new Element()
  document.getElementById = get
  document.createElement = () => new Element()
  document.createDocumentFragment = () => { const e = new Element(); e.className = 'fragment'; return e }
  const tabs = ['docs','text','agent','settings'].map(id => { const tab=get(`tab-${id}`); tab.dataset.tab=id; tab.focus=()=>{document.activeElement=tab}; return tab })
  const details = ['fish-audio','edge-tts','openai-compat','macos-say'].map(id => { const item=new Element(); item.dataset.providerCard=id; return item })
  document.querySelectorAll = (selector: string) => selector === '.or-tab[data-tab]' ? tabs : selector === '[data-provider-card]' ? details : []
  const events = new Map<string, Function>()
  const settings = { ...DEFAULT_SETTINGS, language: 'zh-CN' }
  const host = { locale: 'zh-CN', on: () => ({dispose(){}}), plugin: {
    on: (name: string, fn: Function) => { events.set(name,fn); return {dispose(){}} },
    request: async (name: string) => name === 'settings.read' ? {settings} : name === 'files.listDocs' ? {workspaceName:null,files:[]} : name === 'agent.listReplies' ? {replies:[]} : name === 'cache.stats' ? {entries:0,totalBytes:0,maxBytes:100} : name === 'tts.voices' ? {voices:[]} : {ok:true}
  } }
  let player: any
  const bundle = await build({ entryPoints: ['panel/panel.ts'], bundle:true, write:false, platform:'browser', format:'iife', plugins:[{name:'fake',setup(builder){
    builder.onResolve({filter:/^pdfjs-dist$/},()=>({path:'pdf',namespace:'fake'}))
    builder.onLoad({filter:/^pdf$/,namespace:'fake'},()=>({loader:'js',contents:'export const GlobalWorkerOptions={}; export function getDocument(){throw Error("not used")}'}))
    builder.onResolve({filter:/shared\/audio-player\.ts$/},()=>({path:'player',namespace:'fake'}))
    builder.onLoad({filter:/^player$/,namespace:'fake'},()=>({loader:'js',contents:`export class OrcaAudioPlayer {
      constructor(_s,cb){this.cb=cb;this.sentences=[];this.status='idle';this.index=0;setPlayer(this)}
      emit(){this.cb.onStateChange({status:this.status,currentIndex:this.index,total:this.sentences.length})}
      load(s,i){this.sentences=s;this.index=i;this.status='idle';this.emit()} play(){this.status='playing';this.emit();return Promise.resolve()}
      getState(){return {status:this.status,currentIndex:this.index,total:this.sentences.length}} setSpeed(){} setProviderOverrides(){} updateSentenceText(i,text){if(this.sentences[i])this.sentences[i].text=text} stop(){} toggle(){} next(){} prev(){} dispose(){}
    }`}))
  }}] })
  runInNewContext(bundle.outputFiles[0]!.text, { document, orca:host, window:{addEventListener(){},setTimeout:()=>1,clearTimeout(){}}, setPlayer:(p:unknown)=>{player=p}, setTimeout,clearTimeout, TextDecoder, console })
  await new Promise(resolve=>setImmediate(resolve))
  assert.deepEqual(details.map(item=>item.open),[true,false,false,false])
  assert.equal(get('reading-progress').max,1)
  assert.equal(get('reading-progress').value,0)
  assert.match(get('reading-progress').attrs['aria-valuetext']!,/0 \/ 0/)
  tabs[1]!.dispatch('keydown',{key:'ArrowRight'})
  assert.equal(document.activeElement,tabs[2])
  assert.equal(tabs[2]!.attrs['aria-selected'],'true')
  assert.equal(tabs[1]!.tabIndex,-1)
  tabs[2]!.dispatch('keydown',{key:'End'})
  assert.equal(document.activeElement,tabs[3])
  details[1]!.open=true
  get('setting-provider').value='openai-compat'
  get('setting-provider').dispatch('change')
  assert.equal(details[1]!.open,true)
  assert.equal(details[2]!.open,true)
  assert.match(get('sentence-list').querySelector('.or-empty')!.textContent,/暂无朗读内容/)
  events.get('settings.changed')!({settings:{...settings,language:'en'}})
  assert.match(get('sentence-list').querySelector('.or-empty')!.textContent,/Nothing to read yet/)
  const input=get('custom-text-input'); input.value='Hello. Another sentence.'
  get('btn-read-text').dispatch('click')
  const sentences=player.sentences
  assert.equal(player.status,'playing')
  assert.equal(get('playback-status').textContent,'Playing')
  assert.equal(get('reading-progress').max,2)
  assert.equal(get('reading-progress').value,1)
  get('setting-fish-key').value='not-a-real-key-unsaved'
  document.activeElement = get('setting-fish-key')
  get('settings-form').dispatch('input', {target:get('setting-fish-key')})
  events.get('settings.changed')!({settings:{...settings,language:'zh-CN'}})
  assert.equal(input.value,'Hello. Another sentence.')
  assert.equal(get('setting-fish-key').value,'not-a-real-key-unsaved')
  assert.equal(document.activeElement,get('setting-fish-key'))
  assert.equal(player.sentences,sentences)
  assert.equal(player.status,'playing')
  assert.equal(get('playback-status').textContent,'播放中')
  assert.equal(details[1]!.open,true)
  assert.equal(get('btn-toggle').attrs['aria-label'],'暂停')
  assert.match(get('queue-count').textContent,/句/)
  events.get('settings.changed')!({settings:{...settings,language:'en'}})
  assert.equal(get('btn-toggle').attrs['aria-label'],'Pause')
  assert.match(get('queue-count').textContent,/sentences/)
  assert.equal(get('source-title').textContent,'Selected text')
  player.cb.onStateChange({status:'playing',currentIndex:0,total:sentences.length,error:'Add a Fish Audio API key in Settings, or choose Edge TTS or macOS voice without a key.'})
  assert.match(get('toast-message').textContent,/Speech synthesis failed/)
  events.get('settings.changed')!({settings:{...settings,language:'zh-CN'}})
  assert.match(get('toast-message').textContent,/请先在设置中填写 Fish Audio API Key/)
  const body='（此处省略一段代码）\n\n```\nprint(1)\n```'
  events.get('reader.speakText')!({text:body,title:'中文用户标题',source:'agent',autoPlay:true})
  assert.equal(player.sentences[0].text,'（此处省略一段代码）')
  assert.equal(player.sentences[1].text,'（此处省略一段代码）')
  events.get('settings.changed')!({settings:{...settings,language:'en'}})
  assert.equal(player.sentences[0].text,'（此处省略一段代码）')
  assert.equal(player.sentences[1].text,'(Code block omitted)')
  assert.equal(get('source-title').textContent,'中文用户标题')
  events.get('settings.changed')!({settings:{...settings,language:'zh-CN'}})
  assert.equal(player.sentences[1].text,'（此处省略一段代码）')
  const encoded = new TextEncoder().encode(body)
  get('doc-file-input').files=[{name:'中文文件.md',arrayBuffer:async()=>encoded.buffer}]
  get('doc-file-input').dispatch('change')
  await new Promise(resolve=>setImmediate(resolve)); await new Promise(resolve=>setImmediate(resolve))
  assert.equal(player.sentences[0].text,'（此处省略一段代码）')
  events.get('settings.changed')!({settings:{...settings,language:'en'}})
  assert.equal(player.sentences[0].text,'（此处省略一段代码）')
  assert.equal(player.sentences[1].text,'(Code block omitted)')
  assert.equal(get('source-title').textContent,'中文文件.md')
})
