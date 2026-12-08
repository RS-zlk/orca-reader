import * as esbuild from 'esbuild'
import { cp, mkdir, access, rm, readdir, readFile, writeFile } from 'node:fs/promises'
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
    const cmapsDir = resolve(vendorDir, 'cmaps')
    await rm(cmapsDir, { recursive: true, force: true })
    await mkdir(cmapsDir, { recursive: true })
    for (const name of await readdir(cmapsSrc)) {
      if (name.endsWith('.bcmap')) {
        const bytes = await readFile(resolve(cmapsSrc, name))
        await writeFile(resolve(cmapsDir, name.replace(/\.bcmap$/, '.txt')), bytes.toString('base64'), 'ascii')
      }
    }
    await cp(resolve(cmapsSrc, 'LICENSE'), resolve(cmapsDir, 'LICENSE'))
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
