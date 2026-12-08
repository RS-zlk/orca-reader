import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyI18nToDom, messages, resolveLocale, t, translateExistingMessage } from '../shared/i18n.ts'
import activate from '../src/worker.ts'
import type { OrcaWorkerApi } from 'orca/worker'
import { OrcaAgentReader } from '../src/agent/reader.ts'
import { cleanMarkdownForSpeech, splitIntoSentences } from '../src/text/splitter.ts'
import { readFileSync } from 'node:fs'

test('translation dictionaries contain the same keys', () => {
  assert.deepEqual(Object.keys(messages['zh-CN']).sort(), Object.keys(messages.en).sort())
})

test('each annotated HTML translation key exists in both dictionaries', () => {
  for (const file of ['panel/index.html', 'editor/pdf/index.html', 'editor/markdown/index.html']) {
    const html = readFileSync(file, 'utf8')
    const keys = [...html.matchAll(/\bdata-i18n(?:-title|-aria-label|-placeholder)?="([^"]+)"/g)].map(match => match[1]!)
    assert.ok(keys.length > 10, file)
    for (const key of keys) {
      assert.ok(Object.hasOwn(messages.en, key), `${file}: ${key} missing from English`)
      assert.ok(Object.hasOwn(messages['zh-CN'], key), `${file}: ${key} missing from Chinese`)
    }
  }
})

test('explicit language overrides host and browser; auto uses the host first', () => {
  assert.equal(resolveLocale('en', 'zh-CN', 'zh-CN'), 'en')
  assert.equal(resolveLocale('zh-CN', 'en-US', 'en-US'), 'zh-CN')
  assert.equal(resolveLocale('auto', 'en-GB', 'zh-Hans-CN'), 'en')
  assert.equal(resolveLocale('auto', '', 'ZH-hant-TW'), 'zh-CN')
  assert.equal(resolveLocale('auto', 'zh-Hans-CN', 'en-US'), 'zh-CN')
  assert.equal(resolveLocale('auto', 'fr-FR', 'zh-CN'), 'en')
})

test('interpolation preserves text literally and leaves missing parameters visible', () => {
  assert.equal(t('en', 'clipboardFailed', { error: '<script>bad</script>' }), 'Could not read the clipboard: <script>bad</script>')
  assert.equal(t('en', 'clipboardFailed'), 'Could not read the clipboard: {error}')
})

test('translations only write text and safe attributes', () => {
  const item = { dataset: { i18n: 'play' }, textContent: '', getAttribute: () => 'pause', setAttribute(name: string, value: string) { assert.equal(name, 'aria-label'); assert.equal(value, 'Pause') } }
  const root = { querySelectorAll: (selector: string) => selector === '[data-i18n]' || selector === '[data-i18n-aria-label]' ? [item] : [] }
  applyI18nToDom('en', root as unknown as ParentNode)
  assert.equal(item.textContent, 'Play')
  if (false) {
    // @ts-expect-error only dictionary keys are accepted
    t('en', 'not-a-real-key')
  }
})

test('document content is never translated even if it carries an i18n attribute', () => {
  const user = { dataset: { i18n: 'play' }, textContent: '用户正文', closest: () => ({}), getAttribute: () => 'pause', setAttribute() { throw Error('user content was changed') } }
  const root = { querySelectorAll: () => [user] }
  applyI18nToDom('en', root as unknown as ParentNode)
  assert.equal(user.textContent, '用户正文')
})

test('generated code notices follow the language without translating source text', () => {
  const text = 'Hello.\n\n```python\nprint(1)\n```'
  const cleaned = cleanMarkdownForSpeech(text, { locale: 'en' })
  assert.match(cleaned, /Hello\./)
  assert.match(cleaned, /\(python code block omitted\)/)
  assert.ok(splitIntoSentences(text, { stripMarkdown: true, locale: 'en' }).some(chunk => chunk.isCodePlaceholder))
})

test('an existing nested Fish Audio error is translated without changing its contents into markup', () => {
  const zh = t('zh-CN', 'synthesisFailed', {error:t('zh-CN', 'fishKeyMissing')})
  const en = translateExistingMessage(zh, 'zh-CN', 'en')
  assert.equal(en, t('en', 'synthesisFailed', {error:t('en', 'fishKeyMissing')}))
})

test('worker accepts old, invalid and explicit language settings', async () => {
  let raw: Record<string, string> = {}
  const handlers = new Map<string, () => Promise<{ settings: { language: string } }>>()
  const host = {
    settings: { get: async () => raw, onDidChange() {} },
    storage: { get: async () => null, set: async () => {} },
    panels: { handle: (name: string, fn: () => Promise<{ settings: { language: string } }>) => handlers.set(name, fn), post() {} },
    host: { has: () => false }, events: { on() {} }, commands: { register() {} }, log() {}
  }
  await activate(host as unknown as OrcaWorkerApi)
  const read = handlers.get('settings.read')!
  assert.equal((await read()).settings.language, 'auto')
  raw = { language: 'invalid' }
  assert.equal((await read()).settings.language, 'auto')
  raw = { language: 'zh-CN' }
  assert.equal((await read()).settings.language, 'zh-CN')
  raw = { language: 'en' }
  assert.equal((await read()).settings.language, 'en')
})

test('worker uses the reported host locale for notifications and status and honours an explicit setting', async context => {
  context.mock.method(OrcaAgentReader.prototype, 'listLatestReplies', async () => [])
  const handlers = new Map<string, Function>()
  const commands = new Map<string, Function>()
  const output: Array<{ method: string; value: Record<string, unknown> }> = []
  const broadcasts: Array<{ name: string; value: { settings: { language: string } } }> = []
  const raw: Record<string, string> = {}
  let changed: () => Promise<void> = async () => {}
  const host = {
    settings: { get: async () => raw, set: async (key: string, value: string) => { raw[key] = value }, onDidChange: (fn: typeof changed) => { changed = fn } },
    storage: { get: async () => null, set: async () => {} },
    panels: { handle: (name: string, fn: Function) => handlers.set(name, fn), post: (name: string, value: { settings: { language: string } }) => { broadcasts.push({ name, value }) } },
    host: { has: (method: string) => ['statusBar.update', 'notifications.show'].includes(method), call: async (method: string, value: Record<string, unknown>) => { output.push({ method, value }) } },
    events: { on() {} }, commands: { register: (name: string, fn: Function) => commands.set(name, fn) }, log() {}
  }
  await activate(host as unknown as OrcaWorkerApi)
  await handlers.get('locale.report')!({ locale: 'zh-Hans-CN' })
  await commands.get('orcaReader.readLatestAgent')!()
  assert.equal(output.filter(x => x.method === 'notifications.show').at(-1)?.value.body, '未找到可朗读的大模型回复。')
  raw.language = 'en'
  await changed()
  assert.equal(broadcasts.at(-1)?.name, 'settings.changed')
  assert.equal(broadcasts.at(-1)?.value.settings.language, 'en')
  await commands.get('orcaReader.readLatestAgent')!()
  assert.equal(output.filter(x => x.method === 'notifications.show').at(-1)?.value.body, 'No agent reply is available to read aloud.')
  await handlers.get('playback.report')!({ status: 'paused', sourceTitle: 'Example', currentIndex: 1, totalSentences: 3, surface: 'panel' }, { panel: { id: 'test' } })
  assert.match(String(output.filter(x => x.method === 'statusBar.update').at(-1)?.value.tooltip), /Click to play or pause/)
  await assert.rejects(handlers.get('tts.synthesize')!({ text:'hello', skipCache:true }, {signal:new AbortController().signal}), /Add a Fish Audio API key in Settings/)
  raw.language = 'zh-CN'
  await changed()
  await new Promise(resolve => setImmediate(resolve))
  assert.match(String(output.filter(x => x.method === 'statusBar.update').at(-1)?.value.tooltip), /点击播放\/暂停/)
})
