import test from 'node:test'
import assert from 'node:assert/strict'

import {
  cleanMarkdownForSpeech,
  DEFAULT_MAX_CHARS,
  mergeChineseLineWraps,
  splitIntoSentences
} from '../src/text/splitter.ts'

test('splits Chinese text on 。！？；', () => {
  const chunks = splitIntoSentences('今天天气很好。我们去公园吧！你觉得呢？')
  assert.deepEqual(
    chunks.map((chunk) => chunk.text),
    ['今天天气很好。', '我们去公园吧！', '你觉得呢？']
  )
  assert.deepEqual(
    chunks.map((chunk) => chunk.id),
    [0, 1, 2]
  )
})

test('treats paragraph breaks as sentence boundaries', () => {
  const chunks = splitIntoSentences('第一段没有句号\n\n第二段有句号。')
  assert.deepEqual(
    chunks.map((chunk) => chunk.text),
    ['第一段没有句号', '第二段有句号。']
  )
})

test('keeps closing quotes attached to the sentence they close', () => {
  const text = '他说：“你好。”然后离开了。她还喊道：「快回来！」'
  const chunks = splitIntoSentences(text)
  assert.deepEqual(
    chunks.map((chunk) => chunk.text),
    ['他说：“你好。”', '然后离开了。', '她还喊道：「快回来！」']
  )
})

test('does not split decimals or common abbreviations', () => {
  const text = '圆周率约为3.14。参考 Fig. 3 与 e.g. 示例。Dr. Smith 表示同意。'
  const chunks = splitIntoSentences(text)
  assert.deepEqual(
    chunks.map((chunk) => chunk.text),
    ['圆周率约为3.14。', '参考 Fig. 3 与 e.g. 示例。', 'Dr. Smith 表示同意。']
  )
})

test('splits long sentences so every chunk stays under the limit', () => {
  const sentence = '这是一个需要被拆分的很长句子，'.repeat(20) + '结束。'
  const chunks = splitIntoSentences(sentence)

  assert.ok(chunks.length > 1)
  for (const chunk of chunks) {
    assert.ok(
      chunk.text.length <= DEFAULT_MAX_CHARS,
      `chunk length ${chunk.text.length} exceeds ${DEFAULT_MAX_CHARS}`
    )
  }
  assert.equal(
    chunks.map((chunk) => chunk.text).join(''),
    sentence
  )
})

test('honours a custom maxChars value', () => {
  const chunks = splitIntoSentences('一二三四五六七八九十。', { maxChars: 5 })
  assert.ok(chunks.length > 1)
  for (const chunk of chunks) {
    assert.ok(chunk.text.length <= 5, `chunk "${chunk.text}" is longer than 5 chars`)
  }
})

test('reports offsets that map back to the processed text', () => {
  const text = '第一句。第二句！'
  const chunks = splitIntoSentences(text)
  for (const chunk of chunks) {
    assert.equal(text.slice(chunk.startOffset, chunk.endOffset), chunk.rawText)
  }
  assert.equal(chunks[0]?.startOffset, 0)
  assert.equal(chunks[chunks.length - 1]?.endOffset, text.length)
})

test('drops punctuation-only chunks', () => {
  const chunks = splitIntoSentences('真的吗？！……。。')
  assert.deepEqual(
    chunks.map((chunk) => chunk.text),
    ['真的吗？！']
  )
})

test('cleans markdown and replaces fenced code blocks by default', () => {
  const markdown = [
    '---',
    'title: 测试文档',
    '---',
    '',
    '# 第一章',
    '',
    '这是**重点**内容，包含[链接](https://example.com)与`行内代码`。',
    '',
    '```ts',
    'const value = 42',
    '```',
    '',
    '结尾段落。'
  ].join('\n')

  const speech = cleanMarkdownForSpeech(markdown)

  assert.ok(!speech.includes('title: 测试文档'), 'frontmatter should be removed')
  assert.ok(!speech.includes('**'), 'bold markers should be removed')
  assert.ok(!speech.includes('https://example.com'), 'link targets should be removed')
  assert.ok(speech.includes('第一章'))
  assert.ok(speech.includes('这是重点内容，包含链接与行内代码。'))
  assert.ok(speech.includes('（此处省略一段 ts 代码）'))
  assert.ok(!speech.includes('const value'), 'code text should be skipped by default')
})

test('keeps fenced code text when skipCodeBlocks is false', () => {
  const speech = cleanMarkdownForSpeech('前置。\n\n```py\nprint(1)\n```\n\n后置。', {
    skipCodeBlocks: false
  })
  assert.ok(speech.includes('print(1)'))
  assert.ok(!speech.includes('```'))
})

test('uses a language-free placeholder for plain code fences', () => {
  assert.equal(cleanMarkdownForSpeech('```\ncode here\n```'), '（此处省略一段代码）')
})

test('marks code placeholders when splitting', () => {
  const chunks = splitIntoSentences('前置句子。\n\n```js\nlet a = 1\n```\n\n后置句子。', {
    stripMarkdown: true
  })
  const placeholder = chunks.find((chunk) => chunk.text.includes('省略'))
  assert.ok(placeholder, 'a placeholder chunk should exist')
  assert.equal(placeholder?.isCodePlaceholder, true)
  assert.ok(!placeholder?.text.includes('let a'))
})

test('records generated notices without classifying identical document text as generated', () => {
  const chunks = splitIntoSentences('（此处省略一段代码）\n\n```\nuser code\n```', { stripMarkdown: true })
  assert.equal(chunks.length, 2)
  assert.equal(chunks[0]?.text, chunks[1]?.text)
  assert.equal(chunks[0]?.generatedCodeParts, undefined)
  assert.ok(chunks[1]?.generatedCodeParts)
})

test('attaches markdown headings to following chunks', () => {
  const markdown = '# 第一章\n\n内容一。\n\n## 小节\n\n内容二。'
  const chunks = splitIntoSentences(markdown, { stripMarkdown: true })
  assert.equal(chunks[0]?.heading, '第一章')
  assert.equal(chunks.find((chunk) => chunk.text === '内容二。')?.heading, '小节')
})

test('merges CJK line wraps without inserting spaces', () => {
  assert.equal(mergeChineseLineWraps('中华\n人民'), '中华人民')
  assert.equal(mergeChineseLineWraps('这是中文\nEnglish mixed'), '这是中文 English mixed')
})

test('joins hyphenated English line wraps', () => {
  assert.equal(mergeChineseLineWraps('algo-\nrithm'), 'algorithm')
  assert.equal(mergeChineseLineWraps('hello\nworld'), 'hello world')
})

test('preserves paragraph breaks while merging line wraps', () => {
  assert.equal(mergeChineseLineWraps('第一段\n\n第二段'), '第一段\n\n第二段')
  assert.equal(mergeChineseLineWraps('第一段\n\n\n第二段'), '第一段\n\n第二段')
})
test('cleans table separators, references and HTML wrappers for speech', () => {
  const cleaned = cleanMarkdownForSpeech('| A | B |\n| --- | :---: |\n| x | y |\n\n[id]: image.png "title"\n<!-- hide -->\n<p>Visible</p>')
  assert.doesNotMatch(cleaned, /---|\[id\]|hide|<p>/)
  assert.match(cleaned, /A B/)
  assert.match(cleaned, /x y/)
  assert.match(cleaned, /Visible/)
})

test('preserves comparisons and inline code while removing actual tags', () => {
  const result = cleanMarkdownForSpeech('if a<b and c>d then e<f\n\na < b > c\n\n`<div>`')
  assert.match(result, /if a<b and c>d then e<f/)
  assert.match(result, /a < b > c/)
  assert.match(result, /<div>/)
})

test('single-dash table separators and standalone horizontal rules are not spoken', () => {
  const result = cleanMarkdownForSpeech('| A | B |\n| - | - |\n| C | D |\n\n---\n\n***\n\n___\n\nend')
  assert.doesNotMatch(result, /\| - \||---|\*\*\*|___/)
  assert.match(result, /A B/)
  assert.match(result, /C D/)
  assert.match(result, /end/)
})
