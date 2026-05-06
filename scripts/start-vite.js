import fs from 'fs'
import path from 'path'
import { spawn } from 'child_process'

function resolveEsbuildBinary() {
  const candidates = []

  // Prefer Vite's bundled esbuild binary so the binary version matches Vite's host version.
  candidates.push(path.join(process.cwd(), 'node_modules', 'vite', 'node_modules', '@esbuild', 'win32-x64', 'esbuild.exe'))

  // Fallback to the top-level install if the Vite-scoped package is unavailable.
  candidates.push(path.join(process.cwd(), 'node_modules', '@esbuild', 'win32-x64', 'esbuild.exe'))

  if (process.env.APPDATA) {
    candidates.push(path.join(process.env.APPDATA, 'npm', 'node_modules', 'esbuild', 'node_modules', '@esbuild', 'win32-x64', 'esbuild.exe'))
  }

  // Fallback to pinned local copy (may be blocked by AV/policies)
  candidates.push(path.join(process.cwd(), 'esbuild-local.exe'))

  return candidates.find(fs.existsSync) || null
}

const esbuildBinary = resolveEsbuildBinary()
if (esbuildBinary) {
  process.env.ESBUILD_BINARY_PATH = esbuildBinary
  console.log('[vite] ESBUILD_BINARY_PATH selected:', esbuildBinary)
} else {
  console.warn('[vite] No esbuild binary found in fallback list')
}

const viteBin = path.join(process.cwd(), 'node_modules', 'vite', 'bin', 'vite.js')
const args = process.argv.slice(2)

const child = spawn(process.execPath, [viteBin, ...args], { stdio: 'inherit', env: process.env })

child.on('exit', (code) => { process.exit(code ?? 0) })
child.on('error', (err) => { console.error('Failed to start Vite:', err); process.exit(1) })


