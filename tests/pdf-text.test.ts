import { test } from 'node:test'
import assert from 'node:assert/strict'
import { extractSingleColumnChinesePage, normalizePdfStr, type PdfTextItemLike } from '../editor/pdf/pdf-text.ts'
const item=(str:string,x:number,y:number):PdfTextItemLike=>({str,transform:[10,0,0,10,x,y],width:str.length*10,height:10})
const extract=(items:PdfTextItemLike[], filterHeaderFooter=false)=>extractSingleColumnChinesePage(items,{pageNumber:1,pageHeight:1000,filterHeaderFooter})
test('joins Chinese wraps and keeps exact item offsets',()=>{const result=extract([item('你好',10,800),item('世界。',10,788)]);assert.equal(result.sentences[0]?.text,'你好世界。');assert.deepEqual(result.sentences[0]!.spans,[{pageNumber:1,itemIndex:0,startInItem:0,endInItem:2,sentenceStart:0,sentenceEnd:2},{pageNumber:1,itemIndex:1,startInItem:0,endInItem:3,sentenceStart:2,sentenceEnd:5}])})
test('joins English hyphenated wraps',()=>{assert.equal(extract([item('exam-',10,800),item('ple.',10,788)]).sentences[0]?.text,'example.')})
test('detects paragraph gaps',()=>{assert.deepEqual(extract([item('第一段',10,800),item('第二段',10,760)]).sentences.map(s=>s.text),['第一段','第二段'])})
test('keeps mixed-size fragments and consecutive larger body lines in one paragraph',()=>{
  const large=(str:string,x:number,y:number):PdfTextItemLike=>({str,transform:[14,0,0,14,x,y],width:str.length*10,height:14})
  const result=extract([item('正文开头',10,800),large('A',90,800),item('继续',100,800),large('第二行文字',10,785),large('第三行结束。',10,770),item('下一段。',30,755)])
  assert.equal(result.paragraphs.length,2)
  assert.equal(result.sentences[0]?.text,'正文开头 A继续第二行文字第三行结束。')
  assert.equal(result.sentences[1]?.text,'下一段。')
})
test('separates a larger short heading from body text',()=>{
  const heading={...item('研究方法',10,800),transform:[16,0,0,16,10,800],height:16}
  const result=extract([heading,item('正文第一行',10,780),item('正文第二行。',10,765),item('正文第三行。',10,750)])
  assert.equal(result.paragraphs.length,2)
  assert.equal(result.sentences[0]?.text,'研究方法')
})
test('separates hanging numbered list items and following paragraph',()=>{
  const result=extract([item('下面有三个问题：',10,900),item('1. 第一个问题',24,875),item('继续说明？',38,858),item('2. 第二个问题？',24,839),item('3. 第三个问题',24,820),item('继续说明？',38,803),item('接下来是正文。',32,778),item('正文继续。',10,761)])
  assert.equal(result.paragraphs.length,5)
  assert.deepEqual(result.paragraphs.map(p=>result.sentences.slice(p.firstSentenceIndex,p.lastSentenceIndex+1).map(s=>s.text).join(' ')),['下面有三个问题：','1. 第一个问题继续说明？','2. 第二个问题？','3. 第三个问题继续说明？','接下来是正文。 正文继续。'])
})
test('does not split ordinary sentence wraps or decimal starts',()=>{
  const result=extract([item('第一句结束。',10,900),item('第二句继续',10,882),item('3.14 是一个数字。',10,864)])
  assert.equal(result.paragraphs.length,1)
})
test('filters header, footer and page numbers by line',()=>{const result=extract([item('标题',10,980),item('正文。',10,800),item('第 12 页',10,20)],true);assert.equal(result.filteredCount,2);assert.equal(result.sentences[0]?.spans[0]?.itemIndex,1);assert.equal(extract([item('12 / 100',10,990)],true).filteredCount,1)})
test('splits long sentences at 260 characters',()=>{const result=extract([item('中'.repeat(600),10,800)]);assert.equal(result.sentences.map(s=>s.text).join(''),'中'.repeat(600));assert.ok(result.sentences.every(s=>s.text.length<=260))})

test('adds spaces between separated Latin items and preserves whitespace items',()=>{assert.equal(extract([item('the',10,800),item('quick',45,800)]).sentences[0]?.text,'the quick');assert.equal(extract([item('the',10,800),item(' ',40,800),item('quick',50,800)]).sentences[0]?.text,'the quick')})
test('keeps a short complete body line near the footer',()=>{assert.equal(extract([item('这是正文。',10,30)],true).sentences[0]?.text,'这是正文。')})
test('normalizes radicals and keeps fullwidth punctuation',()=>{assert.equal(normalizePdfStr('⻅⻆⻚⾠⾴⽂，！？'), '见角页页页文，！？')})
test('uses crop box origin and recognizes extended page numbers',()=>{assert.equal(extractSingleColumnChinesePage([item('第 12 页 共 20 页',10,120)],{pageNumber:1,pageHeight:1000,pageBottom:100}).filteredCount,1);assert.equal(extract([item('· 12 ·',10,20)],true).filteredCount,1);assert.equal(extract([item('2024',10,500)],true).filteredCount,0)})
