import * as esbuild from 'esbuild'
import { cp, mkdir, access, rm } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, '..')

async function exists(p) {
  try {
    await access(p)
    return true
  } catch {
    return false
  }
}

async function copyPdfVendor() {
  const vendorDir = resolve(root, 'editor/pdf/vendor')
  await rm(resolve(vendorDir, 'standard_fonts'), { recursive: true, force: true })
  await mkdir(vendorDir, { recursive: true })
  await cp(
    resolve(root, 'node_modules/pdfjs-dist/build/pdf.worker.min.mjs'),
    resolve(vendorDir, 'pdf.worker.min.mjs')
  )
  const cmapsSrc = resolve(root, 'node_modules/pdfjs-dist/cmaps')
  if (await exists(cmapsSrc)) {
    await cp(cmapsSrc, resolve(vendorDir, 'cmaps'), { recursive: true })
  }
  await cp(resolve(root, 'node_modules/pdfjs-dist/LICENSE'), resolve(vendorDir, 'LICENSE'))
}

async function buildEntry(entryRel, outRel) {
  const entry = resolve(root, entryRel)
  if (!(await exists(entry))) {
    console.log(`[build-ui] skip missing entry: ${entryRel}`)
    return
  }
  await esbuild.build({
    entryPoints: [entry],
    outfile: resolve(root, outRel),
    bundle: true,
    format: 'esm',
    platform: 'browser',
    target: ['es2022'],
    sourcemap: false,
    minify: false
  })
  console.log(`[build-ui] built ${outRel}`)
}

await copyPdfVendor()
await buildEntry('panel/panel.ts', 'panel/bundle.js')
await buildEntry('editor/markdown/editor.ts', 'editor/markdown/bundle.js')
await buildEntry('editor/pdf/editor.ts', 'editor/pdf/bundle.js')
