import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { runInNewContext } from 'node:vm'
import ts from 'typescript'

for (const path of ['panel/panel.ts','editor/pdf/editor.ts','editor/markdown/editor.ts']) test(`${path} forwards the synth signal in request options`, async () => {
  const source=await readFile(path,'utf8'); const file=ts.createSourceFile(path,source,ts.ScriptTarget.Latest,true)
  let expression: ts.Expression | undefined
  function visit(node: ts.Node): void {
    if (ts.isNewExpression(node) && node.expression.getText(file)==='OrcaAudioPlayer') expression=node.arguments?.[0]
    ts.forEachChild(node,visit)
  }
  visit(file)
  if (expression && ts.isIdentifier(expression)) {
    const name=expression.text
    function find(node: ts.Node):void {
      if(ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.name.text===name) expression=node.initializer
      ts.forEachChild(node,find)
    }
    find(file)
  }
  assert.ok(expression)
  const js=ts.transpileModule(`const synth = ${expression.getText(file)}; synth`, {compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText
  const calls: Array<{name:string; options?:{signal?:AbortSignal}}> = []
  const synth = runInNewContext(js,{orca:{plugin:{request:(name:string,_input:unknown,options?:{signal?:AbortSignal})=>{calls.push({name,options});return Promise.resolve({})}}},state:{settings:{provider:'fish-audio'}},currentSettings:{speed:1}}) as (text:string, overrides:object, signal?:AbortSignal)=>Promise<unknown>
  const signal=new AbortController().signal
  await synth('test',{},signal); await synth('test',{})
  assert.equal(calls[0]!.name,'tts.synthesize'); assert.equal(calls[0]!.options?.signal,signal); assert.equal(calls[1]!.options,undefined)
})
