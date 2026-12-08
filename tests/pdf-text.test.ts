import { test } from 'node:test'
import assert from 'node:assert/strict'
import { extractSingleColumnChinesePage, normalizePdfStr, type PdfTextItemLike } from '../editor/pdf/pdf-text.ts'
const item=(str:string,x:number,y:number):PdfTextItemLike=>({str,transform:[10,0,0,10,x,y],width:str.length*10,height:10})
const extract=(items:PdfTextItemLike[], filterHeaderFooter=false)=>extractSingleColumnChinesePage(items,{pageNumber:1,pageHeight:1000,filterHeaderFooter})
test('joins Chinese wraps and keeps exact item offsets',()=>{const result=extract([item('你好',10,800),item('世界。',10,788)]);assert.equal(result.sentences[0]?.text,'你好世界。');assert.deepEqual(result.sentences[0]!.spans,[{pageNumber:1,itemIndex:0,startInItem:0,endInItem:2,sentenceStart:0,sentenceEnd:2},{pageNumber:1,itemIndex:1,startInItem:0,endInItem:3,sentenceStart:2,sentenceEnd:5}])})
test('joins English hyphenated wraps',()=>{assert.equal(extract([item('exam-',10,800),item('ple.',10,788)]).sentences[0]?.text,'example.')})
test('detects paragraph gaps',()=>{assert.deepEqual(extract([item('第一段',10,800),item('第二段',10,760)]).sentences.map(s=>s.text),['第一段','第二段'])})
test('filters header, footer and page numbers by line',()=>{const result=extract([item('标题',10,980),item('正文。',10,800),item('第 12 页',10,20)],true);assert.equal(result.filteredCount,2);assert.equal(result.sentences[0]?.spans[0]?.itemIndex,1);assert.equal(extract([item('12 / 100',10,990)],true).filteredCount,1)})
test('splits long sentences at 260 characters',()=>{const result=extract([item('中'.repeat(600),10,800)]);assert.equal(result.sentences.map(s=>s.text).join(''),'中'.repeat(600));assert.ok(result.sentences.every(s=>s.text.length<=260))})

test('adds spaces between separated Latin items and preserves whitespace items',()=>{assert.equal(extract([item('the',10,800),item('quick',45,800)]).sentences[0]?.text,'the quick');assert.equal(extract([item('the',10,800),item(' ',40,800),item('quick',50,800)]).sentences[0]?.text,'the quick')})
test('keeps a short complete body line near the footer',()=>{assert.equal(extract([item('这是正文。',10,30)],true).sentences[0]?.text,'这是正文。')})
test('normalizes radicals and keeps fullwidth punctuation',()=>{assert.equal(normalizePdfStr('⻅⻆⻚⾠⾴⽂，！？'), '见角页页页文，！？')})
test('uses crop box origin and recognizes extended page numbers',()=>{assert.equal(extractSingleColumnChinesePage([item('第 12 页 共 20 页',10,120)],{pageNumber:1,pageHeight:1000,pageBottom:100}).filteredCount,1);assert.equal(extract([item('· 12 ·',10,20)],true).filteredCount,1);assert.equal(extract([item('2024',10,500)],true).filteredCount,0)})
