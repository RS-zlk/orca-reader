import { test } from 'node:test'
import assert from 'node:assert/strict'
import { runInNewContext } from 'node:vm'
import { build } from 'esbuild'
import { DEFAULT_SETTINGS } from '../src/tts/types.ts'

type Listener = (event: any) => void
class FakeElement {
  static ELEMENT_NODE = 1
  nodeType = 1
  parentElement: FakeElement | null = null
  listeners = new Map<string, Listener[]>()
  children: FakeElement[] = []
  dataset: Record<string, string> = {}
  attrs: Record<string, string> = {}
  style: Record<string, string> = {}
  classes = new Set<string>()
  classList = {
    toggle: (name: string, force?: boolean) => {
      const enabled = force ?? !this.classes.has(name)
      if (enabled) this.classes.add(name); else this.classes.delete(name)
      return enabled
    },
    add: (name: string) => { this.classes.add(name) },
    remove: (name: string) => { this.classes.delete(name) }
  }
  tagName = 'DIV'
  className = ''
  src = ''
  alt = ''
  textContent = ''
  value = ''
  title = ''
  hidden = false
  checked = false
  offsetWidth = 20
  offsetHeight = 10
  addEventListener(name: string, listener: Listener): void {
    this.listeners.set(name, [...(this.listeners.get(name) ?? []), listener])
  }
  dispatch(name: string, event: any = {}): void {
    for (const listener of this.listeners.get(name) ?? []) listener(event)
  }
  appendChild(child: FakeElement): FakeElement { child.parentElement = this; this.children.push(child); return child }
  replaceChildren(...children: FakeElement[]): void { this.children = children }
  contains(): boolean { return true }
  setAttribute(name: string, value: string): void { this.attrs[name] = value }
  scrollIntoView(): void {}
  closest(selector: string): FakeElement | null {
    if (selector === '.or-sentence' && this.className.split(/\s+/).includes('or-sentence')) return this
    return this.parentElement?.closest(selector) ?? null
  }
}

async function editorHarness(progressRequest?: Promise<{ progress: { sentenceIndex: number } }>, imageRequest?: (input: any) => Promise<any>, initialStorage?: Record<string, unknown>) {
  const events = new FakeElement()
  const elements = new Map<string, FakeElement>()
  const get = (id: string): FakeElement => {
    if (!elements.has(id)) elements.set(id, new FakeElement())
    return elements.get(id)!
  }
  const root = new FakeElement()
  const selection = {
    isCollapsed: false, rangeCount: 1,
    toString: () => '选中文字。',
    getRangeAt: () => ({
      commonAncestorContainer: get('or-article'), startContainer: get('or-article'),
      getBoundingClientRect: () => ({ width: 80, height: 15, left: 100, top: 100, bottom: 115 })
    }),
    removeAllRanges: () => {}
  }
  const document = Object.assign(events, {
    documentElement: root, getElementById: get,
    createElement: (name: string) => Object.assign(new FakeElement(), { tagName: name.toUpperCase() }), createTextNode: () => new FakeElement()
  })
  const calls: Array<{ action: string; index?: number; texts?: string[] }> = []
  let theme: ((value: { colorScheme: 'light' | 'dark' }) => void) | undefined
  let player: any
  let removedRanges = 0
  const revoked: string[] = []
  selection.removeAllRanges = () => { removedRanges++ }
  let documentChange: ((value: { content: { kind: 'text'; text: string } }) => void) | undefined
  const pluginEvents = new Map<string, Function>()
  const storageData = new Map<string, unknown>(Object.entries(initialStorage ?? {}))
  const storageListeners: Array<(change: { key: string }) => void> = []
  const orca = {
    locale: 'zh-CN',
    on: (_name: string, listener: typeof theme) => { theme = listener; return { dispose() {} } },
    storage: {
      get: async (key: string) => storageData.has(key) ? storageData.get(key) : null,
      set: async (key: string, value: unknown) => { storageData.set(key, value) },
      onDidChange: (listener: (change: { key: string }) => void) => { storageListeners.push(listener); return { dispose() {} } }
    },
    document: { onDidChange: (listener: NonNullable<typeof documentChange>) => {
      documentChange = listener
      listener({ content: { kind: 'text', text: '# 标题\n\n第一句。第二句。第三句。' } })
      return { dispose() {} }
    } },
    plugin: {
      on: (name: string, listener: Function) => { pluginEvents.set(name, listener); return { dispose() {} } },
      request: async (name: string, input: any) => {
        if (name === 'settings.read') throw new Error('use defaults')
        if (name === 'progress.get') return progressRequest ?? { progress: { sentenceIndex: 1 } }
        if (name === 'markdown.readImageChunk' && imageRequest) return imageRequest(input)
        return { ok: true }
      }
    }
  }
  const bundle = await build({
    entryPoints: ['editor/markdown/editor.ts'], bundle: true, write: false,
    platform: 'browser', format: 'iife',
    plugins: [{
      name: 'fake-player',
      setup(builder) {
        builder.onResolve({ filter: /shared\/audio-player\.ts$/ }, () => ({ path: 'player', namespace: 'test' }))
        builder.onLoad({ filter: /.*/, namespace: 'test' }, () => ({
          loader: 'js', contents: `
            export class OrcaAudioPlayer {
              constructor(_synth, callbacks) { this.callbacks = callbacks; this.index = 0; this.sentences = []; this.status = 'idle'; this.version = 0; setPlayer(this); }
              load(sentences, index = 0) { this.version++; this.sentences = sentences; this.index = index; this.status = 'idle'; calls.push({action:'load',index,texts:sentences.map(s => s.text)}); }
              stop() { this.version++; this.status = 'idle'; }
              getState() { return {status:this.status,currentIndex:this.index}; }
              getInteractionVersion() { return this.version; }
              jumpTo(index, autoPlay) { this.version++; this.index = index; if (autoPlay) this.status = 'playing'; calls.push({action:'jump',index}); }
              play(index) { this.index = index; calls.push({action:'play',index}); }
              prev() { calls.push({action:'prev',index:this.index}); this.index--; }
              next() { calls.push({action:'next',index:this.index}); this.index++; }
              toggle() { this.version++; this.status = this.status === 'playing' || this.status === 'loading' ? 'paused' : 'playing'; calls.push({action:'toggle'}); }
              setSpeed() {}
              setProviderOverrides() {}
              updateSentenceText(i, text) { if (this.sentences[i]) this.sentences[i].text = text }
              dispose() {}
            }`
        }))
      }
    }]
  })
  runInNewContext(bundle.outputFiles[0]!.text, {
    document, orca, calls, setPlayer: (p: any) => { player = p }, Node: FakeElement, Element: FakeElement,
    Blob, atob, btoa, URL: { createObjectURL: () => 'blob:test', revokeObjectURL: (url: string) => revoked.push(url) },
    window: { addEventListener() {}, getSelection: () => selection, innerWidth: 1000,
      requestAnimationFrame: () => 1, cancelAnimationFrame() {} },
    setTimeout, clearTimeout
  })
  await new Promise<void>((resolve) => setImmediate(resolve))
  return { document, get, root, calls, selection, player, pluginEvents, storageData, emitStorageChange: (key: string) => { for (const listener of storageListeners) listener({ key }) }, revoked, removedRanges: () => removedRanges, getTheme: () => theme, getDocumentChange: () => documentChange }
}

test('Markdown language change updates playback labels without rebuilding the queue', async () => {
  const h = await editorHarness()
  h.player.status = 'playing'
  h.player.index = 1
  h.player.callbacks.onStateChange({ status: 'playing', currentIndex: 1, total: h.player.sentences.length })
  const originalSentences = h.player.sentences
  const originalButton = h.get('or-article').children[0]!.children.at(-1)!.children[0]
  h.calls.length = 0
  h.pluginEvents.get('settings.changed')!({ settings: { ...DEFAULT_SETTINGS, language: 'en' } })
  assert.equal(h.get('or-toggle').attrs['aria-label'], 'Pause')
  assert.equal(h.player.status, 'playing')
  assert.equal(h.player.index, 1)
  assert.equal(h.player.sentences, originalSentences)
  assert.equal(h.get('or-article').children[0]!.children.at(-1)!.children[0], originalButton)
  assert.equal(h.calls.some(call => call.action === 'load'), false)
  h.pluginEvents.get('settings.changed')!({ settings: { ...DEFAULT_SETTINGS, language: 'zh-CN' } })
  assert.equal(h.get('or-toggle').attrs['aria-label'], '暂停')
})

test('Markdown changes only generated code notices and leaves matching user text and heading intact', async () => {
  const h = await editorHarness()
  h.getDocumentChange()!({ content: { kind: 'text', text: '# 用户标题\n\n（此处省略一段代码）\n\n```\nprint(1)\n```' } })
  const matching = h.player.sentences.filter((item: { text: string }) => item.text === '（此处省略一段代码）')
  assert.equal(matching.length, 2)
  h.player.status = 'playing'; h.player.index = 0; h.calls.length = 0
  h.pluginEvents.get('settings.changed')!({ settings: { ...DEFAULT_SETTINGS, language: 'en' } })
  assert.equal(h.get('or-doc-title').textContent, '用户标题')
  assert.equal(matching[0].text, '（此处省略一段代码）')
  assert.equal(matching[1].text, '(Code block omitted)')
  assert.equal(h.player.status, 'playing')
  assert.equal(h.calls.some(call => call.action === 'load'), false)
  h.pluginEvents.get('settings.changed')!({ settings: { ...DEFAULT_SETTINGS, language: 'zh-CN' } })
  assert.equal(matching[1].text, '（此处省略一段代码）')
})

for (const interact of [false, true]) {
  test(`delayed Markdown progress ${interact ? 'cannot override play then stop' : 'restores without interaction'}`, async () => {
    let resolve!: (value: { progress: { sentenceIndex: number } }) => void
    const progress = new Promise<{ progress: { sentenceIndex: number } }>(r => { resolve = r })
    const h = await editorHarness(progress)
    h.calls.length = 0
    if (interact) {
      h.get('or-toggle').dispatch('click')
      h.get('or-stop').dispatch('click')
      assert.equal(h.player.status, 'idle')
    }
    resolve({ progress: { sentenceIndex: 1 } })
    await new Promise<void>(r => setImmediate(r))
    assert.equal(h.calls.some(call => call.action === 'jump' && call.index === 1), !interact)
  })
}

test('Markdown theme events and current-document replay update the actual editor', async () => {
  const h = await editorHarness()
  assert.equal(h.get('or-doc-title').textContent, '标题')
  assert.ok(h.calls.some((call) => call.action === 'jump' && call.index === 1))
  h.getTheme()!({ colorScheme: 'dark' })
  assert.equal(h.root.classes.has('dark'), true)
  assert.equal(h.root.classes.has('light'), false)
  h.getTheme()!({ colorScheme: 'light' })
  assert.equal(h.root.classes.has('light'), true)
  assert.equal(h.root.classes.has('dark'), false)
  h.getDocumentChange()!({ content: { kind: 'text', text: '没有标题。' } })
  assert.equal(h.get('or-doc-title').textContent, 'Markdown 文档')
})

test('table cells share one playback control and preserve sentence order', async () => {
  const h = await editorHarness()
  h.getDocumentChange()!({ content: { kind: 'text', text: '| A | B |\n| --- | ---: |\n| 第一句。第二句。 | 最后。 |\n后续。' } })
  const article = h.get('or-article')
  const wrapper = article.children[0]!
  assert.equal(wrapper.className, 'or-md-table-wrap')
  assert.equal(wrapper.children[0]!.children.length, 2)
  assert.deepEqual(Array.from(h.player.sentences, (sentence: { text: string }) => sentence.text), ['A', 'B', '第一句。', '第二句。', '最后。', '后续。'])
  const button = wrapper.children.at(-1)!.children[0]!
  h.calls.length = 0
  button.dispatch('click', { stopPropagation() {} })
  assert.equal(h.calls.at(-1)?.index, 0)
})

test('images preserve surrounding sentences, references and error fallback', async () => {
  const requests: string[] = []
  const h = await editorHarness(undefined, async input => { requests.push(input.src); throw new Error('missing') })
  h.getDocumentChange()!({ content: { kind: 'text', text: '前文 ![说明][Logo] 后文。\n\n[logo]: assets/logo.png "logo"\n\n<p><img src=bad.png alt=失败 /></p>\n\n```\n<img src="ignored.png">\n```' } })
  await new Promise<void>(resolve => setImmediate(resolve))
  const all = (node: FakeElement): FakeElement[] => [node, ...node.children.flatMap(all)]
  const nodes = all(h.get('or-article'))
  assert.deepEqual(requests, ['assets/logo.png', 'bad.png'])
  assert.ok(nodes.some(node => node.className === 'or-md-img-fallback' && node.textContent === '说明'))
  assert.ok(nodes.some(node => node.className === 'or-md-img-fallback' && node.textContent === '失败'))
  assert.deepEqual(Array.from(h.player.sentences.slice(0, 2), (s: {text:string}) => s.text), ['前文', '后文。'])
})

test('unquoted HTML image URLs keep path slashes and centered wrappers', async () => {
  const requests: string[] = []
  const h = await editorHarness(undefined, async input => { requests.push(input.src); throw new Error('missing') })
  h.getDocumentChange()!({ content: { kind: 'text', text: '<p align="center"><img src=https://example.test/a/b.png alt=logo/></p>' } })
  await new Promise<void>(r => setImmediate(r))
  assert.deepEqual(requests, ['https://example.test/a/b.png'])
  assert.equal(h.get('or-article').children[0]!.style.textAlign, 'center')
})

test('stale image result cannot change a replacement document', async () => {
  let resolve!: (value: unknown) => void
  const pending = new Promise(r => { resolve = r })
  const h = await editorHarness(undefined, () => pending)
  h.getDocumentChange()!({ content: { kind: 'text', text: '![old](old.png)' } })
  const oldHolder = h.get('or-article').children[0]!.children[0]!
  h.getDocumentChange()!({ content: { kind: 'text', text: '新文档。' } })
  resolve({ base64: 'eA==', mime: 'image/png', totalBytes: 1, nextOffset: 1, done: true })
  await new Promise<void>(r => setImmediate(r))
  assert.equal(oldHolder.children[0]!.src, '')
  assert.equal(h.player.sentences[0].text, '新文档。')
})

test('multi-chunk images use a blob URL and release it on document change', async () => {
  const h = await editorHarness(undefined, async input => input.offset === 0
    ? { base64: 'YQ==', mime: 'image/png', totalBytes: 2, nextOffset: 1, done: false }
    : { base64: 'Yg==', mime: 'image/png', totalBytes: 2, nextOffset: 2, done: true })
  h.getDocumentChange()!({ content: { kind: 'text', text: '![logo](image.png)' } })
  await new Promise<void>(r => setImmediate(r))
  assert.equal(h.get('or-article').children[0]!.children[0]!.children[0]!.src, 'blob:test')
  h.getDocumentChange()!({ content: { kind: 'text', text: '新文档。' } })
  assert.deepEqual(h.revoked, ['blob:test'])
})

test('tables support escaped pipes, inline code, empty cells and no body', async () => {
  const h = await editorHarness()
  h.getDocumentChange()!({ content: { kind: 'text', text: '| a \\| b | `x|y` |\n| :-- | --: |\n\n正常段落。' } })
  const table = h.get('or-article').children[0]!.children[0]!
  assert.equal(table.children.length, 1)
  const cells = table.children[0]!.children[0]!.children
  assert.equal(cells.length, 2)
  assert.equal(cells[0]!.style.textAlign, 'left')
  assert.equal(cells[1]!.style.textAlign, 'right')
  assert.deepEqual(Array.from(h.player.sentences, (s: {text:string}) => s.text), ['a | b', 'x|y', '正常段落。'])
})

test('table selection reads from its cell and selection playback uses the selected text', async () => {
  const h = await editorHarness()
  h.getDocumentChange()!({ content: { kind: 'text', text: '| 左 | 右 |\n| --- | --- |\n| 第一格。 | 第二格。 |' } })
  const table = h.get('or-article').children[0]!.children[0]!
  const secondCell = table.children[1]!.children[0]!.children[1]!
  const sentence = secondCell.children[0]!
  h.selection.getRangeAt = () => ({ commonAncestorContainer: table, startContainer: sentence, getBoundingClientRect: () => ({ width: 80, height: 15, left: 100, top: 100, bottom: 115 }) })
  h.get('or-article').dispatch('mouseup')
  h.calls.length = 0
  h.get('or-read-from-here').dispatch('click')
  assert.deepEqual(h.calls.map(call => [call.action, call.index]), [['jump', 3]])
  h.player.callbacks.onSentenceStart(3)
  assert.equal(sentence.classes.has('or-sentence-active'), true)
  h.get('or-article').dispatch('mouseup')
  h.calls.length = 0
  h.get('or-speak-selection').dispatch('click')
  assert.equal(h.calls[0]!.texts?.[0], '选中文字。')
  assert.equal(h.calls[1]!.action, 'play')
})

test('paragraph buttons do not react to article clicks and Space on a button does not toggle globally', async () => {
  const h = await editorHarness()
  h.calls.length = 0
  h.get('or-article').dispatch('click', { target: h.get('or-article') })
  h.get('or-article').dispatch('dblclick', { target: h.get('or-article') })
  const button = new FakeElement()
  Object.assign(button, { tagName: 'BUTTON', closest: () => button })
  h.document.dispatch('keydown', { code: 'Space', key: ' ', target: button, preventDefault: () => { throw new Error('native activation prevented') } })
  const svg = new FakeElement()
  Object.assign(svg, { tagName: 'SVG', closest: () => button })
  h.document.dispatch('keydown', { code: 'Space', key: ' ', target: svg, preventDefault: () => { throw new Error('native activation prevented') } })
  assert.deepEqual(h.calls, [])
})

test('each list item has its own button and repeated activation pauses then resumes', async () => {
  const h = await editorHarness()
  h.getDocumentChange()!({ content: { kind: 'text', text: '- 第一项。\n- 第二项。' } })
  const list = h.get('or-article').children[0]!
  assert.equal(list.children.length, 2)
  const button = list.children[1]!.children.at(-1)!.children[0]!
  h.calls.length = 0
  button.dispatch('click', { stopPropagation() {} })
  button.dispatch('click', { stopPropagation() {} })
  button.dispatch('click', { stopPropagation() {} })
  assert.deepEqual(h.calls.map(call => [call.action, call.index]), [['jump', 1], ['toggle', undefined], ['toggle', undefined]])
})

test('Markdown block controls preserve selection, switch paragraphs and pause loading', async () => {
  const h = await editorHarness()
  h.getDocumentChange()!({ content: { kind: 'text', text: '第一段。\n\n第二段。' } })
  const article = h.get('or-article')
  const first = article.children[0]!.children.at(-1)!.children[0]!
  const second = article.children[1]!.children.at(-1)!.children[0]!
  first.dispatch('click', { stopPropagation() {} })
  second.dispatch('click', { stopPropagation() {} })
  assert.equal(h.calls.at(-1)?.action, 'jump')
  assert.equal(h.calls.at(-1)?.index, 1)
  h.player.status = 'loading'
  second.dispatch('click', { stopPropagation() {} })
  assert.equal(h.player.status, 'paused')
  article.dispatch('click'); article.dispatch('dblclick')
  assert.equal(h.player.status, 'paused')
  second.dispatch('click', { stopPropagation() {} })
  assert.equal(h.player.status, 'playing')
  assert.equal(h.removedRanges(), 0)
})

test('Markdown code placeholder and readable code each get one leaf control', async () => {
  const h = await editorHarness()
  h.getDocumentChange()!({ content: { kind:'text', text:'```js\nconst a = 1;\n```' } })
  const article=h.get('or-article')
  assert.equal(article.children.length, 2)
  assert.equal(article.children[0]!.children.length, 1)
  assert.equal(article.children[1]!.children.at(-1)!.children.length, 1)
  h.get('or-skip-code').checked = false
  h.get('or-skip-code').dispatch('change')
  assert.equal(article.children.length, 1)
  assert.equal(article.children[0]!.children.length, 2)
})

for (const [key, action] of [['ArrowLeft', 'prev'], ['ArrowRight', 'next']] as const) {
  test(`Markdown ${key} restores the original queue and invokes only ${action} in selection mode`, async () => {
    const h = await editorHarness()
    h.get('or-article').dispatch('mouseup')
    h.get('or-speak-selection').dispatch('click')
    assert.ok(h.calls.some((call) => call.action === 'load' && call.texts?.[0] === '选中文字。'))
    h.calls.length = 0
    let prevented = false
    h.document.dispatch('keydown', { key, target: h.get('or-article'), preventDefault: () => { prevented = true } })
    assert.equal(prevented, true)
    assert.deepEqual(h.calls.map((call) => call.action), ['load', action])
    assert.equal(h.calls[0]?.index, 1)
    assert.ok(h.calls[0]?.texts?.includes('第二句。'))
    assert.equal(h.calls[1]?.index, 1)
  })
}


test('sentence start highlights the entire current sentence and clears the previous one', async () => {
  const h = await editorHarness()
  const descendants = (node: FakeElement): FakeElement[] => [node, ...node.children.flatMap(descendants)]
  const spans = descendants(h.get('or-article')).filter(node => node.textContent === '第一句。' || node.textContent === '第二句。')
  assert.equal(spans.length, 2)
  h.player.callbacks.onSentenceStart(1)
  assert.equal(spans[0]!.classes.has('or-sentence-active'), true)
  h.player.callbacks.onSentenceStart(2)
  assert.equal(spans[0]!.classes.has('or-sentence-active'), false)
  assert.equal(spans[1]!.classes.has('or-sentence-active'), true)
})

test('comparison text, inline code, short tables and angle image paths remain intact', async () => {
  const requests: string[] = []
  const h = await editorHarness(undefined, async input => { requests.push(input.src); throw new Error('missing') })
  h.getDocumentChange()!({ content: { kind: 'text', text: 'if a<b and c>d then e<f\n\na < b > c\n\n`<div>`\n\n| A | B |\n| - | - |\n\n![a](<my file.png>)\n\n![x](data:image/svg+xml;base64,PHN2Zy8+)' } })
  await new Promise<void>(resolve => setImmediate(resolve))
  const spoken = Array.from(h.player.sentences, (sentence: { text: string }) => sentence.text).join(' ')
  assert.match(spoken, /if a<b and c>d then e<f/)
  assert.match(spoken, /a < b > c/)
  assert.match(spoken, /<div>/)
  assert.ok(h.get('or-article').children.some(node => node.className === 'or-md-table-wrap'))
  assert.deepEqual(requests, ['my file.png'])
})

test('unclosed centered paragraph resets on a blank line', async () => {
  const h = await editorHarness()
  h.getDocumentChange()!({ content: { kind: 'text', text: '<p align="center">Centered\n\nNormal' } })
  assert.equal(h.get('or-article').children[0]!.style.textAlign, 'center')
  assert.notEqual(h.get('or-article').children[1]!.style.textAlign, 'center')
})

test('unclosed centered paragraph resets at block boundaries', async () => {
  const h = await editorHarness()
  h.getDocumentChange()!({ content: { kind: 'text', text: '<p align="center">Centered\n---\nNormal' } })
  assert.equal(h.get('or-article').children[0]!.style.textAlign, 'center')
  assert.notEqual(h.get('or-article').children[1]!.style.textAlign, 'center')
})

test('image requests use a bounded concurrency pool', async () => {
  let active = 0, maxActive = 0, completed = 0
  const pending: Array<() => void> = []
  const h = await editorHarness(undefined, async () => {
    active++; maxActive = Math.max(maxActive, active)
    await new Promise<void>(resolve => pending.push(resolve))
    active--; completed++
    return { base64: 'YQ==', mime: 'image/png', totalBytes: 1, nextOffset: 1, done: true }
  })
  h.getDocumentChange()!({ content: { kind: 'text', text: Array.from({ length: 12 }, (_, i) => `![${i}](${i}.png)`).join(' ') } })
  assert.equal(active, 5)
  while (completed < 12) {
    const next = pending.shift()
    assert.ok(next)
    next()
    await new Promise<void>(resolve => setImmediate(resolve))
  }
  assert.equal(maxActive, 5)
})

test('Markdown reading width defaults to medium, switches presets without rebuilding playback, and persists via storage', async () => {
  const h = await editorHarness()
  assert.equal(h.get('or-width').value, 'medium')
  assert.equal(h.get('or-article').dataset.width, 'medium')
  assert.equal(h.get('or-article').style.maxWidth, '96ch')
  h.player.status = 'playing'
  h.player.index = 1
  const originalSentences = h.player.sentences
  h.calls.length = 0

  for (const [preset, expected] of [['compact', '72ch'], ['wide', '120ch'], ['full', '100%'], ['medium', '96ch']] as const) {
    h.get('or-width').value = preset
    h.get('or-width').dispatch('change')
    assert.equal(h.get('or-article').dataset.width, preset)
    assert.equal(h.get('or-article').style.maxWidth, expected)
    assert.equal(h.storageData.get('md:readingWidth'), preset)
  }
  assert.equal(h.player.sentences, originalSentences)
  assert.equal(h.player.status, 'playing')
  assert.equal(h.calls.some(call => call.action === 'load'), false)

  h.storageData.set('md:readingWidth', 'full')
  h.emitStorageChange('md:readingWidth')
  await new Promise<void>(resolve => setImmediate(resolve))
  assert.equal(h.get('or-width').value, 'full')
  assert.equal(h.get('or-article').style.maxWidth, '100%')
})

test('Markdown reading width restores saved preset and falls back to medium for invalid values', async () => {
  const restored = await editorHarness(undefined, undefined, { 'md:readingWidth': 'wide' })
  assert.equal(restored.get('or-width').value, 'wide')
  assert.equal(restored.get('or-article').style.maxWidth, '120ch')

  const invalid = await editorHarness(undefined, undefined, { 'md:readingWidth': 'huge' })
  assert.equal(invalid.get('or-width').value, 'medium')
  assert.equal(invalid.get('or-article').style.maxWidth, '96ch')
})
